import mongoose from "mongoose";
import Invoice from "../models/Invoice.js";

export function normalizePartyPhone(val) {
  const digits = (val || "").toString().replace(/[^0-9]/g, "");
  const clean = digits.length >= 10 ? digits.slice(-10) : digits;
  return clean && clean !== "0000000000" && clean.length === 10 ? clean : "";
}

export async function enrichPartiesWithInvoiceStats(userId, parties = []) {
  if (!Array.isArray(parties) || parties.length === 0) {
    return [];
  }

  const userObjectId = mongoose.Types.ObjectId.isValid(userId)
    ? new mongoose.Types.ObjectId(userId)
    : userId;

  const partyIdSet = new Set();
  const phoneToPartyId = new Map();

  for (const p of parties) {
    const pid = p?._id ? String(p._id) : "";
    if (!pid) continue;
    partyIdSet.add(pid);

    const ph = normalizePartyPhone(p.phone);
    const wa = normalizePartyPhone(p.whatsappNumber);
    if (ph && !phoneToPartyId.has(ph)) phoneToPartyId.set(ph, pid);
    if (wa && !phoneToPartyId.has(wa)) phoneToPartyId.set(wa, pid);
  }

  const invoiceStats = await Invoice.aggregate([
    { $match: { userId: userObjectId } },
    {
      $group: {
        _id: {
          partyId: "$partyId",
          partyPhone: { $ifNull: ["$partyPhone", ""] },
        },
        count: { $sum: 1 },
        totalSpent: { $sum: { $ifNull: ["$grandTotal", 0] } },
        lastVisitDate: { $max: { $ifNull: ["$invoiceDate", "$createdAt"] } },
      },
    },
  ]);

  const statsByPartyId = new Map();
  const addStat = (pid, group) => {
    if (!pid) return;
    const cur = statsByPartyId.get(pid) || {
      count: 0,
      totalSpent: 0,
      lastVisitDate: null,
    };
    cur.count += Number(group.count || 0);
    cur.totalSpent += Number(group.totalSpent || 0);
    if (group.lastVisitDate) {
      const d = new Date(group.lastVisitDate);
      if (!Number.isNaN(d.getTime()) && (!cur.lastVisitDate || d > cur.lastVisitDate)) {
        cur.lastVisitDate = d;
      }
    }
    statsByPartyId.set(pid, cur);
  };

  for (const grp of invoiceStats) {
    const rawPid = grp._id?.partyId ? String(grp._id.partyId) : "";
    if (rawPid && partyIdSet.has(rawPid)) {
      addStat(rawPid, grp);
      continue;
    }
    const normPhone = normalizePartyPhone(grp._id?.partyPhone);
    if (normPhone && phoneToPartyId.has(normPhone)) {
      addStat(phoneToPartyId.get(normPhone), grp);
    }
  }

  return parties.map((p) => {
    const pid = p?._id ? String(p._id) : "";
    const invStat = pid ? statsByPartyId.get(pid) : null;
    const storedVisits = Math.max(0, Number(p.visitCount ?? 0) || 0);
    const storedSpent = Math.max(0, Number(p.totalSpent ?? 0) || 0);

    const hasInvoices = Boolean(invStat && invStat.count > 0);
    const exactVisits = hasInvoices ? invStat.count : storedVisits;
    const exactSpent = hasInvoices
      ? Math.round(invStat.totalSpent * 100) / 100
      : Math.round(storedSpent * 100) / 100;
    const exactLastVisit = hasInvoices
      ? invStat.lastVisitDate || p.lastVisitDate || null
      : p.lastVisitDate || null;

    return {
      ...p,
      visitCount: exactVisits,
      totalSpent: exactSpent,
      lastVisitDate: exactLastVisit,
    };
  });
}
