import PDFDocument from "pdfkit";

export function generateSalesReportPdf(reportData, storeInfo = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        autoFirstPage: true,
        margins: { top: 30, bottom: 30, left: 30, right: 30 },
      });

      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err) => reject(err));

      const storeName = storeInfo.businessName || "My Store";
      const storePhone = storeInfo.phone || storeInfo.whatsappNumber || "";
      const { startDate, endDate, summary = {}, invoices = [] } = reportData;

      const pageWidth = 535;
      const leftX = 30;

      doc.rect(leftX, 30, pageWidth, 55).fill("#1E3A8A");
      doc.fontSize(16).font("Helvetica-Bold").fillColor("#FFFFFF")
        .text(storeName.toUpperCase(), leftX + 15, 42);
      doc.fontSize(9).font("Helvetica").fillColor("#93C5FD")
        .text(`Sales & Revenue Report  |  Contact: +91 ${storePhone}`, leftX + 15, 62);

      const dateRangeStr = `${new Date(startDate).toLocaleDateString("en-IN")} to ${new Date(endDate).toLocaleDateString("en-IN")}`;
      doc.fontSize(9).font("Helvetica-Bold").fillColor("#FFFFFF")
        .text(`Period: ${dateRangeStr}`, leftX + 320, 52, { width: 200, align: "right" });

      doc.y = 95;

      const cardW = 125;
      const cardH = 42;
      const cardGap = 11;

      const drawKpiCard = (x, title, value, color) => {
        doc.rect(x, doc.y, cardW, cardH).fillAndStroke("#F8FAFC", "#E2E8F0");
        doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#64748B")
          .text(title.toUpperCase(), x + 8, doc.y + 6, { width: cardW - 16 });
        doc.fontSize(12).font("Helvetica-Bold").fillColor(color)
          .text(value, x + 8, doc.y + 19, { width: cardW - 16 });
      };

      const startKpiY = doc.y;
      drawKpiCard(leftX, "Total Sales", `Rs. ${Number(summary.totalSales || 0).toLocaleString("en-IN")}`, "#0F172A");
      drawKpiCard(leftX + cardW + cardGap, "Total Bills", `${summary.totalBills || 0}`, "#2563EB");
      drawKpiCard(leftX + (cardW + cardGap) * 2, "Cash Collected", `Rs. ${Number(summary.totalCash || 0).toLocaleString("en-IN")}`, "#059669");
      drawKpiCard(leftX + (cardW + cardGap) * 3, "UPI Received", `Rs. ${Number(summary.totalUpi || 0).toLocaleString("en-IN")}`, "#7C3AED");

      doc.y = startKpiY + cardH + 12;

      const colNo = leftX;
      const colDate = leftX + 35;
      const colCust = leftX + 115;
      const colItems = leftX + 240;
      const colMode = leftX + 310;
      const colDisc = leftX + 380;
      const colTotal = leftX + 450;

      const tableHeadY = doc.y;
      doc.rect(leftX, tableHeadY, pageWidth, 20).fill("#1E293B");
      doc.fontSize(8).font("Helvetica-Bold").fillColor("#FFFFFF");
      doc.text("BILL #", colNo + 4, tableHeadY + 6);
      doc.text("DATE", colDate, tableHeadY + 6);
      doc.text("CUSTOMER", colCust, tableHeadY + 6);
      doc.text("ITEMS", colItems, tableHeadY + 6);
      doc.text("PAYMENT", colMode, tableHeadY + 6);
      doc.text("DISCOUNT", colDisc, tableHeadY + 6);
      doc.text("TOTAL", colTotal, tableHeadY + 6, { width: 75, align: "right" });

      doc.y = tableHeadY + 22;

      let rowBg = false;
      doc.font("Helvetica").fontSize(7.5);

      for (const inv of invoices) {
        if (doc.y > 780) {
          doc.addPage();
          doc.y = 30;
        }

        const rowY = doc.y;
        if (rowBg) {
          doc.rect(leftX, rowY - 2, pageWidth, 16).fill("#F8FAFC");
        }
        rowBg = !rowBg;

        const invDate = inv.createdAt || inv.invoiceDate
          ? new Date(inv.createdAt || inv.invoiceDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
          : "--";

        doc.fillColor("#0F172A");
        doc.font("Helvetica-Bold").text(`#${inv.invoiceNumber}`, colNo + 4, rowY);
        doc.font("Helvetica").text(invDate, colDate, rowY);
        doc.text((inv.partyName || "Cash Customer").slice(0, 20), colCust, rowY, { width: 120 });
        doc.text(`${(inv.items || []).length} items`, colItems, rowY);
        doc.text(inv.paymentMode || "CASH", colMode, rowY);
        doc.text(`Rs.${inv.discountTotal || 0}`, colDisc, rowY);
        doc.font("Helvetica-Bold").text(`Rs. ${Number(inv.grandTotal || 0).toLocaleString("en-IN")}`, colTotal, rowY, { width: 75, align: "right" });

        doc.font("Helvetica");
        doc.y = rowY + 16;
      }

      doc.moveDown(1);
      doc.fontSize(8).font("Helvetica").fillColor("#64748B")
        .text(`Report Generated On: ${new Date().toLocaleString("en-IN")}`, leftX, doc.y, { align: "center", width: pageWidth });

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

export function generateInventoryReportPdf(items = [], storeInfo = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        autoFirstPage: true,
        margins: { top: 30, bottom: 30, left: 30, right: 30 },
      });

      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err) => reject(err));

      const storeName = storeInfo.businessName || "My Store";
      const pageWidth = 535;
      const leftX = 30;

      doc.rect(leftX, 30, pageWidth, 50).fill("#065F46");
      doc.fontSize(16).font("Helvetica-Bold").fillColor("#FFFFFF")
        .text(storeName.toUpperCase(), leftX + 15, 40);
      doc.fontSize(9).font("Helvetica").fillColor("#A7F3D0")
        .text(`Inventory Stock Valuation & Status Report`, leftX + 15, 60);

      doc.fontSize(9).font("Helvetica").fillColor("#FFFFFF")
        .text(`Date: ${new Date().toLocaleDateString("en-IN")}`, leftX + 320, 50, { width: 200, align: "right" });

      doc.y = 90;

      let totalValuation = 0;
      let lowStockCount = 0;
      for (const it of items) {
        const stock = Number(it.stock || 0);
        const price = Number(it.sellingPrice || 0);
        totalValuation += stock * price;
        if (stock <= (it.lowStockThreshold || 5)) lowStockCount++;
      }

      doc.rect(leftX, doc.y, pageWidth, 34).fillAndStroke("#F0FDF4", "#BBF7D0");
      doc.fontSize(9).font("Helvetica-Bold").fillColor("#166534");
      doc.text(`Total Items: ${items.length}   |   Low Stock Items: ${lowStockCount}   |   Total Valuation: Rs. ${totalValuation.toLocaleString("en-IN")}`, leftX + 12, doc.y + 11);

      doc.y = 135;

      const colName = leftX;
      const colCat = leftX + 180;
      const colPrice = leftX + 270;
      const colStock = leftX + 360;
      const colStatus = leftX + 440;

      const tHeadY = doc.y;
      doc.rect(leftX, tHeadY, pageWidth, 20).fill("#1E293B");
      doc.fontSize(8).font("Helvetica-Bold").fillColor("#FFFFFF");
      doc.text("ITEM NAME", colName + 6, tHeadY + 6);
      doc.text("CATEGORY", colCat, tHeadY + 6);
      doc.text("SELLING PRICE", colPrice, tHeadY + 6);
      doc.text("STOCK QTY", colStock, tHeadY + 6);
      doc.text("STATUS", colStatus, tHeadY + 6);

      doc.y = tHeadY + 22;

      let rowBg = false;
      for (const it of items) {
        if (doc.y > 780) {
          doc.addPage();
          doc.y = 30;
        }

        const rowY = doc.y;
        if (rowBg) doc.rect(leftX, rowY - 2, pageWidth, 16).fill("#F8FAFC");
        rowBg = !rowBg;

        const isLow = (it.stock || 0) <= (it.lowStockThreshold || 5);
        doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#0F172A")
          .text((it.name || "Item").slice(0, 28), colName + 6, rowY);

        doc.font("Helvetica").fillColor("#475569")
          .text(it.category || "General", colCat, rowY);
        doc.text(`Rs. ${Number(it.sellingPrice || 0).toFixed(0)}`, colPrice, rowY);
        doc.text(`${it.stock || 0} ${it.unit || "PCS"}`, colStock, rowY);

        doc.font("Helvetica-Bold").fillColor(isLow ? "#DC2626" : "#16A34A")
          .text(isLow ? "LOW STOCK" : "IN STOCK", colStatus, rowY);

        doc.y = rowY + 16;
      }

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

