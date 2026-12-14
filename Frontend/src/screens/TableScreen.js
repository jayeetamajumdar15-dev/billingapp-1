import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import {
  Ionicons,
  MaterialCommunityIcons,
  FontAwesome5,
} from "@expo/vector-icons";
import { api } from "../config/api";
import { useResponsive, ResponsiveContainer } from "../utils/responsive";
import { THEME } from "../config/theme";
import ScreenHeader from "../components/ScreenHeader";
import DynamicUpiQrModal from "../components/DynamicUpiQrModal";

const STATUS_CONFIG = {
  AVAILABLE: {
    label: "Available",
    accent: "#059669",
    cardBg: "#FFFFFF",
    cardBorder: "#E2E8F0",
    badgeBg: "#ECFDF5",
    badgeBorder: "#A7F3D0",
    badgeText: "#047857",
  },
  OCCUPIED: {
    label: "Occupied",
    accent: "#2563EB",
    cardBg: "#F8FAFF",
    cardBorder: "#93C5FD",
    badgeBg: "#2563EB",
    badgeBorder: "#2563EB",
    badgeText: "#FFFFFF",
  },
  BILLED: {
    label: "Billed",
    accent: "#4F46E5",
    cardBg: "#F5F7FF",
    cardBorder: "#A5B4FC",
    badgeBg: "#EEF2FF",
    badgeBorder: "#C7D2FE",
    badgeText: "#4338CA",
  },
  RESERVED: {
    label: "Reserved",
    accent: "#D97706",
    cardBg: "#FFFDF5",
    cardBorder: "#FCD34D",
    badgeBg: "#FFFBEB",
    badgeBorder: "#FDE68A",
    badgeText: "#B45309",
  },
};

