import AsyncStorage from "@react-native-async-storage/async-storage";

const ITEM_OVERRIDES_KEY = "bistromate_exhibition_items_v1";
const INVOICE_MODE_KEY = "bistromate_exhibition_invoices_v1";
const SALE_MODE_KEY = "bistromate_sale_mode";

const readJsonStore = async (key) => {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    }
  } catch {}
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {}
  return {};
};

const writeJsonStore = async (key, data) => {
  const serialized = JSON.stringify(data || {});
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, serialized);
    }
  } catch {}
  try {
    await AsyncStorage.setItem(key, serialized);
  } catch {}
};

export const getActiveSaleMode = async () => {
  try {
    if (typeof localStorage !== "undefined") {
      const m = localStorage.getItem(SALE_MODE_KEY);
      if (m === "EXHIBITION" || m === "SHOP") return m;
    }
  } catch {}
  try {
    const m = await AsyncStorage.getItem(SALE_MODE_KEY);
    if (m === "EXHIBITION" || m === "SHOP") return m;
  } catch {}
  return "SHOP";
};

export const setActiveSaleMode = async (mode) => {
  const normalized = mode === "EXHIBITION" ? "EXHIBITION" : "SHOP";
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SALE_MODE_KEY, normalized);
    }
  } catch {}
  try {
    await AsyncStorage.setItem(SALE_MODE_KEY, normalized);
  } catch {}
  return normalized;
};

export const saveExhibitionItemOverride = async (itemId, patch, serverSupported = false) => {
  if (!itemId) return;
  const id = String(itemId);
  const store = await readJsonStore(ITEM_OVERRIDES_KEY);
  const existing = store[id] || {};
  store[id] = {
    ...existing,
    ...patch,
    serverPending: !serverSupported,
    updatedAt: Date.now(),
  };
  await writeJsonStore(ITEM_OVERRIDES_KEY, store);
};

export const mergeItemsWithExhibitionOverrides = async (items = []) => {
  if (!Array.isArray(items)) return [];
  const store = await readJsonStore(ITEM_OVERRIDES_KEY);
  return items.map((it) => {
    if (!it?._id) return it;
    const backendHasFields =
      it.isExhibitionAvailable !== undefined || it.exhibitionPrice !== undefined;
    const override = store[String(it._id)];
    if (!override) return it;
    if (backendHasFields && !override.serverPending) {
      return it;
    }
    if (backendHasFields && override.serverPending) {
      return {
        ...it,
        ...(override.isExhibitionAvailable !== undefined
          ? { isExhibitionAvailable: override.isExhibitionAvailable }
          : {}),
        ...(override.exhibitionPrice !== undefined
          ? { exhibitionPrice: override.exhibitionPrice }
          : {}),
      };
    }
    return {
      ...it,
      isExhibitionAvailable:
        override.isExhibitionAvailable !== undefined
          ? override.isExhibitionAvailable
          : it.isExhibitionAvailable,
      exhibitionPrice:
        override.exhibitionPrice !== undefined
          ? override.exhibitionPrice
          : it.exhibitionPrice,
    };
  });
};

export const saveExhibitionInvoiceMode = async (invoiceId, saleMode, serverSupported = false) => {
  if (!invoiceId) return;
  const id = String(invoiceId);
  const store = await readJsonStore(INVOICE_MODE_KEY);
  store[id] = {
    saleMode: saleMode === "EXHIBITION" ? "EXHIBITION" : "SHOP",
    serverPending: !serverSupported,
  };
  await writeJsonStore(INVOICE_MODE_KEY, store);
};

export const applyExhibitionInvoiceOverrides = async (invoices = []) => {
  if (!Array.isArray(invoices)) return [];
  const store = await readJsonStore(INVOICE_MODE_KEY);
  return invoices.map((inv) => {
    if (!inv?._id) return inv;
    if (inv.saleMode === "EXHIBITION" || inv.saleMode === "SHOP") return inv;
    const rec = store[String(inv._id)];
    if (rec?.saleMode) {
      return { ...inv, saleMode: rec.saleMode };
    }
    return inv;
  });
};
