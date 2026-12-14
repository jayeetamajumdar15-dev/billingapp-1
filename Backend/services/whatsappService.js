import makeWASocket, {
  DisconnectReason,
  DEFAULT_CONNECTION_CONFIG,
  useMultiFileAuthState,
  Browsers,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import WhatsAppSession from "../models/WhatsAppSession.js";
import User from "../models/User.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_SESSION_DIR = process.env.VERCEL
  ? path.join("/tmp", "whatsapp_sessions")
  : path.join(__dirname, "../whatsapp_session");

const sessions = new Map();
let selfPingStarted = false;

let cachedWaVersion = DEFAULT_CONNECTION_CONFIG?.version || [2, 3000, 1043857760];
let cachedWaVersionAt = 0;

async function getCachedWaVersion() {
  if (Date.now() - cachedWaVersionAt < 60 * 60 * 1000 && cachedWaVersionAt > 0) {
    return cachedWaVersion;
  }
  try {
    const v = await fetchLatestWaWebVersion({ timeout: 5000 });
    if (Array.isArray(v?.version) && v.version.length === 3) {
      cachedWaVersion = v.version;
      cachedWaVersionAt = Date.now();
    }
  } catch {}
  return cachedWaVersion;
}

function normalizeUserKey(userId) {
  if (!userId) return null;
  const raw = userId.toString().trim();
  if (!raw) return null;
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function getOrCreateSession(userId) {
  const userKey = normalizeUserKey(userId);
  if (!userKey) return null;

  let state = sessions.get(userKey);
  if (!state) {
    state = {
      userId: userKey,
      sessionDir: path.join(BASE_SESSION_DIR, userKey),
      sock: null,
      qrCodeData: null,
      qrReadyForPairing: false,
      pairingPending: false,
      connectionStatus: "disconnected",
      connectedNumber: null,
      isInitializing: false,
      initPromise: null,
      generation: 0,
      lastError: null,
      reconnectAttempts: 0,
      replacedAttempts: 0,
      keepAliveInterval: null,
      syncDebounceTimer: null,
      reconnectTimer: null,
      watcher: null,
      syncInProgress: false,
      syncQueued: false,
      lastSyncedAt: 0,
      wasEverConnected: false,
    };
    sessions.set(userKey, state);
  }
  return state;
}

function getReconnectDelay(state, minDelay = 2000, maxDelay = 30000) {
  const delay = Math.min(Math.max(minDelay, 2000 * Math.pow(1.4, state.reconnectAttempts)), maxDelay);
  state.reconnectAttempts += 1;
  return Math.round(delay);
}

function clearTimers(state) {
  if (state.keepAliveInterval) {
    clearInterval(state.keepAliveInterval);
    state.keepAliveInterval = null;
  }
  if (state.syncDebounceTimer) {
    clearTimeout(state.syncDebounceTimer);
    state.syncDebounceTimer = null;
  }
  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }
}

function isLocalRegistered(state) {
  try {
    const credsPath = path.join(state.sessionDir, "creds.json");
    if (!fs.existsSync(credsPath)) return false;
    const raw = fs.readFileSync(credsPath, "utf-8");
    if (!raw || !raw.trim()) return false;
    const data = JSON.parse(raw);
    return Boolean(data?.registered || data?.me?.id);
  } catch {
    return false;
  }
}

async function hasRegisteredSession(state) {
  if (!state) return false;
  if (isLocalRegistered(state) || state.wasEverConnected) return true;
  try {
    const doc = await WhatsAppSession.findOne({ userId: state.userId, fileName: "creds.json" })
      .select("data.registered data.me.id")
      .lean();
    if (doc?.data?.registered || doc?.data?.me?.id) {
      return true;
    }
  } catch {}
  return false;
}

export async function hasPersistedSessionForUser(userId) {
  const userKey = normalizeUserKey(userId);
  if (!userKey) return false;
  const state = getOrCreateSession(userKey);
  return hasRegisteredSession(state);
}

async function clearSessionFilesAndDb(state) {
  clearTimers(state);
  try {
    if (fs.existsSync(state.sessionDir)) {
      fs.rmSync(state.sessionDir, { recursive: true, force: true });
    }
  } catch {}
  try {
    const escaped = String(state.userId).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await WhatsAppSession.deleteMany({
      $or: [
        { userId: state.userId },
        { key: { $regex: `^${escaped}:` } },
      ],
    });
  } catch {}
}

async function updateUserLinkStatus(userKey, linked, phoneNumber = "") {
  if (!mongoose.Types.ObjectId.isValid(userKey)) return;
  await User.findByIdAndUpdate(userKey, {
    whatsappLinked: Boolean(linked),
    whatsappLinkedNumber: linked ? phoneNumber || "" : "",
  }).catch(() => {});
}

async function restoreSessionFromMongo(state) {
  try {
    if (isLocalRegistered(state)) {
      return;
    }

    const records = await WhatsAppSession.find({ userId: state.userId }).lean();
    const credsDoc = records.find(
      (r) => (r.fileName || r.key) === "creds.json" || r.key === `${state.userId}:creds.json`
    );

    const hasValidCreds = Boolean(credsDoc?.data && (credsDoc.data.registered || credsDoc.data.me?.id));
    if (!hasValidCreds) {
      if (!fs.existsSync(state.sessionDir)) {
        fs.mkdirSync(state.sessionDir, { recursive: true });
      }
      return;
    }

    if (!fs.existsSync(state.sessionDir)) {
      fs.mkdirSync(state.sessionDir, { recursive: true });
    }

    for (const rec of records) {
      const fileName =
        rec.fileName ||
        (rec.key?.startsWith(`${state.userId}:`)
          ? rec.key.slice(state.userId.length + 1)
          : rec.key);
      if (fileName && rec.data) {
        const filePath = path.join(state.sessionDir, fileName);
        fs.writeFileSync(filePath, JSON.stringify(rec.data), "utf-8");
      }
    }
  } catch {}
}

async function syncSessionToMongo(state) {
  if (!state) return;
  if (state.syncInProgress) {
    state.syncQueued = true;
    return;
  }
  state.syncInProgress = true;
  try {
    do {
      state.syncQueued = false;
      if (!fs.existsSync(state.sessionDir)) break;
      const entries = fs.readdirSync(state.sessionDir, { withFileTypes: true });
      const bulkOps = [];
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith(".json")) {
          const filePath = path.join(state.sessionDir, entry.name);
          try {
            const raw = fs.readFileSync(filePath, "utf-8");
            if (!raw || !raw.trim()) continue;
            const data = JSON.parse(raw);
            if (!data || typeof data !== "object") continue;
            const scopedKey = `${state.userId}:${entry.name}`;
            bulkOps.push({
              updateOne: {
                filter: { key: scopedKey },
                update: {
                  $set: {
                    key: scopedKey,
                    userId: state.userId,
                    fileName: entry.name,
                    data,
                    updatedAt: new Date(),
                  },
                },
                upsert: true,
              },
            });
          } catch {}
        }
      }
      if (bulkOps.length > 0) {
        await WhatsAppSession.bulkWrite(bulkOps, { ordered: false }).catch(() => {});
        state.lastSyncedAt = Date.now();
      }
    } while (state.syncQueued);
  } catch {
  } finally {
    state.syncInProgress = false;
  }
}

