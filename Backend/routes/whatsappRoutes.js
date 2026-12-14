import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import User from "../models/User.js";
import {
  getWhatsAppStatus,
  waitForWhatsAppQrOrReady,
  initWhatsApp,
  disconnectWhatsApp,
  sendWhatsAppMessage,
  requestPairingCodeForNumber,
  hasPersistedSessionForUser,
} from "../services/whatsappService.js";

const router = express.Router();

router.use(protect);

router.get("/status", async (req, res) => {
  const userId = req.user?._id?.toString();
  const user = req.user;
  const waStatus = getWhatsAppStatus(userId);
  let effectiveStatus = waStatus.status;
  let effectiveInit = waStatus.isInitializing;

  if (effectiveStatus === "disconnected" && !effectiveInit && userId) {
    const persisted = waStatus.sessionPersisted || (await hasPersistedSessionForUser(userId));
    if (user?.whatsappLinked || persisted) {
      effectiveStatus = "reconnecting";
      effectiveInit = true;
      initWhatsApp(false, userId).catch(() => {});
    }
  }

  let userPhone = waStatus.phoneNumber || user?.whatsappLinkedNumber || null;

  if (effectiveStatus === "connected" && user?._id) {
    if (!user.whatsappLinked || (waStatus.phoneNumber && user.whatsappLinkedNumber !== waStatus.phoneNumber)) {
      await User.findByIdAndUpdate(user._id, {
        whatsappLinked: true,
        whatsappLinkedNumber: userPhone || "",
      }).catch(() => {});
    }
  }

  return res.status(200).json({
    success: true,
    status: effectiveStatus,
    qrCode: waStatus.qrCode,
    phoneNumber: userPhone,
    isInitializing: effectiveInit,
    lastError: waStatus.lastError,
    isLinkedForUser: effectiveStatus === "connected",
  });
});

router.post("/init", async (req, res) => {
  const userId = req.user?._id?.toString();
  const force = req.body?.force === true;
  const current = getWhatsAppStatus(userId);
  const shouldReset = force && current.status !== "connected";
  if (shouldReset && req.user?._id) {
    await User.findByIdAndUpdate(req.user._id, {
      whatsappLinked: false,
      whatsappLinkedNumber: "",
    }).catch(() => {});
  }
  await initWhatsApp(force, userId, { cleanUnregistered: force, resetAll: shouldReset || req.body?.reset === true });
  const status = await waitForWhatsAppQrOrReady(18000, userId);
  return res.status(200).json({ success: true, ...status });
});

router.post("/pairing-code", async (req, res) => {
  const userId = req.user?._id?.toString();
  const { phone } = req.body;
  if (!phone) {
    return res.status(400).json({ success: false, message: "Phone number is required" });
  }
  try {
    const code = await requestPairingCodeForNumber(phone, userId);
    if (req.user?._id) {
      req.user.whatsappLinkedNumber = phone;
      await User.findByIdAndUpdate(req.user._id, {
        whatsappLinkedNumber: phone,
      }).catch(() => {});
    }
    return res.status(200).json({ success: true, code });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/disconnect", async (req, res) => {
  try {
    const userId = req.user?._id?.toString();
    await disconnectWhatsApp(false, userId);
    if (req.user?._id) {
      req.user.whatsappLinked = false;
      req.user.whatsappLinkedNumber = "";
      await User.findByIdAndUpdate(req.user._id, {
        whatsappLinked: false,
        whatsappLinkedNumber: "",
      }).catch(() => {});
    }
    return res.status(200).json({ success: true, status: "disconnected" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Failed to disconnect WhatsApp" });
  }
});

router.post("/test", async (req, res) => {
  const userId = req.user?._id?.toString();
  const { phone, message } = req.body;
  if (!phone || !message) {
    return res.status(400).json({ success: false, message: "Phone and message required" });
  }
  const result = await sendWhatsAppMessage(phone, message, userId);
  return res.status(result.success ? 200 : 400).json(result);
});

export default router;
