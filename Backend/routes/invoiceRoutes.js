import express from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import Invoice from "../models/Invoice.js";
import Item from "../models/Item.js";
import Party from "../models/Party.js";
import User from "../models/User.js";
import Table from "../models/Table.js";
import Area from "../models/Area.js";
import { protect } from "../middleware/authMiddleware.js";
import { sendWhatsAppMessage, sendWhatsAppDocument, normalizeWhatsAppNumber, getWhatsAppStatus } from "../services/whatsappService.js";
import { generateInvoicePdfBuffer, resolveInvoiceTheme } from "../services/pdfService.js";
import { enqueueJob } from "../services/jobQueueService.js";
import { invalidateUserCache } from "../services/cacheService.js";
const router = express.Router();

function getPublicBackendBase() {
  const configured = (process.env.BACKEND_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (configured && !configured.includes("onrender.com")) {
    return configured;
  }
  return "https://billingapi.duckdns.org";
}

const VALID_ORDER_SOURCES = new Set(["COUNTER", "TAKEAWAY", "SWIGGY", "ZOMATO"]);

function resolveOrderSource(orderSource, paymentMode) {
  const src = (orderSource || "").toString().trim().toUpperCase();
  if (VALID_ORDER_SOURCES.has(src)) return src;
  const mode = (paymentMode || "").toString().trim().toUpperCase();
  if (mode === "SWIGGY") return "SWIGGY";
  if (mode === "ZOMATO") return "ZOMATO";
  return "COUNTER";
}

function resolveSaleMode(saleMode) {
  return String(saleMode || "").trim().toUpperCase() === "EXHIBITION" ? "EXHIBITION" : "SHOP";
}

function safeSecretEqual(a = "", b = "") {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (!bufA.length || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveParcelMode(processedItems = []) {
  let totalQty = 0;
  let totalParcel = 0;
  for (const it of processedItems) {
    const q = Number(it.quantity || 0);
    const p = Number(it.parcelQuantity || 0);
    totalQty += q;
    totalParcel += p;
  }
  if (totalParcel <= 0) return "DINE_IN";
  if (totalParcel >= totalQty) return "PARCEL";
  return "MIXED";
}

async function getNextDailyInvoiceNumber(userId) {
  const today = new Date();
  const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
  const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);
  const todayInvoices = await Invoice.find({
    userId,
    createdAt: { $gte: startOfDay, $lte: endOfDay },
  })
    .select("invoiceNumber")
    .lean();
  let maxNumber = 0;
  for (const inv of todayInvoices) {
    const num = parseInt(inv.invoiceNumber, 10);
    if (!isNaN(num) && num > maxNumber) maxNumber = num;
  }
  return (maxNumber + 1).toString();
}

function escapeHtml(str = "") {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeFormatPublicIstDate(rawDate) {
  const parsed = rawDate ? new Date(rawDate) : new Date();
  const safe = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(safe)
      .replace(",", "");
  } catch {
    return safe.toISOString().slice(0, 16).replace("T", " ");
  }
}

router.get("/public/:id/pdf", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).send("Invoice not found or invalid link.");
    }
    const invoice = await Invoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).send("Invoice not found or expired.");
    }
    const storeUser = invoice.userId ? await User.findById(invoice.userId).select("-password").lean() : null;
    const pdfBuffer = await generateInvoicePdfBuffer(invoice, storeUser || {});
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="Bill_${invoice.invoiceNumber || "receipt"}.pdf"`
    );
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    return res.send(pdfBuffer);
  } catch (error) {
    console.error("Public PDF generation error:", error.message);
    return res.status(500).send("Failed to render invoice PDF.");
  }
});

router.get("/public/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).send("Invoice not found.");
    }
    const invoice = await Invoice.findById(req.params.id).lean();
    if (!invoice) {
      return res.status(404).send("Invoice not found.");
    }
    const storeUser = invoice.userId
      ? await User.findById(invoice.userId)
          .select("businessName phone whatsappNumber address gstin fssaiNumber googleMapLocation showGoogleMapOnBill invoiceStyle invoiceThemeConfig billFooterMessage")
          .lean()
      : null;

    const theme = resolveInvoiceTheme(storeUser || {});
    const storeName = storeUser?.businessName || invoice.businessName || "My Store";
    const phone = storeUser?.phone || storeUser?.whatsappNumber || "";
    const petpoojaDate = safeFormatPublicIstDate(invoice.createdAt || invoice.invoiceDate);

    const fontStack =
      theme.fontStyle === "mono"
        ? "'Courier New', Courier, monospace"
        : theme.fontStyle === "serif"
        ? "Georgia, 'Times New Roman', serif"
        : "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

    const dividerBorder =
      theme.dividerStyle === "solid"
        ? `1px solid ${theme.accentColor}`
        : theme.dividerStyle === "double"
        ? `3px double ${theme.accentColor}`
        : theme.dividerStyle === "dotted"
        ? "1.5px dotted #94A3B8"
        : "1.5px dashed #CBD5E1";

    const items = Array.isArray(invoice.items) ? invoice.items : [];
    const itemsHtml = items
      .map(
        (it, idx) => `
      <tr style="border-bottom: 1px solid #F1F5F9; ${idx % 2 === 1 ? "background:#F8FAFC;" : ""}">
        <td style="padding: 10px; font-size: 13px; font-weight: 600; color: #0F172A;">${escapeHtml(it?.name || "Item")}${theme.styleId === "gst_detailed" && it?.hsnCode ? ` <span style="color:#64748B;font-size:11px;">(${escapeHtml(it.hsnCode)})</span>` : ""}</td>
        <td style="padding: 10px 6px; font-size: 13px; text-align: center; color: #475569;">${Number(it?.quantity || 0)}</td>
        <td style="padding: 10px 6px; font-size: 13px; text-align: right; color: #475569;">Rs. ${Number(it?.sellingPrice || it?.price || 0).toFixed(0)}</td>
        <td style="padding: 10px; font-size: 13px; text-align: right; font-weight: 700; color: #0F172A;">Rs. ${Number(it?.total || 0).toFixed(0)}</td>
      </tr>
    `
      )
      .join("");

    const isPaid = String(invoice.paymentStatus || "PAID").toUpperCase() === "PAID";
    const totalSavings = Number(invoice.discountTotal || 0) + Number(invoice.regularDiscountAmount || 0);
    const rawMapLoc = String(storeUser?.googleMapLocation || invoice.googleMapLocation || "").trim();
    const shouldShowMap =
      storeUser?.showGoogleMapOnBill !== false &&
      invoice.showGoogleMapOnBill !== false &&
      Boolean(rawMapLoc);
    const safeMapUrl = rawMapLoc
      ? rawMapLoc.startsWith("http://") || rawMapLoc.startsWith("https://")
        ? rawMapLoc
        : `https://${rawMapLoc}`
      : "";

    const isBanner = theme.headerStyle === "banner";
    const isTinted = theme.headerStyle === "tinted";
    const isBordered = theme.headerStyle === "bordered";
    const headerBg = isBanner ? theme.accentColor : isTinted ? "#F1F5F9" : "#FFFFFF";
    const headerText = isBanner ? "#FFFFFF" : "#0F172A";
    const headerSubText = isBanner ? "#E2E8F0" : "#64748B";
    const footerMsg = storeUser?.billFooterMessage || invoice.billFooterMessage || "Thank you for dining with us! Have a wonderful day.";

    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Invoice #${escapeHtml(invoice.invoiceNumber || "1")} - ${escapeHtml(storeName)}</title>
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            font-family: ${fontStack};
            background: #0B0F19;
            min-height: 100vh;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 16px;
          }
          .card {
            background: #FFFFFF;
            max-width: 440px;
            width: 100%;
            border-radius: 24px;
            box-shadow: 0 20px 50px rgba(0,0,0,0.3);
            overflow: hidden;
            position: relative;
            ${isBordered ? `border: 2.5px solid ${theme.accentColor};` : ""}
          }
          .accent-top { height: 6px; background: ${theme.accentColor}; }
          .header { padding: 22px 20px 16px; text-align: center; background: ${headerBg}; border-bottom: ${dividerBorder}; }
          .store-name { font-size: 19px; font-weight: 800; color: ${headerText}; text-transform: uppercase; letter-spacing: 0.5px; }
          .badges { display: flex; justify-content: center; gap: 8px; margin-top: 8px; }
          .pill { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 20px; }
          .pill-tax { background: ${isBanner ? "rgba(255,255,255,0.18)" : "#F1F5F9"}; color: ${isBanner ? "#FFFFFF" : theme.accentColor}; }
          .pill-status { background: ${isPaid ? "#DCFCE7" : "#FEE2E2"}; color: ${isPaid ? "#15803D" : "#B91C1C"}; }
          .token-box { margin: 14px 20px; background: #F8FAFC; border: ${dividerBorder}; border-radius: 14px; padding: 10px; text-align: center; }
          .token-lbl { font-size: 10px; font-weight: 700; color: #64748B; letter-spacing: 1px; text-transform: uppercase; }
          .token-num { font-size: 26px; font-weight: 800; color: ${theme.accentColor}; }
          .meta-box { margin: 0 20px 12px; background: #F8FAFC; border-radius: 14px; padding: 12px 14px; font-size: 12.5px; color: #334155; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
          .meta-item b { color: #0F172A; }
          .table-box { padding: 0 16px; }
          .table { width: 100%; border-collapse: collapse; }
          .table th { padding: 8px 10px; background: ${theme.accentColor}; color: white; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
          .table th:first-child { border-top-left-radius: 8px; }
          .table th:last-child { border-top-right-radius: 8px; }
          .total-box { margin: 16px 20px 10px; background: ${theme.accentColor}; color: white; padding: 16px 18px; border-radius: 16px; display: flex; justify-content: space-between; align-items: center; }
          .savings-card { margin: 0 20px 12px; background: #DCFCE7; border: 1px solid #86EFAC; color: #15803D; padding: 10px; border-radius: 12px; text-align: center; font-size: 12.5px; font-weight: 700; }
          .btn-download { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 12px 20px; background: #059669; color: white; text-decoration: none; font-weight: 700; font-size: 14.5px; padding: 14px; border-radius: 14px; box-shadow: 0 4px 14px rgba(5,150,105,0.3); }
          .footer { text-align: center; font-size: 11.5px; color: #64748B; padding: 10px 20px 22px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="accent-top"></div>
          <div class="header">
            <div class="store-name">${escapeHtml(storeName)}</div>
            <div class="badges">
              <span class="pill pill-tax">${escapeHtml(theme.headerTag || "TAX INVOICE")}</span>
              <span class="pill pill-status">${isPaid ? "PAID" : "DUE"}</span>
            </div>
            ${storeUser?.address ? `<div style="font-size: 11.5px; color: ${headerSubText}; margin-top: 6px;">${escapeHtml(storeUser.address)}</div>` : ""}
            ${phone ? `<div style="font-size: 11.5px; color: ${headerSubText};">Phone: ${escapeHtml(phone)}</div>` : ""}
            ${storeUser?.gstin ? `<div style="font-size: 11px; font-weight: 700; color: ${headerText}; margin-top: 2px;">GSTIN: ${escapeHtml(storeUser.gstin)}</div>` : ""}
            ${shouldShowMap && safeMapUrl ? `
              <div style="margin-top: 8px;">
                <a href="${escapeHtml(safeMapUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: #2563EB; background: #EFF6FF; border: 1px solid #BFDBFE; padding: 4px 12px; border-radius: 20px; text-decoration: none;">
                  Open Store on Google Maps
                </a>
              </div>
            ` : ""}
          </div>
          <div class="token-box">
            <div class="token-lbl">Order / Token Number</div>
            <div class="token-num">#${escapeHtml(invoice.invoiceNumber || "1")}</div>
          </div>
          <div class="meta-box">
            <div class="meta-item">Bill No: <b>#${escapeHtml(invoice.invoiceNumber || "1")}</b></div>
            <div class="meta-item">Date: <b>${escapeHtml(petpoojaDate)}</b></div>
            <div class="meta-item">Customer: <b>${escapeHtml(invoice.partyName || "Customer")}</b></div>
            <div class="meta-item">Payment: <b style="color: #059669;">${escapeHtml(invoice.paymentMode || "CASH")}</b></div>
          </div>
          <div class="table-box">
            <table class="table">
              <thead>
                <tr>
                  <th style="text-align: left;">${theme.styleId === "gst_detailed" ? "Item (HSN)" : "Item"}</th>
                  <th style="text-align: center;">Qty</th>
                  <th style="text-align: right;">Rate</th>
                  <th style="text-align: right;">Total</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
          </div>
          <div class="total-box">
            <span style="font-size: 13.5px; font-weight: 600; letter-spacing: 0.5px;">GRAND TOTAL</span>
            <span style="font-size: 22px; font-weight: 800;">Rs. ${Number(invoice.grandTotal || 0).toFixed(2)}</span>
          </div>
          ${totalSavings > 0 ? `<div class="savings-card">TOTAL SAVINGS: Rs. ${totalSavings.toFixed(0)} ON THIS BILL</div>` : ""}
          <a class="btn-download" href="/api/invoices/public/${encodeURIComponent(String(invoice._id))}/pdf" download="Bill_${escapeHtml(invoice.invoiceNumber || "receipt")}.pdf">
            Download Official PDF Receipt
          </a>
          ${shouldShowMap && safeMapUrl ? `
            <a href="${escapeHtml(safeMapUrl)}" target="_blank" rel="noopener noreferrer" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0 20px 10px; background: #EFF6FF; border: 1.5px solid #2563EB; color: #2563EB; text-decoration: none; font-weight: 700; font-size: 13.5px; padding: 12px; border-radius: 14px;">
              Get Directions on Google Maps
            </a>
          ` : ""}
          <div class="footer">
            ${escapeHtml(footerMsg)}
          </div>
        </div>
      </body>
      </html>
    `;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.send(html);
  } catch (err) {
    console.error("Public invoice render error:", err.message);
    return res.status(500).send("Error loading bill.");
  }
});

router.post("/webhook/aggregator/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid store userId" });
    }
    const storeUser = await User.findById(userId).select("-password").lean();
    if (!storeUser) {
      return res.status(404).json({ success: false, message: "Store not found" });
    }
    const cfg = storeUser.aggregatorConfig || {};
    if (!cfg.enabled || !cfg.webhookSecret) {
      return res.status(403).json({
        success: false,
        message: "Live aggregator webhook is not enabled for this store",
      });
    }

    const incomingSecret =
      req.headers["x-webhook-secret"] ||
      req.headers["x-api-key"] ||
      req.query?.secret ||
      "";
    if (!safeSecretEqual(incomingSecret, cfg.webhookSecret)) {
      return res.status(401).json({ success: false, message: "Invalid webhook secret" });
    }

    const body = req.body || {};
    const orderObj = body.order || body;
    const details = orderObj.details || {};
    const rawChannel =
      body.source ||
      body.orderSource ||
      details.channel ||
      details.platform ||
      "";
    const channelUpper = rawChannel.toString().toUpperCase();
    const orderSource = channelUpper.includes("ZOMATO")
      ? "ZOMATO"
      : channelUpper.includes("SWIGGY")
      ? "SWIGGY"
      : resolveOrderSource(rawChannel, "SWIGGY");

    const externalOrderId = String(
      body.orderId ||
        body.externalOrderId ||
        details.ext_platforms?.[0]?.id ||
        details.id ||
        orderObj.id ||
        ""
    ).trim();

    if (externalOrderId) {
      const existingDup = await Invoice.findOne({
        userId: storeUser._id,
        orderSource,
        externalOrderId,
      }).lean();
      if (existingDup) {
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: `Order ${externalOrderId} already imported`,
          invoice: existingDup,
        });
      }
    }

    const rawItems = Array.isArray(orderObj.items)
      ? orderObj.items
      : Array.isArray(body.items)
      ? body.items
      : [];
    if (!rawItems.length) {
      return res.status(400).json({ success: false, message: "No order items found in payload" });
    }

    const storeCatalog = await Item.find({ userId: storeUser._id }).lean();
    const itemByName = new Map(
      storeCatalog.map((it) => [String(it.name || "").trim().toLowerCase(), it])
    );

    let calculatedSubtotal = 0;
    let calculatedTaxTotal = 0;
    const processedItems = [];
    const stockUpdates = [];

    for (const rawIt of rawItems) {
      const itemName = String(rawIt.title || rawIt.name || rawIt.itemName || "Online Item").trim();
      const qty = Math.max(0.01, Number(rawIt.quantity ?? rawIt.qty ?? 1) || 1);
      const unitPrice = Number(rawIt.price ?? rawIt.sellingPrice ?? rawIt.rate ?? 0);
      const taxRate = Number(rawIt.taxRate ?? 0);
      const lineTotal = unitPrice * qty;
      const lineTax = (lineTotal * taxRate) / 100;
      calculatedSubtotal += lineTotal;
      calculatedTaxTotal += lineTax;

      const matched =
        (rawIt.itemId &&
          mongoose.Types.ObjectId.isValid(rawIt.itemId) && { _id: rawIt.itemId }) ||
        itemByName.get(itemName.toLowerCase());

      processedItems.push({
        itemId: matched?._id,
        name: itemName,
        sellingPrice: unitPrice,
        quantity: qty,
        unit: rawIt.unit || "PCS",
        taxRate,
        total: lineTotal + lineTax,
      });

      if (matched?._id) {
        stockUpdates.push({
          updateOne: {
            filter: { _id: matched._id, userId: storeUser._id },
            update: { $inc: { stock: -qty } },
          },
        });
      }
    }

    const discountTotal = Number(details.discount ?? body.discountTotal ?? 0) || 0;
    const explicitGrandTotal = Number(details.order_total ?? body.grandTotal);
    const totalBeforeRound =
      !isNaN(explicitGrandTotal) && explicitGrandTotal > 0
        ? explicitGrandTotal
        : calculatedSubtotal + calculatedTaxTotal - discountTotal;
    const grandTotal = Math.round(totalBeforeRound);
    const roundOff = Math.round((grandTotal - totalBeforeRound) * 100) / 100;

    const cust = body.customer || orderObj.customer || {};
    const customerName = String(cust.name || body.customerName || `${orderSource} Customer`).trim();
    const customerPhone = normalizeWhatsAppNumber(cust.phone || body.customerPhone || "");
    const invoiceNumber = await getNextDailyInvoiceNumber(storeUser._id);
    const paymentMode = orderSource === "ZOMATO" ? "ZOMATO" : "SWIGGY";

    const invoice = await Invoice.create({
      userId: storeUser._id,
      invoiceNumber,
      invoiceDate: new Date(),
      partyName: customerName,
      partyPhone: customerPhone,
      items: processedItems,
      subtotal: calculatedSubtotal,
      taxTotal: calculatedTaxTotal,
      discountTotal,
      roundOff,
      grandTotal,
      paymentMode,
      orderSource,
      externalOrderId,
      paymentStatus: "PAID",
      paidAmount: grandTotal,
      dueAmount: 0,
      notes: String(details.instructions || body.notes || `Imported from ${orderSource}`).trim(),
    });

    if (stockUpdates.length > 0) {
      await Item.bulkWrite(stockUpdates, { ordered: false }).catch(() => {});
    }
    invalidateUserCache(storeUser._id);

    return res.status(201).json({
      success: true,
      message: `${orderSource} order #${externalOrderId || invoiceNumber} imported`,
      invoice,
    });
  } catch (err) {
    console.error("[Webhook] Aggregator import error:", err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

function buildInvoiceWhatsAppPayload(
  invoice,
  business,
  { destinationPhone = "", resolvedMapLocation = "", isUpdated = false } = {}
) {
  const shouldShowMap =
    invoice.showGoogleMapOnBill !== false &&
    business.showGoogleMapOnBill !== false;
  const backendBase = getPublicBackendBase();
  const versionSuffix = isUpdated ? `?v=${Date.now()}` : "";
  const publicPdfUrl = `${backendBase}/api/invoices/public/${invoice._id}/pdf${versionSuffix}`;
  const itemsSummary = (invoice.items || [])
    .map((it) => {
      const spiceSuffix = it.spiceLevel && it.spiceLevel !== "Medium" ? ` [${it.spiceLevel}]` : "";
      return `• ${it.name}${spiceSuffix} x ${it.quantity} = Rs.${it.total}`;
    })
    .join("\n");

  const petpoojaDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(isUpdated ? Date.now() : invoice.invoiceDate || invoice.createdAt || Date.now()))
    .replace(",", "");

  const storeTitle = business.businessName || "My Store";
  const amountVal = Number(invoice.grandTotal || 0).toFixed(0);
  const storePhoneClean = (business.phone || business.whatsappNumber || "").replace(/[^0-9]/g, "");
  const feedbackStorePhone = storePhoneClean.length === 10 ? `91${storePhoneClean}` : storePhoneClean;
  const invoiceNumStr = String(invoice.invoiceNumber || "");
  const lovedUrl = `https://wa.me/${feedbackStorePhone}?text=${encodeURIComponent(`Loved it! Fantastic experience with Order #${invoiceNumStr}`)}`;
  const okayUrl = `https://wa.me/${feedbackStorePhone}?text=${encodeURIComponent(`Okay. Order #${invoiceNumStr} was fine`)}`;
  const needsImpUrl = `https://wa.me/${feedbackStorePhone}?text=${encodeURIComponent(`Needs Improvement. Feedback for Order #${invoiceNumStr}`)}`;

  const serviceChargeLine =
    invoice.serviceChargeAmount > 0
      ? `*Service Charge${invoice.serviceChargeRate ? ` (${invoice.serviceChargeRate}%)` : ""}:* Rs.${Number(
          invoice.serviceChargeAmount
        ).toFixed(0)}\n`
      : "";
  const discountLine =
    invoice.discountTotal > 0 || invoice.regularDiscountAmount > 0
      ? `Discount: -Rs.${((invoice.discountTotal || 0) + (invoice.regularDiscountAmount || 0)).toFixed(0)}\n`
      : "";
  const freebieLine = invoice.freebieItemGiven
    ? `Complimentary Gift: ${invoice.freebieItemGiven}\n`
    : "";
  const mapLocation = resolvedMapLocation || business.googleMapLocation || invoice.googleMapLocation || "";
  const mapLocationLine =
    shouldShowMap && mapLocation ? `*Find Us on Google Maps:*\n${mapLocation}\n\n` : "";

  const greetingLine = isUpdated
    ? `Here is your *updated bill* for your order at *${storeTitle}*!`
    : `Thank you for your order at *${storeTitle}*!`;
  const billLabel = isUpdated ? `*Updated Bill No:* #${invoiceNumStr}` : `*Bill No:* #${invoiceNumStr}`;

  const whatsappText =
    `Dear Customer,\n\n` +
    `${greetingLine}\n\n` +
    `${billLabel}\n` +
    `*Date & Time:* ${petpoojaDate}\n` +
    `*Customer:* ${invoice.partyName || "Customer"}\n` +
    `*Payment:* ${invoice.paymentMode || "CASH"}\n\n` +
    `*ORDER DETAILS:*\n` +
    `${itemsSummary}\n\n` +
    `*Subtotal:* Rs.${Number(invoice.subtotal || invoice.grandTotal).toFixed(0)}\n` +
    serviceChargeLine +
    discountLine +
    freebieLine +
    `*Grand Total:* *Rs.${amountVal}*\n\n` +
    `*View Full Bill Online:*\n${publicPdfUrl}\n\n` +
    mapLocationLine +
    `How was your experience with *${storeTitle}* today?\n` +
    `_Tap to reply automatically in 1 click:_\n` +
    `*Loved it!* -> ${lovedUrl}\n` +
    `*Okay* -> ${okayUrl}\n` +
    `*Needs Improvement* -> ${needsImpUrl}\n\n` +
    `_Thank you! Visit again._`;

  const whatsappUrl = destinationPhone
    ? `https://wa.me/${destinationPhone}?text=${encodeURIComponent(whatsappText)}`
    : "";

  return { publicPdfUrl, whatsappText, whatsappUrl };
}

router.use(protect);
const sendAutomaticWhatsAppBill = async (
  phone,
  message,
  pdfBuffer = null,
  invoiceNumber = "1",
  storeName = "THE A POP JAKO BITES",
  userId = null
) => {
  if (pdfBuffer) {
    try {
      const docResult = await sendWhatsAppDocument(
        phone,
        pdfBuffer,
        `Invoice_${invoiceNumber}.pdf`,
        message,
        userId
      );
      if (docResult && docResult.success) {
        console.log(`[WhatsApp] Invoice #${invoiceNumber} PDF delivered successfully to +${phone}`);
        return true;
      }
    } catch (docErr) {
      console.warn("[WhatsApp] Document send warning:", docErr.message);
    }
  }
  try {
    const directResult = await sendWhatsAppMessage(phone, message, userId);
    if (directResult && directResult.success) {
      console.log(`[WhatsApp] Invoice #${invoiceNumber} text copy delivered to +${phone}`);
      return true;
    }
  } catch (textErr) {
    console.warn("[WhatsApp] Direct message warning:", textErr.message);
  }
  if (!process.env.WHATSAPP_API_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) {
    return false;
  }
  try {
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    const recipient = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const response = await fetch(
      `https://graph.facebook.com/v19.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "text",
          text: { preview_url: true, body: message },
        }),
      }
    );
    const data = await response.json();
    return Boolean(data.messages && data.messages.length > 0);
  } catch {
    return false;
  }
};
router.get("/", async (req, res) => {
  try {
    const { startDate, endDate, paymentMode, orderSource, saleMode, partyId, limit = 50 } = req.query;
    const filter = { userId: req.user._id };
    if (paymentMode) {
      filter.paymentMode = paymentMode.toUpperCase();
    }
    if (orderSource) {
      filter.orderSource = orderSource.toUpperCase();
    }
    if (saleMode) {
      const m = String(saleMode).trim().toUpperCase();
      if (m === "EXHIBITION") filter.saleMode = "EXHIBITION";
      else if (m === "SHOP") filter.saleMode = { $ne: "EXHIBITION" };
    }
    if (partyId) {
      filter.partyId = partyId;
    }
    if (startDate || endDate) {
      filter.invoiceDate = {};
      if (startDate) filter.invoiceDate.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.invoiceDate.$lte = end;
      }
    }
    const invoices = await Invoice.find(filter)
      .sort({ invoiceDate: -1, createdAt: -1 })
      .limit(Number(limit))
      .lean();
    return res.status(200).json({
      success: true,
      count: invoices.length,
      invoices,
    });
  } catch (error) {
    console.error("Fetch invoices error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch invoices",
      error: error.message,
    });
  }
});
router.get("/:id", async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    return res.status(200).json({ success: true, invoice });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to fetch invoice", error: error.message });
  }
});
router.post("/", async (req, res) => {
  try {
    const {
      partyId,
      partyName,
      partyPhone,
      items,
      paymentMode = "CASH",
      orderSource,
      saleMode,
      externalOrderId = "",
      cashAmount,
      upiAmount,
      applyRegularDiscount = false,
      additionalDiscountPercent = 0,
      customDiscountPercent = 0,
      customFreebieItem = "",
      notes,
      areaId,
      areaName,
      tableId,
      tableName,
      pax = 1,
      serviceChargeRate,
      tableStatus = "SETTLED",
      fssaiNumber,
      printRestaurantLogo,
      showDynamicUpiQr,
      billFooterMessage,
    } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one item is required" });
    }
    let customer = null;
    let isRegularCustomer = false;
    let regularDiscountPercent = Number(customDiscountPercent) || 0;
    let freebieItem = (customFreebieItem || "").trim();
    const typedDigits = (partyPhone || "").toString().replace(/[^0-9]/g, "").replace(/^0+/, "");
    const tenDigitPhone = typedDigits.length >= 10 ? typedDigits.slice(-10) : typedDigits;
    if (partyId) {
      customer = await Party.findOne({ _id: partyId, userId: req.user._id });
      if (customer && tenDigitPhone && (!customer.phone || customer.phone !== tenDigitPhone)) {
        customer.phone = tenDigitPhone;
        customer.whatsappNumber = tenDigitPhone;
        await customer.save();
      }
    } else if (tenDigitPhone && tenDigitPhone.length === 10) {
      customer = await Party.findOne({
        userId: req.user._id,
        $or: [
          { phone: tenDigitPhone },
          { phone: `91${tenDigitPhone}` },
          { whatsappNumber: tenDigitPhone },
          { whatsappNumber: `91${tenDigitPhone}` },
        ],
      });
      if (!customer) {
        customer = await Party.create({
          userId: req.user._id,
          name: partyName && partyName.trim() !== "Walk-in Customer" ? partyName.trim() : `Customer ${tenDigitPhone.slice(-4)}`,
          phone: tenDigitPhone,
          whatsappNumber: tenDigitPhone,
          type: "customer",
        });
      } else if (partyName && partyName.trim() !== "Walk-in Customer" && customer.name.startsWith("Customer ")) {
        customer.name = partyName.trim();
        await customer.save();
      }
    }
    if (customer) {
      const isVipSchemeActive = req.user?.vipSchemeEnabled !== false;
      const vipThreshold = Number(req.user?.vipVisitThreshold) || 3;
      isRegularCustomer = Boolean(customer.isRegular || (isVipSchemeActive && (customer.visitCount || 0) >= vipThreshold));
      const userVipOffer = req.user?.vipOffer || {};
      const vipOfferEnabled = isVipSchemeActive && userVipOffer.enabled === true;

      if (!regularDiscountPercent && applyRegularDiscount === true && isRegularCustomer) {
        if (customer.customDiscountPercent > 0) {
          regularDiscountPercent = customer.customDiscountPercent;
        } else if (vipOfferEnabled && (userVipOffer.discountPercent || 0) > 0) {
          regularDiscountPercent = Number(userVipOffer.discountPercent) || 0;
        }
      }

      if (!freebieItem && applyRegularDiscount === true && isRegularCustomer) {
        if (customer.assignedFreebie && customer.assignedFreebie.trim()) {
          freebieItem = customer.assignedFreebie.trim();
        } else if (vipOfferEnabled && userVipOffer.freebieItem && userVipOffer.freebieItem.trim()) {
          freebieItem = userVipOffer.freebieItem.trim();
        }
      }
    }
    let calculatedSubtotal = 0;
    let calculatedTaxTotal = 0;
    const processedItems = [];
    const stockUpdates = [];

    const itemIdsToFetch = items
      .map((it) => it.itemId || it._id)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id));
    const dbItems = itemIdsToFetch.length > 0
      ? await Item.find({ _id: { $in: itemIdsToFetch }, userId: req.user._id }).lean()
      : [];
    const dbItemMap = new Map(dbItems.map((d) => [d._id.toString(), d]));

    for (const it of items) {
      const price = Number(it.sellingPrice ?? it.price ?? it.rate ?? 0);
      const qty = Number(it.quantity) || 1;
      const taxRate = Number(it.taxRate) || 0;
      const lineTotal = price * qty;
      const lineTax = (lineTotal * taxRate) / 100;
      calculatedSubtotal += lineTotal;
      calculatedTaxTotal += lineTax;
      const validItemId =
        it.itemId && mongoose.Types.ObjectId.isValid(it.itemId)
          ? new mongoose.Types.ObjectId(it.itemId)
          : it._id && mongoose.Types.ObjectId.isValid(it._id)
          ? new mongoose.Types.ObjectId(it._id)
          : undefined;

      const pQty = Math.min(qty, Math.max(0, Number(it.parcelQuantity ?? (it.isParcel ? qty : 0)) || 0));
      processedItems.push({
        itemId: validItemId,
        name: it.name || it.itemName || "Item",
        barcode: it.barcode,
        sellingPrice: price,
        quantity: qty,
        parcelQuantity: pQty,
        unit: it.unit || "PCS",
        taxRate,
        discountPercent: it.discountPercent || 0,
        total: lineTotal + lineTax,
        spiceLevel: it.spiceLevel || "",
        notes: it.notes || "",
      });

      const matchedDbItem = validItemId ? dbItemMap.get(validItemId.toString()) : null;

      if (
        matchedDbItem?.recipe &&
        Array.isArray(matchedDbItem.recipe) &&
        matchedDbItem.recipe.length > 0 &&
        matchedDbItem.autoDeductRecipeStock !== false
      ) {
        for (const ingredient of matchedDbItem.recipe) {
          if (ingredient.rawMaterialId) {
            const consumedQty = Number(ingredient.quantity || 0) * qty;
            if (consumedQty > 0) {
              stockUpdates.push({
                updateOne: {
                  filter: { _id: ingredient.rawMaterialId, userId: req.user._id },
                  update: { $inc: { stock: -consumedQty } },
                },
              });
            }
          }
        }
        if (validItemId && matchedDbItem.itemType !== "RAW_MATERIAL") {
          stockUpdates.push({
            updateOne: {
              filter: { _id: validItemId, userId: req.user._id },
              update: { $inc: { stock: -qty } },
            },
          });
        }
      } else if (validItemId) {
        stockUpdates.push({
          updateOne: {
            filter: { _id: validItemId, userId: req.user._id },
            update: { $inc: { stock: -qty } },
          },
        });
      }
    }
    let finalServiceChargeRate = 0;
    let resolvedAreaName = (areaName || "").trim();
    if (serviceChargeRate !== undefined) {
      finalServiceChargeRate = Math.max(0, Number(serviceChargeRate) || 0);
    } else if (areaId) {
      try {
        const matchedArea = await Area.findById(areaId).select("serviceChargeRate name").lean();
        if (matchedArea) {
          finalServiceChargeRate = matchedArea.serviceChargeRate || 0;
          if (!resolvedAreaName) resolvedAreaName = matchedArea.name;
        }
      } catch {}
    }
    const serviceChargeAmount = Math.round((calculatedSubtotal * finalServiceChargeRate) / 100 * 100) / 100;

    const totalDiscountRate = regularDiscountPercent + (Number(additionalDiscountPercent) || 0);
    const discountAmount = Math.round((calculatedSubtotal * totalDiscountRate) / 100 * 100) / 100;
    const regularDiscountAmount = Math.round((calculatedSubtotal * regularDiscountPercent) / 100 * 100) / 100;
    const totalBeforeRound = calculatedSubtotal + calculatedTaxTotal + serviceChargeAmount - discountAmount;
    const grandTotal = Math.round(totalBeforeRound);
    const roundOff = Math.round((grandTotal - totalBeforeRound) * 100) / 100;
    const invoiceNumber = await getNextDailyInvoiceNumber(req.user._id);
    const mode = paymentMode.toUpperCase();
    const resolvedSource = resolveOrderSource(orderSource, mode);
    const isCredit = mode === "CREDIT";
    const paidAmount = isCredit ? 0 : grandTotal;
    const dueAmount = isCredit ? grandTotal : 0;
    const paymentStatus = isCredit ? "UNPAID" : "PAID";
    let finalCash = 0;
    let finalUpi = 0;
    if (mode === "UPI/CASH") {
      finalCash = Number(cashAmount) || 0;
      finalUpi = Number(upiAmount) || Math.max(0, grandTotal - finalCash);
    } else if (mode === "CASH") {
      finalCash = grandTotal;
    } else if (mode === "UPI") {
      finalUpi = grandTotal;
    }
    let rawDestination = "";
    if (tenDigitPhone && tenDigitPhone.length === 10) {
      rawDestination = tenDigitPhone;
    } else if (customer) {
      rawDestination = customer.whatsappNumber || customer.phone || "";
    } else if (partyPhone) {
      rawDestination = partyPhone;
    }
    const destinationPhone = normalizeWhatsAppNumber(rawDestination);
    const currentTimestamp = new Date();
    const shouldShowMapRequested = req.body.showGoogleMapOnBill !== undefined
      ? Boolean(req.body.showGoogleMapOnBill)
      : req.user?.showGoogleMapOnBill !== false;

    const invoice = await Invoice.create({
      userId: req.user._id,
      invoiceNumber,
      invoiceDate: currentTimestamp,
      partyId: customer ? customer._id : undefined,
      partyName: customer ? customer.name : partyName || "Cash Customer",
      partyPhone: destinationPhone,
      isRegularCustomer,
      items: processedItems,
      regularDiscountAppliedPercent: regularDiscountPercent,
      regularDiscountAmount,
      freebieItemGiven: freebieItem,
      subtotal: calculatedSubtotal,
      taxTotal: calculatedTaxTotal,
      serviceChargeRate: finalServiceChargeRate,
      serviceChargeAmount,
      discountTotal: discountAmount,
      roundOff,
      grandTotal,
      paymentMode: mode,
      orderSource: resolvedSource,
      saleMode: resolveSaleMode(saleMode),
      externalOrderId: String(externalOrderId || "").trim(),
      parcelMode: resolveParcelMode(processedItems),
      cashAmount: finalCash,
      upiAmount: finalUpi,
      paymentStatus,
      paidAmount,
      dueAmount,
      whatsappSent: false,
      googleMapLocation: (req.body.googleMapLocation || req.user?.googleMapLocation || "").trim(),
      showGoogleMapOnBill: shouldShowMapRequested,
      areaId: areaId || undefined,
      areaName: resolvedAreaName,
      tableId: tableId || undefined,
      tableName: (tableName || "").trim(),
      pax: Number(pax) || 1,
      tableStatus: tableStatus || "SETTLED",
      fssaiNumber: (fssaiNumber || req.user?.fssaiNumber || "").trim(),
      printRestaurantLogo: printRestaurantLogo !== undefined ? Boolean(printRestaurantLogo) : req.user?.printRestaurantLogo !== false,
      showDynamicUpiQr: showDynamicUpiQr !== undefined ? Boolean(showDynamicUpiQr) : req.user?.showDynamicUpiQr !== false,
      billFooterMessage: (billFooterMessage || req.user?.billFooterMessage || "").trim(),
      notes,
    });

    if (tableId) {
      const isRunning = tableStatus === "RUNNING";
      await Table.findOneAndUpdate(
        { _id: tableId, userId: req.user._id },
        {
          $set: {
            status: isRunning ? "OCCUPIED" : "AVAILABLE",
            currentInvoiceId: isRunning ? invoice._id : null,
            currentInvoiceNumber: isRunning ? invoice.invoiceNumber : "",
            runningTotal: isRunning ? grandTotal : 0,
            itemsCount: isRunning ? processedItems.length : 0,
            pax: Number(pax) || 1,
            customerName: (customer ? customer.name : partyName) || "",
            customerPhone: destinationPhone || "",
            seatedAt: isRunning ? (req.body.seatedAt || new Date()) : null,
            notes: notes || "",
          },
        }
      ).catch(() => {});
    }
    if (stockUpdates.length > 0) {
      await Item.bulkWrite(stockUpdates, { ordered: false });
    }
    if (customer) {
      customer.visitCount = (customer.visitCount || 0) + 1;
      customer.totalSpent = (customer.totalSpent || 0) + grandTotal;
      customer.lastVisitDate = new Date();
      if (isCredit) {
        customer.balance = (customer.balance || 0) + grandTotal;
      }
      const isVipSchemeActive = req.user?.vipSchemeEnabled !== false;
      const vipThreshold = req.user?.vipVisitThreshold || 3;
      if (isVipSchemeActive && !customer.isRegular && (customer.visitCount >= vipThreshold || customer.totalSpent >= 5000)) {
        customer.isRegular = true;
      }
      await customer.save();
    }
    const business = req.user;
    const resolvedMapLocation = (
      req.body.googleMapLocation ||
      business.googleMapLocation ||
      ""
    ).trim();
    if (resolvedMapLocation && !business.googleMapLocation) {
      business.googleMapLocation = resolvedMapLocation;
      await business.save().catch(() => {});
    }
    const { publicPdfUrl, whatsappText, whatsappUrl } = buildInvoiceWhatsAppPayload(invoice, business, {
      destinationPhone,
      resolvedMapLocation,
      isUpdated: false,
    });
    invalidateUserCache(req.user._id);

    const waStatus = getWhatsAppStatus(req.user._id.toString());
    const whatsappConnected = waStatus?.status === "connected";
    let whatsappQueued = false;
    if (req.body.autoSendWhatsApp !== false && destinationPhone && (whatsappConnected || waStatus?.status === "reconnecting")) {
      await enqueueJob("INVOICE_WHATSAPP_PDF", {
        invoiceId: invoice._id.toString(),
        userId: req.user._id.toString(),
        destinationPhone,
        whatsappText,
      });
      whatsappQueued = true;
    }

    return res.status(201).json({
      success: true,
      message: "Invoice created successfully",
      invoice,
      whatsappSent: false,
      whatsappQueued,
      whatsappConnected,
      whatsappStatus: waStatus?.status || "disconnected",
      whatsappText,
      whatsappUrl,
      publicPdfUrl,
    });
  } catch (error) {
    console.error("Invoice creation error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to create invoice",
      error: error.message,
    });
  }
});
router.post("/:id/send-whatsapp", async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, userId: req.user._id });
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    const targetPhone = normalizeWhatsAppNumber(
      req.body.phone || invoice.partyPhone || ""
    );
    if (!targetPhone || targetPhone.length < 10) {
      return res.status(400).json({
        success: false,
        message: "Customer phone number is required to send WhatsApp bill",
      });
    }
    const business = req.user;
    const resolvedMapLocation = (
      req.body.googleMapLocation ||
      business.googleMapLocation ||
      ""
    ).trim();
    if (resolvedMapLocation && !business.googleMapLocation) {
      business.googleMapLocation = resolvedMapLocation;
      await business.save().catch(() => {});
    }
    const { whatsappText, whatsappUrl } = buildInvoiceWhatsAppPayload(invoice, business, {
      destinationPhone: targetPhone,
      resolvedMapLocation,
      isUpdated: true,
    });
    let pdfBuffer = null;
    try {
      pdfBuffer = await generateInvoicePdfBuffer(invoice, business);
    } catch (e) {
      console.warn("PDF generation warning:", e.message);
    }
    const sent = await sendAutomaticWhatsAppBill(
      targetPhone,
      whatsappText,
      pdfBuffer,
      invoice.invoiceNumber,
      business.businessName || "THE A POP JAKO BITES",
      req.user._id
    );
    if (sent) {
      invoice.whatsappSent = true;
      if (!invoice.partyPhone) invoice.partyPhone = targetPhone;
      await invoice.save();
    }
    return res.status(200).json({
      success: true,
      whatsappSent: sent,
      whatsappUrl,
      message: sent
        ? "Invoice delivered successfully via WhatsApp!"
        : "WhatsApp socket not linked. Use the pre-filled WhatsApp link to share.",
    });
  } catch (error) {
    console.error("Send WhatsApp bill error:", error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
});
router.put("/:id", async (req, res) => {
  try {
    const existing = await Invoice.findOne({ _id: req.params.id, userId: req.user._id });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    const {
      partyId,
      partyName,
      partyPhone,
      items,
      paymentMode = "CASH",
      orderSource,
      saleMode,
      externalOrderId,
      cashAmount,
      upiAmount,
      customDiscountPercent = 0,
      customFreebieItem = "",
      areaId,
      areaName,
      tableId,
      tableName,
      pax,
      serviceChargeRate,
      tableStatus,
      fssaiNumber,
      printRestaurantLogo,
      showDynamicUpiQr,
      billFooterMessage,
      notes,
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one item is required" });
    }

    if (existing.items && existing.items.length > 0) {
      const revertStockOps = existing.items
        .filter((it) => it.itemId)
        .map((it) => ({
          updateOne: {
            filter: { _id: it.itemId, userId: req.user._id },
            update: { $inc: { stock: Number(it.quantity) || 1 } },
          },
        }));
      if (revertStockOps.length > 0) {
        await Item.bulkWrite(revertStockOps, { ordered: false }).catch(() => {});
      }
    }

    let previousCustomerId = "";
    let oldCustomer = null;
    if (existing.partyId) {
      oldCustomer = await Party.findOne({ _id: existing.partyId, userId: req.user._id });
    } else if (existing.partyPhone) {
      const oldDigits = existing.partyPhone.toString().replace(/[^0-9]/g, "").slice(-10);
      if (oldDigits.length === 10 && oldDigits !== "0000000000") {
        oldCustomer = await Party.findOne({
          userId: req.user._id,
          $or: [{ phone: oldDigits }, { phone: `91${oldDigits}` }, { whatsappNumber: oldDigits }],
        });
      }
    }
    if (oldCustomer) {
      previousCustomerId = String(oldCustomer._id);
      oldCustomer.totalSpent = Math.max(0, (oldCustomer.totalSpent || 0) - (existing.grandTotal || 0));
      if (existing.paymentMode === "CREDIT") {
        oldCustomer.balance = Math.max(0, (oldCustomer.balance || 0) - (existing.grandTotal || 0));
      }
      await oldCustomer.save().catch(() => {});
    }

    let customer = null;
    let isRegularCustomer = false;
    let regularDiscountPercent = Number(customDiscountPercent) || 0;
    let freebieItem = (customFreebieItem || "").trim();
    const typedDigits = (partyPhone || "").toString().replace(/[^0-9]/g, "").replace(/^0+/, "");
    const tenDigitPhone = typedDigits.length >= 10 ? typedDigits.slice(-10) : typedDigits;

    if (partyId) {
      customer = await Party.findOne({ _id: partyId, userId: req.user._id });
    } else if (tenDigitPhone && tenDigitPhone.length === 10) {
      customer = await Party.findOne({
        userId: req.user._id,
        $or: [
          { phone: tenDigitPhone },
          { phone: `91${tenDigitPhone}` },
          { whatsappNumber: tenDigitPhone },
        ],
      });
    }

    if (customer) {
      const isVipSchemeActive = req.user?.vipSchemeEnabled !== false;
      isRegularCustomer = customer.isRegular || (isVipSchemeActive && ((customer.visitCount || 0) >= (req.user?.vipVisitThreshold || 3)));
      if (!regularDiscountPercent && req.body.applyRegularDiscount === true && isRegularCustomer) {
        regularDiscountPercent = customer.customDiscountPercent || 0;
      }
      if (!freebieItem && req.body.applyRegularDiscount === true && isRegularCustomer) {
        freebieItem = customer.assignedFreebie || "";
      }
    }

    let calculatedSubtotal = 0;
    let calculatedTaxTotal = 0;
    const processedItems = [];
    const newStockOps = [];

    for (const it of items) {
      const price = Number(it.sellingPrice ?? it.price ?? it.rate ?? 0);
      const qty = Number(it.quantity || it.qty || 1);
      const taxRate = Number(it.taxRate) || 0;
      const lineTotal = price * qty;
      const lineTax = (lineTotal * taxRate) / 100;
      calculatedSubtotal += lineTotal;
      calculatedTaxTotal += lineTax;
      const validItemId =
        it.itemId && mongoose.Types.ObjectId.isValid(it.itemId)
          ? new mongoose.Types.ObjectId(it.itemId)
          : it._id && mongoose.Types.ObjectId.isValid(it._id)
          ? new mongoose.Types.ObjectId(it._id)
          : undefined;

      const pQty = Math.min(qty, Math.max(0, Number(it.parcelQuantity ?? (it.isParcel ? qty : 0)) || 0));
      processedItems.push({
        itemId: validItemId,
        name: it.name || it.itemName || "Item",
        barcode: it.barcode,
        sellingPrice: price,
        quantity: qty,
        parcelQuantity: pQty,
        unit: it.unit || "PCS",
        taxRate,
        discountPercent: it.discountPercent || 0,
        total: lineTotal + lineTax,
        spiceLevel: it.spiceLevel || "",
        notes: it.notes || "",
      });
      if (validItemId) {
        newStockOps.push({
          updateOne: {
            filter: { _id: validItemId, userId: req.user._id },
            update: { $inc: { stock: -qty } },
          },
        });
      }
    }

    if (newStockOps.length > 0) {
      await Item.bulkWrite(newStockOps, { ordered: false }).catch(() => {});
    }

    let finalServiceChargeRate = existing.serviceChargeRate || 0;
    let resolvedAreaName = (areaName !== undefined ? areaName : existing.areaName || "").trim();
    if (serviceChargeRate !== undefined) {
      finalServiceChargeRate = Math.max(0, Number(serviceChargeRate) || 0);
    } else if (areaId && String(areaId) !== String(existing.areaId || "")) {
      try {
        const matchedArea = await Area.findById(areaId).select("serviceChargeRate name").lean();
        if (matchedArea) {
          finalServiceChargeRate = matchedArea.serviceChargeRate || 0;
          if (!resolvedAreaName) resolvedAreaName = matchedArea.name;
        }
      } catch {}
    }
    const serviceChargeAmount = Math.round((calculatedSubtotal * finalServiceChargeRate) / 100 * 100) / 100;

    const discountAmount = Math.round(((calculatedSubtotal + serviceChargeAmount) * regularDiscountPercent) / 100 * 100) / 100;
    const totalBeforeRound = calculatedSubtotal + calculatedTaxTotal + serviceChargeAmount - discountAmount;
    const grandTotal = Math.round(totalBeforeRound);
    const roundOff = Math.round((grandTotal - totalBeforeRound) * 100) / 100;

    const mode = paymentMode.toUpperCase();
    const resolvedSource = resolveOrderSource(orderSource || existing.orderSource, mode);
    const isCredit = mode === "CREDIT";
    let finalCash = 0;
    let finalUpi = 0;
    if (mode === "UPI/CASH") {
      finalCash = Number(cashAmount) || 0;
      finalUpi = Number(upiAmount) || Math.max(0, grandTotal - finalCash);
    } else if (mode === "CASH") {
      finalCash = grandTotal;
    } else if (mode === "UPI") {
      finalUpi = grandTotal;
    }

    const destinationPhone = normalizeWhatsAppNumber(
      partyPhone || (customer ? customer.whatsappNumber || customer.phone : "") || existing.partyPhone || ""
    );
    const resolvedTableId = tableId !== undefined ? tableId : existing.tableId;
    const resolvedTableStatus = tableStatus || existing.tableStatus || "SETTLED";

    existing.partyId = customer ? customer._id : undefined;
    existing.partyName = customer ? customer.name : partyName || "Cash Customer";
    existing.partyPhone = destinationPhone;
    existing.isRegularCustomer = isRegularCustomer;
    existing.items = processedItems;
    existing.regularDiscountAppliedPercent = regularDiscountPercent;
    existing.regularDiscountAmount = discountAmount;
    existing.freebieItemGiven = freebieItem;
    existing.subtotal = calculatedSubtotal;
    existing.taxTotal = calculatedTaxTotal;
    existing.serviceChargeRate = finalServiceChargeRate;
    existing.serviceChargeAmount = serviceChargeAmount;
    existing.discountTotal = discountAmount;
    existing.roundOff = roundOff;
    existing.grandTotal = grandTotal;
    existing.paymentMode = mode;
    existing.orderSource = resolvedSource;
    if (saleMode !== undefined) existing.saleMode = resolveSaleMode(saleMode);
    if (externalOrderId !== undefined) existing.externalOrderId = String(externalOrderId || "").trim();
    existing.parcelMode = resolveParcelMode(processedItems);
    existing.cashAmount = finalCash;
    existing.upiAmount = finalUpi;
    existing.paymentStatus = isCredit ? "UNPAID" : "PAID";
    existing.paidAmount = isCredit ? 0 : grandTotal;
    existing.dueAmount = isCredit ? grandTotal : 0;
    existing.whatsappSent = false;
    if (areaId !== undefined) existing.areaId = areaId || undefined;
    existing.areaName = resolvedAreaName;
    if (tableId !== undefined) existing.tableId = tableId || undefined;
    if (tableName !== undefined) existing.tableName = (tableName || "").trim();
    if (pax !== undefined) existing.pax = Number(pax) || 1;
    existing.tableStatus = resolvedTableStatus;
    if (req.body.googleMapLocation !== undefined) {
      existing.googleMapLocation = String(req.body.googleMapLocation || "").trim();
    }
    if (req.body.showGoogleMapOnBill !== undefined) {
      existing.showGoogleMapOnBill = Boolean(req.body.showGoogleMapOnBill);
    }
    if (fssaiNumber !== undefined) existing.fssaiNumber = String(fssaiNumber || "").trim();
    if (printRestaurantLogo !== undefined) existing.printRestaurantLogo = Boolean(printRestaurantLogo);
    if (showDynamicUpiQr !== undefined) existing.showDynamicUpiQr = Boolean(showDynamicUpiQr);
    if (billFooterMessage !== undefined) existing.billFooterMessage = String(billFooterMessage || "").trim();
    if (notes !== undefined) existing.notes = notes;

    await existing.save();

    if (resolvedTableId) {
      const isRunning = resolvedTableStatus === "RUNNING";
      await Table.findOneAndUpdate(
        { _id: resolvedTableId, userId: req.user._id },
        {
          $set: {
            status: isRunning ? "OCCUPIED" : "AVAILABLE",
            currentInvoiceId: isRunning ? existing._id : null,
            currentInvoiceNumber: isRunning ? existing.invoiceNumber : "",
            runningTotal: isRunning ? grandTotal : 0,
            itemsCount: isRunning ? processedItems.length : 0,
            pax: Number(pax) || existing.pax || 1,
            customerName: existing.partyName || "",
            customerPhone: destinationPhone || "",
            ...(isRunning ? {} : { seatedAt: null }),
            notes: notes !== undefined ? notes : existing.notes || "",
          },
        }
      ).catch(() => {});
    }

    if (oldCustomer && (!customer || previousCustomerId !== String(customer._id))) {
      oldCustomer.visitCount = Math.max(0, (oldCustomer.visitCount || 1) - 1);
      await oldCustomer.save().catch(() => {});
    }

    if (customer) {
      if (!previousCustomerId || previousCustomerId !== String(customer._id)) {
        customer.visitCount = (customer.visitCount || 0) + 1;
      }
      customer.totalSpent = (customer.totalSpent || 0) + grandTotal;
      customer.lastVisitDate = existing.invoiceDate || new Date();
      if (isCredit) {
        customer.balance = (customer.balance || 0) + grandTotal;
      }
      await customer.save().catch(() => {});
    }

    const business = req.user;
    const resolvedMapLocation = (
      req.body.googleMapLocation ||
      existing.googleMapLocation ||
      business.googleMapLocation ||
      ""
    ).trim();
    const { publicPdfUrl, whatsappText, whatsappUrl } = buildInvoiceWhatsAppPayload(existing, business, {
      destinationPhone,
      resolvedMapLocation,
      isUpdated: true,
    });

    invalidateUserCache(req.user._id);

    const waStatus = getWhatsAppStatus(req.user._id.toString());
    const whatsappConnected = waStatus?.status === "connected";
    let whatsappQueued = false;
    if (req.body.autoSendWhatsApp !== false && destinationPhone && (whatsappConnected || waStatus?.status === "reconnecting")) {
      await enqueueJob("INVOICE_WHATSAPP_PDF", {
        invoiceId: existing._id.toString(),
        userId: req.user._id.toString(),
        destinationPhone,
        whatsappText,
      });
      whatsappQueued = true;
    }

    return res.status(200).json({
      success: true,
      message: `Invoice #${existing.invoiceNumber} updated successfully`,
      invoice: existing,
      whatsappSent: false,
      whatsappQueued,
      whatsappConnected,
      whatsappStatus: waStatus?.status || "disconnected",
      whatsappText,
      whatsappUrl,
      publicPdfUrl,
    });
  } catch (error) {
    console.error("Update invoice error:", error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const query = { userId: req.user._id };
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      query._id = new mongoose.Types.ObjectId(req.params.id);
    } else {
      query._id = req.params.id;
    }
    const invoice = await Invoice.findOne(query);
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    if (invoice.items && invoice.items.length > 0) {
      const restockOps = invoice.items
        .filter((it) => it.itemId)
        .map((it) => ({
          updateOne: {
            filter: { _id: it.itemId, userId: req.user._id },
            update: { $inc: { stock: Number(it.quantity) || 1 } },
          },
        }));
      if (restockOps.length > 0) {
        await Item.bulkWrite(restockOps, { ordered: false }).catch(() => {});
      }
    }

    let customerToRevert = null;
    if (invoice.partyId) {
      customerToRevert = await Party.findOne({ _id: invoice.partyId, userId: req.user._id });
    } else if (invoice.partyPhone) {
      const delDigits = invoice.partyPhone.toString().replace(/[^0-9]/g, "").slice(-10);
      if (delDigits.length === 10 && delDigits !== "0000000000") {
        customerToRevert = await Party.findOne({
          userId: req.user._id,
          $or: [{ phone: delDigits }, { phone: `91${delDigits}` }, { whatsappNumber: delDigits }],
        });
      }
    }
    if (customerToRevert) {
      customerToRevert.visitCount = Math.max(0, (customerToRevert.visitCount || 1) - 1);
      customerToRevert.totalSpent = Math.max(0, (customerToRevert.totalSpent || 0) - (invoice.grandTotal || 0));
      if (invoice.paymentMode === "CREDIT") {
        customerToRevert.balance = Math.max(0, (customerToRevert.balance || 0) - (invoice.grandTotal || 0));
      }
      await customerToRevert.save().catch(() => {});
    }

    await Invoice.deleteOne({ _id: invoice._id });
    invalidateUserCache(req.user._id);

    return res.status(200).json({
      success: true,
      message: `Invoice #${invoice.invoiceNumber} deleted successfully. Stock restored.`,
    });
  } catch (error) {
    console.error("Delete invoice error:", error.message);
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.get("/:id/pdf", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!invoice) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }
    const pdfBuffer = await generateInvoicePdfBuffer(invoice, req.user);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="Invoice_${invoice.invoiceNumber}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to generate PDF", error: error.message });
  }
});

export default router;