function triggerSessionSync(state) {
  if (state.syncDebounceTimer) clearTimeout(state.syncDebounceTimer);
  state.syncDebounceTimer = setTimeout(() => {
    syncSessionToMongo(state).catch(() => {});
  }, 1200);
}

function scheduleReconnect(state, delayMs = 3000) {
  if (!state || state.reconnectTimer) return;
  state.connectionStatus = "reconnecting";
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    initWhatsApp(false, state.userId).catch(() => {});
  }, delayMs);
}

function isSocketAlive(sock) {
  if (!sock) return false;
  const ws = sock.ws;
  if (!ws) return true;
  if (typeof ws.isOpen === "boolean") return ws.isOpen;
  if (typeof ws.readyState === "number") return ws.readyState === 1;
  return true;
}

function startKeepAlive(state) {
  stopKeepAlive(state);
  const currentGen = state.generation;
  state.keepAliveInterval = setInterval(() => {
    if (state.generation !== currentGen || state.connectionStatus !== "connected") {
      stopKeepAlive(state);
      return;
    }
    const sock = state.sock;
    if (!sock || !isSocketAlive(sock)) {
      console.warn(`[WhatsApp] Detected dead socket during heartbeat for ${state.userId}; reconnecting...`);
      stopKeepAlive(state);
      safelyCloseSocket(state);
      scheduleReconnect(state, 1500);
      return;
    }
    if (Date.now() - state.lastSyncedAt > 180000 && isLocalRegistered(state)) {
      syncSessionToMongo(state).catch(() => {});
    }
  }, 25000);
}

