import { Platform, Linking } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as Print from "expo-print";
import { getApiBaseUrl, getAuthToken, loadStoredToken } from "../config/api";

export const THEME_PRESET_DEFAULTS = {
  modern_zudio: {
    accentColor: "#0F172A",
    headerStyle: "minimal",
    fontStyle: "sans",
    dividerStyle: "dashed",
    density: "balanced",
    headerTag: "CUSTOMER COPY",
  },
  classic_thermal: {
    accentColor: "#0F172A",
    headerStyle: "minimal",
    fontStyle: "mono",
    dividerStyle: "dashed",
    density: "balanced",
    headerTag: "CASH MEMO",
  },
  elegant_cafe: {
    accentColor: "#78350F",
    headerStyle: "bordered",
    fontStyle: "serif",
    dividerStyle: "double",
    density: "spacious",
    headerTag: "BISTRO RECEIPT",
  },
  gst_detailed: {
    accentColor: "#1E3A8A",
    headerStyle: "tinted",
    fontStyle: "sans",
    dividerStyle: "solid",
    density: "balanced",
    headerTag: "TAX INVOICE",
  },
  minimal_compact: {
    accentColor: "#334155",
    headerStyle: "minimal",
    fontStyle: "mono",
    dividerStyle: "dotted",
    density: "compact",
    headerTag: "RECEIPT",
  },
  dark_voucher: {
    accentColor: "#0F172A",
    headerStyle: "banner",
    fontStyle: "sans",
    dividerStyle: "solid",
    density: "balanced",
    headerTag: "OFFICIAL RECEIPT",
  },
};

export const THEME_ACCENT_SWATCHES = [
  { label: "Obsidian", color: "#0F172A" },
  { label: "Cobalt", color: "#2563EB" },
  { label: "Emerald", color: "#059669" },
  { label: "Amber", color: "#B45309" },
  { label: "Espresso", color: "#78350F" },
  { label: "Crimson", color: "#DC2626" },
  { label: "Indigo", color: "#4F46E5" },
];

export const DEFAULT_SECTION_ORDER = ["header", "billInfo", "items", "totals", "upiQr", "footer"];

export const RECEIPT_SECTION_META = {
  header: { id: "header", label: "Store Name & Logo", desc: "Top logo, shop name, address & phone", icon: "storefront-outline" },
  billInfo: { id: "billInfo", label: "Bill No & Customer", desc: "Bill number, table, date & guest details", icon: "receipt-outline" },
  items: { id: "items", label: "Ordered Items Table", desc: "Dish list, quantity, rate & line total", icon: "list-outline" },
  totals: { id: "totals", label: "Taxes & Grand Total", desc: "Subtotal, GST, discounts & payment mode", icon: "calculator-outline" },
  upiQr: { id: "upiQr", label: "UPI Payment QR", desc: "Scannable instant payment QR block", icon: "qr-code-outline" },
  footer: { id: "footer", label: "Thank You Message", desc: "Closing note & Google Maps link", icon: "heart-outline" },
};

export function normalizeSectionOrder(order) {
  if (!Array.isArray(order) || !order.length) return [...DEFAULT_SECTION_ORDER];
  const valid = [];
  for (const id of order) {
    if (DEFAULT_SECTION_ORDER.includes(id) && !valid.includes(id)) valid.push(id);
  }
  for (const id of DEFAULT_SECTION_ORDER) {
    if (!valid.includes(id)) valid.push(id);
  }
  return valid;
}

export function resolveReceiptTheme(invoiceStyle = "modern_zudio", customConfig = {}) {
  const base = THEME_PRESET_DEFAULTS[invoiceStyle] || THEME_PRESET_DEFAULTS.modern_zudio;
  const cfg = customConfig && typeof customConfig === "object" ? customConfig : {};
  return {
    accentColor: /^#[0-9A-Fa-f]{6}$/.test(String(cfg.accentColor || "").trim())
      ? String(cfg.accentColor).trim()
      : base.accentColor,
    headerStyle: ["minimal", "banner", "bordered", "tinted"].includes(cfg.headerStyle)
      ? cfg.headerStyle
      : base.headerStyle,
    fontStyle: ["sans", "mono", "serif"].includes(cfg.fontStyle) ? cfg.fontStyle : base.fontStyle,
    dividerStyle: ["dashed", "solid", "double", "dotted"].includes(cfg.dividerStyle)
      ? cfg.dividerStyle
      : base.dividerStyle,
    density: ["compact", "balanced", "spacious"].includes(cfg.density) ? cfg.density : base.density,
    headerTag: String(cfg.headerTag || base.headerTag || "CUSTOMER COPY").trim() || "CUSTOMER COPY",
    sectionOrder: normalizeSectionOrder(cfg.sectionOrder),
    hiddenSections: Array.isArray(cfg.hiddenSections)
      ? cfg.hiddenSections.filter((id) => DEFAULT_SECTION_ORDER.includes(id))
      : [],
  };
}

