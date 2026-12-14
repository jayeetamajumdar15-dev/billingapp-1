import PDFDocument from "pdfkit";
import QRCode from "qrcode";

const PRESET_THEMES = {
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

function sanitizeHexColor(val, fallback = "#0F172A") {
  const s = String(val || "").trim();
  return /^#[0-9A-Fa-f]{6}$/.test(s) ? s : fallback;
}

const DEFAULT_SECTION_ORDER = ["header", "billInfo", "items", "totals", "upiQr", "footer"];

function normalizeSectionOrder(order) {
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

export function resolveInvoiceTheme(storeInfo = {}) {
  const styleId = String(storeInfo?.invoiceStyle || "modern_zudio").trim();
  const base = PRESET_THEMES[styleId] || PRESET_THEMES.modern_zudio;
  const custom = storeInfo?.invoiceThemeConfig && typeof storeInfo.invoiceThemeConfig === "object"
    ? storeInfo.invoiceThemeConfig
    : {};

  const accentColor = sanitizeHexColor(custom.accentColor, base.accentColor);
  const headerStyle = ["minimal", "banner", "bordered", "tinted"].includes(custom.headerStyle)
    ? custom.headerStyle
    : base.headerStyle;
  const fontStyle = ["sans", "mono", "serif"].includes(custom.fontStyle)
    ? custom.fontStyle
    : base.fontStyle;
  const dividerStyle = ["dashed", "solid", "double", "dotted"].includes(custom.dividerStyle)
    ? custom.dividerStyle
    : base.dividerStyle;
  const density = ["compact", "balanced", "spacious"].includes(custom.density)
    ? custom.density
    : base.density;
  const headerTag = String(custom.headerTag || base.headerTag || "CUSTOMER COPY").trim().slice(0, 40);
  const sectionOrder = normalizeSectionOrder(custom.sectionOrder);
  const hiddenSections = Array.isArray(custom.hiddenSections)
    ? custom.hiddenSections.filter((s) => DEFAULT_SECTION_ORDER.includes(s))
    : [];

  return { styleId, accentColor, headerStyle, fontStyle, dividerStyle, density, headerTag, sectionOrder, hiddenSections };
}

function isSupportedPdfImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16 || buf.length > 2 * 1024 * 1024) return false;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return isPng || isJpeg;
}

function safeNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function safeIstDate(rawDate) {
  const parsed = rawDate ? new Date(rawDate) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
      .format(safeDate)
      .replace(",", "")
      .toUpperCase();
  } catch {
    return safeDate.toISOString().slice(0, 16).replace("T", " ");
  }
}