function stopKeepAlive(state) {
  if (state.keepAliveInterval) {
    clearInterval(state.keepAliveInterval);
    state.keepAliveInterval = null;
  }
}

function startServerSelfPing() {
  if (selfPingStarted || process.env.VERCEL) return;
  selfPingStarted = true;
  const envUrl = (process.env.BACKEND_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const backendUrl = envUrl && !envUrl.includes("onrender.com") ? envUrl : "https://billingapi.duckdns.org";
  setInterval(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(`${backendUrl}/api/health`, { signal: controller.signal });
    } catch {} finally {
      clearTimeout(timer);
    }
  }, 9 * 60 * 1000);
}

function safelyCloseSocket(state) {
  if (state.watcher) {
    try {
      state.watcher.close();
    } catch {}
    state.watcher = null;
  }
  if (state.sock) {
    try {
      state.sock.ev?.removeAllListeners?.();
      state.sock.end?.();
      if (state.sock.ws) {
        state.sock.ws.close?.();
      }
    } catch {}
    state.sock = null;
  }
}

async function migrateLegacySingleSessionIfNeeded() {
  try {
    const legacyDocs = await WhatsAppSession.find({
      $or: [{ userId: { $exists: false } }, { userId: null }, { userId: "" }],
    }).lean();

    const rootEntries = fs.existsSync(BASE_SESSION_DIR)
      ? fs.readdirSync(BASE_SESSION_DIR, { withFileTypes: true })
      : [];
    const rootJsonFiles = rootEntries.filter((e) => e.isFile() && e.name.endsWith(".json"));

    if (!legacyDocs.length && !rootJsonFiles.length) return;

    const owner =
      (await User.findOne({ whatsappLinked: true }).select("_id").lean()) ||
      (await User.findOne().sort({ updatedAt: -1 }).select("_id").lean());

    const targetUid = owner?._id ? owner._id.toString() : "default";
    const targetDir = path.join(BASE_SESSION_DIR, targetUid);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    for (const fileEntry of rootJsonFiles) {
      const oldPath = path.join(BASE_SESSION_DIR, fileEntry.name);
      const newPath = path.join(targetDir, fileEntry.name);
      if (!fs.existsSync(newPath)) {
        fs.renameSync(oldPath, newPath);
      } else {
        fs.rmSync(oldPath, { force: true });
      }
    }

    for (const doc of legacyDocs) {
      const fileName = doc.fileName || doc.key;
      if (!fileName) continue;
      const scopedKey = `${targetUid}:${fileName}`;
      await WhatsAppSession.findOneAndUpdate(
        { key: scopedKey },
        {
          key: scopedKey,
          userId: targetUid,
          fileName,
          data: doc.data,
          updatedAt: doc.updatedAt || new Date(),
        },
        { upsert: true }
      ).catch(() => {});
      await WhatsAppSession.deleteOne({ _id: doc._id }).catch(() => {});
    }
  } catch (err) {
    console.warn("[WhatsApp] Legacy session migration notice:", err.message);
  }
}

export const flushAllWhatsAppSessions = async () => {
  const tasks = [];
  for (const state of sessions.values()) {
    if (isLocalRegistered(state)) {
      tasks.push(syncSessionToMongo(state).catch(() => {}));
    }
  }
  await Promise.all(tasks);
};

