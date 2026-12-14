import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  Linking,
  ActivityIndicator,
  Switch,
  RefreshControl,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  TouchableWithoutFeedback,
} from "react-native";
import { Ionicons, FontAwesome, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { api } from "../config/api";
import { downloadReportFile } from "../utils/reportDownloader";
import { getCachedData, setCachedData, getMemoryCachedData } from "../utils/localCache";
import { useResponsive, ResponsiveContainer } from "../utils/responsive";
import { THEME } from "../config/theme";
import ScreenHeader from "../components/ScreenHeader";

export default function PartyScreen({ user, isActive = true, onProfileUpdated, onOpenDrawer, onBack }) {
  const { isWide, gridColumns } = useResponsive();
  const isVipSchemeActive = user?.vipSchemeEnabled !== false;
  const [parties, setParties] = useState(() => getMemoryCachedData("parties_all") || []);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [vipVisitThreshold, setVipVisitThreshold] = useState(user?.vipVisitThreshold || 3);
  const [vipInputText, setVipInputText] = useState(String(user?.vipVisitThreshold || 3));
  const [savingVipThreshold, setSavingVipThreshold] = useState(false);
  const [bulkSending, setBulkSending] = useState(false);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const [perksModalVisible, setPerksModalVisible] = useState(false);
  const [selectedParty, setSelectedParty] = useState(null);
  const [formIsRegular, setFormIsRegular] = useState(false);
  const [formDiscount, setFormDiscount] = useState("0");
  const [formFreebie, setFormFreebie] = useState("");
  const [savingPerks, setSavingPerks] = useState(false);

  const [vipOfferModalVisible, setVipOfferModalVisible] = useState(false);
  const [vipOfferThreshold, setVipOfferThreshold] = useState(String(user?.vipVisitThreshold || 3));
  const [vipOfferEnabled, setVipOfferEnabled] = useState(true);
  const [vipOfferDiscount, setVipOfferDiscount] = useState(String(user?.vipOffer?.discountPercent || 10));
  const [vipOfferFreebie, setVipOfferFreebie] = useState(user?.vipOffer?.freebieItem || "");
  const [vipOfferMinBill, setVipOfferMinBill] = useState(String(user?.vipOffer?.minBillAmount || 0));
  const [vipOfferMessage, setVipOfferMessage] = useState(user?.vipOffer?.customMessage || "Special VIP Diner Offer! Thank you for visiting us.");
  const [savingVipOffer, setSavingVipOffer] = useState(false);
  const [vipQualifyingCount, setVipQualifyingCount] = useState(0);

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingParty, setEditingParty] = useState(null);
  const [partyFormName, setPartyFormName] = useState("");
  const [partyFormPhone, setPartyFormPhone] = useState("");
  const [partyFormType, setPartyFormType] = useState("customer");
  const [partyFormAddress, setPartyFormAddress] = useState("");
  const [partyFormGstin, setPartyFormGstin] = useState("");
  const [partyFormBalance, setPartyFormBalance] = useState("0");
  const [partyFormVisits, setPartyFormVisits] = useState("0");
  const [partyFormIsRegular, setPartyFormIsRegular] = useState(false);
  const [partyFormDiscount, setPartyFormDiscount] = useState("0");
  const [partyFormFreebie, setPartyFormFreebie] = useState("");
  const [savingParty, setSavingParty] = useState(false);

  const showNotice = (title, msg) => {
    if (Platform.OS === "web") {
      window.alert(`${title}: ${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  useEffect(() => {
    if (user?.vipVisitThreshold && user.vipVisitThreshold >= 1) {
      setVipVisitThreshold(user.vipVisitThreshold);
      setVipInputText(String(user.vipVisitThreshold));
      AsyncStorage.setItem("party_vip_threshold", String(user.vipVisitThreshold)).catch(() => { });
      return;
    }
    AsyncStorage.getItem("party_vip_threshold").then((val) => {
      if (val) {
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed) && parsed >= 1) {
          setVipVisitThreshold(parsed);
          setVipInputText(String(parsed));
        }
      }
    }).catch(() => { });
  }, [user?.vipVisitThreshold]);

  const loadParties = useCallback(async () => {
    const isUnfiltered = !search && filterType !== "customer" && filterType !== "supplier";
    let hasCached = false;
    if (isUnfiltered) {
      const cached = await getCachedData("parties_all");
      if (Array.isArray(cached) && cached.length > 0) {
        setParties(cached);
        hasCached = true;
      }
    }
    if (!hasCached) setLoading(true);
    let query = search ? `search=${encodeURIComponent(search)}` : "";
    if (filterType === "customer" || filterType === "supplier") {
      query += `${query ? "&" : ""}type=${filterType}`;
    }
    const res = await api.parties.getAll(query);
    setLoading(false);
    if (res && res.success && res.parties) {
      setParties(res.parties);
      if (isUnfiltered) {
        setCachedData("parties_all", res.parties);
      }
    }
  }, [search, filterType]);

  useEffect(() => {
    if (isActive) {
      loadParties();
    }
  }, [isActive]);

  useEffect(() => {
    loadParties();
  }, [filterType]);

  const handleDownloadPartyReport = async () => {
    setDownloadingReport(true);
    const timestamp = new Date().toISOString().slice(0, 10);
    const params = filterType === "vip" ? "filter=vip" : "";
    const url = api.reports.getPartiesPdfUrl(params);
    const fileName = filterType === "vip"
      ? `VIPCustomerLedger_${timestamp}.pdf`
      : `CustomerLedger_${timestamp}.pdf`;
    const mimeType = "application/pdf";
    try {
      const res = await downloadReportFile(url, fileName, mimeType);
      if (!res.success && res.error) {
        showNotice("Download Note", res.error);
      }
    } catch (e) {
      showNotice("Download Error", e.message || "Failed to download customer ledger report");
    } finally {
      setDownloadingReport(false);
    }
  };

  const handleImportPdf = async () => {
    Keyboard.dismiss();
    try {
      if (Platform.OS === "web") {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/pdf,.pdf";
        input.onchange = async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size && file.size > 100 * 1024 * 1024) {
            showNotice("File Too Large", "Please choose a PDF smaller than 100 MB.");
            return;
          }
          setImportingPdf(true);
          try {
            const res = await api.parties.importPdfFile(file);
            if (res && res.success) {
              showNotice(
                "PDF Party List Imported!",
                `Added: ${res.addedCount || 0} | Updated: ${res.updatedCount || 0} | Existing: ${res.skippedCount || 0}`
              );
              loadParties();
            } else {
              showNotice("Import Notice", res?.message || "Could not extract customer list from this PDF.");
            }
          } catch (err) {
            showNotice("Error", err.message || "Failed to upload PDF file.");
          } finally {
            setImportingPdf(false);
          }
        };
        input.click();
        return;
      }

      setImportingPdf(true);
      const resDoc = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf"],
        copyToCacheDirectory: true,
      });

      if (resDoc.canceled || !resDoc.assets || !resDoc.assets.length) {
        setImportingPdf(false);
        return;
      }

      const asset = resDoc.assets[0];
      if (asset.size && asset.size > 100 * 1024 * 1024) {
        setImportingPdf(false);
        showNotice("File Too Large", "Please choose a PDF smaller than 100 MB.");
        return;
      }

      try {
        const res = await api.parties.importPdfFile(asset.uri);
        if (res && res.success) {
          showNotice(
            "PDF Party List Imported!",
            `Added: ${res.addedCount || 0}\nUpdated: ${res.updatedCount || 0}\nExisting: ${res.skippedCount || 0}`
          );
          loadParties();
        } else {
          showNotice("Import Notice", res?.message || "Could not extract customer list from this PDF.");
        }
      } finally {
        FileSystem.deleteAsync(asset.uri, { idempotent: true }).catch(() => { });
      }
    } catch (err) {
      showNotice("Import Error", err.message || "Failed to import party list from PDF.");
    } finally {
      setImportingPdf(false);
    }
  };

  const handleSavePerks = async () => {
    Keyboard.dismiss();
    if (!selectedParty) return;
    setSavingPerks(true);
    try {
      const payload = {
        isRegular: Boolean(formIsRegular),
        customDiscountPercent: Math.max(0, Math.min(100, Number(formDiscount) || 0)),
        assignedFreebie: formFreebie.trim(),
      };
      const res = await api.parties.updateRegularPerks(selectedParty._id, payload);
      if (res && res.success) {
        setParties((prev) =>
          prev.map((p) => (p._id === selectedParty._id ? { ...p, ...payload, ...(res.party || {}) } : p))
        );
        setPerksModalVisible(false);
        loadParties();
        showNotice("Saved", `VIP & perks updated for ${selectedParty.name}`);
      } else {
        showNotice("Error", res?.message || "Failed to update perks");
      }
    } catch (e) {
      showNotice("Error", e.message || "Failed to update perks");
    } finally {
      setSavingPerks(false);
    }
  };

  const loadVipOfferConfig = async () => {
    try {
      const res = await api.parties.getVipOffer();
      if (res?.success) {
        if (res.vipVisitThreshold) {
          setVipVisitThreshold(res.vipVisitThreshold);
          setVipInputText(String(res.vipVisitThreshold));
          setVipOfferThreshold(String(res.vipVisitThreshold));
        }
        if (res.vipSchemeEnabled !== undefined) {
          setVipOfferEnabled(Boolean(res.vipSchemeEnabled && res.vipOffer?.enabled !== false));
        } else if (res.vipOffer) {
          setVipOfferEnabled(res.vipOffer.enabled !== false);
        }
        if (res.vipOffer) {
          setVipOfferDiscount(String(res.vipOffer.discountPercent || 10));
          setVipOfferFreebie(res.vipOffer.freebieItem || "");
          setVipOfferMinBill(String(res.vipOffer.minBillAmount || 0));
          setVipOfferMessage(res.vipOffer.customMessage || "Special VIP Diner Offer!");
        }
        if (res.qualifyingCount !== undefined) {
          setVipQualifyingCount(res.qualifyingCount);
        }
      }
    } catch (e) {}
  };

  const handleSaveUniversalVipOffer = async () => {
    Keyboard.dismiss();
    const thresholdNum = Math.max(1, parseInt(vipOfferThreshold, 10) || 2);
    const discountNum = Math.max(0, Math.min(100, Number(vipOfferDiscount) || 0));
    const minBillNum = Math.max(0, Number(vipOfferMinBill) || 0);

    setSavingVipOffer(true);
    try {
      const res = await api.parties.updateVipOffer({
        vipSchemeEnabled: vipOfferEnabled,
        vipVisitThreshold: thresholdNum,
        vipOffer: {
          enabled: vipOfferEnabled,
          discountPercent: discountNum,
          freebieItem: vipOfferFreebie.trim(),
          minBillAmount: minBillNum,
          customMessage: vipOfferMessage.trim() || "Special VIP Diner Offer!",
        },
      });
      if (res?.success) {
        setVipVisitThreshold(thresholdNum);
        setVipInputText(String(thresholdNum));
        if (onProfileUpdated && user) {
          onProfileUpdated({
            ...user,
            vipSchemeEnabled: vipOfferEnabled,
            vipVisitThreshold: thresholdNum,
            vipOffer: res.vipOffer,
          });
        }
        setVipOfferModalVisible(false);
        showNotice("VIP Rule Saved", `All customers with ${thresholdNum}+ visits automatically qualify.`);
      } else {
        showNotice("Error", res?.message || "Failed to save VIP rule");
      }
    } catch (err) {
      showNotice("Error", err.message || "Failed to update VIP offer");
    } finally {
      setSavingVipOffer(false);
    }
  };

  const openWhatsAppOffer = async (party) => {
    const res = await api.parties.getWhatsAppOffer(party._id);
    if (res && res.success && res.whatsappUrl) {
      await Linking.openURL(res.whatsappUrl);
    } else {
      showNotice("Notice", "Could not generate WhatsApp message");
    }
  };

  const handleBulkVipOffer = async () => {
    const vips = parties.filter((p) => p.isRegular || (p.visitCount || 0) >= vipVisitThreshold);
    if (!vips.length) {
      showNotice("No VIPs", `No customers found meeting the VIP criteria (${vipVisitThreshold}+ visits).`);
      return;
    }
    const executeSend = async () => {
      setBulkSending(true);
      const res = await api.parties.sendBulkVipOffer();
      setBulkSending(false);
      if (res && res.success && res.vips && res.vips.length > 0) {
        for (const vip of res.vips) {
          await Linking.openURL(vip.whatsappUrl);
          await new Promise((r) => setTimeout(r, 800));
        }
        showNotice("Done", `WhatsApp opened for ${res.vips.length} VIP(s).`);
      } else {
        showNotice("No Results", res?.message || "No VIP offers to send.");
      }
    };
    if (Platform.OS === "web") {
      if (window.confirm(`Send WhatsApp offer to ${vips.length} VIP customer(s)?`)) {
        executeSend();
      }
      return;
    }
    Alert.alert(
      "Notify All VIPs",
      `Send WhatsApp offer to ${vips.length} VIP customer(s)?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Send All", onPress: executeSend },
      ]
    );
  };

  const openPerksDialog = (party) => {
    setSelectedParty(party);
    setFormIsRegular(Boolean(party.isRegular || (party.visitCount || 0) >= vipVisitThreshold));
    setFormDiscount((party.customDiscountPercent || 0).toString());
    setFormFreebie(party.assignedFreebie || "");
    setPerksModalVisible(true);
  };

  const openAddPartyModal = () => {
    setEditingParty(null);
    setPartyFormName("");
    setPartyFormPhone("");
    setPartyFormType("customer");
    setPartyFormAddress("");
    setPartyFormGstin("");
    setPartyFormBalance("0");
    setPartyFormVisits("0");
    setPartyFormIsRegular(false);
    setPartyFormDiscount("0");
    setPartyFormFreebie("");
    setEditModalVisible(true);
  };

  const openEditPartyModal = (party) => {
    setEditingParty(party);
    setPartyFormName(party.name || "");
    setPartyFormPhone(party.phone || party.whatsappNumber || "");
    setPartyFormType(party.type || "customer");
    setPartyFormAddress(party.billingAddress || "");
    setPartyFormGstin(party.gstin || "");
    setPartyFormBalance(String(party.balance || 0));
    setPartyFormVisits(String(party.visitCount ?? 0));
    setPartyFormIsRegular(Boolean(party.isRegular || (party.visitCount || 0) >= vipVisitThreshold));
    setPartyFormDiscount(String(party.customDiscountPercent || 0));
    setPartyFormFreebie(party.assignedFreebie || "");
    setEditModalVisible(true);
  };

  const handleSaveParty = async () => {
    Keyboard.dismiss();
    const cleanName = partyFormName.trim();
    const cleanPhone = partyFormPhone.replace(/[^0-9]/g, "");
    if (!cleanName || !cleanPhone) {
      showNotice("Required", "Customer name and phone number are required.");
      return;
    }

    setSavingParty(true);
    try {
      const payload = {
        name: cleanName,
        phone: cleanPhone,
        whatsappNumber: cleanPhone,
        type: partyFormType,
        billingAddress: partyFormAddress.trim(),
        gstin: partyFormGstin.trim().toUpperCase(),
        balance: Number(partyFormBalance) || 0,
        visitCount: Math.max(0, parseInt(partyFormVisits, 10) || 0),
        isRegular: Boolean(partyFormIsRegular),
        customDiscountPercent: Math.max(0, Math.min(100, Number(partyFormDiscount) || 0)),
        assignedFreebie: partyFormFreebie.trim(),
      };

      const res = editingParty
        ? await api.parties.update(editingParty._id, payload)
        : await api.parties.create({ ...payload, openingBalance: payload.balance });

      if (res && res.success) {
        setEditModalVisible(false);
        loadParties();
        showNotice("Saved", editingParty ? "Party updated successfully." : "Party added successfully.");
      } else {
        showNotice("Error", res?.message || "Failed to save party.");
      }
    } catch (e) {
      showNotice("Error", e.message || "Failed to save party.");
    } finally {
      setSavingParty(false);
    }
  };

  const executeDeleteParty = async (partyId) => {
    try {
      const res = await api.parties.delete(partyId);
      if (res && res.success) {
        loadParties();
        showNotice("Deleted", "Customer deleted successfully.");
      } else {
        showNotice("Error", res?.message || "Failed to delete customer.");
      }
    } catch (e) {
      showNotice("Error", e.message || "Failed to delete customer.");
    }
  };

  const handleDeleteParty = (party) => {
    if (Platform.OS === "web") {
      if (window.confirm(`Delete "${party.name}" from your party list?`)) {
        executeDeleteParty(party._id);
      }
      return;
    }
    Alert.alert(
      "Delete Customer",
      `Are you sure you want to delete "${party.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => executeDeleteParty(party._id) },
      ]
    );
  };

  const displayedParties = useMemo(() => {
    if (isVipSchemeActive && filterType === "vip") {
      return parties.filter((p) => p.isRegular || (p.visitCount || 0) >= vipVisitThreshold);
    }
    return parties;
  }, [parties, filterType, vipVisitThreshold, isVipSchemeActive]);

  const { vipCount, totalSpentAll, totalUdharAll } = useMemo(() => {
    let vips = 0;
    let spent = 0;
    let udhar = 0;
    for (const p of parties) {
      if (p.isRegular || (p.visitCount || 0) >= vipVisitThreshold) vips++;
      spent += Number(p.totalSpent || 0);
      udhar += Number(p.balance || 0);
    }
    return { vipCount: vips, totalSpentAll: spent, totalUdharAll: udhar };
  }, [parties, vipVisitThreshold]);

  const getInitials = (name) => {
    const clean = (name || "C").trim();
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  const pageGutter = isWide ? 24 : 12;

  return (
    <View style={{ flex: 1, backgroundColor: THEME.surface }}>
      <ScreenHeader
        title="Customers & Parties"
        subtitle="Visit History, VIP Perks & Udhar Receivables"
        icon="people"
        badge={`${parties.length} Total`}
        onOpenDrawer={onOpenDrawer}
        onBack={onBack}
        rightActions={
          <>
            {isVipSchemeActive ? (
              <TouchableOpacity
                onPress={() => {
                  loadVipOfferConfig();
                  setVipOfferModalVisible(true);
                }}
                style={{
                  backgroundColor: "#FEF3C7",
                  borderWidth: 1,
                  borderColor: "#FCD34D",
                  paddingHorizontal: isWide ? 12 : 9,
                  paddingVertical: isWide ? 8 : 6,
                  borderRadius: 10,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <Ionicons name="gift" size={14} color="#B45309" />
                <Text style={{ color: "#92400E", fontWeight: "800", fontSize: 11.5, marginLeft: 5 }}>
                  VIP Rules
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={openAddPartyModal}
              style={{
                backgroundColor: isWide ? THEME.primary : "#FFFFFF",
                paddingHorizontal: isWide ? 14 : 11,
                paddingVertical: isWide ? 8 : 6,
                borderRadius: 10,
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <Ionicons name="person-add" size={14} color={isWide ? "#FFFFFF" : THEME.primary} />
              <Text style={{ color: isWide ? "#FFFFFF" : THEME.primary, fontWeight: "800", fontSize: 12, marginLeft: 5 }}>
                + Add
              </Text>
            </TouchableOpacity>
          </>
        }
      />

      <View style={{ backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" }}>
        <ResponsiveContainer maxWidth={1200} style={{ paddingHorizontal: pageGutter, paddingVertical: 10, gap: 9 }}>
          <View style={{ flexDirection: isWide ? "row" : "column", gap: 8, alignItems: isWide ? "center" : "stretch" }}>
            <View
              style={{ flex: isWide ? 1 : undefined }}
              className="flex-row bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 items-center"
            >
              <Ionicons name="search" size={17} color="#64748B" />
              <TextInput
                className="flex-1 ml-2 text-xs font-medium text-slate-900"
                placeholder="Search by customer name or phone..."
                placeholderTextColor="#64748B"
                value={search}
                onChangeText={setSearch}
                onSubmitEditing={loadParties}
              />
              {search ? (
                <TouchableOpacity onPress={() => { setSearch(""); loadParties(); }}>
                  <Ionicons name="close-circle" size={17} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            <View className="flex-row items-center gap-2">
              <TouchableOpacity
                onPress={handleImportPdf}
                disabled={importingPdf}
                className="flex-1 sm:flex-initial bg-slate-50 border border-slate-200 py-2 px-3 rounded-xl flex-row items-center justify-center"
              >
                {importingPdf ? (
                  <ActivityIndicator size="small" color="#2563EB" />
                ) : (
                  <>
                    <Ionicons name="cloud-upload-outline" size={15} color="#2563EB" />
                    <Text className="text-slate-700 font-bold text-xs ml-1.5">Import PDF</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleDownloadPartyReport}
                disabled={downloadingReport}
                className="flex-1 sm:flex-initial bg-blue-50 border border-blue-200 py-2 px-3 rounded-xl flex-row items-center justify-center"
              >
                {downloadingReport ? (
                  <ActivityIndicator size="small" color="#2563EB" />
                ) : (
                  <>
                    <Ionicons name="document-text-outline" size={15} color="#1D4ED8" />
                    <Text className="text-blue-700 font-extrabold text-xs ml-1.5">Download PDF</Text>
                  </>
                )}
              </TouchableOpacity>

              {isVipSchemeActive && vipCount > 0 ? (
                <TouchableOpacity
                  onPress={handleBulkVipOffer}
                  disabled={bulkSending}
                  className="bg-emerald-600 py-2 px-3 rounded-xl flex-row items-center justify-center"
                >
                  {bulkSending ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <FontAwesome name="whatsapp" size={14} color="#FFFFFF" />
                      <Text className="text-white font-extrabold text-xs ml-1.5">VIP Offer</Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: "all", label: "All Records" },
              ...(isVipSchemeActive ? [{ key: "vip", label: `VIP Only (${vipCount})` }] : []),
              { key: "customer", label: "Customers" },
              { key: "supplier", label: "Suppliers" },
            ].map((t) => {
              const active = filterType === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => setFilterType(t.key)}
                  className={`px-3.5 py-1.5 rounded-full mr-2 border ${
                    active ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <Text className={`text-xs font-bold ${active ? "text-white" : "text-slate-600"}`}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </ResponsiveContainer>
      </View>

      {loading && displayedParties.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : (
        <FlatList
          key={`party-cols-${gridColumns}`}
          numColumns={gridColumns}
          columnWrapperStyle={gridColumns > 1 ? { gap: 12 } : undefined}
          style={{ flex: 1, width: "100%", maxWidth: 1200, alignSelf: "center" }}
          data={displayedParties}
          keyExtractor={(item, index) => item?._id || `party-${index}`}
          contentContainerStyle={{ paddingHorizontal: pageGutter, paddingTop: 14, paddingBottom: 100, flexGrow: 1, gap: 10 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={loadParties} tintColor="#2563EB" colors={["#2563EB"]} />
          }
          ListHeaderComponent={
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 }}>
              {[
                { label: "Total Customers", value: String(parties.length), icon: "people-outline", color: "#0F172A", bg: "#F1F5F9" },
                { label: `VIP (≥${vipVisitThreshold} Visits)`, value: String(vipCount), icon: "star-outline", color: "#D97706", bg: "#FFFBEB" },
                { label: "Lifetime Spent", value: `Rs. ${Math.round(totalSpentAll).toLocaleString("en-IN")}`, icon: "wallet-outline", color: "#059669", bg: "#ECFDF5" },
                { label: "Udhar Receivable", value: `Rs. ${Math.round(totalUdharAll).toLocaleString("en-IN")}`, icon: "receipt-outline", color: totalUdharAll > 0 ? "#DC2626" : "#059669", bg: totalUdharAll > 0 ? "#FEF2F2" : "#ECFDF5" },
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
                    <Text style={{ color: kpi.color }} className="text-base font-black mt-0.5" numberOfLines={1}>
                      {kpi.value}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: kpi.bg }} className="w-9 h-9 rounded-xl items-center justify-center">
                    <Ionicons name={kpi.icon} size={17} color={kpi.color} />
                  </View>
                </View>
              ))}
            </View>
          }
          ListEmptyComponent={
            <View className="bg-white rounded-3xl border border-slate-200 items-center justify-center py-14 px-6 mt-2">
              <View className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 items-center justify-center mb-3">
                <MaterialIcons name="people-outline" size={32} color="#2563EB" />
              </View>
              <Text className="text-base font-black text-slate-900">No customers found</Text>
              <Text className="text-xs text-slate-500 text-center mt-1 max-w-xs leading-4">
                Customers are saved automatically with exact visit history whenever you create a bill with a phone number.
              </Text>
              <TouchableOpacity
                onPress={openAddPartyModal}
                className="mt-4 bg-blue-600 px-4 py-2.5 rounded-xl flex-row items-center"
              >
                <Ionicons name="person-add" size={15} color="#FFFFFF" />
                <Text className="text-white font-extrabold text-xs ml-1.5">Add First Customer</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) => {
            if (!item) return null;
            const visits = Math.max(0, Number(item.visitCount ?? 0) || 0);
            const spent = Number(item.totalSpent ?? 0) || 0;
            const balance = Number(item.balance ?? 0) || 0;
            const isVip = isVipSchemeActive && Boolean(item.isRegular || visits >= vipVisitThreshold);
            const cleanPh = item.phone && item.phone !== "0000000000" ? item.phone : (item.whatsappNumber && item.whatsappNumber !== "0000000000" ? item.whatsappNumber : "");

            return (
              <View
                style={gridColumns > 1 ? { flex: 1, maxWidth: `${100 / gridColumns - 0.8}%` } : undefined}
                className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs justify-between"
              >
                <View>
                  <View className="flex-row items-start justify-between mb-3">
                    <View className="flex-row items-center flex-1 pr-2">
                      <View
                        style={{
                          backgroundColor: isVip ? "#FEF3C7" : "#EFF6FF",
                          borderColor: isVip ? "#F59E0B" : "#BFDBFE",
                          borderWidth: 1.5,
                        }}
                        className="w-10 h-10 rounded-2xl items-center justify-center mr-3"
                      >
                        <Text
                          style={{ color: isVip ? "#92400E" : "#1D4ED8" }}
                          className="text-xs font-black"
                        >
                          {getInitials(item.name)}
                        </Text>
                      </View>
                      <View className="flex-1">
                        <View className="flex-row items-center flex-wrap gap-1.5">
                          <Text className="text-sm font-black text-slate-900" numberOfLines={1}>
                            {item.name || "Customer"}
                          </Text>
                          {isVip ? (
                            <View className="bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300 flex-row items-center">
                              <FontAwesome name="star" size={9} color="#B45309" />
                              <Text className="text-[9.5px] font-extrabold text-amber-800 ml-1">VIP</Text>
                            </View>
                          ) : item.type === "supplier" ? (
                            <View className="bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                              <Text className="text-[9.5px] font-extrabold text-indigo-700">Supplier</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text className="text-xs text-slate-500 font-semibold mt-0.5">
                          {cleanPh ? `+91 ${cleanPh}` : "No phone saved"}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center gap-1">
                      <TouchableOpacity
                        onPress={() => openWhatsAppOffer(item)}
                        className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 items-center justify-center"
                      >
                        <FontAwesome name="whatsapp" size={15} color="#059669" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => openPerksDialog(item)}
                        className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 items-center justify-center"
                      >
                        <Ionicons name="gift-outline" size={15} color="#D97706" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => openEditPartyModal(item)}
                        className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 items-center justify-center"
                      >
                        <Ionicons name="create-outline" size={15} color="#2563EB" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteParty(item)}
                        className="w-8 h-8 rounded-xl bg-red-50 border border-red-200 items-center justify-center"
                      >
                        <Ionicons name="trash-outline" size={14} color="#DC2626" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View className="flex-row bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 gap-2">
                    <View className="flex-1">
                      <Text className="text-[9.5px] font-bold text-slate-400 uppercase">Visits</Text>
                      <Text className="text-xs font-black text-blue-700 mt-0.5">
                        {visits} {visits === 1 ? "visit" : "visits"}
                      </Text>
                    </View>
                    <View className="w-px bg-slate-200" />
                    <View className="flex-1">
                      <Text className="text-[9.5px] font-bold text-slate-400 uppercase">Total Spent</Text>
                      <Text className="text-xs font-black text-slate-900 mt-0.5">
                        Rs. {spent.toLocaleString("en-IN")}
                      </Text>
                    </View>
                    <View className="w-px bg-slate-200" />
                    <View className="flex-1 items-end">
                      <Text className="text-[9.5px] font-bold text-slate-400 uppercase">Udhar Due</Text>
                      <Text className={`text-xs font-black mt-0.5 ${balance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                        Rs. {balance.toLocaleString("en-IN")}
                      </Text>
                    </View>
                  </View>
                </View>

                {(Number(item.customDiscountPercent) > 0 || item.assignedFreebie) ? (
                  <View className="flex-row items-center gap-1.5 mt-2.5 flex-wrap">
                    {Number(item.customDiscountPercent) > 0 ? (
                      <View className="bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        <Text className="text-[10px] font-extrabold text-emerald-800">
                          {item.customDiscountPercent}% VIP OFF
                        </Text>
                      </View>
                    ) : null}
                    {item.assignedFreebie ? (
                      <View className="bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                        <Text className="text-[10px] font-extrabold text-blue-800">
                          Free: {item.assignedFreebie}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      <Modal
        visible={perksModalVisible}
        animationType={isWide ? "fade" : "slide"}
        transparent={true}
        onRequestClose={() => {
          Keyboard.dismiss();
          setPerksModalVisible(false);
        }}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <View
            style={{
              flex: 1,
              backgroundColor: "rgba(15,23,42,0.58)",
              justifyContent: isWide ? "center" : "flex-end",
              alignItems: "center",
              padding: isWide ? 24 : 0,
            }}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
            </TouchableWithoutFeedback>

            <View
              style={{
                width: "100%",
                maxWidth: 460,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                borderBottomLeftRadius: isWide ? 28 : 0,
                borderBottomRightRadius: isWide ? 28 : 0,
              }}
              className="bg-white p-6 max-h-[85%] shadow-2xl"
            >
              <View className="flex-row justify-between items-center pb-3 border-b border-slate-100">
                <View>
                  <Text className="text-base font-black text-slate-900">
                    {selectedParty?.name || "Customer Perks"}
                  </Text>
                  <Text className="text-xs text-slate-500">Configure VIP status and billing benefits</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setPerksModalVisible(false);
                  }}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>
              <ScrollView className="py-4" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <View className="flex-row items-center justify-between bg-slate-50 p-3.5 rounded-2xl border border-slate-200 mb-4">
                  <View className="flex-1 pr-2">
                    <Text className="text-xs font-extrabold text-slate-900">VIP / Regular Member</Text>
                    <Text className="text-[11px] text-slate-500">Unlock special discounts during billing</Text>
                  </View>
                  <Switch
                    value={formIsRegular}
                    onValueChange={setFormIsRegular}
                    trackColor={{ false: "#CBD5E1", true: "#93C5FD" }}
                    thumbColor={formIsRegular ? "#2563EB" : "#94A3B8"}
                  />
                </View>
                <View className="mb-3.5">
                  <Text className="text-xs font-bold text-slate-700 mb-1.5">Custom Discount (%)</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="0"
                    keyboardType="numeric"
                    value={formDiscount}
                    onChangeText={setFormDiscount}
                  />
                </View>
                <View className="mb-5">
                  <Text className="text-xs font-bold text-slate-700 mb-1.5">Complimentary Freebie Gift</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="e.g. Complimentary Beverage, Free Dessert"
                    value={formFreebie}
                    onChangeText={setFormFreebie}
                    onSubmitEditing={handleSavePerks}
                  />
                </View>
                <TouchableOpacity
                  onPress={handleSavePerks}
                  disabled={savingPerks}
                  className="w-full bg-blue-600 py-3.5 rounded-xl items-center shadow-sm flex-row justify-center"
                >
                  {savingPerks ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-extrabold text-sm">Save Customer Perks</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={editModalVisible}
        animationType={isWide ? "fade" : "slide"}
        transparent={true}
        onRequestClose={() => {
          Keyboard.dismiss();
          setEditModalVisible(false);
        }}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <View
            style={{
              flex: 1,
              backgroundColor: "rgba(15,23,42,0.58)",
              justifyContent: isWide ? "center" : "flex-end",
              alignItems: "center",
              padding: isWide ? 24 : 0,
            }}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
            </TouchableWithoutFeedback>

            <View
              style={{
                width: "100%",
                maxWidth: 480,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                borderBottomLeftRadius: isWide ? 28 : 0,
                borderBottomRightRadius: isWide ? 28 : 0,
              }}
              className="bg-white p-6 max-h-[88%] shadow-2xl"
            >
              <View className="flex-row justify-between items-center pb-3 border-b border-slate-100">
                <Text className="text-base font-black text-slate-900">
                  {editingParty ? "Edit Customer / Party" : "Add New Customer / Party"}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setEditModalVisible(false);
                  }}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView
                className="py-3"
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 24 }}
              >
                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-700 mb-1">Party Name *</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="Customer or supplier name"
                    value={partyFormName}
                    onChangeText={setPartyFormName}
                  />
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-700 mb-1">Phone / WhatsApp Number *</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="10-digit mobile number"
                    keyboardType="phone-pad"
                    value={partyFormPhone}
                    onChangeText={setPartyFormPhone}
                    maxLength={15}
                  />
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-700 mb-1">Party Type</Text>
                  <View className="flex-row gap-2">
                    {["customer", "supplier"].map((t) => (
                      <TouchableOpacity
                        key={t}
                        onPress={() => setPartyFormType(t)}
                        className={`flex-1 py-2.5 rounded-xl border items-center ${
                          partyFormType === t ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <Text className={`text-xs font-bold capitalize ${partyFormType === t ? "text-white" : "text-slate-700"}`}>
                          {t}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View className="flex-row gap-3 mb-3">
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-700 mb-1">Udhar Balance (Rs)</Text>
                    <TextInput placeholderTextColor="#64748B"
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                      placeholder="0"
                      keyboardType="numeric"
                      value={partyFormBalance}
                      onChangeText={setPartyFormBalance}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-700 mb-1">Visit Count</Text>
                    <TextInput placeholderTextColor="#64748B"
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                      placeholder="0"
                      keyboardType="numeric"
                      value={partyFormVisits}
                      onChangeText={setPartyFormVisits}
                    />
                  </View>
                </View>

                <View className="flex-row items-center justify-between bg-amber-50 p-3.5 rounded-2xl border border-amber-200 mb-3">
                  <View>
                    <Text className="text-xs font-extrabold text-slate-900">VIP / Regular Member</Text>
                    <Text className="text-[11px] text-slate-500">Always treat this customer as VIP</Text>
                  </View>
                  <Switch
                    value={partyFormIsRegular}
                    onValueChange={setPartyFormIsRegular}
                    trackColor={{ false: "#CBD5E1", true: "#FBBF24" }}
                    thumbColor={partyFormIsRegular ? "#D97706" : "#94A3B8"}
                  />
                </View>

                <View className="flex-row gap-3 mb-3">
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-700 mb-1">VIP Discount (%)</Text>
                    <TextInput placeholderTextColor="#64748B"
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                      placeholder="0"
                      keyboardType="numeric"
                      value={partyFormDiscount}
                      onChangeText={setPartyFormDiscount}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-700 mb-1">Freebie Gift</Text>
                    <TextInput placeholderTextColor="#64748B"
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                      placeholder="e.g. Cold Drink"
                      value={partyFormFreebie}
                      onChangeText={setPartyFormFreebie}
                    />
                  </View>
                </View>

                <View className="mb-3">
                  <Text className="text-xs font-bold text-slate-700 mb-1">Billing Address (Optional)</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="Street, city, pincode"
                    value={partyFormAddress}
                    onChangeText={setPartyFormAddress}
                  />
                </View>

                <View className="mb-5">
                  <Text className="text-xs font-bold text-slate-700 mb-1">GSTIN (Optional)</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="e.g. 19AAACB1234F1Z5"
                    autoCapitalize="characters"
                    value={partyFormGstin}
                    onChangeText={setPartyFormGstin}
                  />
                </View>

                <TouchableOpacity
                  onPress={handleSaveParty}
                  disabled={savingParty}
                  className="w-full bg-blue-600 py-3.5 rounded-xl items-center shadow-sm flex-row justify-center"
                >
                  {savingParty ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-extrabold text-sm">
                      {editingParty ? "Update Customer" : "Save Customer"}
                    </Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={vipOfferModalVisible}
        animationType={isWide ? "fade" : "slide"}
        transparent={true}
        onRequestClose={() => {
          Keyboard.dismiss();
          setVipOfferModalVisible(false);
        }}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <View
            style={{
              flex: 1,
              backgroundColor: "rgba(15,23,42,0.58)",
              justifyContent: isWide ? "center" : "flex-end",
              alignItems: "center",
              padding: isWide ? 24 : 0,
            }}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
            </TouchableWithoutFeedback>

            <View
              style={{
                width: "100%",
                maxWidth: 500,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                borderBottomLeftRadius: isWide ? 28 : 0,
                borderBottomRightRadius: isWide ? 28 : 0,
              }}
              className="bg-white p-6 max-h-[90%] shadow-2xl"
            >
              <View className="flex-row justify-between items-center pb-3 border-b border-slate-100">
                <View className="flex-row items-center">
                  <View className="w-10 h-10 rounded-2xl bg-amber-100 items-center justify-center mr-3 border border-amber-300">
                    <Ionicons name="gift" size={18} color="#B45309" />
                  </View>
                  <View>
                    <Text className="text-base font-black text-slate-900">Maintain All VIP Offers</Text>
                    <Text className="text-xs text-slate-500">
                      Universal rules for diners meeting visit criteria ({vipQualifyingCount} VIPs)
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setVipOfferModalVisible(false);
                  }}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              <ScrollView className="py-3" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 20 }}>
                <View className="bg-amber-50 p-3.5 rounded-2xl border border-amber-200 mb-4">
                  <Text className="text-xs font-extrabold text-amber-900 mb-1">How VIP Rules Work:</Text>
                  <Text className="text-[11.5px] text-amber-800 leading-4">
                    Customers reaching the visit threshold automatically receive this discount & freebie at billing unless an individual custom perk is set.
                  </Text>
                </View>

                <View className="mb-4">
                  <Text className="text-xs font-extrabold text-slate-800 mb-1.5 uppercase tracking-wide">
                    VIP Qualification Threshold (Visits)
                  </Text>
                  <View className="flex-row gap-2 mb-2">
                    {["2", "3", "5", "10"].map((num) => (
                      <TouchableOpacity
                        key={num}
                        onPress={() => setVipOfferThreshold(num)}
                        className={`flex-1 py-2 rounded-xl items-center border ${
                          vipOfferThreshold === num ? "bg-amber-500 border-amber-600" : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <Text className={`text-xs font-black ${vipOfferThreshold === num ? "text-white" : "text-slate-700"}`}>
                          {num}+ Visits
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold"
                    placeholder="Or enter custom visits (e.g. 2)"
                    keyboardType="numeric"
                    value={vipOfferThreshold}
                    onChangeText={setVipOfferThreshold}
                  />
                </View>

                <View className="flex-row items-center justify-between bg-slate-50 p-3.5 rounded-2xl border border-slate-200 mb-4">
                  <View className="flex-1 mr-3">
                    <Text className="text-xs font-black text-slate-800">Enable Universal VIP Offer</Text>
                    <Text className="text-[11px] text-slate-500">Auto-apply to qualifying VIP diners at POS checkout</Text>
                  </View>
                  <Switch
                    value={vipOfferEnabled}
                    onValueChange={setVipOfferEnabled}
                    trackColor={{ false: "#CBD5E1", true: "#FBBF24" }}
                    thumbColor={vipOfferEnabled ? "#D97706" : "#94A3B8"}
                  />
                </View>

                <View className="flex-row gap-3 mb-3.5">
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-700 mb-1">All-VIP Discount (%)</Text>
                    <TextInput placeholderTextColor="#64748B"
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-bold"
                      placeholder="e.g. 10"
                      keyboardType="numeric"
                      value={vipOfferDiscount}
                      onChangeText={setVipOfferDiscount}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-700 mb-1">Min Bill (Rs.)</Text>
                    <TextInput placeholderTextColor="#64748B"
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                      placeholder="0"
                      keyboardType="numeric"
                      value={vipOfferMinBill}
                      onChangeText={setVipOfferMinBill}
                    />
                  </View>
                </View>

                <View className="mb-3.5">
                  <Text className="text-xs font-bold text-slate-700 mb-1">All-VIP Complimentary Freebie</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                    placeholder="e.g. Complimentary Dessert, Welcome Drink"
                    value={vipOfferFreebie}
                    onChangeText={setVipOfferFreebie}
                  />
                </View>

                <View className="mb-5">
                  <Text className="text-xs font-bold text-slate-700 mb-1">VIP Offer Message (WhatsApp)</Text>
                  <TextInput placeholderTextColor="#64748B"
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900"
                    multiline
                    numberOfLines={2}
                    placeholder="Special VIP Diner Offer! Thank you for visiting us."
                    value={vipOfferMessage}
                    onChangeText={setVipOfferMessage}
                  />
                </View>

                <TouchableOpacity
                  onPress={handleSaveUniversalVipOffer}
                  disabled={savingVipOffer}
                  className="w-full bg-blue-600 py-3.5 rounded-xl items-center shadow-sm flex-row justify-center mb-2.5"
                >
                  {savingVipOffer ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />
                      <Text className="text-white font-extrabold text-sm ml-2">Save All-VIP Offer Rule</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setVipOfferModalVisible(false);
                    handleBulkVipOffer();
                  }}
                  className="w-full bg-emerald-600 py-3 rounded-xl items-center flex-row justify-center"
                >
                  <FontAwesome name="whatsapp" size={16} color="#FFFFFF" />
                  <Text className="text-white font-bold text-xs ml-2">Broadcast Offer to All VIPs on WhatsApp</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