export function generateInvoicePdfBuffer(invoice, storeInfo = {}) {
  return new Promise(async (resolve, reject) => {
    let settled = false;
    const finishResolve = (buf) => {
      if (settled) return;
      settled = true;
      resolve(buf);
    };
    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    try {
      const safeInvoice = invoice || {};
      const items = Array.isArray(safeInvoice.items) ? safeInvoice.items : [];
      const theme = resolveInvoiceTheme(storeInfo);

      const fontRegular =
        theme.fontStyle === "mono"
          ? "Courier"
          : theme.fontStyle === "serif"
          ? "Times-Roman"
          : "Helvetica";
      const fontBold =
        theme.fontStyle === "mono"
          ? "Courier-Bold"
          : theme.fontStyle === "serif"
          ? "Times-Bold"
          : "Helvetica-Bold";

      const isCompact = theme.density === "compact";
      const isSpacious = theme.density === "spacious";
      const rowPad = isCompact ? 2 : isSpacious ? 6 : 4;
      const sectionGap = isCompact ? 4 : isSpacious ? 9 : 6;
      const bodyFontSize = isCompact ? 7.6 : isSpacious ? 8.6 : 8.2;

      const storeName = (storeInfo.businessName || safeInvoice.businessName || "My Restaurant").trim();
      const storePhone = (storeInfo.phone || storeInfo.whatsappNumber || "").toString().trim();
      const storeAddress = (storeInfo.address || "").toString().trim();
      const storeEmail = (storeInfo.email || "").toString().trim();
      const storeGstin = (storeInfo.gstin || "").toString().trim();
      const storeFssai = (storeInfo.fssaiNumber || safeInvoice.fssaiNumber || "").toString().trim();
      const storeLogo = (storeInfo.logo || "").toString().trim();
      const storeMapLocation = (storeInfo.googleMapLocation || safeInvoice.googleMapLocation || "").toString().trim();
      const showMapLocation =
        storeInfo.showGoogleMapOnBill !== false &&
        safeInvoice.showGoogleMapOnBill !== false &&
        Boolean(storeMapLocation);

      const printLogoEnabled =
        storeInfo.printRestaurantLogo !== false &&
        safeInvoice.printRestaurantLogo !== false;

      const upiId = (storeInfo.upiId || safeInvoice.upiId || "").toString().trim();
      const showDynamicUpiQr =
        storeInfo.showDynamicUpiQr !== false &&
        safeInvoice.showDynamicUpiQr !== false &&
        Boolean(upiId);

      const pageWidth = 240;
      const leftX = isCompact ? 10 : 14;
      const contentWidth = pageWidth - leftX * 2;
      const rightX = leftX + contentWidth;

      let logoBuf = null;
      if (printLogoEnabled) {
        try {
          if (storeLogo && /^data:image\/(png|jpeg|jpg);base64,/i.test(storeLogo)) {
            const base64Data = storeLogo.split(",")[1];
            if (base64Data && base64Data.length < 3000000) {
              const candidate = Buffer.from(base64Data, "base64");
              if (isSupportedPdfImage(candidate)) logoBuf = candidate;
            }
          } else if (storeLogo && (storeLogo.startsWith("http://") || storeLogo.startsWith("https://"))) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3500);
            try {
              const logoRes = await fetch(storeLogo, { signal: controller.signal });
              if (logoRes.ok) {
                const candidate = Buffer.from(await logoRes.arrayBuffer());
                if (isSupportedPdfImage(candidate)) logoBuf = candidate;
              }
            } finally {
              clearTimeout(timer);
            }
          } else if (storeLogo && !storeLogo.startsWith("data:")) {
            const fs = await import("fs");
            if (fs.existsSync(storeLogo)) {
              const candidate = fs.readFileSync(storeLogo);
              if (isSupportedPdfImage(candidate)) logoBuf = candidate;
            }
          }
          if (!logoBuf) {
            const path = await import("path");
            const fs = await import("fs");
            const defaultLogoPath = path.resolve(process.cwd(), "assets", "bistromate_logo.png");
            if (fs.existsSync(defaultLogoPath)) {
              const candidate = fs.readFileSync(defaultLogoPath);
              if (isSupportedPdfImage(candidate)) logoBuf = candidate;
            }
          }
        } catch (logoErr) {
          console.warn("Logo embed notice:", logoErr.message);
        }
      }

      const grandVal = safeNum(safeInvoice.grandTotal, 0);
      let upiQrBuf = null;
      if (showDynamicUpiQr) {
        try {
          const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(storeName)}&am=${grandVal.toFixed(2)}&cu=INR&tn=Bill%20${encodeURIComponent(safeInvoice.invoiceNumber || "1")}`;
          upiQrBuf = await QRCode.toBuffer(upiUrl, {
            width: 140,
            margin: 1,
            color: { dark: theme.accentColor, light: "#FFFFFF" },
          });
        } catch (qrErr) {
          console.warn("UPI QR generation notice:", qrErr.message);
        }
      }

      let estimatedHeight = isCompact ? 240 : isSpacious ? 310 : 275;
      if (logoBuf) estimatedHeight += 68;
      if (theme.headerStyle === "banner" || theme.headerStyle === "tinted") estimatedHeight += 18;
      if (storeAddress) estimatedHeight += Math.ceil(storeAddress.length / 28) * 12 + 4;
      if (storePhone) estimatedHeight += 13;
      if (storeEmail) estimatedHeight += 13;
      if (storeGstin) estimatedHeight += 13;
      if (storeFssai) estimatedHeight += 13;
      if (showMapLocation) estimatedHeight += 24;
      if (safeInvoice.tableName) estimatedHeight += 16;

      for (const it of items) {
        const nm = (it?.name || "Item").toString();
        const extraLen = (it?.spiceLevel ? 14 : 0) + (safeNum(it?.parcelQuantity) > 0 ? 10 : 0);
        const lines = Math.max(1, Math.ceil((nm.length + extraLen) / 16));
        estimatedHeight += lines * 12 + rowPad + 6;
      }

      if (safeNum(safeInvoice.serviceChargeAmount) > 0) estimatedHeight += 14;
      if (safeNum(safeInvoice.discountTotal) > 0) estimatedHeight += 14;
      if (safeNum(safeInvoice.regularDiscountAmount) > 0) estimatedHeight += 14;
      if (safeInvoice.freebieItemGiven) estimatedHeight += 14;
      if (safeNum(safeInvoice.taxTotal) > 0) estimatedHeight += 14;
      if (safeNum(safeInvoice.roundOff) !== 0) estimatedHeight += 14;
      if (safeInvoice.paymentMode === "UPI/CASH") estimatedHeight += 15;
      if (upiQrBuf) estimatedHeight += 150;
      const totalSaved = safeNum(safeInvoice.discountTotal) + safeNum(safeInvoice.regularDiscountAmount);
      if (totalSaved > 0) estimatedHeight += 20;
      if (theme.styleId === "gst_detailed") estimatedHeight += 38;
      if (safeInvoice.notes) estimatedHeight += 18;

      const pageHeight = Math.max(360, Math.ceil(estimatedHeight + 55));
      const doc = new PDFDocument({
        size: [pageWidth, pageHeight],
        autoFirstPage: true,
        bufferPages: true,
        margins: { top: 14, bottom: 12, left: leftX, right: leftX },
      });

      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => finishResolve(Buffer.concat(chunks)));
      doc.on("error", (err) => finishReject(err));

      if (theme.headerStyle === "bordered") {
        doc
          .rect(6, 6, pageWidth - 12, pageHeight - 12)
          .lineWidth(1.1)
          .strokeColor(theme.accentColor)
          .stroke();
      }

      const drawDivider = (yPos) => {
        if (theme.dividerStyle === "solid") {
          doc.moveTo(leftX, yPos).lineTo(rightX, yPos).strokeColor(theme.accentColor).lineWidth(0.8).stroke();
        } else if (theme.dividerStyle === "double") {
          doc.moveTo(leftX, yPos).lineTo(rightX, yPos).strokeColor(theme.accentColor).lineWidth(0.7).stroke();
          doc.moveTo(leftX, yPos + 2.5).lineTo(rightX, yPos + 2.5).strokeColor(theme.accentColor).lineWidth(0.7).stroke();
        } else if (theme.dividerStyle === "dotted") {
          doc.moveTo(leftX, yPos).lineTo(rightX, yPos).dash(1, { space: 2 }).strokeColor("#64748B").lineWidth(0.7).stroke();
          doc.undash();
        } else {
          doc.moveTo(leftX, yPos).lineTo(rightX, yPos).dash(2.5, { space: 2 }).strokeColor("#94A3B8").lineWidth(0.6).stroke();
          doc.undash();
        }
      };

      const drawSolidLine = (yPos, color = theme.accentColor, width = 0.8) => {
        doc.moveTo(leftX, yPos).lineTo(rightX, yPos).strokeColor(color).lineWidth(width).stroke();
      };

      doc.y = 14;

      const isBanner = theme.headerStyle === "banner";
      const isTinted = theme.headerStyle === "tinted";
      const formattedDate = safeIstDate(safeInvoice.invoiceDate || safeInvoice.createdAt);
      const billNo = (safeInvoice.invoiceNumber || "1").toString();
      const paymentMode = (safeInvoice.paymentMode || "CASH").toUpperCase();
      const saleLabel =
        paymentMode === "CREDIT"
          ? "Credit Sale (Due)"
          : paymentMode === "UPI"
          ? "UPI Sale"
          : paymentMode === "UPI/CASH"
          ? "Split Sale (Cash + UPI)"
          : `${paymentMode === "CASH" ? "Cash" : paymentMode} Sale`;

      const custName = (safeInvoice.partyName || "").trim();
      const custPhone = (safeInvoice.partyPhone || "").trim();

      const printRow = (label, value, isBold = false, color = "#1E293B", fontSize = bodyFontSize + 0.2) => {
        const y = doc.y;
        doc.fontSize(fontSize).font(isBold ? fontBold : fontRegular).fillColor(color);
        doc.text(label, leftX, y, { width: 125 });
        doc.text(value, leftX + 125, y, { width: contentWidth - 125, align: "right" });
        doc.y = y + (fontSize >= 10 ? 15 : 12.5);
      };

      const renderSections = {
        header: () => {
          const boxTop = Math.max(8, doc.y - 4);
          if (isBanner || isTinted) {
            let headerBlockH = 42 + (logoBuf ? 58 : 0);
            if (storeAddress) headerBlockH += Math.ceil(storeAddress.length / 28) * 10;
            if (storePhone) headerBlockH += 11;
            if (storeEmail) headerBlockH += 11;
            if (storeGstin) headerBlockH += 11;
            if (storeFssai) headerBlockH += 11;
            if (showMapLocation) headerBlockH += 12;

            if (isBanner) {
              doc.rect(0, boxTop, pageWidth, headerBlockH).fill(theme.accentColor);
              doc.y = boxTop + 8;
            } else {
              doc.rect(8, boxTop, pageWidth - 16, headerBlockH).fill("#F1F5F9");
              doc.rect(8, boxTop, pageWidth - 16, 4).fill(theme.accentColor);
              doc.y = boxTop + 10;
            }
          }

          if (logoBuf) {
            try {
              const logoSize = isCompact ? 42 : 52;
              const logoX = leftX + (contentWidth - logoSize) / 2;
              doc.image(logoBuf, logoX, doc.y, {
                fit: [logoSize, logoSize],
                align: "center",
                valign: "center",
              });
              doc.y += logoSize + 5;
            } catch (imgErr) {
              console.warn("Logo render notice:", imgErr.message);
            }
          }

          const headerTitleColor = isBanner ? "#FFFFFF" : theme.accentColor;
          const headerSubColor = isBanner ? "#E2E8F0" : "#1E293B";

          if (theme.headerTag) {
            doc
              .fontSize(7)
              .font(fontBold)
              .fillColor(isBanner ? "#E2E8F0" : theme.accentColor)
              .text(theme.headerTag.toUpperCase(), leftX, doc.y, {
                width: contentWidth,
                align: "center",
              });
            doc.y += 2;
          }

          doc
            .fontSize(isCompact ? 11 : 12.5)
            .font(fontBold)
            .fillColor(headerTitleColor)
            .text(storeName.toUpperCase(), leftX, doc.y, {
              width: contentWidth,
              align: "center",
            });

          doc.moveDown(0.12);

          if (storeAddress) {
            doc
              .fontSize(8)
              .font(fontRegular)
              .fillColor(headerSubColor)
              .text(storeAddress, leftX, doc.y, {
                width: contentWidth,
                align: "center",
                lineGap: 1.3,
              });
          }

          if (storePhone) {
            doc.fontSize(8).font(fontRegular).fillColor(headerSubColor).text(`Phone: ${storePhone}`, leftX, doc.y + 1, {
              width: contentWidth,
              align: "center",
            });
          }

          if (storeEmail) {
            doc.fontSize(7.8).font(fontRegular).fillColor(isBanner ? "#CBD5E1" : "#334155").text(`@: ${storeEmail}`, leftX, doc.y + 1, {
              width: contentWidth,
              align: "center",
            });
          }

          if (storeGstin) {
            doc.fontSize(8).font(fontBold).fillColor(headerTitleColor).text(`GSTIN: ${storeGstin}`, leftX, doc.y + 1, {
              width: contentWidth,
              align: "center",
            });
          }

          if (storeFssai) {
            doc.fontSize(7.8).font(fontRegular).fillColor(headerSubColor).text(`FSSAI Lic. No: ${storeFssai}`, leftX, doc.y + 1, {
              width: contentWidth,
              align: "center",
            });
          }

          if (showMapLocation) {
            const cleanMapUrl = storeMapLocation.startsWith("http")
              ? storeMapLocation
              : `https://${storeMapLocation}`;
            doc
              .fontSize(7.8)
              .font(fontBold)
              .fillColor(isBanner ? "#93C5FD" : "#2563EB")
              .text("View on Google Maps", leftX, doc.y + 1, {
                width: contentWidth,
                align: "center",
                link: cleanMapUrl,
                underline: true,
              });
          }

          doc.y += sectionGap + (isBanner ? 8 : 1);
          drawDivider(doc.y);
          doc.y += sectionGap + 1;
        },
        billInfo: () => {
          doc.fontSize(8.4).font(fontBold).fillColor(theme.accentColor);
          doc.text(`Bill No: ${billNo}`, leftX, doc.y, { width: contentWidth });

          if (safeInvoice.tableName) {
            const areaTag = safeInvoice.areaName ? ` (${safeInvoice.areaName})` : "";
            const paxTag = safeInvoice.pax ? ` • ${safeInvoice.pax} Guests` : "";
            doc.font(fontBold).fillColor("#2563EB");
            doc.text(`Table: ${safeInvoice.tableName}${areaTag}${paxTag}`, leftX, doc.y + 1.5, { width: contentWidth });
          }

          doc.font(fontRegular).fillColor("#1E293B");
          doc.text(`Created On: ${formattedDate}`, leftX, doc.y + 1.5, { width: contentWidth });
          doc.text(`Bill To: ${saleLabel}`, leftX, doc.y + 1.5, { width: contentWidth });

          if (custName && custName !== "Walk-in Customer") {
            const custLine = custPhone ? `${custName} | ${custPhone}` : custName;
            doc.text(`Customer: ${custLine}`, leftX, doc.y + 1.5, { width: contentWidth });
          } else if (custPhone) {
            doc.text(`Phone: ${custPhone}`, leftX, doc.y + 1.5, { width: contentWidth });
          }

          doc.y += sectionGap;
          drawDivider(doc.y);
          doc.y += sectionGap;
        },
        items: () => {
          const colItemX = leftX;
          const colItemW = contentWidth - 108;
          const colQtyX = leftX + colItemW + 2;
          const colQtyW = 26;
          const colRateX = colQtyX + colQtyW + 2;
          const colRateW = 36;
          const colTotalX = colRateX + colRateW + 2;
          const colTotalW = 40;

          const headerY = doc.y;
          doc.fontSize(bodyFontSize).font(fontBold).fillColor(theme.accentColor);
          doc.text(theme.styleId === "gst_detailed" ? "Item (HSN)" : "Item Name", colItemX, headerY, { width: colItemW });
          doc.text("Qty", colQtyX, headerY, { width: colQtyW, align: "center" });
          doc.text("Rate", colRateX, headerY, { width: colRateW, align: "right" });
          doc.text("Total", colTotalX, headerY, { width: colTotalW, align: "right" });

          doc.y = headerY + 13;
          drawSolidLine(doc.y, theme.accentColor, 0.75);
          doc.y += 5;

          for (const it of items) {
            const rowY = doc.y;
            const pQty = safeNum(it?.parcelQuantity, 0);
            const qty = safeNum(it?.quantity, 1);
            const parcelLabel =
              pQty > 0
                ? pQty >= qty
                  ? " [PARCEL]"
                  : ` [${pQty}P/${qty - pQty}D]`
                : "";
            const spiceLabel = it?.spiceLevel && it.spiceLevel !== "Medium" ? ` [Spice: ${it.spiceLevel}]` : "";
            const hsnSuffix = theme.styleId === "gst_detailed" && it?.hsnCode ? ` (${it.hsnCode})` : "";
            const name = `${(it?.name || "Item").toString()}${hsnSuffix}${spiceLabel}${parcelLabel}`;
            const rateVal = safeNum(it?.sellingPrice ?? it?.price ?? it?.rate, 0);
            const totalVal = safeNum(it?.total, rateVal * qty);

            doc.fontSize(bodyFontSize).font(fontRegular).fillColor("#0F172A");
            const nameHeight = doc.heightOfString(name, { width: colItemW });

            doc.text(name, colItemX, rowY, { width: colItemW });
            doc.text(`${qty}`, colQtyX, rowY, { width: colQtyW, align: "center" });
            doc.text(Number.isInteger(rateVal) ? `${rateVal}` : rateVal.toFixed(2), colRateX, rowY, {
              width: colRateW,
              align: "right",
            });
            doc.font(fontBold);
            doc.text(Number.isInteger(totalVal) ? `${totalVal}` : totalVal.toFixed(2), colTotalX, rowY, {
              width: colTotalW,
              align: "right",
            });

            doc.y = rowY + Math.max(12, nameHeight + rowPad);
          }

          doc.y += 2;
          drawDivider(doc.y);
          doc.y += sectionGap;
        },
        totals: () => {
          const subtotalVal = safeNum(safeInvoice.subtotal, grandVal);
          printRow("Subtotal", `Rs. ${subtotalVal.toFixed(2)}`);

          if (safeNum(safeInvoice.serviceChargeAmount) > 0) {
            const scRate = safeInvoice.serviceChargeRate ? ` (${safeInvoice.serviceChargeRate}%)` : "";
            printRow(`Service Charge${scRate}`, `Rs. ${safeNum(safeInvoice.serviceChargeAmount).toFixed(2)}`, false, "#2563EB");
          }

          if (safeNum(safeInvoice.discountTotal) > 0) {
            printRow("Discount", `-Rs. ${safeNum(safeInvoice.discountTotal).toFixed(2)}`, false, "#059669");
          }

          if (safeNum(safeInvoice.regularDiscountAmount) > 0) {
            const discRate = safeInvoice.regularDiscountAppliedPercent || safeInvoice.regularDiscountRate;
            const discLabel = discRate ? `VIP Discount (${discRate}%)` : "VIP Discount";
            printRow(discLabel, `-Rs. ${safeNum(safeInvoice.regularDiscountAmount).toFixed(2)}`, true, "#059669");
          }

          if (safeInvoice.freebieItemGiven) {
            printRow("Complimentary", `${safeInvoice.freebieItemGiven}`, true, "#2563EB");
          }

          if (safeNum(safeInvoice.taxTotal) > 0) {
            printRow("GST / Tax", `Rs. ${safeNum(safeInvoice.taxTotal).toFixed(2)}`);
          }

          if (safeNum(safeInvoice.roundOff) !== 0) {
            const rOff = safeNum(safeInvoice.roundOff);
            printRow("Round Off", `Rs. ${rOff > 0 ? "+" : ""}${rOff.toFixed(2)}`);
          }

          doc.y += 2;
          drawSolidLine(doc.y, theme.accentColor, 0.9);
          doc.y += 5;

          printRow("GRAND TOTAL", `Rs. ${grandVal.toFixed(2)}`, true, theme.accentColor, 10.5);

          drawSolidLine(doc.y - 1, theme.accentColor, 0.9);
          doc.y += 5;

          const payStatus = (safeInvoice.paymentStatus || "PAID").toUpperCase();
          printRow("Payment Mode", `${paymentMode} (${payStatus})`, true, paymentMode === "CREDIT" ? "#DC2626" : "#0F172A", 8);

          if (paymentMode === "UPI/CASH") {
            printRow(
              "Split Breakdown",
              `Cash: Rs.${safeNum(safeInvoice.cashAmount)} | UPI: Rs.${safeNum(safeInvoice.upiAmount)}`,
              false,
              "#334155",
              7.8
            );
          }

          if (totalSaved > 0) {
            doc.y += 2;
            doc
              .fontSize(8)
              .font(fontBold)
              .fillColor("#059669")
              .text(`You Saved Rs. ${totalSaved.toFixed(0)} on this bill!`, leftX, doc.y, {
                width: contentWidth,
                align: "center",
              });
          }

          if (theme.styleId === "gst_detailed") {
            doc.y += 14;
            drawSolidLine(doc.y, "#334155", 0.5);
            doc.y += 3;
            doc
              .fontSize(7.5)
              .font(fontBold)
              .fillColor("#334155")
              .text("Authorised Signatory", leftX, doc.y, { width: contentWidth, align: "right" });
          }

          doc.y += sectionGap;
          drawDivider(doc.y);
          doc.y += sectionGap;
        },
        upiQr: () => {
          if (!upiQrBuf) return;
          doc
            .fontSize(8.2)
            .font(fontBold)
            .fillColor(theme.accentColor)
            .text("SCAN TO PAY VIA ANY UPI APP", leftX, doc.y, {
              width: contentWidth,
              align: "center",
            });

          doc.y += 3;
          const qrSize = 94;
          const qrX = leftX + (contentWidth - qrSize) / 2;
          doc.image(upiQrBuf, qrX, doc.y, { width: qrSize, height: qrSize });
          doc.y += qrSize + 4;

          doc
            .fontSize(7.5)
            .font(fontBold)
            .fillColor("#2563EB")
            .text(`Amount: Rs. ${grandVal.toFixed(2)}`, leftX, doc.y, {
              width: contentWidth,
              align: "center",
            });

          doc
            .fontSize(7)
            .font(fontRegular)
            .fillColor("#64748B")
            .text(`UPI ID: ${upiId}`, leftX, doc.y + 1, {
              width: contentWidth,
              align: "center",
            });

          doc.y += sectionGap;
          drawDivider(doc.y);
          doc.y += sectionGap;
        },
        footer: () => {
          const footerMsg = (
            storeInfo.billFooterMessage ||
            safeInvoice.billFooterMessage ||
            "Thank you! Visit again."
          ).trim();

          doc
            .fontSize(8.5)
            .font(fontBold)
            .fillColor(theme.accentColor)
            .text(footerMsg, leftX, doc.y, {
              width: contentWidth,
              align: "center",
            });

          if (showMapLocation) {
            const cleanMapUrl = storeMapLocation.startsWith("http")
              ? storeMapLocation
              : `https://${storeMapLocation}`;
            doc.y += 4;
            doc
              .fontSize(7.5)
              .font(fontBold)
              .fillColor("#2563EB")
              .text("Locate Us on Google Maps", leftX, doc.y, {
                width: contentWidth,
                align: "center",
                link: cleanMapUrl,
                underline: true,
              });
          }
        },
      };

      const hiddenSet = new Set(theme.hiddenSections || []);
      for (const secId of theme.sectionOrder) {
        if (!hiddenSet.has(secId) && typeof renderSections[secId] === "function") {
          renderSections[secId]();
        }
      }

      doc.end();
    } catch (err) {
      finishReject(err);
    }
  });
}