let shutdownHookRegistered = false;
if (!shutdownHookRegistered) {
  shutdownHookRegistered = true;
  const gracefulFlush = () => {
    flushAllWhatsAppSessions().catch(() => {});
  };
  process.on("SIGTERM", gracefulFlush);
  process.on("SIGINT", gracefulFlush);
}

export const initAllWhatsAppSessions = async () => {
  startServerSelfPing();
  await migrateLegacySingleSessionIfNeeded();

  const userIds = new Set();

  try {
    const dbUsers = await WhatsAppSession.distinct("userId", {
      userId: { $nin: [null, ""] },
      fileName: "creds.json",
    });
    for (const uid of dbUsers) {
      if (uid) userIds.add(String(uid));
    }
  } catch {}

  try {
    if (fs.existsSync(BASE_SESSION_DIR)) {
      const dirs = fs.readdirSync(BASE_SESSION_DIR, { withFileTypes: true });
      for (const entry of dirs) {
        if (entry.isDirectory() && !entry.name.startsWith("_")) {
          const credsFile = path.join(BASE_SESSION_DIR, entry.name, "creds.json");
          if (fs.existsSync(credsFile)) {
            userIds.add(entry.name);
          }
        }
      }
    }
  } catch {}

  let idx = 0;
  for (const uid of userIds) {
    const delay = idx * 400;
    idx += 1;
    setTimeout(() => {
      initWhatsApp(false, uid).catch((err) =>
        console.warn(`[WhatsApp] Boot init notice for user ${uid}:`, err.message)
      );
    }, delay);
  }

  return Array.from(userIds);
};

export const getWhatsAppStatus = (userId = null) => {
  const userKey = normalizeUserKey(userId);
  if (!userKey) {
    return {
      status: "disconnected",
      qrCode: null,
      phoneNumber: null,
      isInitializing: false,
      lastError: null,
      isShared: false,
      sessionPersisted: false,
    };
  }

  const state = sessions.get(userKey);
  const sessionDir = state?.sessionDir || path.join(BASE_SESSION_DIR, userKey);
  const hasLocal = fs.existsSync(path.join(sessionDir, "creds.json"));
  const effectiveStatus =
    state?.connectionStatus === "disconnected" && state?.isInitializing
      ? "reconnecting"
      : state?.connectionStatus || "disconnected";

  return {
    status: effectiveStatus,
    qrCode: state?.qrCodeData || null,
    phoneNumber: state?.connectedNumber || null,
    isInitializing: Boolean(state?.isInitializing),
    lastError: state?.lastError || null,
    isShared: false,
    sessionPersisted: hasLocal,
  };
};