export default function TableScreen({
  user,
  isActive = true,
  onOpenDrawer,
  onBack,
  onStartTableOrder,
  onStartOrder,
}) {
  const { width, isWide } = useResponsive();
  const tableCols = width >= 1150 ? 4 : width >= 768 ? 3 : 2;

  const [areas, setAreas] = useState([]);
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedAreaId, setSelectedAreaId] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");

  const [activeTable, setActiveTable] = useState(null);

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [targetTableId, setTargetTableId] = useState("");
  const [transferring, setTransferring] = useState(false);

  const [showReserveModal, setShowReserveModal] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestTime, setGuestTime] = useState("");

  const [showTableModal, setShowTableModal] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [tableFormNo, setTableFormNo] = useState("");
  const [tableFormAreaId, setTableFormAreaId] = useState("");
  const [tableFormCapacity, setTableFormCapacity] = useState("4");
  const [tableFormShape, setTableFormShape] = useState("square");
  const [savingTable, setSavingTable] = useState(false);

  const [showAreaModal, setShowAreaModal] = useState(false);
  const [editingArea, setEditingArea] = useState(null);
  const [areaFormName, setAreaFormName] = useState("");
  const [areaFormRate, setAreaFormRate] = useState("0");
  const [areaFormCode, setAreaFormCode] = useState("");
  const [areaFormColor, setAreaFormColor] = useState("#2563EB");
  const [savingArea, setSavingArea] = useState(false);

  const [showQrModal, setShowQrModal] = useState(false);

  const showNotice = (title, message) => {
    if (Platform.OS === "web") {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const confirmAction = (title, message, confirmLabel, onConfirm) => {
    if (Platform.OS === "web") {
      if (window.confirm(`${title}\n\n${message}`)) {
        onConfirm();
      }
      return;
    }
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      { text: confirmLabel, style: "destructive", onPress: onConfirm },
    ]);
  };

  const fetchAreasAndTables = useCallback(async () => {
    try {
      setLoading(true);
      const [areaRes, tableRes] = await Promise.all([
        api.tables.getAreas(),
        api.tables.getAll(),
      ]);
      if (areaRes.success && Array.isArray(areaRes.areas)) {
        setAreas(areaRes.areas);
      }
      if (tableRes.success && Array.isArray(tableRes.tables)) {
        setTables(tableRes.tables);
      }
    } catch (err) {
      console.warn("Failed to fetch tables:", err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isActive) {
      fetchAreasAndTables();
    }
  }, [isActive, fetchAreasAndTables]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAreasAndTables();
  };

  const filteredTables = useMemo(
    () =>
      tables.filter((t) => {
        const matchesArea =
          selectedAreaId === "ALL" ||
          (t.areaId && (t.areaId._id === selectedAreaId || t.areaId === selectedAreaId));
        const matchesStatus = selectedStatus === "ALL" || t.status === selectedStatus;
        return matchesArea && matchesStatus;
      }),
    [tables, selectedAreaId, selectedStatus]
  );

  const availableCount = tables.filter((t) => t.status === "AVAILABLE").length;
  const occupiedCount = tables.filter((t) => t.status === "OCCUPIED").length;
  const billedCount = tables.filter((t) => t.status === "BILLED").length;
  const reservedCount = tables.filter((t) => t.status === "RESERVED").length;
  const liveFloorTotal = tables
    .filter((t) => t.status === "OCCUPIED" || t.status === "BILLED")
    .reduce((sum, t) => sum + (Number(t.runningTotal) || 0), 0);

  const handleTablePress = (table) => {
    setActiveTable(table);
  };

  const handleStartOrderFromTable = (table) => {
    setActiveTable(null);
    const startFn = onStartTableOrder || onStartOrder;
    if (startFn) {
      startFn(table);
    }
  };

  const handleSettleTable = async (table) => {
    confirmAction(
      "Settle & Vacate Table",
      `Are you sure you want to settle Table ${table.tableNo} and mark it available?`,
      "Settle Table",
      async () => {
        const res = await api.tables.settle(table._id);
        if (res.success) {
          setActiveTable(null);
          fetchAreasAndTables();
        } else {
          showNotice("Error", res.message || "Failed to settle table");
        }
      }
    );
  };

  const handleDeleteTable = (table) => {
    if (!table) return;
    if (table.status === "OCCUPIED" || table.status === "BILLED") {
      showNotice("Cannot Delete", "This table has an active order. Please settle or transfer it first.");
      return;
    }
    confirmAction(
      "Delete Table",
      `Are you sure you want to delete Table ${table.tableNo}?`,
      "Delete",
      async () => {
        const res = await api.tables.delete(table._id);
        if (res.success) {
          setActiveTable(null);
          setShowTableModal(false);
          fetchAreasAndTables();
        } else {
          showNotice("Error", res.message || "Failed to delete table");
        }
      }
    );
  };

  const handleClearAllTables = () => {
    confirmAction(
      "Remove All Tables",
      "Are you sure you want to remove all tables and areas? This will give you a completely clean, empty layout.",
      "Clear All",
      async () => {
        const res = await api.tables.clearAll();
        if (res.success) {
          setActiveTable(null);
          fetchAreasAndTables();
          showNotice("Cleared", "All tables and areas have been removed.");
        } else {
          showNotice("Notice", res.message || "Could not clear tables");
        }
      }
    );
  };

  const handleExecuteTransfer = async () => {
    if (!activeTable || !targetTableId) {
      showNotice("Required", "Please choose a destination table");
      return;
    }
    setTransferring(true);
    const res = await api.tables.transfer(activeTable._id, targetTableId);
    setTransferring(false);
    if (res.success) {
      setShowTransferModal(false);
      setActiveTable(null);
      fetchAreasAndTables();
      showNotice("Success", res.message || "Order transferred successfully");
    } else {
      showNotice("Transfer Error", res.message || "Failed to transfer order");
    }
  };

  const handleSaveReservation = async () => {
    if (!activeTable) return;
    const res = await api.tables.reserve(activeTable._id, {
      guestName,
      phone: guestPhone,
      time: guestTime,
    });
    if (res.success) {
      setShowReserveModal(false);
      setActiveTable(null);
      setGuestName("");
      setGuestPhone("");
      setGuestTime("");
      fetchAreasAndTables();
    } else {
      showNotice("Error", res.message || "Failed to reserve table");
    }
  };

  const handleCancelReservation = async (table) => {
    const res = await api.tables.reserve(table._id, { cancel: true });
    if (res.success) {
      setActiveTable(null);
      fetchAreasAndTables();
    }
  };

  const openAddTable = () => {
    setEditingTable(null);
    setTableFormNo("");
    setTableFormAreaId(areas[0]?._id || "");
    setTableFormCapacity("4");
    setTableFormShape("square");
    setShowTableModal(true);
  };

  const handleSaveTable = async () => {
    if (!tableFormNo.trim()) {
      showNotice("Required", "Please enter a table number or name");
      return;
    }
    if (!tableFormAreaId) {
      showNotice("Required", "Please select an area (create an area first if needed)");
      return;
    }
    setSavingTable(true);
    try {
      const payload = {
        tableNo: tableFormNo.trim(),
        areaId: tableFormAreaId,
        capacity: Number(tableFormCapacity) || 4,
        shape: tableFormShape,
      };
      const res = editingTable
        ? await api.tables.update(editingTable._id, payload)
        : await api.tables.create(payload);
      if (res.success) {
        setShowTableModal(false);
        fetchAreasAndTables();
      } else {
        showNotice("Error", res.message || "Failed to save table");
      }
    } finally {
      setSavingTable(false);
    }
  };

  const openAddArea = () => {
    setEditingArea(null);
    setAreaFormName("");
    setAreaFormRate("0");
    setAreaFormCode("");
    setAreaFormColor("#2563EB");
    setShowAreaModal(true);
  };

  const handleSaveArea = async () => {
    if (!areaFormName.trim()) {
      showNotice("Required", "Please enter area name");
      return;
    }
    setSavingArea(true);
    try {
      const payload = {
        name: areaFormName.trim(),
        serviceChargeRate: Number(areaFormRate) || 0,
        code: areaFormCode.trim(),
        color: areaFormColor,
      };
      const res = editingArea
        ? await api.tables.updateArea(editingArea._id, payload)
        : await api.tables.createArea(payload);
      if (res.success) {
        setShowAreaModal(false);
        fetchAreasAndTables();
      } else {
        showNotice("Error", res.message || "Failed to save area");
      }
    } finally {
      setSavingArea(false);
    }
  };

  const formatElapsedMinutes = (seatedAt) => {
    if (!seatedAt) return "";
    const diffMs = Date.now() - new Date(seatedAt).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  };

  const pageGutter = isWide ? 24 : 12;

  return (
    <View style={{ flex: 1, backgroundColor: THEME.surface }}>
      <ScreenHeader
        title="Tables & Floor Plan"
        subtitle="Live Dine-in Seating, Areas & Running KOTs"
        icon="restaurant"
        badge={`${tables.length} Tables`}
        onOpenDrawer={onOpenDrawer}
        onBack={onBack}
        rightActions={
          <>
            <TouchableOpacity
              onPress={openAddArea}
              style={{
                backgroundColor: isWide ? "#F8FAFC" : "rgba(255,255,255,0.18)",
                borderWidth: 1,
                borderColor: isWide ? "#E2E8F0" : "rgba(255,255,255,0.3)",
                paddingHorizontal: isWide ? 12 : 10,
                paddingVertical: isWide ? 8 : 6,
                borderRadius: 10,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <Ionicons name="layers-outline" size={14} color={isWide ? THEME.textPrimary : "#FFFFFF"} />
              {isWide ? (
                <Text style={{ color: THEME.textPrimary, fontSize: 12, fontWeight: "700", marginLeft: 5 }}>
                  + Area
                </Text>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={openAddTable}
              style={{
                backgroundColor: isWide ? THEME.primary : "#FFFFFF",
                paddingHorizontal: isWide ? 14 : 10,
                paddingVertical: isWide ? 8 : 6,
                borderRadius: 10,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <Ionicons name="add-circle" size={15} color={isWide ? "#FFFFFF" : THEME.primary} />
              <Text style={{ color: isWide ? "#FFFFFF" : THEME.primary, fontSize: 12, fontWeight: "800", marginLeft: 5 }}>
                Add Table
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onRefresh}
              style={{
                backgroundColor: isWide ? "#F1F5F9" : "rgba(255,255,255,0.18)",
                padding: isWide ? 8 : 7,
                borderRadius: 10,
              }}
            >
              <Ionicons name="sync" size={16} color={isWide ? THEME.textSecondary : "#FFFFFF"} />
            </TouchableOpacity>
          </>
        }
      />

      <View style={{ backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" }}>
        <ResponsiveContainer maxWidth={1200} style={{ paddingHorizontal: pageGutter, paddingTop: 10, paddingBottom: 10, gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <TouchableOpacity
              onPress={() => setSelectedAreaId("ALL")}
              className={`px-3.5 py-1.5 rounded-full mr-2 border ${
                selectedAreaId === "ALL" ? "bg-slate-900 border-slate-900" : "bg-slate-50 border-slate-200"
              }`}
            >
              <Text className={`text-xs font-bold ${selectedAreaId === "ALL" ? "text-white" : "text-slate-700"}`}>
                All Areas ({tables.length})
              </Text>
            </TouchableOpacity>

            {areas.map((area) => {
              const isSelected = selectedAreaId === area._id;
              const countInArea = tables.filter((t) => (t.areaId?._id || t.areaId) === area._id).length;
              const rateStr = area.serviceChargeRate > 0 ? ` · ${area.serviceChargeRate}% Tax` : "";
              return (
                <TouchableOpacity
                  key={area._id}
                  onPress={() => setSelectedAreaId(area._id)}
                  className={`px-3.5 py-1.5 rounded-full mr-2 border flex-row items-center ${
                    isSelected ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <View
                    style={{ backgroundColor: isSelected ? "#FFFFFF" : area.color || "#2563EB" }}
                    className="w-2 h-2 rounded-full mr-1.5"
                  />
                  <Text className={`text-xs font-bold ${isSelected ? "text-white" : "text-slate-700"}`}>
                    {area.name} ({countInArea}){rateStr}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              onPress={openAddArea}
              className="px-3 py-1.5 rounded-full border border-dashed border-blue-400 bg-blue-50/70 flex-row items-center mr-2"
            >
              <Ionicons name="add-circle-outline" size={14} color="#2563EB" />
              <Text className="text-xs font-bold text-blue-600 ml-1">New Area</Text>
            </TouchableOpacity>

            {tables.length > 0 && (
              <TouchableOpacity
                onPress={handleClearAllTables}
                className="px-3 py-1.5 rounded-full border border-red-200 bg-red-50 flex-row items-center"
              >
                <Ionicons name="trash-outline" size={13} color="#DC2626" style={{ marginRight: 4 }} />
                <Text className="text-xs font-bold text-red-700">Clear All</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: "ALL", label: "All Tables", count: tables.length, dot: "#0F172A" },
              { key: "AVAILABLE", label: "Available", count: availableCount, dot: "#059669" },
              { key: "OCCUPIED", label: "Occupied", count: occupiedCount, dot: "#2563EB" },
              { key: "BILLED", label: "Billed", count: billedCount, dot: "#4F46E5" },
              { key: "RESERVED", label: "Reserved", count: reservedCount, dot: "#D97706" },
            ].map((tab) => {
              const isSelected = selectedStatus === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setSelectedStatus(tab.key)}
                  style={{
                    backgroundColor: isSelected ? "#EFF6FF" : "#F8FAFC",
                    borderColor: isSelected ? "#93C5FD" : "#E2E8F0",
                  }}
                  className="px-3 py-1.5 rounded-xl border mr-2 flex-row items-center"
                >
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tab.dot, marginRight: 6 }} />
                  <Text
                    style={{ color: isSelected ? "#1D4ED8" : "#475569" }}
                    className="text-xs font-extrabold"
                  >
                    {tab.label} ({tab.count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </ResponsiveContainer>
      </View>

      {loading && tables.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#2563EB" />
          <Text className="text-xs text-slate-500 font-semibold mt-3">
            Loading floor plan & tables...
          </Text>
        </View>
      ) : (
        <FlatList
          key={`tables-grid-${tableCols}`}
          data={filteredTables}
          keyExtractor={(item) => item._id}
          numColumns={tableCols}
          columnWrapperStyle={tableCols > 1 ? { gap: 10 } : undefined}
          style={{ flex: 1, width: "100%", maxWidth: 1200, alignSelf: "center" }}
          contentContainerStyle={{ paddingHorizontal: pageGutter, paddingTop: 14, paddingBottom: 80, gap: 10 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#2563EB"]} />
          }
          ListHeaderComponent={
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 6,
              }}
            >
              {[
                { label: "Total Tables", value: String(tables.length), icon: "grid-outline", color: "#0F172A", bg: "#F1F5F9" },
                { label: "Available Now", value: String(availableCount), icon: "checkmark-circle-outline", color: "#059669", bg: "#ECFDF5" },
                { label: "Active / Occupied", value: String(occupiedCount + billedCount), icon: "restaurant-outline", color: "#2563EB", bg: "#EFF6FF" },
                { label: "Live Floor Value", value: `Rs. ${Math.round(liveFloorTotal).toLocaleString("en-IN")}`, icon: "cash-outline", color: "#4F46E5", bg: "#EEF2FF" },
              ].map((kpi) => (
                <View
                  key={kpi.label}
                  style={{
                    flex: 1,
                    minWidth: isWide ? 180 : "47%",
                    backgroundColor: "#FFFFFF",
                    borderRadius: 16,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: "#E2E8F0",
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 6 }}>
                    <Text className="text-[10px] font-bold text-slate-500 uppercase tracking-wider" numberOfLines={1}>
                      {kpi.label}
                    </Text>
                    <Text style={{ color: kpi.color }} className="text-lg font-black mt-0.5" numberOfLines={1}>
                      {kpi.value}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: kpi.bg }} className="w-9 h-9 rounded-xl items-center justify-center">
                    <Ionicons name={kpi.icon} size={18} color={kpi.color} />
                  </View>
                </View>
              ))}
            </View>
          }
          ListEmptyComponent={
            <View className="bg-white rounded-3xl border border-slate-200 items-center justify-center py-14 px-6 mt-2">
              <View className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 items-center justify-center mb-3">
                <MaterialCommunityIcons name="table-chair" size={32} color="#2563EB" />
              </View>
              <Text className="text-base font-black text-slate-900">
                No Tables in This View
              </Text>
              <Text className="text-xs text-slate-500 text-center mt-1 max-w-xs leading-4">
                Set up your dining areas (e.g. Main Hall, Rooftop) and add tables to track live dine-in bills and KOTs.
              </Text>
              <View className="flex-row gap-2.5 mt-4">
                {areas.length === 0 ? (
                  <TouchableOpacity
                    onPress={openAddArea}
                    className="bg-slate-100 border border-slate-200 px-4 py-2.5 rounded-xl flex-row items-center"
                  >
                    <Ionicons name="layers-outline" size={15} color="#0F172A" />
                    <Text className="text-slate-900 font-bold text-xs ml-1.5">Create Area First</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={openAddTable}
                  className="bg-blue-600 px-4 py-2.5 rounded-xl flex-row items-center"
                >
                  <Ionicons name="add-circle" size={16} color="#FFFFFF" />
                  <Text className="text-white font-extrabold text-xs ml-1.5">Add Table</Text>
                </TouchableOpacity>
              </View>
            </View>
          }
          renderItem={({ item: table }) => {
            const st = STATUS_CONFIG[table.status] || STATUS_CONFIG.AVAILABLE;
            const areaName = table.areaId?.name || table.areaName || "Dining";
            const serviceRate = table.areaId?.serviceChargeRate || 0;
            const elapsed = formatElapsedMinutes(table.seatedAt);

            return (
              <TouchableOpacity
                onPress={() => handleTablePress(table)}
                activeOpacity={0.85}
                style={{
                  flex: 1,
                  maxWidth: tableCols > 1 ? `${100 / tableCols - 0.5}%` : "100%",
                  backgroundColor: st.cardBg,
                  borderColor: st.cardBorder,
                  borderWidth: 1,
                  borderRadius: 18,
                  overflow: "hidden",
                  minHeight: 146,
                  justifyContent: "space-between",
                  shadowColor: "#0F172A",
                  shadowOpacity: 0.04,
                  shadowRadius: 8,
                  elevation: 2,
                }}
              >
                <View style={{ height: 4, backgroundColor: st.accent }} />

                <View style={{ padding: 12, flex: 1, justifyContent: "space-between" }}>
                  <View className="flex-row justify-between items-start">
                    <View className="flex-1 pr-2">
                      <Text className="text-lg font-black text-slate-900 tracking-tight" numberOfLines={1}>
                        {table.tableNo}
                      </Text>
                      <Text className="text-[11px] font-semibold text-slate-500 mt-0.5" numberOfLines={1}>
                        {areaName}{serviceRate > 0 ? ` · ${serviceRate}%` : ""}
                      </Text>
                    </View>

                    <View className="flex-row items-center bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                      <Ionicons name="people" size={11} color="#475569" />
                      <Text className="text-[10.5px] font-extrabold text-slate-700 ml-1">
                        {table.capacity}
                      </Text>
                    </View>
                  </View>

                  {table.status === "OCCUPIED" || table.status === "BILLED" ? (
                    <View className="my-2 bg-white p-2.5 rounded-xl border border-slate-200">
                      <View className="flex-row justify-between items-center">
                        <Text className="text-sm font-black text-slate-900">
                          Rs. {Number(table.runningTotal || 0).toLocaleString("en-IN")}
                        </Text>
                        {elapsed ? (
                          <View className="flex-row items-center bg-blue-50 px-1.5 py-0.5 rounded-md">
                            <Ionicons name="time-outline" size={10} color="#2563EB" />
                            <Text className="text-[10px] font-extrabold text-blue-700 ml-0.5">
                              {elapsed}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text className="text-[10.5px] font-semibold text-slate-500 mt-1" numberOfLines={1}>
                        {table.itemsCount || 0} items · {table.pax || 1} PAX
                      </Text>
                      {table.customerName ? (
                        <Text className="text-[10px] font-bold text-blue-700 mt-0.5" numberOfLines={1}>
                          {table.customerName}
                        </Text>
                      ) : null}
                    </View>
                  ) : table.status === "RESERVED" ? (
                    <View className="my-2 bg-white p-2.5 rounded-xl border border-amber-200">
                      <Text className="text-xs font-extrabold text-slate-900" numberOfLines={1}>
                        {table.reservationName || "Reserved Guest"}
                      </Text>
                      <Text className="text-[10.5px] font-semibold text-amber-700 mt-0.5" numberOfLines={1}>
                        {table.reservationTime || "Reservation Active"}
                      </Text>
                    </View>
                  ) : (
                    <View className="my-2 py-2.5 px-2 rounded-xl bg-slate-50 border border-dashed border-slate-200 items-center justify-center">
                      <Text className="text-[11px] font-bold text-blue-600">
                        Tap to Seat & Bill
                      </Text>
                    </View>
                  )}

                  <View className="flex-row items-center justify-between pt-1">
                    <View
                      style={{
                        backgroundColor: st.badgeBg,
                        borderColor: st.badgeBorder,
                        borderWidth: 1,
                      }}
                      className="px-2.5 py-0.5 rounded-full flex-row items-center"
                    >
                      <View
                        style={{ backgroundColor: table.status === "OCCUPIED" ? "#FFFFFF" : st.accent }}
                        className="w-1.5 h-1.5 rounded-full mr-1.5"
                      />
                      <Text style={{ color: st.badgeText }} className="text-[10px] font-extrabold">
                        {st.label}
                      </Text>
                    </View>

                    <Ionicons name="chevron-forward" size={14} color="#94A3B8" />
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {activeTable && (
        <Modal
          visible={Boolean(activeTable)}
          transparent={true}
          animationType={isWide ? "fade" : "slide"}
          onRequestClose={() => setActiveTable(null)}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: "rgba(15, 23, 42, 0.58)",
              justifyContent: isWide ? "center" : "flex-end",
              alignItems: isWide ? "center" : "stretch",
              padding: isWide ? 24 : 0,
            }}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setActiveTable(null)}
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            />
            <View
              style={{
                width: "100%",
                maxWidth: 480,
                alignSelf: "center",
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                borderBottomLeftRadius: isWide ? 28 : 0,
                borderBottomRightRadius: isWide ? 28 : 0,
              }}
              className="bg-white p-6 shadow-2xl"
            >
              <View className="flex-row items-center justify-between pb-3.5 border-b border-slate-100">
                <View className="flex-row items-center">
                  <View className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 items-center justify-center mr-3">
                    <FontAwesome5 name="chair" size={18} color="#2563EB" />
                  </View>
                  <View>
                    <Text className="text-xl font-black text-slate-900">
                      Table {activeTable.tableNo}
                    </Text>
                    <Text className="text-xs font-semibold text-slate-500">
                      {activeTable.areaId?.name || activeTable.areaName || "General Area"} · {activeTable.capacity || 4} Seats
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => setActiveTable(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              {activeTable.status === "OCCUPIED" || activeTable.status === "BILLED" ? (
                <View className="bg-slate-50 p-4 rounded-2xl my-4 border border-slate-200">
                  <View className="flex-row justify-between items-center mb-1">
                    <Text className="text-xs font-bold text-slate-500 uppercase">Running Bill Total</Text>
                    <Text className="text-2xl font-black text-slate-900">
                      Rs. {Number(activeTable.runningTotal || 0).toFixed(2)}
                    </Text>
                  </View>
                  <Text className="text-xs text-slate-600 font-medium">
                    Bill #{activeTable.currentInvoiceNumber || "Running"} · {activeTable.itemsCount || 0} Items · {activeTable.pax || 1} Guests
                  </Text>
                  {activeTable.customerName ? (
                    <Text className="text-xs font-bold text-blue-700 mt-1">
                      Customer: {activeTable.customerName} {activeTable.customerPhone ? `(${activeTable.customerPhone})` : ""}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View className="gap-2.5 my-2">
                {activeTable.status === "AVAILABLE" ? (
                  <>
                    <TouchableOpacity
                      onPress={() => handleStartOrderFromTable(activeTable)}
                      className="w-full py-3.5 bg-blue-600 rounded-xl items-center flex-row justify-center shadow-sm active:bg-blue-700"
                    >
                      <Ionicons name="receipt-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text className="text-white font-extrabold text-sm">
                        Start New Order / Bill
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => setShowReserveModal(true)}
                      className="w-full py-3 bg-amber-50 border border-amber-200 rounded-xl items-center flex-row justify-center"
                    >
                      <Ionicons name="calendar-outline" size={18} color="#B45309" style={{ marginRight: 6 }} />
                      <Text className="text-amber-800 font-bold text-sm">
                        Reserve Table
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : activeTable.status === "RESERVED" ? (
                  <>
                    <TouchableOpacity
                      onPress={() => handleStartOrderFromTable(activeTable)}
                      className="w-full py-3.5 bg-blue-600 rounded-xl items-center flex-row justify-center shadow-sm"
                    >
                      <Ionicons name="restaurant-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text className="text-white font-extrabold text-sm">
                        Seat Guests & Start Bill
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleCancelReservation(activeTable)}
                      className="w-full py-3 bg-red-50 border border-red-200 rounded-xl items-center flex-row justify-center"
                    >
                      <Ionicons name="close-circle-outline" size={18} color="#DC2626" style={{ marginRight: 6 }} />
                      <Text className="text-red-700 font-bold text-sm">
                        Cancel Reservation
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity
                      onPress={() => handleStartOrderFromTable(activeTable)}
                      className="w-full py-3.5 bg-blue-600 rounded-xl items-center flex-row justify-center shadow-sm"
                    >
                      <Ionicons name="create-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text className="text-white font-extrabold text-sm">
                        Open & Edit Running Bill / KOT
                      </Text>
                    </TouchableOpacity>

                    <View className="flex-row gap-2">
                      <TouchableOpacity
                        onPress={() => setShowQrModal(true)}
                        className="flex-1 py-3 bg-blue-50 border border-blue-200 rounded-xl items-center flex-row justify-center"
                      >
                        <Ionicons name="qr-code-outline" size={17} color="#2563EB" style={{ marginRight: 5 }} />
                        <Text className="text-blue-700 font-bold text-xs">
                          Dynamic UPI QR
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          setShowTransferModal(true);
                          setTargetTableId("");
                        }}
                        className="flex-1 py-3 bg-amber-50 border border-amber-200 rounded-xl items-center flex-row justify-center"
                      >
                        <Ionicons name="swap-horizontal" size={17} color="#D97706" style={{ marginRight: 5 }} />
                        <Text className="text-amber-800 font-bold text-xs">
                          Transfer Table
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => handleSettleTable(activeTable)}
                      className="w-full py-3.5 bg-emerald-600 rounded-xl items-center flex-row justify-center shadow-sm"
                    >
                      <Ionicons name="checkmark-done" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text className="text-white font-extrabold text-sm">
                        Settle & Vacate Table
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

                <View className="flex-row gap-2 pt-2 border-t border-slate-100 mt-1">
                  <TouchableOpacity
                    onPress={() => {
                      setEditingTable(activeTable);
                      setTableFormNo(activeTable.tableNo);
                      setTableFormAreaId(activeTable.areaId?._id || activeTable.areaId || "");
                      setTableFormCapacity(String(activeTable.capacity || 4));
                      setTableFormShape(activeTable.shape || "square");
                      setShowTableModal(true);
                      setActiveTable(null);
                    }}
                    className="flex-1 py-2.5 bg-slate-100 rounded-xl items-center flex-row justify-center"
                  >
                    <Ionicons name="settings-outline" size={14} color="#334155" style={{ marginRight: 5 }} />
                    <Text className="text-xs font-bold text-slate-700">Edit Table</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleDeleteTable(activeTable)}
                    className="flex-1 py-2.5 bg-red-50 border border-red-200 rounded-xl items-center flex-row justify-center"
                  >
                    <Ionicons name="trash-outline" size={14} color="#DC2626" style={{ marginRight: 5 }} />
                    <Text className="text-xs font-bold text-red-600">Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {showTransferModal && activeTable && (
        <Modal
          visible={showTransferModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowTransferModal(false)}
        >
          <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.58)", justifyContent: "center", alignItems: "center", padding: 16 }}>
            <View style={{ width: "100%", maxWidth: 400 }} className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-lg font-black text-slate-900">Transfer Order</Text>
                <TouchableOpacity
                  onPress={() => setShowTransferModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <Text className="text-xs font-semibold text-slate-500 mb-3">
                Move active order from <Text className="font-black text-slate-900">Table {activeTable.tableNo}</Text> to:
              </Text>

              <ScrollView className="max-h-60 mb-4">
                {tables
                  .filter((t) => t._id !== activeTable._id && t.status === "AVAILABLE")
                  .map((t) => {
                    const isSelected = targetTableId === t._id;
                    return (
                      <TouchableOpacity
                        key={t._id}
                        onPress={() => setTargetTableId(t._id)}
                        className={`p-3 rounded-xl border mb-2 flex-row justify-between items-center ${
                          isSelected ? "bg-blue-50 border-blue-600" : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <View>
                          <Text className="font-extrabold text-sm text-slate-900">Table {t.tableNo}</Text>
                          <Text className="text-[11px] text-slate-500">
                            {t.areaId?.name || t.areaName} · {t.capacity} Seats
                          </Text>
                        </View>
                        {isSelected ? <Ionicons name="checkmark-circle" size={20} color="#2563EB" /> : null}
                      </TouchableOpacity>
                    );
                  })}
                {tables.filter((t) => t._id !== activeTable._id && t.status === "AVAILABLE").length === 0 ? (
                  <Text className="text-xs text-red-500 text-center py-4">
                    No available tables to transfer to.
                  </Text>
                ) : null}
              </ScrollView>

              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={() => setShowTransferModal(false)}
                  className="flex-1 py-3 bg-slate-100 rounded-xl items-center"
                >
                  <Text className="font-bold text-slate-700 text-sm">Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleExecuteTransfer}
                  disabled={transferring || !targetTableId}
                  className={`flex-1 py-3 rounded-xl items-center flex-row justify-center ${
                    targetTableId ? "bg-amber-600" : "bg-slate-300"
                  }`}
                >
                  {transferring ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text className="font-bold text-white text-sm">Confirm Transfer</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {showReserveModal && activeTable && (
        <Modal
          visible={showReserveModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowReserveModal(false)}
        >
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
            <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.58)", justifyContent: "center", alignItems: "center", padding: 16 }}>
              <View style={{ width: "100%", maxWidth: 400 }} className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
                <View className="flex-row items-center justify-between mb-4">
                  <Text className="text-lg font-black text-slate-900">
                    Reserve Table {activeTable.tableNo}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setShowReserveModal(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                  >
                    <Ionicons name="close" size={18} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-600 mb-1">Guest Name</Text>
                  <TextInput placeholderTextColor="#64748B"
                    value={guestName}
                    onChangeText={setGuestName}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-600 mb-1">Phone Number</Text>
                  <TextInput placeholderTextColor="#64748B"
                    value={guestPhone}
                    onChangeText={setGuestPhone}
                    placeholder="10-digit mobile"
                    keyboardType="phone-pad"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </View>

                <View className="mb-4">
                  <Text className="text-xs font-bold text-slate-600 mb-1">Reservation Time</Text>
                  <TextInput placeholderTextColor="#64748B"
                    value={guestTime}
                    onChangeText={setGuestTime}
                    placeholder="e.g. 8:00 PM Tonight"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </View>

                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => setShowReserveModal(false)}
                    className="flex-1 py-3 bg-slate-100 rounded-xl items-center"
                  >
                    <Text className="font-bold text-slate-700 text-sm">Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSaveReservation}
                    className="flex-1 py-3 bg-blue-600 rounded-xl items-center"
                  >
                    <Text className="font-bold text-white text-sm">Confirm Reserve</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {showTableModal && (
        <Modal
          visible={showTableModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowTableModal(false)}
        >
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
            <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.58)", justifyContent: "center", alignItems: "center", padding: 16 }}>
              <View style={{ width: "100%", maxWidth: 400 }} className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
                <View className="flex-row items-center justify-between mb-4">
                  <Text className="text-lg font-black text-slate-900">
                    {editingTable ? "Edit Table" : "Add New Table"}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setShowTableModal(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                  >
                    <Ionicons name="close" size={18} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-600 mb-1">Table Number / Name</Text>
                  <TextInput placeholderTextColor="#64748B"
                    value={tableFormNo}
                    onChangeText={setTableFormNo}
                    placeholder="e.g. T-05, AC-02, R-01"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </View>

                <View className="mb-3">
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className="text-xs font-bold text-slate-600">Dine-in Area</Text>
                    <TouchableOpacity onPress={() => { setShowTableModal(false); openAddArea(); }}>
                      <Text className="text-xs font-bold text-blue-600">+ New Area</Text>
                    </TouchableOpacity>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
                    {areas.map((a) => {
                      const isSelected = tableFormAreaId === a._id;
                      return (
                        <TouchableOpacity
                          key={a._id}
                          onPress={() => setTableFormAreaId(a._id)}
                          className={`px-3 py-1.5 rounded-full mr-2 border ${
                            isSelected ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <Text className={`text-xs font-bold ${isSelected ? "text-white" : "text-slate-700"}`}>
                            {a.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                <View className="mb-4">
                  <Text className="text-xs font-bold text-slate-600 mb-1">Seating Capacity</Text>
                  <View className="flex-row gap-2">
                    {[2, 4, 6, 8, 12].map((cap) => {
                      const isSelected = Number(tableFormCapacity) === cap;
                      return (
                        <TouchableOpacity
                          key={cap}
                          onPress={() => setTableFormCapacity(String(cap))}
                          className={`flex-1 py-2 rounded-xl border items-center ${
                            isSelected ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <Text className={`text-xs font-black ${isSelected ? "text-white" : "text-slate-700"}`}>
                            {cap}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View className="flex-row gap-2">
                  {editingTable ? (
                    <TouchableOpacity
                      onPress={() => handleDeleteTable(editingTable)}
                      className="p-3 bg-red-50 border border-red-200 rounded-xl items-center justify-center"
                    >
                      <Ionicons name="trash-outline" size={18} color="#DC2626" />
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    onPress={() => setShowTableModal(false)}
                    className="flex-1 py-3 bg-slate-100 rounded-xl items-center"
                  >
                    <Text className="font-bold text-slate-700 text-sm">Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSaveTable}
                    disabled={savingTable}
                    className="flex-1 py-3 bg-blue-600 rounded-xl items-center"
                  >
                    {savingTable ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text className="font-bold text-white text-sm">Save Table</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {showAreaModal && (
        <Modal
          visible={showAreaModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowAreaModal(false)}
        >
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
            <View style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.58)", justifyContent: "center", alignItems: "center", padding: 16 }}>
              <View style={{ width: "100%", maxWidth: 400 }} className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
                <View className="flex-row items-center justify-between mb-4">
                  <Text className="text-lg font-black text-slate-900">
                    {editingArea ? "Edit Dine-in Area" : "Add Dine-in Area"}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setShowAreaModal(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                  >
                    <Ionicons name="close" size={18} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-600 mb-1">Area Name</Text>
                  <TextInput placeholderTextColor="#64748B"
                    value={areaFormName}
                    onChangeText={setAreaFormName}
                    placeholder="e.g. AC Dining Hall, Rooftop"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </View>

                <View className="mb-4">
                  <Text className="text-xs font-bold text-slate-600 mb-1">
                    Service Tax / Service Charge (%)
                  </Text>
                  <TextInput placeholderTextColor="#64748B"
                    value={areaFormRate}
                    onChangeText={setAreaFormRate}
                    placeholder="e.g. 5 for 5%"
                    keyboardType="numeric"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                  <Text className="text-[11px] text-slate-400 mt-1">
                    Auto-applied to bills in this section (e.g. 5% AC charge).
                  </Text>
                </View>

                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => setShowAreaModal(false)}
                    className="flex-1 py-3 bg-slate-100 rounded-xl items-center"
                  >
                    <Text className="font-bold text-slate-700 text-sm">Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSaveArea}
                    disabled={savingArea}
                    className="flex-1 py-3 bg-blue-600 rounded-xl items-center"
                  >
                    {savingArea ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text className="font-bold text-white text-sm">Save Area</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {showQrModal && activeTable && (
        <DynamicUpiQrModal
          visible={showQrModal}
          onClose={() => setShowQrModal(false)}
          upiId={user?.upiId || ""}
          storeName={user?.businessName || "Bistromate"}
          amount={activeTable.runningTotal || 0}
          invoiceNumber={activeTable.currentInvoiceNumber || ""}
          tableName={activeTable.tableNo}
          onMarkPaid={() => handleSettleTable(activeTable)}
        />
      )}
    </View>
  );
}