export const INVOICE_STYLES = [
  {
    id: "modern_zudio",
    name: "Clean Thermal POS",
    description: "Crisp centered logo, clean metadata & high-contrast thermal layout",
    badge: "Recommended",
  },
  {
    id: "classic_thermal",
    name: "Classic Monospace POS",
    description: "Traditional monospace font, dashed dividers & kitchen KOT",
    badge: "High Speed",
  },
  {
    id: "elegant_cafe",
    name: "Elegant Bistro & Cafe",
    description: "Serif typography, double line dividers & luxury dining look",
    badge: "Dine-In & Cafe",
  },
  {
    id: "gst_detailed",
    name: "GST Tax Invoice (Official)",
    description: "Itemized tax rates, HSN column & signature stamp block",
    badge: "GST Official",
  },
  {
    id: "minimal_compact",
    name: "Minimalist Compact",
    description: "Tight margins, maximum item density, paper saver",
    badge: "Eco Saver",
  },
  {
    id: "dark_voucher",
    name: "Contemporary Voucher",
    description: "Bold accent header banner, high-impact totals & modern contrast",
    badge: "Stylish",
  },
];

export async function shareBackendPdf(invoice, fileName = null) {
  const invoiceId = invoice?._id;
  if (!invoiceId) return { success: false, error: "Invoice ID missing" };

  let token = getAuthToken();
  if (!token) {
    try {
      token = await loadStoredToken();
    } catch { }
  }

  const baseUrl = getApiBaseUrl();
  const rawPdfUrl = `${baseUrl}/invoices/${invoiceId}/pdf`;
  const pdfUrl = token ? `${rawPdfUrl}?token=${encodeURIComponent(token)}` : rawPdfUrl;
  const safeFileName = fileName || `Invoice_${invoice.invoiceNumber || invoiceId}.pdf`;

  if (Platform.OS === "web") {
    try {
      const response = await fetch(pdfUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = safeFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      return { success: true };
    } catch (err) {
      console.warn("[PDF] Web download fallback:", err.message);
      try {
        if (typeof window !== "undefined" && window.open) {
          window.open(pdfUrl, "_blank");
        } else {
          Linking.openURL(pdfUrl);
        }
      } catch { }
      return { success: true };
    }
  }

  try {
    const docDir = FileSystem?.documentDirectory || FileSystem?.cacheDirectory || "";
    const destUri = `${docDir}${safeFileName}`;

    const downloadResult = await FileSystem.downloadAsync(pdfUrl, destUri, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (downloadResult.status !== 200) {
      throw new Error(`Server returned HTTP ${downloadResult.status}`);
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(downloadResult.uri, {
        mimeType: "application/pdf",
        dialogTitle: `Share Bill #${invoice.invoiceNumber || ""}`,
        UTI: "com.adobe.pdf",
      });
    } else {
      const publicUrl = `${baseUrl.replace(/\/api$/, "")}/api/invoices/public/${invoiceId}/pdf`;
      Linking.openURL(publicUrl);
    }
    return { success: true, uri: downloadResult.uri };
  } catch (err) {
    console.warn("[PDF] Native share notice:", err.message);
    try {
      const publicUrl = `${getApiBaseUrl().replace(/\/api$/, "")}/api/invoices/public/${invoiceId}/pdf`;
      Linking.openURL(publicUrl);
      return { success: true };
    } catch {
      return { success: false, error: err.message };
    }
  }
}

function formatReceiptDate(dateStr) {
  try {
    const d = dateStr ? new Date(dateStr) : new Date();
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
      .format(d)
      .replace(",", "")
      .toUpperCase();
  } catch {
    const d = dateStr ? new Date(dateStr) : new Date();
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = String(d.getFullYear()).slice(-2);
    let hours = d.getHours();
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${day}/${month}/${year} ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  }
}

function getReceiptStyles(receiptWidth, fontBase, isNarrow, invoiceStyle = "modern_zudio", themeConfig = {}) {
  const theme = resolveReceiptTheme(invoiceStyle, themeConfig);
  const fontFamily =
    theme.fontStyle === "serif"
      ? "'Georgia', serif"
      : theme.fontStyle === "mono"
      ? "'Courier New', Courier, monospace"
      : "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";

  const dividerRule =
    theme.dividerStyle === "solid"
      ? `1px solid ${theme.accentColor}`
      : theme.dividerStyle === "double"
      ? `3px double ${theme.accentColor}`
      : theme.dividerStyle === "dotted"
      ? "1px dotted #64748B"
      : "1px dashed #64748B";

  const padV = theme.density === "compact" ? "6px" : theme.density === "spacious" ? "20px" : isNarrow ? "12px" : "18px";
  const padH = theme.density === "compact" ? "5px" : theme.density === "spacious" ? "18px" : isNarrow ? "10px" : "16px";
  const rowPad = theme.density === "compact" ? "1px 2px" : theme.density === "spacious" ? "5px 4px" : "3px 2px";

  let headerCss = "";
  if (theme.headerStyle === "banner") {
    headerCss = `
      .receipt { border: 2px solid ${theme.accentColor}; }
      .header { background: ${theme.accentColor}; color: #FFFFFF; padding: 10px 6px; margin: -4px -4px 8px -4px; border-radius: 4px; }
      .header .store-name { color: #FFFFFF !important; }
      .header div { color: #E2E8F0; }
      .copy-badge { background: ${theme.accentColor}; color: #FFFFFF; border-color: ${theme.accentColor}; font-weight: 900; }
      .grand-total td { background: ${theme.accentColor}; color: #FFFFFF; padding: 5px 4px !important; }
    `;
  } else if (theme.headerStyle === "tinted") {
    headerCss = `
      .receipt { border: 1.5px solid ${theme.accentColor}; }
      .header { background: #F1F5F9; border-top: 4px solid ${theme.accentColor}; padding: 10px 6px; border-radius: 4px; margin-bottom: 6px; }
      .copy-badge { background: #F1F5F9; color: ${theme.accentColor}; border-color: ${theme.accentColor}; }
      .grand-total td { background: #F1F5F9; color: ${theme.accentColor}; border-top: 2px solid ${theme.accentColor}; border-bottom: 2px solid ${theme.accentColor}; padding: 5px 4px !important; }
    `;
  } else if (theme.headerStyle === "bordered") {
    headerCss = `
      .receipt { border: 2px solid ${theme.accentColor}; }
      .copy-badge { color: ${theme.accentColor}; border-color: ${theme.accentColor}; }
      .grand-total td { border-top: 2px solid ${theme.accentColor}; color: ${theme.accentColor}; }
    `;
  } else {
    headerCss = `
      .receipt { border: 1px solid #E2E8F0; }
      .copy-badge { background: transparent; color: ${theme.accentColor}; border: 1px solid #CBD5E1; border-radius: 4px; padding: 1px 6px; font-size: 9px; }
      .grand-total td { border-top: 1.5px solid ${theme.accentColor}; border-bottom: 1.5px solid ${theme.accentColor}; color: ${theme.accentColor}; padding: 5px 0 !important; }
    `;
  }

  let styleSpecificCss = "";
  if (invoiceStyle === "gst_detailed") {
    styleSpecificCss = `
      .items-table { border: 1px solid ${theme.accentColor}; }
      .items-table th { background: #E2E8F0; color: ${theme.accentColor}; border-bottom: 1px solid ${theme.accentColor}; border-right: 1px solid #CBD5E1; }
      .items-table td { border-bottom: 1px solid #E2E8F0; border-right: 1px solid #E2E8F0; padding: ${rowPad} !important; }
      .sign-box { border-top: 1px solid ${theme.accentColor}; margin-top: 16px; padding-top: 25px; text-align: right; font-size: 10px; font-weight: 700; color: ${theme.accentColor}; }
    `;
  }

  return `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: ${fontFamily};
      font-size: ${theme.density === "compact" ? "10.5px" : fontBase};
      background: #f5f5f5;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 16px 0;
    }
    .receipt {
      width: ${receiptWidth};
      background: #fff;
      padding: ${padV} ${padH};
      box-shadow: 0 2px 12px rgba(0,0,0,.15);
      margin-bottom: 16px;
    }
    .center { text-align: center; }
    .header { text-align: center; margin-bottom: 6px; }
    .copy-badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 800;
      border: 1px solid ${theme.accentColor};
      padding: 1px 6px;
      border-radius: 3px;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .store-name {
      font-size: ${isNarrow ? "14px" : "20px"};
      font-weight: 900;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: ${theme.accentColor};
      margin: 4px 0;
    }
    .divider {
      border: none;
      border-top: ${dividerRule};
      margin: ${theme.density === "compact" ? "3px 0" : "6px 0"};
    }
    .meta { font-size: ${theme.density === "compact" ? "10px" : fontBase}; margin: 2px 0; }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 4px 0;
    }
    .items-table th {
      font-size: ${fontBase};
      font-weight: 700;
      padding: 3px 4px;
      border-bottom: 1px solid ${theme.accentColor};
      color: ${theme.accentColor};
      text-align: left;
    }
    .items-table th:nth-child(2) { text-align: center; }
    .items-table th:nth-child(3),
    .items-table th:nth-child(4) { text-align: right; }
    .items-table td { font-size: ${fontBase}; vertical-align: top; padding: ${rowPad}; }
    .totals-table {
      width: 100%;
      border-collapse: collapse;
      margin: 4px 0;
    }
    .totals-table td { font-size: ${fontBase}; padding: 1px 0; }
    .grand-total td {
      font-size: ${isNarrow ? "13px" : "16px"};
      font-weight: 900;
      padding-top: 4px;
    }
    .footer {
      text-align: center;
      margin-top: ${theme.density === "compact" ? "5px" : "10px"};
      font-size: ${fontBase};
      color: #555;
    }
    .cut-line {
      width: ${receiptWidth};
      text-align: center;
      font-size: 11px;
      color: #888;
      margin: 12px 0;
      letter-spacing: 2px;
    }
    @media print {
      @page {
        size: auto;
        margin: 1mm 1mm;
      }
      body {
        background: #fff;
        padding: 0;
        margin: 0;
        display: block;
      }
      .receipt {
        box-shadow: none;
        margin: 0 auto;
        width: 100% !important;
        max-width: ${receiptWidth};
        padding: 4px 2px;
      }
      .page-break {
        page-break-after: always;
        break-after: page;
      }
      .cut-line {
        display: block;
        border-top: 1px dashed #000;
        margin: 10px 0;
        padding-top: 4px;
      }
    }
    ${headerCss}
    ${styleSpecificCss}
  `;
}

function buildCustomerReceiptCard(invoice, storeInfo = {}, options = {}, copyTitle = "CUSTOMER COPY") {
  const {
    businessName = "My Store",
    address = "",
    phone = "",
    email = "",
    logo = "",
    gstin = "",
    googleMapLocation = "",
  } = storeInfo;

  const {
    paperWidth = "3inch",
    showLogo = true,
    showTokenNumber = true,
    showCustomerPhone = true,
    showEmail = true,
    showGstin = true,
    showGoogleMapLocation = true,
    footerNote = "Thank you! Visit again.",
    showBillType = true,
    invoiceStyle = "modern_zudio",
    invoiceThemeConfig = {},
  } = options;
  const resolvedTheme = resolveReceiptTheme(invoiceStyle, invoiceThemeConfig || storeInfo?.invoiceThemeConfig);
  const badgeLabel = copyTitle === "CUSTOMER COPY" ? resolvedTheme.headerTag || copyTitle : copyTitle;

  const isNarrow = paperWidth === "2inch" || paperWidth === "3inch";
  const rawToken = String(invoice?.invoiceNumber || invoice?.tokenNumber || "--");
  const tokenDisplay = rawToken.replace(/[^0-9]/g, "") || rawToken;

  const bType = storeInfo?.businessType || options?.businessType || "restaurant";

  const itemRows = (invoice?.items || []).map((it) => {
    const name = it.name || "";
    const qty = it.quantity || 0;
    const pQty = Number(it.parcelQuantity || 0);
    let parcelTag = "";
    if (pQty > 0) {
      const tagText =
        bType === "salon"
          ? pQty >= qty
            ? "[RETAIL PRODUCT]"
            : `[${pQty} RETAIL, ${qty - pQty} SERVICE]`
          : bType === "retail" || bType === "general"
            ? pQty >= qty
              ? "[TAKEAWAY]"
              : `[${pQty} TAKEAWAY, ${qty - pQty} IN-STORE]`
            : pQty >= qty
              ? "[PARCEL]"
              : `[${pQty} PARCEL, ${qty - pQty} DINE-IN]`;
      parcelTag = `<div style="font-size:9px;color:#059669;font-weight:800;">${tagText}</div>`;
    }
    const rate = it.sellingPrice || it.rate || 0;
    const total = it.total || qty * rate;
    const hsnText = invoiceStyle === "gst_detailed" && it.hsnCode ? `<div style="font-size:9px;color:#64748B;">HSN: ${it.hsnCode}</div>` : "";
    const spiceText = it.spiceLevel ? `<div style="font-size:9px;color:#DC2626;font-weight:700;">[Spice: ${it.spiceLevel}]</div>` : "";
    return `<tr>
      <td style="padding:3px 0;word-break:break-word;max-width:${isNarrow ? "110px" : "220px"}">${name}${spiceText}${parcelTag}${hsnText}</td>
      <td style="padding:3px 4px;text-align:center">${qty}</td>
      <td style="padding:3px 4px;text-align:right">${rate}</td>
      <td style="padding:3px 0;text-align:right;font-weight:700">${total}</td>
    </tr>`;
  }).join("");

  const paymentMode = (invoice?.paymentMode || "CASH").toUpperCase();
  const saleLabel =
    paymentMode === "CREDIT"
      ? "Credit Sale (Due)"
      : paymentMode === "UPI"
        ? "UPI Sale"
        : paymentMode === "UPI/CASH"
          ? "Split Sale (Cash + UPI)"
          : `${paymentMode === "CASH" ? "Cash" : paymentMode} Sale`;

  let paymentBreakdown = "";
  if (paymentMode === "UPI/CASH") {
    paymentBreakdown = `<tr><td colspan="3" style="padding:1px 0">Cash</td><td style="text-align:right">Rs. ${invoice?.cashAmount || 0}</td></tr><tr><td colspan="3" style="padding:1px 0">UPI</td><td style="text-align:right">Rs. ${invoice?.upiAmount || 0}</td></tr>`;
  }

  const logoHtml = showLogo && (logo || storeInfo?.logo) ? `<div style="text-align:center;margin-bottom:6px"><img src="${logo || storeInfo.logo}" style="width:${isNarrow ? "56px" : "76px"};height:${isNarrow ? "56px" : "76px"};object-fit:contain;border-radius:6px" /></div>` : "";
  const gstinHtml = showGstin && gstin ? `<div>GSTIN: ${gstin}</div>` : "";
  const fssaiNumber = storeInfo?.fssaiNumber || invoice?.fssaiNumber || "";
  const fssaiHtml = fssaiNumber ? `<div>FSSAI Lic: ${fssaiNumber}</div>` : "";
  const emailHtml = showEmail && email ? `<div>@: ${email}</div>` : "";

  const createdOn = formatReceiptDate(invoice?.createdAt || invoice?.invoiceDate);
  const custName = (invoice?.partyName || "").trim();
  const custPhone = showCustomerPhone && invoice?.partyPhone ? invoice.partyPhone : "";
  const billToCustomer =
    custName && custName !== "Walk-in Customer"
      ? `<div class="meta">Bill To: ${custName}${custPhone ? " | " + custPhone : ""}</div>`
      : custPhone
        ? `<div class="meta">Phone: ${custPhone}</div>`
        : "";

  const discountRow = invoice?.regularDiscountAmount > 0
    ? `<tr><td colspan="3">Discount (${invoice?.regularDiscountRate || invoice?.regularDiscountAppliedPercent || ""}%)</td><td style="text-align:right;color:#059669;font-weight:700">-${invoice.regularDiscountAmount}</td></tr>`
    : "";
  const freebieRow = invoice?.freebieItemGiven
    ? `<tr><td colspan="3">Freebie</td><td style="text-align:right;color:#2563eb;font-weight:700">${invoice.freebieItemGiven}</td></tr>`
    : "";

  const totalSavings = (invoice?.discountTotal || 0) + (invoice?.regularDiscountAmount || 0);
  const savingsHtml = totalSavings > 0
    ? `<div class="savings-pill">You Saved Rs. ${totalSavings.toFixed(0)} on this bill!</div>`
    : "";

  const signHtml = invoiceStyle === "gst_detailed"
    ? `<div class="sign-box">For ${businessName}<br/><br/>Authorized Signatory</div>`
    : "";

  const orderSource = (invoice?.orderSource || "COUNTER").toUpperCase();
  const extOrderId = (invoice?.externalOrderId || "").trim();
  const channelLabel =
    orderSource !== "COUNTER"
      ? `${orderSource}${extOrderId ? ` #${extOrderId}` : ""}`
      : "";

  const mapUrl = (googleMapLocation || storeInfo?.googleMapLocation || options?.googleMapLocation || "").trim();
  const mapHtml = showGoogleMapLocation && mapUrl
    ? `<div style="margin-top:2px;font-size:10px;"><a href="${mapUrl}" style="color:#2563EB;text-decoration:none;font-weight:700;">Google Maps Location</a></div>`
    : "";

  const hiddenSet = new Set(resolvedTheme.hiddenSections || []);
  const sectionHtmlMap = {
    header: `
      <div class="center"><span class="copy-badge">${badgeLabel}${channelLabel ? ` • ${channelLabel}` : ""}</span></div>
      <div class="header">
        ${logoHtml}
        <div class="store-name">${businessName}</div>
        ${address ? `<div style="margin-top:2px;line-height:1.35">${address}</div>` : ""}
        ${phone ? `<div>Phone: ${phone}</div>` : ""}
        ${emailHtml}
        ${gstinHtml}
        ${fssaiHtml}
        ${mapHtml}
      </div>
      <hr class="divider"/>
    `,
    billInfo: `
      ${showTokenNumber ? `<div class="meta"><b>Bill No: ${tokenDisplay}</b>${channelLabel ? ` &nbsp;|&nbsp; <b>${channelLabel}</b>` : ""}</div>` : ""}
      ${invoice?.tableName ? `<div class="meta"><b>Table: ${invoice.tableName}</b>${invoice.areaName ? ` (${invoice.areaName})` : ""}${invoice.pax ? ` | Guests: ${invoice.pax} PAX` : ""}</div>` : ""}
      <div class="meta">Created On: ${createdOn}</div>
      ${showBillType ? `<div class="meta">Bill To: ${saleLabel}</div>` : ""}
      ${billToCustomer}
      <hr class="divider"/>
    `,
    items: `
      <table class="items-table">
        <thead>
          <tr><th>Item Name</th><th>Qty</th><th>Rate</th><th>Total</th></tr>
        </thead>
        <tbody>${itemRows}</tbody>
      </table>
      <hr class="divider"/>
    `,
    totals: `
      <table class="totals-table">
        <tr><td colspan="3">Subtotal</td><td style="text-align:right">Rs. ${invoice?.subtotal || invoice?.grandTotal || 0}</td></tr>
        ${invoice?.serviceChargeAmount > 0 ? `<tr><td colspan="3">Service Tax (${invoice.serviceChargeRate || 0}%)</td><td style="text-align:right">Rs. ${invoice.serviceChargeAmount}</td></tr>` : ""}
        ${discountRow}
        ${freebieRow}
        <tr class="grand-total"><td colspan="3">Grand Total</td><td style="text-align:right">Rs. ${invoice?.grandTotal || 0}</td></tr>
        <tr><td colspan="3" style="padding:4px 0 1px">Payment</td><td style="text-align:right;padding:4px 0 1px;font-weight:700">${paymentMode} (${invoice?.paymentStatus || "PAID"})</td></tr>
        ${paymentBreakdown}
      </table>
      ${savingsHtml}
      ${signHtml}
      <hr class="divider"/>
    `,
    upiQr: "",
    footer: `
      <div class="footer">
        ${footerNote}
        ${showGoogleMapLocation && mapUrl ? `<div style="margin-top:3px;font-size:9.5px;color:#2563EB;">Find Us: <a href="${mapUrl}" style="color:#2563EB;text-decoration:underline;font-weight:700;">Google Maps Location</a></div>` : ""}
      </div>
    `,
  };

  const renderedSections = resolvedTheme.sectionOrder
    .filter((id) => !hiddenSet.has(id))
    .map((id) => sectionHtmlMap[id] || "")
    .join("");

  return `<div class="receipt">${renderedSections}</div>`;
}

function buildCookerReceiptCard(invoice, storeInfo = {}, options = {}) {
  const bType = storeInfo?.businessType || options?.businessType || "restaurant";
  const { businessName = bType === "salon" ? "Salon" : bType === "retail" ? "Store" : "Kitchen" } = storeInfo;
  const rawToken = String(invoice?.invoiceNumber || invoice?.tokenNumber || "--");
  const tokenDisplay = rawToken.replace(/[^0-9]/g, "") || rawToken;
  const createdOn = formatReceiptDate(invoice?.createdAt || invoice?.invoiceDate);

  let totalItemsQty = 0;
  let totalParcelQty = 0;
  const cookerRows = (invoice?.items || []).map((it, idx) => {
    const qty = Number(it.quantity || 1);
    const pQty = Number(it.parcelQuantity || 0);
    totalItemsQty += qty;
    totalParcelQty += pQty;
    let parcelNoteText = "";
    if (pQty > 0) {
      if (bType === "salon") {
        parcelNoteText = pQty >= qty ? ">> RETAIL PRODUCT TAKEAWAY <<" : `>> ${pQty} RETAIL / ${qty - pQty} IN-SALON <<`;
      } else if (bType === "retail" || bType === "general") {
        parcelNoteText = pQty >= qty ? ">> CARRY / TAKEAWAY <<" : `>> ${pQty} CARRY / ${qty - pQty} IN-STORE <<`;
      } else {
        parcelNoteText = pQty >= qty ? ">> PARCEL PACK <<" : `>> ${pQty} PARCEL / ${qty - pQty} EAT HERE <<`;
      }
    }
    const parcelNote =
      pQty > 0
        ? `<div style="font-size:11px;font-weight:900;color:#059669;">${parcelNoteText}</div>`
        : `<div style="font-size:10px;color:#475569;">[${bType === "salon" ? "IN-SALON" : bType === "retail" ? "IN-STORE" : "EAT HERE"}]</div>`;
    const spiceNote = it.spiceLevel
      ? `<div style="font-size:11px;font-weight:900;color:#DC2626;background:#FEE2E2;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:2px;">SPICE: ${String(it.spiceLevel).toUpperCase()}</div>`
      : "";
    return `
      <tr>
        <td style="padding:4px 0;font-size:13px;font-weight:700;word-break:break-word">
          ${idx + 1}. ${it.name}
          ${spiceNote}
          ${parcelNote}
        </td>
        <td style="padding:4px 0;text-align:right;font-size:16px;font-weight:900">x ${qty}</td>
      </tr>
    `;
  }).join("");

  const orderSource = (invoice?.orderSource || "COUNTER").toUpperCase();
  const extOrderId = (invoice?.externalOrderId || "").trim();
  const parcelHeaderText =
    totalParcelQty > 0
      ? totalParcelQty >= totalItemsQty
        ? bType === "salon" ? "RETAIL PRODUCT" : "FULL PARCEL"
        : `MIXED (${totalParcelQty}P / ${totalItemsQty - totalParcelQty}D)`
      : "";
  const channelBadgeText = [
    orderSource !== "COUNTER" ? `${orderSource}${extOrderId ? ` • #${extOrderId}` : ""}` : "",
    parcelHeaderText,
  ]
    .filter(Boolean)
    .join(" | ");
  const channelBadge = channelBadgeText
    ? `<div class="center" style="font-size:13px;font-weight:900;background:#000;color:#fff;padding:3px 6px;margin:4px 0;border-radius:4px;">${channelBadgeText}</div>`
    : "";

  const slipTitle =
    bType === "salon"
      ? "*** SERVICE SLIP / JOB CARD ***"
      : bType === "retail" || bType === "general"
        ? "*** STORE / COUNTER SLIP ***"
        : "*** COOKER / KITCHEN KOT ***";

  const itemHeader =
    bType === "salon"
      ? "SERVICE / PRODUCT"
      : bType === "retail" || bType === "general"
        ? "ITEM / PRODUCT"
        : "ORDERED ITEM";

  const footerNote =
    bType === "salon"
      ? "[ Staff / Stylist Copy - Service Record ]"
      : bType === "retail" || bType === "general"
        ? "[ Store Counter Duplicate Copy ]"
        : "[ Kitchen Copy - Prepare Order ]";

  return `
    <div class="receipt cooker-receipt" style="border: 2px solid #000;">
      <div class="center"><span class="copy-badge" style="background:#000;color:#fff;">${slipTitle}</span></div>
      ${channelBadge}
      <div class="header" style="margin-top:4px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;">${businessName}</div>
      </div>
      <hr class="divider"/>
      <div class="center" style="font-size:36px;font-weight:900;letter-spacing:2px;margin:2px 0">
        TOKEN: #${tokenDisplay}
      </div>
      <hr class="divider"/>
      <div class="meta" style="font-size:12px;"><b>Bill No:</b> #${tokenDisplay}</div>
      ${invoice?.tableName ? `<div class="meta" style="font-size:13px;font-weight:900;color:#0F172A;"><b>TABLE: ${invoice.tableName}</b>${invoice.areaName ? ` (${invoice.areaName})` : ""}${invoice.pax ? ` | Guests: ${invoice.pax} PAX` : ""}</div>` : ""}
      <div class="meta" style="font-size:12px;"><b>Time:</b> ${createdOn}</div>
      ${invoice?.partyName && invoice.partyName !== "Walk-in Customer" ? `<div class="meta" style="font-size:12px;"><b>Customer:</b> ${invoice.partyName}</div>` : ""}
      <hr class="divider"/>
      <table style="width:100%;border-collapse:collapse;margin:4px 0;">
        <thead>
          <tr style="border-bottom:1px solid #000;">
            <th style="text-align:left;font-size:12px;font-weight:900;padding-bottom:3px;">${itemHeader}</th>
            <th style="text-align:right;font-size:12px;font-weight:900;padding-bottom:3px;">QTY</th>
          </tr>
        </thead>
        <tbody>
          ${cookerRows}
        </tbody>
      </table>
      <hr class="divider"/>
      <div class="center" style="font-size:13px;font-weight:900;margin-top:6px;">
        TOTAL QUANTITY: ${totalItemsQty}
      </div>
      <div class="center" style="font-size:10px;color:#555;margin-top:4px;">
        ${footerNote}
      </div>
    </div>
  `;
}

export function buildReceiptHtml(invoice, storeInfo = {}, options = {}, mode = "all") {
  const { paperWidth = "2inch", invoiceStyle = "modern_zudio", invoiceThemeConfig = {} } = options;
  const mergedThemeConfig = { ...(storeInfo?.invoiceThemeConfig || {}), ...(invoiceThemeConfig || {}) };
  const widthMap = { "2inch": "220px", "3inch": "302px", "A4": "595px", "A5": "420px" };
  const receiptWidth = widthMap[paperWidth] || "220px";
  const isNarrow = paperWidth === "2inch" || paperWidth === "3inch";
  const fontBase = isNarrow ? "11px" : "13px";

  const rawToken = String(invoice?.invoiceNumber || invoice?.tokenNumber || "--");
  const tokenDisplay = rawToken.replace(/[^0-9]/g, "") || rawToken;

  let bodyContent = "";

  if (mode === "single") {
    bodyContent = buildCustomerReceiptCard(invoice, storeInfo, options, "CUSTOMER COPY");
  } else if (mode === "cooker" || mode === "kot") {
    bodyContent = buildCookerReceiptCard(invoice, storeInfo, options);
  } else if (mode === "customer") {
    bodyContent = `
      ${buildCustomerReceiptCard(invoice, storeInfo, options, "CUSTOMER COPY - 1")}
      <div class="cut-line">- - - - - - - - - - - - - - - - - - - -</div>
      <div class="page-break"></div>
      ${buildCustomerReceiptCard(invoice, storeInfo, options, "CUSTOMER COPY - 2")}
    `;
  } else {
    bodyContent = `
      ${buildCustomerReceiptCard(invoice, storeInfo, options, "CUSTOMER COPY - 1")}
      <div class="cut-line">- - - - - - - - - - - - - - - - - - - -</div>
      <div class="page-break"></div>
      ${buildCustomerReceiptCard(invoice, storeInfo, options, "CUSTOMER COPY - 2")}
      <div class="cut-line">- - - - - - - - - - - - - - - - - - - -</div>
      <div class="page-break"></div>
      ${buildCookerReceiptCard(invoice, storeInfo, options)}
    `;
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Bill #${tokenDisplay}</title>
  <style>
    ${getReceiptStyles(receiptWidth, fontBase, isNarrow, invoiceStyle, mergedThemeConfig)}
  </style>
</head>
<body>
  ${bodyContent}
</body>
</html>`;
}

export async function shareBillAsPdf(invoice, storeInfo = {}, options = {}, mode = "all") {
  try {
    const safeOpts = { paperWidth: "2inch", invoiceStyle: "modern_zudio", ...options };
    const html = buildReceiptHtml(invoice, storeInfo, safeOpts, mode);

    if (Platform.OS === "web") {
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (win) {
        setTimeout(() => { try { win.print(); } catch (e) { } }, 800);
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `Bill-${invoice?.invoiceNumber || "receipt"}.html`;
        a.click();
      }
      return { success: true };
    }

    const { uri } = await Print.printToFileAsync({ html, base64: false });
    const isAvailable = await Sharing.isAvailableAsync().catch(() => false);
    if (isAvailable) {
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: `Bill #${invoice?.invoiceNumber || ""}`,
        UTI: "com.adobe.pdf",
      });
    }
    return { success: true, uri };
  } catch (err) {
    console.warn("shareBillAsPdf notice:", err?.message || err);
    return { success: false, error: err.message || "Failed to share receipt" };
  }
}