export const waitForWhatsAppQrOrReady = async (timeoutMs = 18000, userId = null) => {
  const current = getWhatsAppStatus(userId);
  if (current.status === "connected" || (current.status === "scan_qr" && current.qrCode)) {
    return current;
  }
  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    const nextStatus = getWhatsAppStatus(userId);
    if (nextStatus.status === "connected" || (nextStatus.status === "scan_qr" && nextStatus.qrCode)) {
      return nextStatus;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return getWhatsAppStatus(userId);
};

export const initWhatsApp = async (forceRestart = false, userId = null, options = {}) => {
  const state = getOrCreateSession(userId);
  if (!state) return;

  if (!forceRestart && state.connectionStatus === "connected" && isSocketAlive(state.sock)) {
    return;
  }

  if (!forceRestart && state.initPromise) {
    return state.initPromise;
  }

  if (!forceRestart && state.connectionStatus === "scan_qr" && state.qrCodeData && state.sock) {
    return;
  }

  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }

  const runInit = async () => {
    const gen = ++state.generation;
    state.isInitializing = true;
    if (!forceRestart && (await hasRegisteredSession(state))) {
      state.connectionStatus = "reconnecting";
    }
    state.lastError = null;
    startServerSelfPing();

    try {
      stopKeepAlive(state);
      safelyCloseSocket(state);

      if (forceRestart) {
        state.qrCodeData = null;
        state.qrReadyForPairing = false;
        state.connectionStatus = "disconnected";
        state.connectedNumber = null;
        state.reconnectAttempts = 0;
        state.replacedAttempts = 0;

        if (options.resetAll) {
          state.wasEverConnected = false;
          state.pairingPending = Boolean(options.keepPairingPending);
          await clearSessionFilesAndDb(state);
        } else if (options.cleanUnregistered !== false && !isLocalRegistered(state)) {
          await clearSessionFilesAndDb(state);
        }
      }

      await restoreSessionFromMongo(state);
      if (state.generation !== gen) return;

      if (!fs.existsSync(state.sessionDir)) {
        fs.mkdirSync(state.sessionDir, { recursive: true });
      }

      if (!state.watcher) {
        try {
          state.watcher = fs.watch(state.sessionDir, (_eventType, filename) => {
            if (filename && filename.endsWith(".json")) {
              triggerSessionSync(state);
            }
          });
        } catch {}
      }

      const { state: authState, saveCreds } = await useMultiFileAuthState(state.sessionDir);
      if (state.generation !== gen) return;

      const waVersion = await getCachedWaVersion();
      if (state.generation !== gen) return;

      const logger = pino({ level: "silent" });

      const sock = makeWASocket({
        version: waVersion,
        auth: {
          creds: authState.creds,
          keys: makeCacheableSignalKeyStore(authState.keys, logger),
        },
        printQRInTerminal: false,
        logger,
        browser: Browsers.ubuntu("Chrome"),
        syncFullHistory: false,
        markOnlineOnConnect: false,
        connectTimeoutMs: 60000,
        keepAliveIntervalMs: 20000,
        defaultQueryTimeoutMs: 60000,
        emitOwnEvents: false,
        retryRequestDelayMs: 1000,
        maxMsgRetryCount: 5,
      });

      state.sock = sock;

      try {
        sock.ws?.on?.("error", (wsErr) => {
          console.warn(`[WhatsApp] WS notice for ${state.userId}:`, wsErr?.message || wsErr);
        });
      } catch {}

      sock.ev.on("creds.update", async () => {
        if (state.sock !== sock || state.generation !== gen) return;
        try {
          await saveCreds();
          if (authState.creds?.registered || authState.creds?.me?.id) {
            state.wasEverConnected = true;
            await syncSessionToMongo(state);
          } else {
            triggerSessionSync(state);
          }
        } catch {}
      });

      sock.ev.on("messages.upsert", async ({ messages }) => {
        if (state.sock !== sock || state.generation !== gen) return;
        try {
          if (!messages || !messages.length) return;
          for (const msg of messages) {
            if (msg.key?.fromMe) continue;
            const remoteJid = msg.key?.remoteJid;
            if (!remoteJid || remoteJid.endsWith("@g.us")) continue;
            const text = (
              msg.message?.conversation ||
              msg.message?.extendedTextMessage?.text ||
              ""
            ).trim();
            if (["1", "2", "3", "4", "5"].includes(text)) {
              await sock.sendMessage(remoteJid, {
                text: "Thank you for your feedback! We appreciate your visit and are always striving to make your experience even better. Have a wonderful day!",
              });
            }
          }
        } catch {}
      });

      sock.ev.on("connection.update", async (update) => {
        if (state.sock !== sock || state.generation !== gen) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          state.qrReadyForPairing = true;
          try {
            state.qrCodeData = await QRCode.toDataURL(qr, { margin: 2, scale: 6 });
            state.connectionStatus = "scan_qr";
            state.isInitializing = false;
          } catch {
            state.qrCodeData = null;
            state.isInitializing = false;
          }
        }

        if (connection === "open") {
          state.connectionStatus = "connected";
          state.qrCodeData = null;
          state.qrReadyForPairing = false;
          state.pairingPending = false;
          state.reconnectAttempts = 0;
          state.replacedAttempts = 0;
          state.wasEverConnected = true;
          state.lastError = null;
          state.connectedNumber = sock.user?.id
            ? sock.user.id.split(":")[0].replace(/[^0-9]/g, "")
            : state.connectedNumber || null;
          state.isInitializing = false;
          startKeepAlive(state);
          await syncSessionToMongo(state);
          await updateUserLinkStatus(state.userId, true, state.connectedNumber);
          console.log(`[WhatsApp] Connected user ${state.userId} (+${state.connectedNumber})`);
        }

        if (connection === "close") {
          stopKeepAlive(state);
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const errMsg = lastDisconnect?.error?.message || "";
          state.isInitializing = false;
          state.qrReadyForPairing = false;

          if (statusCode === DisconnectReason.loggedOut || statusCode === DisconnectReason.multideviceMismatch) {
            state.connectionStatus = "disconnected";
            state.connectedNumber = null;
            state.pairingPending = false;
            state.wasEverConnected = false;
            state.lastError =
              statusCode === DisconnectReason.multideviceMismatch
                ? "Multi-device session mismatch. Please re-link WhatsApp."
                : "WhatsApp was logged out from your phone's Linked Devices. Please scan again.";
            safelyCloseSocket(state);
            state.qrCodeData = null;
            await clearSessionFilesAndDb(state);
            await updateUserLinkStatus(state.userId, false, "");
            console.log(`[WhatsApp] User ${state.userId} logged out (${statusCode}).`);
            return;
          }

          if (statusCode === DisconnectReason.restartRequired) {
            console.log(`[WhatsApp] Restart required (515) for user ${state.userId}, reconnecting...`);
            state.reconnectAttempts = 0;
            scheduleReconnect(state, 600);
            return;
          }

          const registered = await hasRegisteredSession(state);

          if (statusCode === DisconnectReason.connectionReplaced) {
            state.replacedAttempts += 1;
            safelyCloseSocket(state);
            if (registered && state.replacedAttempts <= 6) {
              const delay = Math.min(20000 * state.replacedAttempts, 60000);
              console.warn(`[WhatsApp] Connection replaced (440) for user ${state.userId} (#${state.replacedAttempts}), retrying in ${delay}ms...`);
              if (state.replacedAttempts >= 3) {
                state.lastError = "Another WhatsApp session conflict detected. Retrying automatically...";
              }
              scheduleReconnect(state, delay);
            } else {
              state.connectionStatus = "disconnected";
              state.lastError = "WhatsApp session replaced by another instance or linked session. Tap Link WhatsApp to reconnect.";
            }
            return;
          }

          if (statusCode === 405) {
            cachedWaVersionAt = 0;
          }

          if (registered || state.pairingPending) {
            const delay = getReconnectDelay(state, statusCode === 405 ? 3000 : 2000, 30000);
            state.lastError = errMsg || null;
            console.warn(`[WhatsApp] Transient disconnect (${statusCode || "network"}) for ${state.userId}, reconnecting in ${delay}ms...`);
            scheduleReconnect(state, delay);
          } else {
            state.connectionStatus = "disconnected";
            state.connectedNumber = null;
            state.qrCodeData = null;
            state.lastError = errMsg || "QR session timed out. Tap Link WhatsApp to retry.";
          }
        }
      });
    } catch (err) {
      if (state.generation !== gen) return;
      state.isInitializing = false;
      state.lastError = err.message;
      console.warn(`[WhatsApp] Init error for user ${state.userId}:`, err.message);

      if (await hasRegisteredSession(state)) {
        const delay = getReconnectDelay(state, 4000, 30000);
        scheduleReconnect(state, delay);
      } else {
        state.connectionStatus = "disconnected";
      }
    }
  };

  state.initPromise = runInit().finally(() => {
    state.initPromise = null;
  });

  return state.initPromise;
};

