import express from "express";
import mongoose from "mongoose";
import Invoice from "../models/Invoice.js";
import Item from "../models/Item.js";
import Party from "../models/Party.js";
import { protect } from "../middleware/authMiddleware.js";
import {
  generateSalesReportPdf,
  generateInventoryReportPdf,
  generatePartyReportPdf,
} from "../services/reportPdfService.js";
import {
  REPORTS_CATALOG,
  REPORT_CATEGORIES,
  executeReport,
  generateUniversalReportCsv,
  generateUniversalReportPdf,
} from "../services/reportsEngine.js";
import { enrichPartiesWithInvoiceStats } from "../services/partyStatsService.js";

const router = express.Router();
router.use(protect);

router.get("/catalog", (req, res) => {
  return res.status(200).json({
    success: true,
    totalReports: REPORTS_CATALOG.length,
    categories: REPORT_CATEGORIES,
    reports: REPORTS_CATALOG,
  });
});

router.get("/run/:reportId", async (req, res) => {
  try {
    const { reportId } = req.params;
    const reportResult = await executeReport(reportId, req.user._id, req.query);
    return res.status(200).json({
      success: true,
      ...reportResult,
    });
  } catch (err) {
    console.error("Execute report error:", err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/export/:reportId", async (req, res) => {
  try {
    const { reportId } = req.params;
    const format = (req.query.format || "pdf").toLowerCase();
    const reportResult = await executeReport(reportId, req.user._id, req.query);
    const meta = reportResult.meta;

    const safeTitle = (meta.title || "Report").replace(/[^a-zA-Z0-9_-]/g, "_");

    if (format === "csv") {
      const csvData = generateUniversalReportCsv(meta, reportResult);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.csv"`);
      return res.status(200).send(csvData);
    } else {
      const storeInfo = {
        businessName: req.user.businessName || "Bistromate",
        phone: req.user.phone || req.user.whatsappNumber || "",
        fssaiNumber: req.user.fssaiNumber || "",
        gstin: req.user.gstin || "",
      };
      const pdfBuffer = await generateUniversalReportPdf(meta, reportResult, storeInfo);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.pdf"`);
      return res.status(200).send(pdfBuffer);
    }
  } catch (err) {
    console.error("Export report error:", err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

function getDateRange(query) {
  let { startDate, endDate, period } = query;
  const now = new Date();

  if (period === "today") {
    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === "yesterday") {
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    startDate = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0);
    endDate = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999);
  } else if (period === "week") {
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    startDate = new Date(weekAgo.getFullYear(), weekAgo.getMonth(), weekAgo.getDate(), 0, 0, 0, 0);
    endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === "month") {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else {
    startDate = startDate ? new Date(startDate) : new Date(now.getFullYear(), now.getMonth(), 1);
    endDate = endDate ? new Date(endDate) : new Date();
    endDate.setHours(23, 59, 59, 999);
  }

  return { startDate, endDate };
}

async function fetchSalesData(userId, query) {
  const { startDate, endDate } = getDateRange(query);
  const filter = {
    userId,
    $or: [
      { createdAt: { $gte: startDate, $lte: endDate } },
      { invoiceDate: { $gte: startDate, $lte: endDate } },
    ],
  };

  if (query.paymentMode) {
    filter.paymentMode = query.paymentMode.toUpperCase();
  }
  if (query.orderSource) {
    filter.orderSource = query.orderSource.toUpperCase();
  }
  if (query.saleMode) {
    const m = String(query.saleMode).trim().toUpperCase();
    if (m === "EXHIBITION") filter.saleMode = "EXHIBITION";
    else if (m === "SHOP") filter.saleMode = { $ne: "EXHIBITION" };
  }

  const invoices = await Invoice.find(filter)
    .sort({ invoiceDate: -1, createdAt: -1 })
    .lean();

  let totalSales = 0;
  let totalCash = 0;
  let totalUpi = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalSwiggy = 0;
  let swiggyOrders = 0;
  let totalZomato = 0;
  let zomatoOrders = 0;
  let totalCounter = 0;
  let counterOrders = 0;
  let totalShopSales = 0;
  let shopOrders = 0;
  let totalExhibitionSales = 0;
  let exhibitionOrders = 0;

  for (const inv of invoices) {
    const total = Number(inv.grandTotal || 0);
    totalSales += total;
    totalDiscount += Number(inv.discountTotal || 0) + Number(inv.regularDiscountAmount || 0);
    totalTax += Number(inv.taxTotal || 0);

    if (inv.saleMode === "EXHIBITION") {
      totalExhibitionSales += total;
      exhibitionOrders += 1;
    } else {
      totalShopSales += total;
      shopOrders += 1;
    }

    if (inv.paymentMode === "CASH") {
      totalCash += total;
    } else if (inv.paymentMode === "UPI") {
      totalUpi += total;
    } else if (inv.paymentMode === "UPI/CASH") {
      totalCash += Number(inv.cashAmount || 0);
      totalUpi += Number(inv.upiAmount || 0);
    }

    const src = (inv.orderSource || inv.paymentMode || "COUNTER").toUpperCase();
    if (src === "SWIGGY") {
      totalSwiggy += total;
      swiggyOrders += 1;
    } else if (src === "ZOMATO") {
      totalZomato += total;
      zomatoOrders += 1;
    } else {
      totalCounter += total;
      counterOrders += 1;
    }
  }

  return {
    startDate,
    endDate,
    summary: {
      totalSales,
      totalBills: invoices.length,
      totalCash,
      totalUpi,
      totalDiscount,
      totalTax,
      totalSwiggy,
      swiggyOrders,
      totalZomato,
      zomatoOrders,
      totalCounter,
      counterOrders,
      totalShopSales,
      shopOrders,
      totalExhibitionSales,
      exhibitionOrders,
    },
    invoices,
  };
}

router.get("/sales", async (req, res) => {
  try {
    const data = await fetchSalesData(req.user._id, req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/sales/pdf", async (req, res) => {
  try {
    const data = await fetchSalesData(req.user._id, req.query);
    const pdfBuffer = await generateSalesReportPdf(data, req.user);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="SalesReport_${new Date().toISOString().slice(0, 10)}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/sales/csv", async (req, res) => {
  try {
    const data = await fetchSalesData(req.user._id, req.query);
    let csv = "Invoice No,Date,Customer Name,Phone,Items Count,Subtotal,Discount,Tax,Grand Total,Payment Mode,Cash Amount,UPI Amount,Status\n";

    for (const inv of data.invoices) {
      const dateStr = inv.createdAt ? new Date(inv.createdAt).toLocaleDateString("en-IN") : "";
      const cust = `"${(inv.partyName || "Cash Customer").replace(/"/g, '""')}"`;
      const phone = inv.partyPhone || "";
      const count = (inv.items || []).length;
      csv += `${inv.invoiceNumber},${dateStr},${cust},${phone},${count},${inv.subtotal || 0},${inv.discountTotal || 0},${inv.taxTotal || 0},${inv.grandTotal || 0},${inv.paymentMode || "CASH"},${inv.cashAmount || 0},${inv.upiAmount || 0},${inv.paymentStatus || "PAID"}\n`;
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="SalesReport_${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/inventory/pdf", async (req, res) => {
  try {
    const items = await Item.find({ userId: req.user._id })
      .collation({ locale: "en", numericOrdering: true })
      .sort({ name: 1 })
      .lean();
    items.sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""), undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );
    const pdfBuffer = await generateInventoryReportPdf(items, req.user);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="InventoryReport_${new Date().toISOString().slice(0, 10)}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/inventory/csv", async (req, res) => {
  try {
    const items = await Item.find({ userId: req.user._id })
      .collation({ locale: "en", numericOrdering: true })
      .sort({ name: 1 })
      .lean();
    items.sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""), undefined, {
        numeric: true,
        sensitivity: "base",
      })
    );
    let csv = "Item Name,Category,Barcode,Selling Price,Purchase Price,Stock,Unit,Low Stock Threshold,Status,Valuation\n";

    for (const it of items) {
      const name = `"${(it.name || "").replace(/"/g, '""')}"`;
      const cat = `"${(it.category || "General").replace(/"/g, '""')}"`;
      const status = (it.stock || 0) <= (it.lowStockThreshold || 5) ? "LOW STOCK" : "IN STOCK";
      const valuation = (it.stock || 0) * (it.sellingPrice || 0);
      csv += `${name},${cat},${it.barcode || ""},${it.sellingPrice || 0},${it.purchasePrice || 0},${it.stock || 0},${it.unit || "PCS"},${it.lowStockThreshold || 5},${status},${valuation}\n`;
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="InventoryReport_${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/parties/pdf", async (req, res) => {
  try {
    const rawParties = await Party.find({ userId: req.user._id }).sort({ balance: -1, totalSpent: -1, name: 1 }).lean();
    let parties = await enrichPartiesWithInvoiceStats(req.user._id, rawParties);

    const vipThreshold = Number(req.user?.vipVisitThreshold) || 3;
    if (req.query.filter === "vip") {
      parties = parties.filter((p) => p.isRegular || (Number(p.visitCount) || 0) >= vipThreshold);
    } else if (req.query.type === "customer" || req.query.type === "supplier") {
      parties = parties.filter((p) => p.type === req.query.type);
    }

    parties.sort((a, b) => {
      const balDiff = (Number(b.balance) || 0) - (Number(a.balance) || 0);
      if (balDiff !== 0) return balDiff;
      const spentDiff = (Number(b.totalSpent) || 0) - (Number(a.totalSpent) || 0);
      if (spentDiff !== 0) return spentDiff;
      const visitDiff = (Number(b.visitCount) || 0) - (Number(a.visitCount) || 0);
      if (visitDiff !== 0) return visitDiff;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });

    const pdfBuffer = await generatePartyReportPdf(parties, req.user);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="CustomerLedger_${new Date().toISOString().slice(0, 10)}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/parties/csv", async (req, res) => {
  try {
    const rawParties = await Party.find({ userId: req.user._id }).sort({ balance: -1, totalSpent: -1, name: 1 }).lean();
    const parties = await enrichPartiesWithInvoiceStats(req.user._id, rawParties);
    let csv = "Customer Name,Phone,Type,Is Regular,Visits,Total Spent,Udhar Balance,Last Visit\n";

    for (const p of parties) {
      const name = `"${(p.name || "").replace(/"/g, '""')}"`;
      const phone = p.phone && p.phone !== "0000000000" ? p.phone : (p.whatsappNumber && p.whatsappNumber !== "0000000000" ? p.whatsappNumber : "");
      const visits = Math.max(0, Number(p.visitCount ?? 0) || 0);
      const totalSpent = Number(p.totalSpent ?? 0) || 0;
      const balance = Number(p.balance ?? 0) || 0;
      const lastVisit = p.lastVisitDate ? new Date(p.lastVisitDate).toLocaleDateString("en-IN") : "";
      csv += `${name},${phone},${p.type || "customer"},${p.isRegular ? "YES" : "NO"},${visits},${totalSpent},${balance},${lastVisit}\n`;
    }

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="CustomerLedger_${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/top-items", async (req, res) => {
  try {
    const userId = mongoose.Types.ObjectId.isValid(req.user._id)
      ? new mongoose.Types.ObjectId(req.user._id)
      : req.user._id;
    const days = parseInt(req.query.days) || 365;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const matchStage = {
      userId,
      $or: [
        { createdAt: { $gte: startDate } },
        { invoiceDate: { $gte: startDate } },
      ],
    };
    const rawSaleMode = String(req.query.saleMode || "").trim().toUpperCase();
    if (rawSaleMode === "EXHIBITION") matchStage.saleMode = "EXHIBITION";
    else if (rawSaleMode === "SHOP") matchStage.saleMode = { $ne: "EXHIBITION" };

    const results = await Invoice.aggregate([
      { $match: matchStage },
      { $unwind: "$items" },
      {
        $group: {
          _id: {
            date: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: { $ifNull: ["$invoiceDate", "$createdAt"] },
              },
            },
            itemName: { $ifNull: ["$items.name", "$items.itemName", "Item"] },
          },
          totalQty: { $sum: { $ifNull: ["$items.quantity", "$items.qty", 1] } },
          totalRevenue: {
            $sum: {
              $ifNull: [
                "$items.total",
                "$items.amount",
                {
                  $multiply: [
                    { $ifNull: ["$items.sellingPrice", "$items.rate", 0] },
                    { $ifNull: ["$items.quantity", "$items.qty", 1] },
                  ],
                },
              ],
            },
          },
        },
      },
      { $sort: { "_id.date": -1, totalQty: -1, totalRevenue: -1 } },
      {
        $group: {
          _id: "$_id.date",
          items: {
            $push: {
              name: "$_id.itemName",
              totalQty: "$totalQty",
              totalRevenue: "$totalRevenue",
            },
          },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: days },
      {
        $project: {
          date: "$_id",
          topItems: { $slice: ["$items", 10] },
          _id: 0,
        },
      },
    ]);

    const overallTop = await Invoice.aggregate([
      { $match: matchStage },
      { $unwind: "$items" },
      {
        $group: {
          _id: { $ifNull: ["$items.name", "$items.itemName", "Item"] },
          totalQty: { $sum: { $ifNull: ["$items.quantity", "$items.qty", 1] } },
          totalRevenue: {
            $sum: {
              $ifNull: [
                "$items.total",
                "$items.amount",
                {
                  $multiply: [
                    { $ifNull: ["$items.sellingPrice", "$items.rate", 0] },
                    { $ifNull: ["$items.quantity", "$items.qty", 1] },
                  ],
                },
              ],
            },
          },
        },
      },
      { $sort: { totalQty: -1, totalRevenue: -1 } },
      { $limit: 20 },
      {
        $project: {
          name: "$_id",
          totalQty: 1,
          totalRevenue: 1,
          _id: 0,
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      data: results,
      topItems: results,
      overallTop,
    });
  } catch (err) {
    console.error("Top items error:", err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/category-sales", async (req, res) => {
  try {
    const userId = mongoose.Types.ObjectId.isValid(req.user._id)
      ? new mongoose.Types.ObjectId(req.user._id)
      : req.user._id;
    const days = parseInt(req.query.days) || 365;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const matchStage = {
      userId,
      $or: [
        { createdAt: { $gte: startDate } },
        { invoiceDate: { $gte: startDate } },
      ],
    };
    const rawSaleMode = String(req.query.saleMode || "").trim().toUpperCase();
    if (rawSaleMode === "EXHIBITION") matchStage.saleMode = "EXHIBITION";
    else if (rawSaleMode === "SHOP") matchStage.saleMode = { $ne: "EXHIBITION" };

    const dailyResults = await Invoice.aggregate([
      { $match: matchStage },
      { $unwind: "$items" },
      {
        $lookup: {
          from: "items",
          localField: "items.itemId",
          foreignField: "_id",
          as: "itemDoc",
        },
      },
      {
        $addFields: {
          categoryName: {
            $ifNull: [
              { $arrayElemAt: ["$itemDoc.category", 0] },
              { $ifNull: ["$items.category", "General"] },
            ],
          },
        },
      },
      {
        $group: {
          _id: {
            date: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: { $ifNull: ["$invoiceDate", "$createdAt"] },
              },
            },
            category: "$categoryName",
          },
          totalQty: { $sum: { $ifNull: ["$items.quantity", "$items.qty", 1] } },
          totalRevenue: {
            $sum: {
              $ifNull: [
                "$items.total",
                "$items.amount",
                {
                  $multiply: [
                    { $ifNull: ["$items.sellingPrice", "$items.rate", 0] },
                    { $ifNull: ["$items.quantity", "$items.qty", 1] },
                  ],
                },
              ],
            },
          },
          items: {
            $push: {
              name: { $ifNull: ["$items.name", "$items.itemName", "Item"] },
              quantity: { $ifNull: ["$items.quantity", "$items.qty", 1] },
              qty: { $ifNull: ["$items.quantity", "$items.qty", 1] },
              price: { $ifNull: ["$items.sellingPrice", "$items.rate", 0] },
              revenue: {
                $ifNull: [
                  "$items.total",
                  "$items.amount",
                  {
                    $multiply: [
                      { $ifNull: ["$items.sellingPrice", "$items.rate", 0] },
                      { $ifNull: ["$items.quantity", "$items.qty", 1] },
                    ],
                  },
                ],
              },
              total: { $ifNull: ["$items.total", "$items.amount", 0] },
            },
          },
        },
      },
      { $sort: { "_id.date": -1, totalRevenue: -1 } },
      {
        $group: {
          _id: "$_id.date",
          categories: {
            $push: {
              category: "$_id.category",
              totalQty: "$totalQty",
              totalRevenue: "$totalRevenue",
              items: "$items",
            },
          },
          dayTotalRevenue: { $sum: "$totalRevenue" },
          dayTotalQty: { $sum: "$totalQty" },
        },
      },
      { $sort: { _id: -1 } },
      {
        $project: {
          date: "$_id",
          categories: 1,
          dayTotalRevenue: 1,
          dayTotalQty: 1,
          _id: 0,
        },
      },
    ]);

    const yearlyCategorySummary = await Invoice.aggregate([
      { $match: matchStage },
      { $unwind: "$items" },
      {
        $lookup: {
          from: "items",
          localField: "items.itemId",
          foreignField: "_id",
          as: "itemDoc",
        },
      },
      {
        $addFields: {
          categoryName: {
            $ifNull: [
              { $arrayElemAt: ["$itemDoc.category", 0] },
              { $ifNull: ["$items.category", "General"] },
            ],
          },
        },
      },
      {
        $group: {
          _id: "$categoryName",
          totalQty: { $sum: { $ifNull: ["$items.quantity", "$items.qty", 1] } },
          totalRevenue: {
            $sum: {
              $ifNull: [
                "$items.total",
                "$items.amount",
                {
                  $multiply: [
                    { $ifNull: ["$items.sellingPrice", "$items.rate", 0] },
                    { $ifNull: ["$items.quantity", "$items.qty", 1] },
                  ],
                },
              ],
            },
          },
        },
      },
      { $sort: { totalRevenue: -1 } },
      {
        $project: {
          category: "$_id",
          totalQty: 1,
          totalRevenue: 1,
          _id: 0,
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      data: dailyResults,
      dailyCategorySales: dailyResults,
      daily: dailyResults,
      yearlyCategorySummary,
      yearly: yearlyCategorySummary,
    });
  } catch (err) {
    console.error("Category sales error:", err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