export function generatePartyReportPdf(parties = [], storeInfo = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        autoFirstPage: true,
        bufferPages: true,
        margins: { top: 28, bottom: 24, left: 30, right: 30 },
      });

      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err) => reject(err));

      const safeText = (val, fallback = "") => {
        if (val === undefined || val === null) return fallback;
        const cleaned = String(val)
          .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        return cleaned || fallback;
      };

      const formatRs = (val) => {
        const num = Number(val || 0);
        const hasFraction = Math.abs(num % 1) > 0.001;
        return `Rs. ${num.toLocaleString("en-IN", {
          minimumFractionDigits: hasFraction ? 2 : 0,
          maximumFractionDigits: 2,
        })}`;
      };

      const storeName = safeText(storeInfo.businessName, "My Store");
      const storePhone = safeText(storeInfo.phone || storeInfo.whatsappNumber, "");
      const storeGstin = safeText(storeInfo.gstin, "");
      const vipThreshold = Number(storeInfo.vipVisitThreshold) || 3;
      const pageWidth = 535;
      const leftX = 30;

      doc.rect(leftX, 28, pageWidth, 56).fill("#1E3A8A");
      doc.fontSize(15).font("Helvetica-Bold").fillColor("#FFFFFF")
        .text(storeName.toUpperCase(), leftX + 14, 38, {
          width: pageWidth - 165,
          lineBreak: false,
          ellipsis: true,
        });

      const subParts = [
        "Customers & Party Ledger Report",
        storePhone ? `Ph: ${storePhone}` : null,
        storeGstin ? `GSTIN: ${storeGstin}` : null,
      ].filter(Boolean);
      doc.fontSize(8.5).font("Helvetica").fillColor("#BFDBFE")
        .text(subParts.join("  |  "), leftX + 14, 59, {
          width: pageWidth - 165,
          lineBreak: false,
          ellipsis: true,
        });

      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#FFFFFF")
        .text(`Date: ${new Date().toLocaleDateString("en-IN")}`, leftX + pageWidth - 145, 41, {
          width: 132,
          align: "right",
          lineBreak: false,
        });
      doc.fontSize(8).font("Helvetica").fillColor("#DBEAFE")
        .text(`Records: ${parties.length}`, leftX + pageWidth - 145, 57, {
          width: 132,
          align: "right",
          lineBreak: false,
        });

      doc.y = 94;

      let totalReceivable = 0;
      let totalSpentAll = 0;
      let totalVisitsAll = 0;
      for (const p of parties) {
        totalReceivable += Number(p.balance ?? 0) || 0;
        totalSpentAll += Number(p.totalSpent ?? 0) || 0;
        totalVisitsAll += Math.max(0, Number(p.visitCount ?? 0) || 0);
      }

      const cardGap = 9;
      const cardW = (pageWidth - cardGap * 3) / 4;
      const cardH = 42;
      const kpiY = doc.y;

      const drawKpiCard = (idx, title, value, color) => {
        const x = leftX + idx * (cardW + cardGap);
        doc.rect(x, kpiY, cardW, cardH).fillAndStroke("#F8FAFC", "#CBD5E1");
        doc.fontSize(7).font("Helvetica-Bold").fillColor("#64748B")
          .text(title, x + 8, kpiY + 7, { width: cardW - 16, lineBreak: false, ellipsis: true });
        doc.fontSize(11).font("Helvetica-Bold").fillColor(color)
          .text(value, x + 8, kpiY + 20, { width: cardW - 16, lineBreak: false, ellipsis: true });
      };

      drawKpiCard(0, "TOTAL CUSTOMERS", `${parties.length}`, "#0F172A");
      drawKpiCard(1, "TOTAL VISITS", `${totalVisitsAll.toLocaleString("en-IN")}`, "#2563EB");
      drawKpiCard(2, "TOTAL SPENT", formatRs(totalSpentAll), "#059669");
      drawKpiCard(3, "UDHAR RECEIVABLE", formatRs(totalReceivable), totalReceivable > 0 ? "#DC2626" : "#059669");

      doc.y = kpiY + cardH + 12;

      const cols = {
        sno: { x: leftX, w: 28, align: "center" },
        name: { x: leftX + 28, w: 157, align: "left" },
        phone: { x: leftX + 185, w: 94, align: "left" },
        visits: { x: leftX + 279, w: 68, align: "center" },
        spent: { x: leftX + 347, w: 94, align: "right" },
        balance: { x: leftX + 441, w: 94, align: "right" },
      };

      const drawTableHeader = (yPos) => {
        doc.rect(leftX, yPos, pageWidth, 22).fill("#0F172A");
        doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#FFFFFF");
        doc.text("#", cols.sno.x + 2, yPos + 7, { width: cols.sno.w - 4, align: "center", lineBreak: false });
        doc.text("CUSTOMER / PARTY", cols.name.x + 6, yPos + 7, { width: cols.name.w - 10, align: "left", lineBreak: false });
        doc.text("PHONE", cols.phone.x + 4, yPos + 7, { width: cols.phone.w - 8, align: "left", lineBreak: false });
        doc.text("VISITS", cols.visits.x + 2, yPos + 7, { width: cols.visits.w - 4, align: "center", lineBreak: false });
        doc.text("TOTAL SPENT", cols.spent.x + 4, yPos + 7, { width: cols.spent.w - 8, align: "right", lineBreak: false });
        doc.text("UDHAR BAL", cols.balance.x + 4, yPos + 7, { width: cols.balance.w - 10, align: "right", lineBreak: false });
        return yPos + 22;
      };

      doc.y = drawTableHeader(doc.y);

      const rowHeight = 20;

      if (parties.length === 0) {
        const emptyY = doc.y;
        doc.rect(leftX, emptyY, pageWidth, 34).fillAndStroke("#FFFFFF", "#E2E8F0");
        doc.fontSize(9).font("Helvetica").fillColor("#64748B")
          .text("No customer or party records found.", leftX, emptyY + 12, {
            width: pageWidth,
            align: "center",
            lineBreak: false,
          });
        doc.y = emptyY + 34;
      } else {
        parties.forEach((p, idx) => {
          if (doc.y + rowHeight > 775) {
            doc.addPage();
            doc.y = 28;
            doc.y = drawTableHeader(doc.y);
          }

          const rowY = doc.y;
          const bgColor = idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
          doc.rect(leftX, rowY, pageWidth, rowHeight).fill(bgColor);
          doc.moveTo(leftX, rowY + rowHeight).lineTo(leftX + pageWidth, rowY + rowHeight)
            .strokeColor("#E2E8F0").lineWidth(0.5).stroke();

          const visits = Math.max(0, Number(p.visitCount ?? 0) || 0);
          const spent = Number(p.totalSpent ?? 0) || 0;
          const bal = Number(p.balance ?? 0) || 0;
          const isVip = Boolean(p.isRegular || visits >= vipThreshold);
          const tag = p.type === "supplier" ? " [Supplier]" : isVip ? " [VIP]" : "";
          const rawName = safeText(p.name, "Customer");
          const displayName = `${rawName}${tag}`;

          const rawPhone = safeText(p.phone || p.whatsappNumber, "");
          const displayPhone = rawPhone && rawPhone !== "0000000000" ? rawPhone : "--";
          const visitStr = `${visits} ${visits === 1 ? "visit" : "visits"}`;

          doc.fontSize(7.5).font("Helvetica").fillColor("#64748B")
            .text(String(idx + 1), cols.sno.x + 2, rowY + 6, { width: cols.sno.w - 4, align: "center", lineBreak: false });

          doc.fontSize(8).font("Helvetica-Bold").fillColor("#0F172A")
            .text(displayName, cols.name.x + 6, rowY + 6, {
              width: cols.name.w - 10,
              align: "left",
              lineBreak: false,
              ellipsis: true,
            });

          doc.fontSize(8).font("Helvetica").fillColor("#475569")
            .text(displayPhone, cols.phone.x + 4, rowY + 6, {
              width: cols.phone.w - 8,
              align: "left",
              lineBreak: false,
              ellipsis: true,
            });

          doc.fontSize(8).font("Helvetica-Bold").fillColor(visits > 0 ? "#1D4ED8" : "#64748B")
            .text(visitStr, cols.visits.x + 2, rowY + 6, {
              width: cols.visits.w - 4,
              align: "center",
              lineBreak: false,
            });

          doc.fontSize(8).font("Helvetica-Bold").fillColor("#0F172A")
            .text(formatRs(spent), cols.spent.x + 4, rowY + 6, {
              width: cols.spent.w - 8,
              align: "right",
              lineBreak: false,
            });

          doc.fontSize(8).font("Helvetica-Bold").fillColor(bal > 0 ? "#DC2626" : "#16A34A")
            .text(formatRs(bal), cols.balance.x + 4, rowY + 6, {
              width: cols.balance.w - 10,
              align: "right",
              lineBreak: false,
            });

          doc.y = rowY + rowHeight;
        });

        if (doc.y + 24 > 780) {
          doc.addPage();
          doc.y = 28;
        }
        const totY = doc.y;
        doc.rect(leftX, totY, pageWidth, 24).fillAndStroke("#EFF6FF", "#BFDBFE");
        doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#1E3A8A")
          .text(`TOTAL (${parties.length} ${parties.length === 1 ? "party" : "parties"})`, cols.name.x + 6, totY + 7, {
            width: cols.name.w + cols.phone.w - 10,
            align: "left",
            lineBreak: false,
          });
        doc.text(`${totalVisitsAll.toLocaleString("en-IN")} ${totalVisitsAll === 1 ? "visit" : "visits"}`, cols.visits.x + 2, totY + 7, {
          width: cols.visits.w - 4,
          align: "center",
          lineBreak: false,
        });
        doc.fillColor("#059669").text(formatRs(totalSpentAll), cols.spent.x + 4, totY + 7, {
          width: cols.spent.w - 8,
          align: "right",
          lineBreak: false,
        });
        doc.fillColor(totalReceivable > 0 ? "#DC2626" : "#059669").text(formatRs(totalReceivable), cols.balance.x + 4, totY + 7, {
          width: cols.balance.w - 10,
          align: "right",
          lineBreak: false,
        });
        doc.y = totY + 24;
      }

      const range = doc.bufferedPageRange();
      const generatedAt = new Date().toLocaleString("en-IN");
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        doc.fontSize(7.5).font("Helvetica").fillColor("#64748B")
          .text(
            `${storeName}  |  Generated On: ${generatedAt}  |  Page ${i + 1} of ${range.count}`,
            leftX,
            804,
            { width: pageWidth, align: "center", lineBreak: false }
          );
      }

      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}