export function normalizeWhatsAppNumber(phone) {
  if (!phone) return "";
  let digits = phone.toString().replace(/[^0-9]/g, "");
  digits = digits.replace(/^0+/, "");
  if (digits.startsWith("91") && digits.length === 12) {
    return digits;
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export const requestPairingCodeForNumber = async (phoneNumber, userId = null) => {
  const state = getOrCreateSession(userId);
  if (!state) {
    throw new Error("User authentication required to link WhatsApp.");
  }

  const fullNumber = normalizeWhatsAppNumber(phoneNumber);
  if (!fullNumber || fullNumber.length < 10) {
    throw new Error("Invalid phone number. Please enter a valid 10-digit mobile number.");
  }

  await disconnectWhatsApp(false, state.userId);
  await new Promise((r) => setTimeout(r, 400));

  state.pairingPending = true;
  await initWhatsApp(true, state.userId, { resetAll: true, keepPairingPending: true });

  let waitedMs = 0;
  while (
    (!state.sock || !state.sock.requestPairingCode || !state.qrReadyForPairing) &&
    waitedMs < 18000
  ) {
    if (state.connectionStatus === "connected") break;
    await new Promise((r) => setTimeout(r, 300));
    waitedMs += 300;
  }

  if (!state.sock || !state.sock.requestPairingCode || !state.qrReadyForPairing) {
    state.pairingPending = false;
    throw new Error("WhatsApp handshake timed out. Please try again or scan the QR code.");
  }

  await new Promise((r) => setTimeout(r, 300));
  const rawCode = await state.sock.requestPairingCode(fullNumber);

  const formattedCode =
    rawCode && rawCode.length === 8
      ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}`
      : rawCode;

  return formattedCode;
};

export const disconnectWhatsApp = async (autoRestart = false, userId = null) => {
  const state = getOrCreateSession(userId);
  if (!state) return { success: false };

  state.generation += 1;
  state.pairingPending = false;
  state.wasEverConnected = false;
  state.initPromise = null;
  state.connectionStatus = "disconnected";
  state.isInitializing = false;
  clearTimers(state);
  try {
    if (state.sock && isSocketAlive(state.sock)) {
      await Promise.race([
        state.sock.logout().catch(() => {}),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    }
  } catch {}
  safelyCloseSocket(state);

  await clearSessionFilesAndDb(state);

  state.qrCodeData = null;
  state.qrReadyForPairing = false;
  state.connectionStatus = "disconnected";
  state.connectedNumber = null;
  state.isInitializing = false;
  state.reconnectAttempts = 0;
  state.replacedAttempts = 0;
  state.lastError = null;

  await updateUserLinkStatus(state.userId, false, "");

  if (autoRestart) {
    state.reconnectTimer = setTimeout(() => {
      state.reconnectTimer = null;
      initWhatsApp(true, state.userId).catch(() => {});
    }, 1000);
  }
  return { success: true };
};

function shouldForwardToMessagingService() {
  return process.env.MICROSERVICES_MODE === "true" && process.env.IS_MESSAGING_SERVICE !== "true";
}

function getMessagingServiceBaseUrl() {
  return process.env.MESSAGING_SERVICE_URL || "http://127.0.0.1:5004";
}

async function ensureConnectedForUser(userKey) {
  let state = userKey ? sessions.get(userKey) : null;
  if (state?.sock && state.connectionStatus === "connected" && isSocketAlive(state.sock)) {
    return state;
  }
  const hasCreds = userKey ? await hasRegisteredSession(getOrCreateSession(userKey)) : false;
  if (userKey && (hasCreds || state?.isInitializing || state?.connectionStatus === "reconnecting")) {
    if (!state?.isInitializing && state?.connectionStatus !== "reconnecting") {
      await initWhatsApp(false, userKey);
    }
    await waitForWhatsAppQrOrReady(6000, userKey);
    state = sessions.get(userKey);
  }
  return state;
}

export const sendWhatsAppMessage = async (recipientPhone, textMessage, userId = null, options = {}) => {
  if (shouldForwardToMessagingService()) {
    try {
      const resp = await fetch(`${getMessagingServiceBaseUrl()}/internal/whatsapp/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: recipientPhone,
          message: textMessage,
          userId: userId ? userId.toString() : null,
          options,
        }),
      });
      if (resp.ok) return await resp.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  const userKey = normalizeUserKey(userId);
  const state = await ensureConnectedForUser(userKey);

  if (!state?.sock || state.connectionStatus !== "connected") {
    return { success: false, message: "WhatsApp not linked for this store account" };
  }

  try {
    const fullNumber = normalizeWhatsAppNumber(recipientPhone);
    if (!fullNumber || fullNumber.length < 10) {
      return { success: false, message: "Invalid phone number" };
    }

    let jid = `${fullNumber}@s.whatsapp.net`;
    try {
      if (typeof state.sock.onWhatsApp === "function") {
        const [waCheck] = await state.sock.onWhatsApp(fullNumber);
        if (waCheck?.exists && waCheck.jid) {
          jid = waCheck.jid;
        }
      }
    } catch {}

    let imgBuffer = options?.imageBuffer || null;
    if (!imgBuffer && options?.attachLogo) {
      const logoPath = path.join(__dirname, "../assets/bistromate_logo.png");
      if (fs.existsSync(logoPath)) {
        try {
          imgBuffer = fs.readFileSync(logoPath);
        } catch {}
      }
    }

    if (imgBuffer) {
      try {
        await state.sock.sendMessage(jid, { image: imgBuffer, caption: textMessage });
        return { success: true };
      } catch {}
    }

    await state.sock.sendMessage(jid, { text: textMessage });
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
};