export async function printBill(invoice, storeInfo = {}, options = {}, mode = "all") {
  try {
    const safeOpts = { paperWidth: "2inch", invoiceStyle: "modern_zudio", ...options };
    const html = buildReceiptHtml(invoice, storeInfo, safeOpts, mode);
    if (Platform.OS === "web") {
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (win) setTimeout(() => { try { win.print(); } catch (e) { } }, 800);
      return { success: true };
    }

    if (Platform.OS === "android") {
      try {
        const canRawbt = await Linking.canOpenURL("rawbt:").catch(() => false);
        if (canRawbt) {
          let b64 = "";
          try {
            b64 = btoa(unescape(encodeURIComponent(html)));
          } catch {
            b64 = encodeURIComponent(html);
          }
          await Linking.openURL(`rawbt:data:text/html;base64,${b64}`);
          return { success: true, method: "rawbt" };
        }
      } catch (rawErr) {
        console.warn("RawBT check notice:", rawErr.message);
      }
    }

    await Print.printAsync({ html });
    return { success: true, method: "system" };
  } catch (err) {
    console.warn("printBill notice:", err?.message || err);
    return { success: false, error: err.message || "Failed to print receipt" };
  }
}

export async function printTestSlip(storeInfo = {}, options = {}, mode = null) {
  const sampleInvoice = {
    invoiceNumber: "TEST-01",
    partyName: "Walk-in Cash Customer",
    partyPhone: "9876543210",
    createdAt: new Date().toISOString(),
    paymentMode: "CASH",
    items: [
      { name: "Crispy Chicken Burger", quantity: 2, sellingPrice: 149, total: 298, hsnCode: "2106" },
      { name: "Farmhouse Cheesy Pizza", quantity: 1, sellingPrice: 249, total: 249, hsnCode: "2106" },
      { name: "Cold Coffee Frappe", quantity: 2, sellingPrice: 89, total: 178, hsnCode: "2202" },
    ],
    subtotal: 725,
    regularDiscountAmount: 35,
    regularDiscountRate: 5,
    grandTotal: 690,
  };
  const targetMode = mode || options?.printTarget || "both";
  return printBill(sampleInvoice, storeInfo, options, targetMode);
}
