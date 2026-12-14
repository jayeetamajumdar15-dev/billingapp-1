import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Image,
  Modal,
  Alert,
  Linking,
  Platform,
} from "react-native";
import {
  Ionicons,
  MaterialIcons,
  FontAwesome5,
} from "@expo/vector-icons";
import { api } from "../config/api";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { shareBackendPdf, printTestSlip } from "../utils/receiptPdfGenerator";
import { getCachedData, setCachedData, getMemoryCachedData } from "../utils/localCache";
import { subscribeOfflineQueue, syncAllOfflineData } from "../utils/offlineQueue";
import {
  getActiveSaleMode,
  setActiveSaleMode,
  mergeItemsWithExhibitionOverrides,
  applyExhibitionInvoiceOverrides,
} from "../utils/exhibitionStore";
import { useResponsive, ResponsiveContainer } from "../utils/responsive";

export default function DashboardScreen({
  user,
  isActive = true,
  onOpenDrawer,
  onNavigateTab,
  onCreateInvoice,
  onEditInvoice,
}) {
  const { isWide, isDesktop, headerTopPadding } = useResponsive();
  const memDash = getMemoryCachedData("dashboard_stats");
  const [stats, setStats] = useState(memDash?.stats || null);
  const [recentTransactions, setRecentTransactions] = useState(memDash?.recentTransactions || []);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showBtGuide, setShowBtGuide] = useState(false);
  const [testingPrinter, setTestingPrinter] = useState(false);
  const [selectedBill, setSelectedBill] = useState(null);
  const [billLoading, setBillLoading] = useState(false);
  const [printerPaperSize, setPrinterPaperSize] = useState("2inch");
  const [pendingOffline, setPendingOffline] = useState([]);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [saleMode, setSaleModeState] = useState("SHOP");
  const [exhibitionItemsCount, setExhibitionItemsCount] = useState(0);
  const [txModeFilter, setTxModeFilter] = useState("ALL");

  useEffect(() => {
    const unsub = subscribeOfflineQueue((queue) => {
      setPendingOffline(Array.isArray(queue) ? queue : []);
    });
    return unsub;
  }, []);

  const handleSyncOfflineNow = async () => {
    if (syncingOffline) return;
    setSyncingOffline(true);
    try {
      const result = await syncAllOfflineData(api);
      if (result.itemsSynced > 0 || result.invoicesSynced > 0) {
        await fetchDashboardData();
      }
    } finally {
      setSyncingOffline(false);
    }
  };

  const executeDeleteInvoice = async (invoiceId) => {
    try {
      setLoading(true);
      const res = await api.invoices.delete(invoiceId);
      if (res && res.success) {
        setSelectedBill(null);
        if (Platform.OS === "web") {
          window.alert(res.message || "Invoice deleted successfully");
        } else {
          Alert.alert("Deleted", res.message || "Invoice deleted successfully");
        }
        await fetchDashboardData();
      } else {
        const msg = res?.message || "Failed to delete invoice";
        if (Platform.OS === "web") {
          window.alert(msg);
        } else {
          Alert.alert("Error", msg);
        }
      }
    } catch (err) {
      const msg = err.message || "Failed to delete invoice";
      if (Platform.OS === "web") {
        window.alert(msg);
      } else {
        Alert.alert("Error", msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteInvoice = (invoiceId, invoiceNum) => {
    if (Platform.OS === "web") {
      const confirmed = window.confirm(
        `Are you sure you want to permanently delete Bill #${invoiceNum}? This will restore product inventory.`
      );
      if (confirmed) {
        executeDeleteInvoice(invoiceId);
      }
      return;
    }
    Alert.alert(
      "Delete Invoice",
      `Are you sure you want to permanently delete Bill #${invoiceNum}? This will restore product inventory.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => executeDeleteInvoice(invoiceId),
        },
      ]
    );
  };

  const handleEditInvoice = async (tx) => {
    setSelectedBill(null);
    setBillLoading(true);
    try {
      const res = await api.invoices.getOne(tx._id);
      if (res && res.success && res.invoice) {
        if (onEditInvoice) onEditInvoice(res.invoice);
      } else {
        if (onEditInvoice) onEditInvoice(tx);
      }
    } catch {
      if (onEditInvoice) onEditInvoice(tx);
    } finally {
      setBillLoading(false);
    }
  };

  const refreshExhibitionCount = async () => {
    try {
      const cachedItems = await getCachedData("items_all");
      if (Array.isArray(cachedItems)) {
        const merged = await mergeItemsWithExhibitionOverrides(cachedItems);
        setExhibitionItemsCount(
          merged.filter((i) => i.itemType !== "RAW_MATERIAL" && i.isExhibitionAvailable === true).length
        );
      }
      const iRes = await api.items.getAll();
      if (iRes?.success && Array.isArray(iRes.items)) {
        const merged = await mergeItemsWithExhibitionOverrides(iRes.items);
        setExhibitionItemsCount(
          merged.filter((i) => i.itemType !== "RAW_MATERIAL" && i.isExhibitionAvailable === true).length
        );
      }
    } catch {}
  };

  const fetchDashboardData = async () => {
    const cached = await getCachedData("dashboard_stats");
    if (cached) {
      if (cached.stats) setStats(cached.stats);
      if (cached.recentTransactions) {
        const mergedCachedTx = await applyExhibitionInvoiceOverrides(cached.recentTransactions);
        setRecentTransactions(mergedCachedTx);
      }
    } else {
      setLoading(true);
    }
    const [res] = await Promise.all([api.dashboard.getStats(), refreshExhibitionCount()]);
    setLoading(false);
    setRefreshing(false);
    if (res && res.success) {
      const mergedTx = await applyExhibitionInvoiceOverrides(res.recentTransactions || []);
      let exhibTotal = Number(res.stats?.exhibitionSalesTotal || 0);
      let exhibCount = Number(res.stats?.exhibitionInvoiceCount || 0);
      let shopTotal = Number(res.stats?.shopSalesTotal || 0);
      let shopCount = Number(res.stats?.shopInvoiceCount || 0);
      if (exhibCount === 0 && mergedTx.some((tx) => tx.saleMode === "EXHIBITION")) {
        exhibTotal = mergedTx
          .filter((tx) => tx.saleMode === "EXHIBITION")
          .reduce((s, tx) => s + Number(tx.grandTotal || 0), 0);
        exhibCount = mergedTx.filter((tx) => tx.saleMode === "EXHIBITION").length;
        shopTotal = Math.max(0, Number(res.stats?.todaySalesTotal || 0) - exhibTotal);
        shopCount = Math.max(0, Number(res.stats?.todayInvoiceCount || 0) - exhibCount);
      }
      const nextStats = {
        ...res.stats,
        shopSalesTotal: shopTotal,
        shopInvoiceCount: shopCount,
        exhibitionSalesTotal: exhibTotal,
        exhibitionInvoiceCount: exhibCount,
      };
      setStats(nextStats);
      setRecentTransactions(mergedTx);
      setCachedData("dashboard_stats", {
        stats: nextStats,
        recentTransactions: mergedTx,
      });
    }
  };
  useEffect(() => {
    if (isActive) {
      getActiveSaleMode().then(setSaleModeState).catch(() => {});
      fetchDashboardData();
    }
  }, [isActive]);

  const handleToggleDashboardMode = async (nextMode) => {
    const saved = await setActiveSaleMode(nextMode);
    setSaleModeState(saved);
  };

  useEffect(() => {
    AsyncStorage.getItem("billFormatOptions").then((res) => {
      if (res) {
        try {
          const parsed = JSON.parse(res);
          if (parsed.paperWidth) setPrinterPaperSize(parsed.paperWidth);
        } catch { }
      }
    });
  }, []);
  const onRefresh = () => {
    setRefreshing(true);
    fetchDashboardData();
  };
  const handleTestSlip = async () => {
    setTestingPrinter(true);
    try {
      const storeData = {
        businessName: user?.businessName || "My Store",
        phone: user?.phone || "",
        address: user?.address || "",
        email: user?.email || "",
        gstin: user?.gstin || "",
      };
      await printTestSlip(storeData, { paperWidth: printerPaperSize }, "both");
    } catch (e) {
      Alert.alert("Printer Notice", e.message || "Could not launch print service");
    } finally {
      setTestingPrinter(false);
    }
  };
  return (
    <View style={{ flex: 1 }} className="flex-1 bg-slate-50">
      <View
        style={{ paddingTop: headerTopPadding, paddingHorizontal: isWide ? 16 : 12, backgroundColor: "#2563EB" }}
        className="pb-3.5 shadow-sm"
      >
        <ResponsiveContainer maxWidth={1200} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {!isWide ? (
          <TouchableOpacity onPress={onOpenDrawer} className="p-1">
            <Ionicons name="menu" size={26} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <View className="flex-row items-center">
            <Ionicons name="speedometer-outline" size={20} color="#BFDBFE" />
            <Text className="text-blue-100 text-xs font-bold ml-1.5 uppercase tracking-wider">
              Dashboard Overview
            </Text>
          </View>
        )}
        <View className="flex-row items-center flex-1 justify-center px-2">
          {user?.logo ? (
            <Image
              source={{ uri: user.logo }}
              style={{ width: 28, height: 28, borderRadius: 14, marginRight: 8, borderWidth: 1, borderColor: "#FFFFFF" }}
            />
          ) : (
            <Image
              source={require("../../assets/bistromate_logo.png")}
              style={{ width: 28, height: 28, borderRadius: 14, marginRight: 8, borderWidth: 1, borderColor: "#FFFFFF" }}
            />
          )}
          <Text className="text-white text-base font-black uppercase tracking-wider" numberOfLines={1}>
            {user?.businessName || "BISTROMATE"}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <TouchableOpacity
            onPress={() => setShowBtGuide(true)}
            className="bg-blue-700 p-1.5 rounded-full mr-1 items-center justify-center border border-blue-400"
          >
            <Ionicons name="bluetooth" size={19} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={onRefresh} className="p-1">
            <Ionicons name="sync" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        </ResponsiveContainer>
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: isWide ? 16 : 12, paddingTop: 12, paddingBottom: 72 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <ResponsiveContainer maxWidth={1200}>
          {pendingOffline.length > 0 ? (
            <View className="bg-blue-50 border border-blue-200 rounded-xl p-2.5 mb-2.5 flex-row items-center justify-between">
              <View className="flex-row items-center flex-1 pr-2">
                <View className="w-7 h-7 rounded-lg bg-blue-100 items-center justify-center mr-2">
                  <Ionicons name="cloud-offline-outline" size={16} color="#2563EB" />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-extrabold text-slate-900">
                    {pendingOffline.length} Offline Bill{pendingOffline.length > 1 ? "s" : ""} Pending Sync
                  </Text>
                  <Text className="text-[10px] text-slate-600 font-medium">
                    Auto-uploads when internet connects
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleSyncOfflineNow}
                disabled={syncingOffline}
                className="bg-blue-600 px-2.5 py-1.5 rounded-lg flex-row items-center"
              >
                {syncingOffline ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="cloud-upload-outline" size={13} color="#FFFFFF" />
                    <Text className="text-white text-[11px] font-bold ml-1">Sync</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : null}
          <View className="bg-white rounded-xl p-2.5 mb-2.5 border border-slate-200 flex-row items-center justify-between flex-wrap gap-2">
            <View className="flex-row items-center flex-1 mr-2">
              <View className={`w-8 h-8 rounded-lg items-center justify-center mr-2.5 ${saleMode === "EXHIBITION" ? "bg-blue-600" : "bg-blue-50 border border-blue-200"}`}>
                <Ionicons
                  name={saleMode === "EXHIBITION" ? "storefront" : "business-outline"}
                  size={16}
                  color={saleMode === "EXHIBITION" ? "#FFFFFF" : "#2563EB"}
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-extrabold text-slate-900" numberOfLines={1}>
                  {saleMode === "EXHIBITION" ? "Exhibition Mode Active" : "Normal Shop Mode"}
                </Text>
                <TouchableOpacity onPress={() => onNavigateTab && onNavigateTab("inventory")} activeOpacity={0.7}>
                  <Text className="text-[11px] font-semibold text-blue-600" numberOfLines={1}>
                    {exhibitionItemsCount} exhibition items enabled • Manage Menu
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            <View className="flex-row items-center gap-2">
              <View className="flex-row bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                {[
                  { id: "SHOP", label: "Shop" },
                  { id: "EXHIBITION", label: "Exhibition" },
                ].map((m) => {
                  const active = saleMode === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => handleToggleDashboardMode(m.id)}
                      className={`px-2.5 py-1 rounded-md ${active ? "bg-blue-600" : "bg-transparent"}`}
                    >
                      <Text className={`text-[11px] font-bold ${active ? "text-white" : "text-slate-600"}`}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                onPress={onCreateInvoice}
                className="bg-blue-600 px-2.5 py-1.5 rounded-lg flex-row items-center"
              >
                <Ionicons name="add" size={13} color="#FFFFFF" />
                <Text className="text-white text-[11px] font-bold ml-0.5">Bill</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={isWide ? { flexDirection: "row", gap: 12, alignItems: "stretch", marginBottom: 10 } : undefined}>
            <View
              style={isWide ? { flex: 1, marginBottom: 0 } : undefined}
              className="bg-white rounded-xl p-2.5 mb-2.5 border border-slate-200 flex-row items-center justify-between"
            >
              <View className="flex-row items-center flex-1 mr-2">
                <View className="w-9 h-9 rounded-lg bg-blue-600 items-center justify-center mr-2.5">
                  <Ionicons name="bluetooth" size={19} color="#FFFFFF" />
                </View>
                <View className="flex-1">
                  <View className="flex-row items-center">
                    <Text className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Thermal Printer
                    </Text>
                    <View className="ml-2 bg-blue-50 px-1.5 py-0.5 rounded-full flex-row items-center border border-blue-200">
                      <View className="w-1.5 h-1.5 rounded-full bg-blue-600 mr-1" />
                      <Text className="text-[9px] font-bold text-blue-700">Ready</Text>
                    </View>
                  </View>
                  <Text className="text-[11px] text-slate-500 font-medium mt-0.5">
                    58mm / 80mm Bluetooth printer
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-1.5">
                <TouchableOpacity
                  onPress={handleTestSlip}
                  disabled={testingPrinter}
                  className="bg-slate-100 border border-slate-200 px-2.5 py-1.5 rounded-lg flex-row items-center"
                >
                  {testingPrinter ? (
                    <ActivityIndicator size="small" color="#2563EB" />
                  ) : (
                    <>
                      <Ionicons name="print-outline" size={13} color="#0F172A" />
                      <Text className="text-slate-900 text-[11px] font-bold ml-1">Test</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setShowBtGuide(true)}
                  className="bg-blue-600 px-2.5 py-1.5 rounded-lg flex-row items-center"
                >
                  <Ionicons name="bluetooth-outline" size={13} color="#FFFFFF" />
                  <Text className="text-white text-[11px] font-bold ml-1">Connect</Text>
                </TouchableOpacity>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => (onNavigateTab ? onNavigateTab("reports") : onRefresh())}
              activeOpacity={0.85}
              style={isWide ? { flex: 1.4, marginBottom: 0 } : undefined}
              className="bg-white rounded-xl p-3 mb-2.5 border border-slate-200"
            >
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Reports Overview
                </Text>
                <View className="flex-row items-center">
                  <Text className="text-xs font-bold text-blue-600 mr-1">
                    Check Reports
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#2563EB" />
                </View>
              </View>
              <View className="flex-row justify-between items-center">
                <View>
                  <Text className="text-xs text-slate-500">Today Sales</Text>
                  <Text className="text-xl font-black text-slate-900">
                    Rs. {stats?.todaySalesTotal || 0}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-xs text-slate-500">Invoices</Text>
                  <Text className="text-base font-bold text-blue-600">
                    {stats?.todayInvoiceCount || 0} bills
                  </Text>
                </View>
              </View>
              <View className="flex-row gap-1.5 mt-2 pt-2 border-t border-slate-100">
                <View className="flex-1 bg-blue-50 p-1.5 rounded-lg border border-blue-200">
                  <Text className="text-[10px] text-slate-600">Regular</Text>
                  <Text className="text-xs font-bold text-blue-700">
                    {stats?.regularCustomers || 0} active
                  </Text>
                </View>
                <View className="flex-1 bg-slate-100 p-1.5 rounded-lg border border-slate-200">
                  <Text className="text-[10px] text-slate-600">Udhar</Text>
                  <Text className="text-xs font-bold text-slate-900">
                    Rs. {stats?.totalReceivable || 0}
                  </Text>
                </View>
                <View className="flex-1 bg-slate-50 p-2 rounded-lg border border-slate-200">
                  <Text className="text-[10px] text-slate-600">Low Stock</Text>
                  <Text className="text-xs font-bold text-slate-900">
                    {stats?.lowStockCount || 0} items
                  </Text>
                </View>
              </View>
              <View className="flex-row gap-1.5 mt-1.5">
                <View className="flex-1 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200 flex-row items-center justify-between">
                  <Text className="text-[10px] font-bold text-slate-600">Shop ({stats?.shopInvoiceCount || 0})</Text>
                  <Text className="text-[11px] font-extrabold text-slate-900">Rs. {stats?.shopSalesTotal || 0}</Text>
                </View>
                <View className="flex-1 bg-blue-50 px-2 py-1 rounded-lg border border-blue-200 flex-row items-center justify-between">
                  <Text className="text-[10px] font-bold text-blue-700">Exhibition ({stats?.exhibitionInvoiceCount || 0})</Text>
                  <Text className="text-[11px] font-extrabold text-blue-700">Rs. {stats?.exhibitionSalesTotal || 0}</Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>
          <View className="flex-row items-center justify-between mb-2 px-1 flex-wrap gap-2">
            <View>
              <Text className="text-xs font-extrabold text-gray-700 uppercase tracking-widest">
                Today's Sale Transactions
              </Text>
              <Text className="text-[10px] text-gray-400">
                Resets daily at midnight • Full history in Reports
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <View className="flex-row bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                {[
                  { id: "ALL", label: "All" },
                  { id: "SHOP", label: "Shop" },
                  { id: "EXHIBITION", label: "Exhib" },
                ].map((f) => {
                  const active = txModeFilter === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      onPress={() => setTxModeFilter(f.id)}
                      className={`px-2 py-0.5 rounded-md ${active ? "bg-blue-600" : "bg-transparent"}`}
                    >
                      <Text className={`text-[10px] font-bold ${active ? "text-white" : "text-slate-600"}`}>
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View className="bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                <Text className="text-[10px] font-bold text-blue-700">
                  {recentTransactions.filter((t) => txModeFilter === "ALL" ? true : txModeFilter === "EXHIBITION" ? t.saleMode === "EXHIBITION" : t.saleMode !== "EXHIBITION").length} today
                </Text>
              </View>
            </View>
          </View>
          {loading && !refreshing ? (
            <View className="py-12 items-center">
              <ActivityIndicator size="small" color="#2563EB" />
            </View>
          ) : recentTransactions.filter((t) => txModeFilter === "ALL" ? true : txModeFilter === "EXHIBITION" ? t.saleMode === "EXHIBITION" : t.saleMode !== "EXHIBITION").length === 0 ? (
            <TouchableOpacity
              onPress={onCreateInvoice}
              activeOpacity={0.8}
              className="bg-white rounded-2xl p-8 items-center justify-center border border-gray-200 active:bg-blue-50"
            >
              <FontAwesome5 name="file-invoice-dollar" size={36} color="#2563EB" />
              <Text className="text-gray-700 font-bold text-sm mt-3">
                {txModeFilter === "EXHIBITION" ? "No exhibition sales recorded yet today" : "No sales recorded yet today"}
              </Text>
              <Text className="text-gray-400 text-center text-xs mt-1">
                Recent transactions reset fresh daily. Past invoices are safely stored in Reports -> Sales.
              </Text>
              <Text className="text-blue-600 font-bold text-xs mt-2">
                Tap here or "+ Sale Invoice" below to create today's first bill!
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={isWide ? { flexDirection: "row", flexWrap: "wrap", gap: 12 } : undefined}>
              {recentTransactions
                .filter((t) => txModeFilter === "ALL" ? true : txModeFilter === "EXHIBITION" ? t.saleMode === "EXHIBITION" : t.saleMode !== "EXHIBITION")
                .map((tx) => (
                <TouchableOpacity
                  key={tx._id}
                  activeOpacity={0.8}
                  style={isWide ? { width: isDesktop ? "48.9%" : "48.6%", marginBottom: 0 } : undefined}
                  onPress={async () => {
                    if (tx.isOfflinePending || String(tx._id).startsWith("offline_")) {
                      setSelectedBill(tx);
                      return;
                    }
                    setBillLoading(true);
                    try {
                      const res = await api.invoices.getOne(tx._id);
                      if (res && res.success && res.invoice) {
                        setSelectedBill(res.invoice);
                      } else {
                        setSelectedBill(tx);
                      }
                    } catch {
                      setSelectedBill(tx);
                    } finally {
                      setBillLoading(false);
                    }
                  }}
                  className="bg-white rounded-xl p-2.5 mb-2 border border-slate-200 flex-row items-center justify-between active:bg-blue-50"
                >
                  <View className="flex-1 pr-2">
                    <View className="flex-row items-center">
                      <Text className="text-[13px] font-extrabold text-slate-900 mr-2">
                        {tx.partyName || "Cash Sale"}
                      </Text>
                      {tx.isOfflinePending ? (
                        <View className="bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded mr-1">
                          <Text className="text-[9px] font-bold text-blue-700">
                            Offline
                          </Text>
                        </View>
                      ) : null}
                      {tx.isRegularCustomer ? (
                        <View className="bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded mr-1">
                          <Text className="text-[9px] font-bold text-blue-700">
                            Regular
                          </Text>
                        </View>
                      ) : null}
                      {tx.saleMode === "EXHIBITION" ? (
                        <View className="bg-blue-600 px-1.5 py-0.2 rounded">
                          <Text className="text-[9px] font-bold text-white">
                            Exhibition
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text className="text-[11px] text-slate-500 mt-0.5 font-bold">
                      Bill #{tx.invoiceNumber} • {new Date(tx.invoiceDate || tx.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                    {tx.items && tx.items.length > 0 ? (
                      <Text className="text-xs text-slate-700 font-semibold mt-0.5" numberOfLines={1}>
                        {tx.items.map((it) => `${it.name || it.itemName} (x${it.quantity || it.qty || 1})`).join(", ")}
                      </Text>
                    ) : null}
                    <View className="flex-row items-center gap-1.5 mt-1.5">
                      <View
                        className={`px-2 py-0.5 rounded border ${tx.paymentMode === "CASH"
                          ? "bg-slate-100 border-slate-200"
                          : "bg-blue-50 border-blue-200"
                          }`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${tx.paymentMode === "CASH"
                            ? "text-slate-800"
                            : "text-blue-700"
                            }`}
                        >
                          {tx.paymentMode}
                        </Text>
                      </View>
                      <Text className="text-[10px] text-blue-600 font-bold">Details -&gt;</Text>
                    </View>
                  </View>
                  <View className="items-end justify-between ml-2">
                    <Text className="text-sm font-black text-slate-900 mb-1">
                      Rs. {tx.grandTotal}
                    </Text>
                    <View className="flex-row items-center gap-1.5">
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation && e.stopPropagation();
                          handleEditInvoice(tx);
                        }}
                        className="bg-blue-50 border border-blue-200 px-2 py-1 rounded-lg flex-row items-center"
                      >
                        <Ionicons name="create-outline" size={12} color="#2563EB" />
                        <Text className="text-blue-700 text-[11px] font-bold ml-1">Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation && e.stopPropagation();
                          handleDeleteInvoice(tx._id, tx.invoiceNumber);
                        }}
                        className="bg-slate-100 border border-slate-200 px-2 py-1 rounded-lg flex-row items-center"
                      >
                        <Ionicons name="trash-outline" size={12} color="#0F172A" />
                        <Text className="text-slate-900 text-[11px] font-bold ml-1">Del</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ResponsiveContainer>
      </ScrollView>
      <View
        pointerEvents="box-none"
        style={{ position: "absolute", bottom: 16, left: 0, right: 0, alignItems: "center", zIndex: 50, elevation: 8 }}
      >
        <TouchableOpacity
          onPress={onCreateInvoice}
          activeOpacity={0.85}
          className="bg-blue-600 px-8 py-3.5 rounded-full shadow-lg shadow-blue-600/40 flex-row items-center border border-blue-400"
        >
          <Ionicons name="add" size={22} color="#FFFFFF" />
          <Text className="text-white font-extrabold text-sm ml-1.5 uppercase tracking-wider">
            Sale Invoice
          </Text>
        </TouchableOpacity>
      </View>
      {billLoading && (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.3)", justifyContent: "center", alignItems: "center", zIndex: 999 }}>
          <View style={{ backgroundColor: "#FFFFFF", borderRadius: 16, padding: 24, alignItems: "center" }}>
            <ActivityIndicator size="large" color="#2563EB" />
            <Text style={{ marginTop: 10, fontWeight: "bold", color: "#374151" }}>Loading Bill...</Text>
          </View>
        </View>
      )}

      <Modal visible={!!selectedBill} animationType="slide" transparent={true} onRequestClose={() => setSelectedBill(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: isWide ? "center" : "flex-end", alignItems: isWide ? "center" : "stretch", padding: isWide ? 24 : 0 }}>
          {!isWide && (
            <TouchableOpacity
              style={{ flex: 1 }}
              activeOpacity={1}
              onPress={() => setSelectedBill(null)}
            />
          )}
          <View style={{ backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: isWide ? 24 : 0, borderBottomRightRadius: isWide ? 24 : 0, height: isWide ? "auto" : "82%", maxHeight: "90%", width: "100%", maxWidth: isWide ? 560 : undefined, display: "flex", flexDirection: "column" }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" }}>
              <View>
                <Text style={{ fontSize: 17, fontWeight: "900", color: "#111827" }}>Bill #{selectedBill?.invoiceNumber}</Text>
                <Text style={{ fontSize: 11, color: "#6B7280", marginTop: 2 }}>
                  {selectedBill?.invoiceDate ? new Date(selectedBill.invoiceDate).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedBill(null)} style={{ padding: 6 }}>
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }} showsVerticalScrollIndicator={true}>
              {selectedBill?.partyName ? (
                <View style={{ backgroundColor: "#EFF6FF", borderRadius: 12, padding: 12, marginBottom: 12, flexDirection: "row", alignItems: "center" }}>
                  <Ionicons name="person-circle-outline" size={20} color="#2563EB" />
                  <View style={{ marginLeft: 8 }}>
                    <Text style={{ fontWeight: "800", color: "#1E40AF", fontSize: 13 }}>{selectedBill.partyName}</Text>
                    {selectedBill.partyPhone ? <Text style={{ color: "#3B82F6", fontSize: 11 }}>{selectedBill.partyPhone}</Text> : null}
                  </View>
                </View>
              ) : null}

              <View style={{ backgroundColor: "#F9FAFB", borderRadius: 12, overflow: "hidden", marginBottom: 12, borderWidth: 1, borderColor: "#E5E7EB" }}>
                <View style={{ flexDirection: "row", backgroundColor: "#2563EB", paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ flex: 3, color: "#FFFFFF", fontSize: 11, fontWeight: "800" }}>Item</Text>
                  <Text style={{ flex: 1, color: "#FFFFFF", fontSize: 11, fontWeight: "800", textAlign: "center" }}>Qty</Text>
                  <Text style={{ flex: 1.5, color: "#FFFFFF", fontSize: 11, fontWeight: "800", textAlign: "right" }}>Amount</Text>
                </View>
                {(selectedBill?.items || []).length === 0 ? (
                  <View style={{ padding: 14, alignItems: "center" }}>
                    <Text style={{ color: "#9CA3AF", fontSize: 12 }}>No items recorded for this bill.</Text>
                  </View>
                ) : (
                  (selectedBill?.items || []).map((it, idx) => {
                    const price = Number(it.sellingPrice || it.price || it.rate || 0);
                    const qty = Number(it.quantity || it.qty || 1);
                    const total = Number(it.total || it.amount || (price * qty) || 0);
                    return (
                      <View key={idx} style={{ flexDirection: "row", paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#F3F4F6", backgroundColor: idx % 2 === 0 ? "#FFFFFF" : "#F9FAFB", alignItems: "center" }}>
                        <View style={{ flex: 3, paddingRight: 4 }}>
                          <Text style={{ fontSize: 12, color: "#111827", fontWeight: "700" }} numberOfLines={2}>
                            {it.name || it.itemName || "Item"}
                          </Text>
                          {price > 0 ? (
                            <Text style={{ fontSize: 10, color: "#6B7280", marginTop: 1 }}>
                              Rs. {price} / {it.unit || "unit"}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={{ flex: 1, fontSize: 12, color: "#374151", fontWeight: "600", textAlign: "center" }}>{qty}</Text>
                        <Text style={{ flex: 1.5, fontSize: 12, color: "#111827", fontWeight: "800", textAlign: "right" }}>Rs. {total.toLocaleString("en-IN")}</Text>
                      </View>
                    );
                  })
                )}
              </View>

              <View style={{ backgroundColor: "#F9FAFB", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#E5E7EB", marginBottom: 16 }}>
                {selectedBill?.subtotal ? (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                    <Text style={{ color: "#6B7280", fontSize: 12 }}>Subtotal</Text>
                    <Text style={{ color: "#374151", fontWeight: "600", fontSize: 12 }}>Rs. {Number(selectedBill.subtotal || 0).toLocaleString("en-IN")}</Text>
                  </View>
                ) : null}
                {selectedBill?.discountTotal > 0 ? (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                    <Text style={{ color: "#059669", fontSize: 12 }}>Discount</Text>
                    <Text style={{ color: "#059669", fontWeight: "600", fontSize: 12 }}>- Rs. {Number(selectedBill.discountTotal || 0).toLocaleString("en-IN")}</Text>
                  </View>
                ) : null}
                {selectedBill?.taxTotal > 0 ? (
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                    <Text style={{ color: "#6B7280", fontSize: 12 }}>GST / Tax</Text>
                    <Text style={{ color: "#374151", fontWeight: "600", fontSize: 12 }}>Rs. {Number(selectedBill.taxTotal || 0).toLocaleString("en-IN")}</Text>
                  </View>
                ) : null}
                <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#E5E7EB", paddingTop: 10, marginTop: 4 }}>
                  <Text style={{ color: "#111827", fontSize: 15, fontWeight: "900" }}>Total</Text>
                  <Text style={{ color: "#2563EB", fontSize: 15, fontWeight: "900" }}>Rs. {Number(selectedBill?.grandTotal || 0).toLocaleString("en-IN")}</Text>
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                  <Text style={{ color: "#6B7280", fontSize: 11 }}>Payment</Text>
                  <Text style={{ color: "#374151", fontSize: 11, fontWeight: "700" }}>{selectedBill?.paymentMode || "CASH"}</Text>
                </View>
              </View>

              <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
                <TouchableOpacity
                  onPress={() => {
                    const inv = selectedBill;
                    handleEditInvoice(inv);
                  }}
                  style={{ flex: 1, backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE", borderRadius: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
                >
                  <Ionicons name="create-outline" size={16} color="#2563EB" />
                  <Text style={{ color: "#1D4ED8", fontWeight: "800", fontSize: 13, marginLeft: 6 }}>Edit Bill</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleDeleteInvoice(selectedBill._id, selectedBill.invoiceNumber)}
                  style={{ flex: 1, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", borderRadius: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
                >
                  <Ionicons name="trash-outline" size={16} color="#DC2626" />
                  <Text style={{ color: "#DC2626", fontWeight: "800", fontSize: 13, marginLeft: 6 }}>Delete Bill</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={async () => {
                  if (selectedBill) await shareBackendPdf(selectedBill, `Invoice_${selectedBill.invoiceNumber || selectedBill._id}.pdf`);
                }}
                style={{ backgroundColor: "#25D366", borderRadius: 14, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
              >
                <FontAwesome5 name="whatsapp" size={16} color="#FFFFFF" />
                <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 14, marginLeft: 8 }}>Share Bill on WhatsApp</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showBtGuide} animationType="slide" transparent={true}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" }}>
          <View style={{ backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 }}>
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center">
                <View className="w-8 h-8 rounded-full bg-blue-100 items-center justify-center mr-2">
                  <Ionicons name="bluetooth" size={18} color="#2563EB" />
                </View>
                <Text className="text-base font-extrabold text-gray-900">
                  Connect Bluetooth Printer
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowBtGuide(false)}>
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>
            <View className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 mb-3">
              <Text className="text-xs font-bold text-blue-900 mb-1">
                How to Connect VEER B41 Thermal Printer:
              </Text>
              <Text className="text-xs text-blue-800 leading-5">
                1. <Text className="font-bold">Turn ON</Text> your VEER B41 printer (power on).{"\n"}
                2. Open phone <Text className="font-bold">Settings -> Bluetooth</Text>, scan & pair with <Text className="font-bold">B41</Text> (PIN is <Text className="font-bold">1234</Text> or <Text className="font-bold">0000</Text>).{"\n"}
                3. Because VEER B41 uses Bluetooth (not Wi-Fi), install the free <Text className="font-bold">RawBT Driver</Text> below to stop "Searching for printers" and print in 1 tap!
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => Linking.openURL("https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter")}
              className="bg-emerald-600 py-2.5 rounded-xl flex-row items-center justify-center mb-3 shadow-xs"
            >
              <Ionicons name="download-outline" size={16} color="#FFFFFF" />
              <Text className="text-white text-xs font-bold ml-1.5">
                Install VEER B41 Driver (RawBT on Play Store)
              </Text>
            </TouchableOpacity>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={handleTestSlip}
                disabled={testingPrinter}
                className="flex-1 bg-blue-600 py-3 rounded-xl items-center flex-row justify-center shadow-sm"
              >
                {testingPrinter ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="print" size={16} color="#FFFFFF" />
                    <Text className="text-white text-xs font-bold ml-1.5">
                      Send Test Print Slip
                    </Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setShowBtGuide(false);
                  if (onNavigateTab) onNavigateTab("settings");
                }}
                className="flex-1 bg-gray-100 py-3 rounded-xl items-center flex-row justify-center border border-gray-200"
              >
                <Ionicons name="settings-outline" size={16} color="#374151" />
                <Text className="text-gray-800 text-xs font-bold ml-1.5">
                  Printer Settings
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              onPress={() => setShowBtGuide(false)}
              className="mt-3 py-2 items-center"
            >
              <Text className="text-gray-500 font-bold text-xs">Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}