export const SYSTEM_SESSION_ID = "system";

export const sendSystemWhatsAppMessage = async (recipientPhone, textMessage, options = {}) => {
  if (shouldForwardToMessagingService()) {
    try {
      const resp = await fetch(`${getMessagingServiceBaseUrl()}/internal/whatsapp/send-system`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: recipientPhone, message: textMessage, options }),
      });
      if (resp.ok) return await resp.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  const candidateKeys = [SYSTEM_SESSION_ID, process.env.ADMIN_WHATSAPP_USER_ID, "default"].filter(Boolean);
  for (const rawKey of candidateKeys) {
    const key = normalizeUserKey(rawKey);
    const state = await ensureConnectedForUser(key);
    if (state?.sock && state.connectionStatus === "connected") {
      return sendWhatsAppMessage(recipientPhone, textMessage, key, options);
    }
  }

  return {
    success: false,
    message: "Company admin WhatsApp ('system') is not linked yet. Link it at /api/admin.",
  };
};

export const sendWhatsAppDocument = async (
  recipientPhone,
  documentBuffer,
  fileName = "Invoice.pdf",
  caption = "",
  userId = null
) => {
  if (shouldForwardToMessagingService()) {
    try {
      const finalBuffer = Buffer.isBuffer(documentBuffer)
        ? documentBuffer
        : Buffer.from(documentBuffer);
      const resp = await fetch(`${getMessagingServiceBaseUrl()}/internal/whatsapp/send-document`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: recipientPhone,
          base64Buffer: finalBuffer.toString("base64"),
          fileName,
          caption,
          userId: userId ? userId.toString() : null,
        }),
      });
      if (resp.ok) return await resp.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  const userKey = normalizeUserKey(userId);
  const state = await ensureConnectedForUser(userKey);

  if (!state?.sock || state.connectionStatus !== "connected") {
    return { success: false, message: "WhatsApp not linked for this store account" };
  }

  try {
    const fullNumber = normalizeWhatsAppNumber(recipientPhone);
    if (!fullNumber || fullNumber.length < 10) {
      return { success: false, message: "Invalid phone number" };
    }

    let jid = `${fullNumber}@s.whatsapp.net`;
    try {
      if (typeof state.sock.onWhatsApp === "function") {
        const [waCheck] = await state.sock.onWhatsApp(fullNumber);
        if (waCheck?.exists && waCheck.jid) {
          jid = waCheck.jid;
        }
      }
    } catch {}

    const finalBuffer = Buffer.isBuffer(documentBuffer)
      ? documentBuffer
      : Buffer.from(documentBuffer);

    await state.sock.sendMessage(jid, {
      document: finalBuffer,
      mimetype: "application/pdf",
      fileName: fileName || "Invoice.pdf",
      caption: caption || "",
    });
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
};
