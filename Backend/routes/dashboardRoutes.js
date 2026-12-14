import express from "express";
import Invoice from "../models/Invoice.js";
import Party from "../models/Party.js";
import Item from "../models/Item.js";
import { protect } from "../middleware/authMiddleware.js";
import { getCache, setCache } from "../services/cacheService.js";

const router = express.Router();

router.use(protect);

router.get("/stats", async (req, res) => {
  try {
    const userId = req.user._id;
    const rawSaleMode = String(req.query.saleMode || "ALL").trim().toUpperCase();
    const saleModeFilter =
      rawSaleMode === "EXHIBITION"
        ? { saleMode: "EXHIBITION" }
        : rawSaleMode === "SHOP"
        ? { saleMode: { $ne: "EXHIBITION" } }
        : {};
    const cacheKey = `${userId}:dashboard:stats:${rawSaleMode}`;
    const cached = getCache(cacheKey);
    if (cached) return res.status(200).json(cached);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const [
      todayInvoices,
      recentTransactions,
      partyStats,
      lowStockCount,
      allTimeInvoicesCount,
    ] = await Promise.all([
      Invoice.find({
        userId,
        ...saleModeFilter,
        invoiceDate: { $gte: startOfToday, $lte: endOfToday },
      })
        .select("grandTotal paymentMode saleMode")
        .lean(),

      Invoice.find({
        userId,
        ...saleModeFilter,
        $or: [
          { invoiceDate: { $gte: startOfToday, $lte: endOfToday } },
          { createdAt: { $gte: startOfToday, $lte: endOfToday } },
        ],
      })
        .sort({ invoiceDate: -1, createdAt: -1 })
        .limit(50)
        .select(
          "invoiceNumber partyName partyPhone paymentMode saleMode grandTotal subtotal discountTotal taxTotal roundOff items notes invoiceDate createdAt isRegularCustomer cashAmount upiAmount partyId regularDiscountAppliedPercent freebieItemGiven"
        )
        .lean(),

      Party.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            totalCustomers: {
              $sum: { $cond: [{ $eq: ["$type", "customer"] }, 1, 0] },
            },
            regularCustomers: {
              $sum: { $cond: ["$isRegular", 1, 0] },
            },
            totalReceivable: {
              $sum: { $cond: [{ $gt: ["$balance", 0] }, "$balance", 0] },
            },
          },
        },
      ]),

      Item.countDocuments({
        userId,
        $expr: { $lte: ["$stock", "$lowStockThreshold"] },
      }),

      Invoice.countDocuments({ userId }),
    ]);

    let todaySalesTotal = 0;
    let shopSalesTotal = 0;
    let shopInvoiceCount = 0;
    let exhibitionSalesTotal = 0;
    let exhibitionInvoiceCount = 0;
    const paymentBreakdown = {
      CASH: 0,
      UPI: 0,
      "UPI/CASH": 0,
      BANK: 0,
      CHEQUE: 0,
      CREDIT: 0,
    };

    for (const inv of todayInvoices) {
      const gt = inv.grandTotal || 0;
      todaySalesTotal += gt;
      if (inv.saleMode === "EXHIBITION") {
        exhibitionSalesTotal += gt;
        exhibitionInvoiceCount += 1;
      } else {
        shopSalesTotal += gt;
        shopInvoiceCount += 1;
      }
      if (inv.paymentMode === "UPI/CASH") {
        paymentBreakdown["UPI/CASH"] += gt;
        paymentBreakdown.CASH += inv.cashAmount || 0;
        paymentBreakdown.UPI += inv.upiAmount || 0;
      } else if (paymentBreakdown[inv.paymentMode] !== undefined) {
        paymentBreakdown[inv.paymentMode] += gt;
      }
    }

    const pStat = partyStats[0] || {
      totalCustomers: 0,
      regularCustomers: 0,
      totalReceivable: 0,
    };

    const payload = {
      success: true,
      stats: {
        todaySalesTotal,
        todayInvoiceCount: todayInvoices.length,
        shopSalesTotal,
        shopInvoiceCount,
        exhibitionSalesTotal,
        exhibitionInvoiceCount,
        paymentBreakdown,
        totalReceivable: pStat.totalReceivable,
        totalCustomers: pStat.totalCustomers,
        regularCustomers: pStat.regularCustomers,
        lowStockCount,
        allTimeInvoicesCount,
      },
      recentTransactions,
    };
    setCache(cacheKey, payload, 15000);
    return res.status(200).json(payload);
  } catch (error) {
    console.error("Dashboard stats error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load dashboard statistics",
      error: error.message,
    });
  }
});

export default router;
