import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
  Switch,
  Platform,
  Modal,
  Linking,
  RefreshControl,
  KeyboardAvoidingView,
} from "react-native";
import { Ionicons, FontAwesome, FontAwesome5, MaterialIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, setApiBaseUrl, getApiBaseUrl } from "../config/api";
import {
  printTestSlip,
  INVOICE_STYLES,
  THEME_PRESET_DEFAULTS,
  THEME_ACCENT_SWATCHES,
  RECEIPT_SECTION_META,
  normalizeSectionOrder,
  resolveReceiptTheme,
} from "../utils/receiptPdfGenerator";
import { useResponsive, ResponsiveContainer } from "../utils/responsive";
import { THEME } from "../config/theme";
import ScreenHeader from "../components/ScreenHeader";
import StyledReceiptPreview from "../components/StyledReceiptPreview";

export default function SettingsScreen({ user, onOpenDrawer, onBack, onLogout, onProfileUpdated, initialTab = "profile" }) {
  const { isWide, headerTopPadding } = useResponsive();
  const [activeTab, setActiveTab] = useState(initialTab || "profile");
  const [vipSchemeEnabled, setVipSchemeEnabled] = useState(user?.vipSchemeEnabled !== false);
  const [vipVisitThreshold, setVipVisitThreshold] = useState(user?.vipVisitThreshold || 3);
  const [vipInputText, setVipInputText] = useState(String(user?.vipVisitThreshold || 3));
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (user?.vipSchemeEnabled !== undefined) {
      setVipSchemeEnabled(user.vipSchemeEnabled !== false);
    }
    if (user?.vipVisitThreshold) {
      setVipVisitThreshold(user.vipVisitThreshold);
      setVipInputText(String(user.vipVisitThreshold));
    }
  }, [user?.vipSchemeEnabled, user?.vipVisitThreshold]);
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [ownerName, setOwnerName] = useState(user?.name || "");
  const [businessName, setBusinessName] = useState(user?.businessName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [gstin, setGstin] = useState(user?.gstin || "");
  const [address, setAddress] = useState(user?.address || "");
  const [upiId, setUpiId] = useState(user?.upiId || "");
  const [logo, setLogo] = useState(user?.logo || "");
  const [fssaiNumber, setFssaiNumber] = useState(user?.fssaiNumber || "");
  const [billShowDynamicQr, setBillShowDynamicQr] = useState(
    user?.showDynamicUpiQr !== undefined ? Boolean(user.showDynamicUpiQr) : true
  );
  const [defaultServiceTaxRate, setDefaultServiceTaxRate] = useState(
    user?.defaultServiceTaxRate !== undefined ? String(user.defaultServiceTaxRate) : "0"
  );
  const [googleMapLocation, setGoogleMapLocation] = useState(user?.googleMapLocation || "");
  const [invoiceStyle, setInvoiceStyle] = useState(user?.invoiceStyle || "modern_zudio");
  const [invoiceThemeConfig, setInvoiceThemeConfig] = useState(() =>
    resolveReceiptTheme(user?.invoiceStyle || "modern_zudio", user?.invoiceThemeConfig || {})
  );
  const [inlinePreviewMode, setInlinePreviewMode] = useState("customer");
  const [draggedSectionId, setDraggedSectionId] = useState(null);
  const [dragOverSectionId, setDragOverSectionId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [printerSize, setPrinterSize] = useState(user?.thermalPrinterSize || "2inch");
  const [printTarget, setPrintTarget] = useState("both");
  const [autoPrintBill, setAutoPrintBill] = useState(false);
  const [showReceiptModalOnSave, setShowReceiptModalOnSave] = useState(true);
  const [billShowLogo, setBillShowLogo] = useState(true);
  const [billShowToken, setBillShowToken] = useState(true);
  const [billShowPhone, setBillShowPhone] = useState(true);
  const [billShowEmail, setBillShowEmail] = useState(true);
  const [billShowGstin, setBillShowGstin] = useState(true);
  const [billShowType, setBillShowType] = useState(true);
  const [billShowMapLocation, setBillShowMapLocation] = useState(
    user?.showGoogleMapOnBill !== undefined ? Boolean(user.showGoogleMapOnBill) : true
  );
  const [billFooter, setBillFooter] = useState("Thank you! Visit again.");
  const [showPreview, setShowPreview] = useState(false);
  const [previewTab, setPreviewTab] = useState("both");
  const [savingBillFormat, setSavingBillFormat] = useState(false);
  const [testingPrinter, setTestingPrinter] = useState(false);
  const [waStatus, setWaStatus] = useState("disconnected");
  const [waQr, setWaQr] = useState(null);
  const [waPhone, setWaPhone] = useState(null);
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState("");
  const [showPairingInput, setShowPairingInput] = useState(false);
  const [pairingPhone, setPairingPhone] = useState(user?.whatsappNumber || user?.phone || "");
  const [pairingCode, setPairingCode] = useState(null);
  const [pairingLoading, setPairingLoading] = useState(false);

  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailChangeStep, setEmailChangeStep] = useState(1);
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailChangeOtp, setEmailChangeOtp] = useState("");
  const [emailChangeMsg, setEmailChangeMsg] = useState("");
  const [emailChangeLoading, setEmailChangeLoading] = useState(false);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [curPassword, setCurPassword] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdLoading, setPwdLoading] = useState(false);

  const [aggregatorEnabled, setAggregatorEnabled] = useState(Boolean(user?.aggregatorConfig?.enabled));
  const [aggregatorOutletId, setAggregatorOutletId] = useState(user?.aggregatorConfig?.outletId || "");
  const [aggregatorSecret, setAggregatorSecret] = useState(user?.aggregatorConfig?.webhookSecret || "");
  useEffect(() => {
    fetchWaStatus();
    loadBillFormatSettings();
  }, []);
  const loadBillFormatSettings = async () => {
    try {
      const stored = await AsyncStorage.getItem("billFormatOptions");
      if (stored) {
        const opts = JSON.parse(stored);
        if (opts.paperWidth) setPrinterSize(opts.paperWidth);
        if (opts.invoiceStyle) setInvoiceStyle(opts.invoiceStyle);
        if (opts.invoiceThemeConfig) {
          setInvoiceThemeConfig(resolveReceiptTheme(opts.invoiceStyle || invoiceStyle, opts.invoiceThemeConfig));
        }
        if (opts.printTarget) {
          setPrintTarget(opts.printTarget);
          setPreviewTab(opts.printTarget === "kot" ? "cooker" : opts.printTarget === "customer" ? "customer" : "both");
        }
        if (opts.showLogo !== undefined) setBillShowLogo(opts.showLogo);
        if (opts.showTokenNumber !== undefined) setBillShowToken(opts.showTokenNumber);
        if (opts.showCustomerPhone !== undefined) setBillShowPhone(opts.showCustomerPhone);
        if (opts.showEmail !== undefined) setBillShowEmail(opts.showEmail);
        if (opts.showGstin !== undefined) setBillShowGstin(opts.showGstin);
        if (opts.showBillType !== undefined) setBillShowType(opts.showBillType);
        if (opts.showGoogleMapLocation !== undefined) setBillShowMapLocation(Boolean(opts.showGoogleMapLocation));
        if (opts.autoPrintBill !== undefined) setAutoPrintBill(Boolean(opts.autoPrintBill));
        if (opts.showReceiptModalOnSave !== undefined) setShowReceiptModalOnSave(Boolean(opts.showReceiptModalOnSave));
        if (opts.footerNote) setBillFooter(opts.footerNote);
      }
    } catch { }
  };
  const saveBillFormatSettings = async () => {
    setSavingBillFormat(true);
    try {
      const opts = {
        paperWidth: printerSize,
        invoiceStyle,
        invoiceThemeConfig,
        printTarget,
        autoPrintBill,
        showReceiptModalOnSave,
        showLogo: billShowLogo,
        showTokenNumber: billShowToken,
        showCustomerPhone: billShowPhone,
        showEmail: billShowEmail,
        showGstin: billShowGstin,
        showBillType: billShowType,
        showGoogleMapLocation: billShowMapLocation,
        showDynamicUpiQr: billShowDynamicQr,
        footerNote: billFooter,
      };
      await AsyncStorage.setItem("billFormatOptions", JSON.stringify(opts));
      const updateRes = await api.auth.updateProfile({
        invoiceStyle,
        invoiceThemeConfig,
        thermalPrinterSize: printerSize,
        showGoogleMapOnBill: billShowMapLocation,
        showDynamicUpiQr: billShowDynamicQr,
        printRestaurantLogo: billShowLogo,
        billFooterMessage: billFooter.trim(),
        fssaiNumber: fssaiNumber.trim(),
        ...(googleMapLocation.trim() ? { googleMapLocation: googleMapLocation.trim() } : {}),
      });
      if (updateRes?.success && updateRes?.user && onProfileUpdated) {
        onProfileUpdated(updateRes.user);
      }
      Alert.alert(
        "Saved",
        `Printer & Invoice settings updated! Active style: ${INVOICE_STYLES.find((s) => s.id === invoiceStyle)?.name || invoiceStyle
        }`
      );
    } catch {
      Alert.alert("Error", "Could not save printer settings");
    } finally {
      setSavingBillFormat(false);
    }
  };
  const handleSelectThemePreset = (styleId) => {
    setInvoiceStyle(styleId);
    setInvoiceThemeConfig((prev) => ({
      ...resolveReceiptTheme(styleId, {}),
      sectionOrder: normalizeSectionOrder(prev?.sectionOrder),
      hiddenSections: Array.isArray(prev?.hiddenSections) ? prev.hiddenSections : [],
    }));
  };
  const reorderReceiptSection = (fromId, toId) => {
    if (!fromId || !toId || fromId === toId) return;
    setInvoiceThemeConfig((prev) => {
      const list = [...normalizeSectionOrder(prev?.sectionOrder)];
      const fromIdx = list.indexOf(fromId);
      const toIdx = list.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, sectionOrder: list };
    });
  };
  const moveReceiptSection = (idx, dir) => {
    setInvoiceThemeConfig((prev) => {
      const list = [...normalizeSectionOrder(prev?.sectionOrder)];
      const target = idx + dir;
      if (target < 0 || target >= list.length) return prev;
      const tmp = list[idx];
      list[idx] = list[target];
      list[target] = tmp;
      return { ...prev, sectionOrder: list };
    });
  };
  const toggleReceiptSectionVisibility = (secId) => {
    if (secId === "items" || secId === "totals") return;
    setInvoiceThemeConfig((prev) => {
      const hidden = new Set(Array.isArray(prev?.hiddenSections) ? prev.hiddenSections : []);
      if (hidden.has(secId)) hidden.delete(secId);
      else hidden.add(secId);
      return { ...prev, hiddenSections: Array.from(hidden) };
    });
  };
  const handleTestPrint = async () => {
    setTestingPrinter(true);
    try {
      const storeData = {
        businessName: businessName || user?.businessName || "My Store",
        phone: user?.phone || "",
        address: address || user?.address || "",
        email: email || user?.email || "",
        gstin: gstin || user?.gstin || "",
        logo: logo || user?.logo || "",
        fssaiNumber: fssaiNumber || user?.fssaiNumber || "",
        upiId: upiId || user?.upiId || "",
        googleMapLocation: googleMapLocation || user?.googleMapLocation || "",
        invoiceThemeConfig,
      };
      const opts = {
        paperWidth: printerSize,
        invoiceStyle,
        invoiceThemeConfig,
        printTarget,
        autoPrintBill,
        showReceiptModalOnSave,
        showLogo: billShowLogo,
        showTokenNumber: billShowToken,
        showCustomerPhone: billShowPhone,
        showEmail: billShowEmail,
        showGstin: billShowGstin,
        showBillType: billShowType,
        showGoogleMapLocation: billShowMapLocation,
        footerNote: billFooter,
      };
      await printTestSlip(storeData, opts, printTarget);
    } catch (err) {
      Alert.alert("Print Notice", err.message || "Could not launch print service");
    } finally {
      setTestingPrinter(false);
    }
  };
  const showWaNotice = (title, message) => {
    if (Platform.OS === "web") {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const fetchWaStatus = async () => {
    try {
      const res = await api.whatsapp.getStatus();
      if (res && res.success) {
        setWaStatus(res.status);
        setWaQr(res.qrCode || null);
        setWaPhone(res.phoneNumber || null);
        if (res.lastError && res.status === "disconnected") {
          setWaError(res.lastError);
        } else if (res.status === "connected" || res.qrCode) {
          setWaError("");
        }
        if (res.status === "connected" && onProfileUpdated && user && !user.whatsappLinked) {
          const meRes = await api.auth.getMe().catch(() => null);
          if (meRes?.success && meRes?.user) {
            onProfileUpdated(meRes.user);
          }
        }
      }
    } catch { }
  };
  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchWaStatus();
      if (onProfileUpdated && user) {
        const res = await api.auth.getMe();
        if (res && res.success && res.user) {
          onProfileUpdated(res.user);
        }
      }
    } catch { }
    finally {
      setRefreshing(false);
    }
  };
  useEffect(() => {
    let interval = null;
    if (waStatus === "scan_qr" || waStatus === "reconnecting" || waLoading || pairingCode || showPairingInput) {
      interval = setInterval(() => {
        fetchWaStatus();
      }, 3000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [waStatus, waLoading, pairingCode, showPairingInput]);
  const handleStartWaLink = async (force = false) => {
    setWaLoading(true);
    setWaError("");
    setPairingCode(null);
    try {
      const res = await api.whatsapp.init(force);
      if (res && res.success) {
        setWaStatus(res.status || "scan_qr");
        setWaQr(res.qrCode || null);
        setWaPhone(res.phoneNumber || null);
        if (res.lastError && !res.qrCode && res.status !== "connected") {
          setWaError(res.lastError);
        } else if (!res.qrCode && res.status !== "connected" && res.status !== "reconnecting") {
          setWaStatus("scan_qr");
        }
      } else {
        const msg = res?.message || "Could not connect to WhatsApp backend server. Please verify backend connectivity.";
        setWaError(msg);
        showWaNotice("WhatsApp Notice", msg);
      }
    } catch (err) {
      const msg = err.message || "Could not start WhatsApp linking";
      setWaError(msg);
      showWaNotice("Error", msg);
    } finally {
      setWaLoading(false);
    }
  };
  const startPairingPolling = () => {
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts++;
      try {
        const res = await api.whatsapp.getStatus();
        if (res && res.success && res.status === "connected") {
          clearInterval(interval);
          setWaStatus("connected");
          setWaPhone(res.phoneNumber);
          setPairingCode(null);
          setShowPairingInput(false);
          setWaError("");
          if (onProfileUpdated) {
            const meRes = await api.auth.getMe().catch(() => null);
            if (meRes?.success && meRes?.user) onProfileUpdated(meRes.user);
          }
          showWaNotice(
            "WhatsApp 24/7 Linked!",
            `Successfully connected WhatsApp (+${res.phoneNumber || "linked"}). Automatic bills & broadcasts are active!`
          );
        }
      } catch { }
      if (attempts >= 40) {
        clearInterval(interval);
      }
    }, 2500);
  };
  const handleGetPairingCode = async () => {
    let raw = (pairingPhone || user?.whatsappNumber || user?.phone || "").replace(/[^0-9]/g, "");
    if (!raw) {
      showWaNotice("Phone Required", "Please enter your 10-digit WhatsApp phone number");
      return;
    }
    raw = raw.replace(/^0+/, "");
    if (raw.startsWith("91") && raw.length === 12) {
      raw = raw.slice(2);
    }
    if (raw.length !== 10) {
      showWaNotice("Invalid Phone", "Please enter a valid 10-digit mobile number (e.g. 9876543210)");
      return;
    }
    const fullNumber = `91${raw}`;
    setPairingLoading(true);
    setWaError("");
    setPairingCode(null);
    try {
      const res = await api.whatsapp.getPairingCode(fullNumber);
      if (res && res.success && res.code) {
        setPairingCode(res.code);
        setWaStatus("scan_qr");
        startPairingPolling();
      } else {
        const msg = res?.message || "Could not generate pairing code. Please try QR code scan.";
        setWaError(msg);
        showWaNotice("Notice", msg);
      }
    } catch (err) {
      const msg = err.message || "Failed to generate pairing code. Please try QR code scan.";
      setWaError(msg);
      showWaNotice("Notice", msg);
    } finally {
      setPairingLoading(false);
    }
  };
  const performDisconnectWa = async () => {
    setWaLoading(true);
    setWaError("");
    try {
      const res = await api.whatsapp.disconnect();
      if (res && res.success === false) {
        showWaNotice("Error", res.message || "Could not unlink WhatsApp");
        return;
      }
      setWaStatus("disconnected");
      setWaQr(null);
      setWaPhone(null);
      setPairingCode(null);
      setShowPairingInput(false);
      if (onProfileUpdated && user) {
        onProfileUpdated({ ...user, whatsappLinked: false, whatsappLinkedNumber: "" });
      }
    } catch (err) {
      showWaNotice("Error", err?.message || "Could not unlink WhatsApp");
    } finally {
      setWaLoading(false);
    }
  };
  const handleDisconnectWa = async () => {
    if (Platform.OS === "web") {
      if (window.confirm("Are you sure you want to unlink WhatsApp from this account?")) {
        performDisconnectWa();
      }
      return;
    }
    Alert.alert(
      "Unlink WhatsApp",
      "Are you sure you want to unlink WhatsApp from this device? Multi-day sync will be stopped.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unlink",
          style: "destructive",
          onPress: performDisconnectWa,
        },
      ]
    );
  };
  const handlePickLogo = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const imageUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
        setLogo(imageUri);
      }
    } catch (err) {
      Alert.alert("Error", "Could not pick image");
    }
  };
  const handleSaveProfile = async () => {
    setSaving(true);
    const thresholdVal = Math.max(1, parseInt(vipInputText || vipVisitThreshold, 10) || 3);
    setVipVisitThreshold(thresholdVal);
    setVipInputText(String(thresholdVal));
    AsyncStorage.setItem("party_vip_scheme_enabled", String(vipSchemeEnabled)).catch(() => { });
    AsyncStorage.setItem("party_vip_threshold", String(thresholdVal)).catch(() => { });
    const res = await api.auth.updateProfile({
      name: ownerName.trim() || undefined,
      businessName: businessName.trim(),
      businessType: "restaurant",
      email: email.trim() || undefined,
      gstin: gstin.trim() || undefined,
      fssaiNumber: fssaiNumber.trim() || undefined,
      printRestaurantLogo: billShowLogo,
      showDynamicUpiQr: billShowDynamicQr,
      billFooterMessage: billFooter.trim(),
      defaultServiceTaxRate: Number(defaultServiceTaxRate) || 0,
      address: address.trim() || undefined,
      googleMapLocation: googleMapLocation.trim() || "",
      showGoogleMapOnBill: billShowMapLocation,
      upiId: upiId.trim() || undefined,
      logo: logo || "",
      invoiceStyle,
      thermalPrinterSize: printerSize,
      vipSchemeEnabled,
      vipVisitThreshold: thresholdVal,
      aggregatorConfig: {
        enabled: aggregatorEnabled,
        outletId: aggregatorOutletId.trim(),
        webhookSecret: aggregatorSecret.trim(),
      },
    });
    setSaving(false);
    if (res.success && res.user) {
      if (onProfileUpdated) onProfileUpdated(res.user);
      showWaNotice("Settings Saved", "Profile & Business configurations updated successfully");
    } else {
      showWaNotice("Error", res.message || "Failed to update profile");
    }
  };

  const openEmailChangeModal = () => {
    setEmailChangeStep(1);
    setEmailChangePassword("");
    setNewEmailInput("");
    setEmailChangeOtp("");
    setEmailChangeMsg("");
    setShowEmailModal(true);
  };

  const handleRequestEmailChange = async () => {
    const trimmedEmail = newEmailInput.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      showWaNotice("Invalid Email", "Please enter a valid new email address");
      return;
    }
    if (!emailChangePassword) {
      showWaNotice("Password Required", "Enter your current password to authorize this change");
      return;
    }
    setEmailChangeLoading(true);
    const res = await api.auth.requestEmailChange({
      currentPassword: emailChangePassword,
      newEmail: trimmedEmail,
    });
    setEmailChangeLoading(false);
    if (res.success) {
      setEmailChangeStep(2);
      setEmailChangeMsg(res.message || "Verification OTP sent to your new Email & registered WhatsApp.");
    } else {
      showWaNotice("Verification Failed", res.message || "Could not verify password or send OTP");
    }
  };

  const handleConfirmEmailChange = async () => {
    const trimmedEmail = newEmailInput.trim().toLowerCase();
    if (!emailChangeOtp.trim() || emailChangeOtp.trim().length < 6) {
      showWaNotice("OTP Required", "Enter the 6-digit verification code");
      return;
    }
    setEmailChangeLoading(true);
    const res = await api.auth.confirmEmailChange({
      newEmail: trimmedEmail,
      otpCode: emailChangeOtp.trim(),
    });
    setEmailChangeLoading(false);
    if (res.success && res.user) {
      setEmail(res.user.email || trimmedEmail);
      if (onProfileUpdated) onProfileUpdated(res.user);
      setShowEmailModal(false);
      showWaNotice("Email Updated", res.message || "Your store email has been updated securely.");
    } else {
      showWaNotice("Error", res.message || "Invalid or expired OTP code");
    }
  };

  const openPasswordModal = () => {
    setCurPassword("");
    setNewPwd("");
    setConfirmPwd("");
    setShowPasswordModal(true);
  };

  const handleChangePassword = async () => {
    if (!curPassword) {
      showWaNotice("Password Required", "Please enter your current password");
      return;
    }
    if (newPwd.length < 6) {
      showWaNotice("Weak Password", "New password must be at least 6 characters long");
      return;
    }
    if (newPwd !== confirmPwd) {
      showWaNotice("Mismatch", "New password and confirm password do not match");
      return;
    }
    setPwdLoading(true);
    const res = await api.auth.changePassword({
      currentPassword: curPassword,
      newPassword: newPwd,
    });
    setPwdLoading(false);
    if (res.success) {
      setShowPasswordModal(false);
      showWaNotice("Password Changed", res.message || "Your password was updated successfully.");
    } else {
      showWaNotice("Failed", res.message || "Could not update password");
    }
  };
  const pageGutter = isWide ? 24 : 12;

  return (
    <View style={{ flex: 1, backgroundColor: THEME.surface }}>
      <ScreenHeader
        title="Settings & Store"
        subtitle="Business Profile, Thermal Printer, Receipt Themes & WhatsApp 24/7"
        icon="settings"
        onOpenDrawer={onOpenDrawer}
        onBack={onBack}
        rightActions={
          <TouchableOpacity
            onPress={handleSaveProfile}
            disabled={saving}
            style={{
              backgroundColor: isWide ? THEME.primary : "#FFFFFF",
              paddingHorizontal: isWide ? 14 : 11,
              paddingVertical: isWide ? 8 : 6,
              borderRadius: 10,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            {saving ? (
              <ActivityIndicator size="small" color={isWide ? "#FFFFFF" : THEME.primary} />
            ) : (
              <>
                <Ionicons name="checkmark-done" size={15} color={isWide ? "#FFFFFF" : THEME.primary} />
                <Text style={{ color: isWide ? "#FFFFFF" : THEME.primary, fontSize: 12, fontWeight: "800", marginLeft: 5 }}>
                  Save All
                </Text>
              </>
            )}
          </TouchableOpacity>
        }
      />

      <View style={{ backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingHorizontal: pageGutter, paddingVertical: 10 }}>
        <ResponsiveContainer maxWidth={1200}>
          <View className="flex-row bg-slate-100 p-1 rounded-2xl border border-slate-200" style={{ maxWidth: isWide ? 520 : undefined }}>
            {[
              { key: "profile", label: "Store Profile", icon: "storefront-outline" },
              { key: "printer", label: "Printer & Bills", icon: "print-outline" },
              { key: "whatsapp", label: "WhatsApp 24/7", icon: "logo-whatsapp" },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  className={`flex-1 flex-row items-center justify-center px-2.5 py-2 rounded-xl ${active ? "bg-white shadow-xs" : "bg-transparent"}`}
                >
                  <Ionicons
                    name={tab.icon}
                    size={15}
                    color={active ? (tab.key === "whatsapp" ? "#059669" : "#2563EB") : "#64748B"}
                  />
                  <Text
                    className={`text-xs font-extrabold ml-1.5 ${active ? (tab.key === "whatsapp" ? "text-emerald-700" : "text-blue-700") : "text-slate-600"
                      }`}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ResponsiveContainer>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: pageGutter, paddingTop: 14, paddingBottom: 80, flexGrow: 1 }}
          showsVerticalScrollIndicator={true}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          nestedScrollEnabled={true}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handlePullRefresh}
              tintColor="#2563EB"
              colors={["#2563EB"]}
            />
          }
        >
          <ResponsiveContainer maxWidth={1200}>
            {activeTab === "profile" && (
              <View style={isWide ? { flexDirection: "row", gap: 16, alignItems: "flex-start" } : undefined}>
                {/* Left Column: Store Identity, Contact & Location */}
                <View style={isWide ? { flex: 1.05 } : undefined}>
                  <View className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                    <View className="flex-row items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
                      <View className="flex-row items-center">
                        <View className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 items-center justify-center mr-2.5">
                          <Ionicons name="storefront-outline" size={16} color="#2563EB" />
                        </View>
                        <View>
                          <Text className="text-sm font-extrabold text-slate-900">
                            Store Identity & Contact
                          </Text>
                          <Text className="text-[11px] text-slate-500">
                            Brand details printed on bills and customer messages
                          </Text>
                        </View>
                      </View>
                      <View className="bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                        <Text className="text-[10px] text-blue-700 font-bold">Profile</Text>
                      </View>
                    </View>
                    <View className="items-center my-3">
                      {logo ? (
                        <View className="items-center">
                          <TouchableOpacity onPress={handlePickLogo} className="relative">
                            <Image
                              source={{ uri: logo }}
                              style={{ width: 88, height: 88, borderRadius: 44, borderWidth: 2, borderColor: "#DBEAFE" }}
                            />
                            <View className="absolute bottom-0 right-0 bg-blue-600 w-7 h-7 rounded-full items-center justify-center border-2 border-white">
                              <Ionicons name="camera" size={14} color="#FFFFFF" />
                            </View>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => setLogo("")} className="mt-2">
                            <Text className="text-xs text-red-500 font-semibold">Remove Logo</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          onPress={handlePickLogo}
                          className="w-24 h-24 rounded-full bg-slate-50 border-2 border-dashed border-blue-300 items-center justify-center"
                        >
                          <Ionicons name="camera-outline" size={26} color="#2563EB" />
                          <Text className="text-[10.5px] text-blue-600 font-bold mt-1">Upload Logo</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <View className="mb-3">
                      <Text className="text-xs font-bold text-slate-700 mb-1.5">Owner Name</Text>
                      <TextInput
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                        value={ownerName}
                        onChangeText={setOwnerName}
                        placeholder="e.g. Ramesh Kumar"
                        placeholderTextColor="#64748B"
                      />
                    </View>
                    <View className="mb-3">
                      <Text className="text-xs font-bold text-slate-700 mb-1.5">Store / Business Name</Text>
                      <TextInput
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                        value={businessName}
                        onChangeText={setBusinessName}
                        placeholder="e.g. Royal Restaurant & Cafe"
                        placeholderTextColor="#64748B"
                      />
                    </View>
                    <View className="mb-3">
                      <Text className="text-xs font-bold text-slate-700 mb-1.5">Registered Phone Number</Text>
                      <TextInput placeholderTextColor="#64748B"
                        className="bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500"
                        value={user?.phone || ""}
                        editable={false}
                      />
                    </View>
                    <View className="mb-3">
                      <View className="flex-row items-center justify-between mb-1.5">
                        <Text className="text-xs font-bold text-slate-700">Store Email Address</Text>
                        {user?.email ? (
                          <TouchableOpacity onPress={openEmailChangeModal}>
                            <Text className="text-xs font-bold text-blue-600">Reset / Change Email</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                      <TextInput
                        className={`border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm ${user?.email ? "bg-slate-100 text-slate-500" : "bg-slate-50 text-slate-900"}`}
                        placeholder="e.g. store@example.com"
                        placeholderTextColor="#64748B"
                        value={email}
                        onChangeText={setEmail}
                        editable={!user?.email}
                        keyboardType="email-address"
                        autoCapitalize="none"
                      />
                      <Text className="text-[11px] text-slate-400 mt-1">
                        {user?.email
                          ? "Verified email — changing it requires password + 6-digit OTP verification."
                          : "Shown on receipts, digital bills, and used for password recovery."}
                      </Text>
                    </View>
                    <View className="mb-3">
                      <Text className="text-xs font-bold text-slate-700 mb-1.5">Store Address</Text>
                      <TextInput
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                        placeholder="Street, City, State, PIN"
                        placeholderTextColor="#64748B"
                        value={address}
                        onChangeText={setAddress}
                      />
                    </View>
                    <View className="mb-1">
                      <View className="flex-row items-center justify-between mb-1.5">
                        <Text className="text-xs font-bold text-slate-700">Google Maps Location Link / URL</Text>
                        {googleMapLocation ? (
                          <TouchableOpacity
                            onPress={() => {
                              const url = googleMapLocation.startsWith("http") ? googleMapLocation : `https://${googleMapLocation}`;
                              Linking.openURL(url).catch(() => Alert.alert("Error", "Could not open map URL"));
                            }}
                          >
                            <Text className="text-xs font-bold text-blue-600">Test / Open Map</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                      <TextInput
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                        placeholder="e.g. https://maps.app.goo.gl/xyz or Google Maps share link"
                        placeholderTextColor="#64748B"
                        value={googleMapLocation}
                        onChangeText={setGoogleMapLocation}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                      <Text className="text-[11px] text-slate-400 mt-1">
                        Shown on WhatsApp invoice messages and printed bills so customers can find and review your store.
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Right Column: Compliance, VIP Club, Security & Integrations */}
                <View style={isWide ? { flex: 1 } : undefined}>
                  <View className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                    <View className="flex-row items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
                      <View className="flex-row items-center">
                        <View className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 items-center justify-center mr-2.5">
                          <Ionicons name="receipt-outline" size={16} color="#059669" />
                        </View>
                        <View>
                          <Text className="text-sm font-extrabold text-slate-900">
                            Tax, UPI & VIP Club
                          </Text>
                          <Text className="text-[11px] text-slate-500">
                            Compliance numbers, payment QR & customer loyalty
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={isWide ? { flexDirection: "row", gap: 10 } : undefined}>
                      <View style={isWide ? { flex: 1 } : undefined} className="mb-3">
                        <Text className="text-xs font-bold text-slate-700 mb-1.5">GSTIN Tax Number</Text>
                        <TextInput
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                          placeholder="e.g. 19AAACB1234F1Z5"
                          placeholderTextColor="#64748B"
                          value={gstin}
                          onChangeText={setGstin}
                          autoCapitalize="characters"
                        />
                      </View>
                      <View style={isWide ? { flex: 1 } : undefined} className="mb-3">
                        <Text className="text-xs font-bold text-slate-700 mb-1.5">FSSAI License Number</Text>
                        <TextInput
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                          placeholder="e.g. 12823019000123"
                          placeholderTextColor="#64748B"
                          value={fssaiNumber}
                          onChangeText={setFssaiNumber}
                          keyboardType="numeric"
                        />
                      </View>
                    </View>
                    <View style={isWide ? { flexDirection: "row", gap: 10 } : undefined}>
                      <View style={isWide ? { flex: 1 } : undefined} className="mb-3">
                        <Text className="text-xs font-bold text-slate-700 mb-1.5">Default Service Charge (%)</Text>
                        <TextInput
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                          placeholder="0"
                          placeholderTextColor="#64748B"
                          value={defaultServiceTaxRate}
                          onChangeText={setDefaultServiceTaxRate}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={isWide ? { flex: 1 } : undefined} className="mb-3">
                        <Text className="text-xs font-bold text-slate-700 mb-1.5">UPI ID (for Bill QR)</Text>
                        <TextInput
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                          placeholder="e.g. storename@okaxis"
                          placeholderTextColor="#64748B"
                          value={upiId}
                          onChangeText={setUpiId}
                        />
                      </View>
                    </View>
                    <View className="pt-3 border-t border-slate-100">
                      <View className="flex-row items-center justify-between mb-2">
                        <View className="flex-1 mr-3">
                          <View className="flex-row items-center gap-1.5">
                            <Ionicons name="ribbon" size={17} color={vipSchemeEnabled ? "#2563EB" : "#94A3B8"} />
                            <Text className="text-xs font-bold text-slate-800">VIP Club & Loyalty Scheme</Text>
                            <View className={`px-2 py-0.5 rounded-full ${vipSchemeEnabled ? "bg-emerald-100" : "bg-slate-200"}`}>
                              <Text className={`text-[10px] font-extrabold ${vipSchemeEnabled ? "text-emerald-800" : "text-slate-600"}`}>
                                {vipSchemeEnabled ? "ACTIVE" : "OFF"}
                              </Text>
                            </View>
                          </View>
                          <Text className="text-[11px] text-slate-500 mt-0.5">
                            {vipSchemeEnabled
                              ? "Switch off anytime to disable all VIP perks, auto-discounts and VIP tagging across your store."
                              : "VIP scheme is currently OFF. Diners will not receive VIP status or automatic discounts."}
                          </Text>
                        </View>
                        <Switch
                          value={vipSchemeEnabled}
                          onValueChange={setVipSchemeEnabled}
                          trackColor={{ false: "#CBD5E1", true: "#93C5FD" }}
                          thumbColor={vipSchemeEnabled ? "#2563EB" : "#F1F5F9"}
                        />
                      </View>

                      {vipSchemeEnabled ? (
                        <View className="mt-2 bg-blue-50/70 p-3 rounded-xl border border-blue-200">
                          <View className="flex-row items-center justify-between mb-1">
                            <Text className="text-xs font-bold text-slate-700">VIP Qualification (Visits)</Text>
                            <Text className="text-[11px] font-bold text-blue-600">{vipVisitThreshold} Visits</Text>
                          </View>
                          <Text className="text-[11px] text-slate-500 mb-2">
                            Customers reaching this visit count are automatically awarded VIP privileges.
                          </Text>
                          <View className="flex-row items-center gap-2">
                            {[2, 3, 4, 5].map((threshold) => (
                              <TouchableOpacity
                                key={threshold}
                                onPress={() => {
                                  setVipVisitThreshold(threshold);
                                  setVipInputText(String(threshold));
                                }}
                                className={`flex-1 py-2 rounded-xl border items-center ${vipVisitThreshold === threshold
                                  ? "bg-blue-600 border-blue-600 shadow-xs"
                                  : "bg-white border-slate-300"
                                  }`}
                              >
                                <Text
                                  className={`text-xs font-bold ${vipVisitThreshold === threshold ? "text-white" : "text-slate-700"
                                    }`}
                                >
                                  {threshold}
                                </Text>
                              </TouchableOpacity>
                            ))}
                            <TextInput placeholderTextColor="#64748B"
                              className="w-14 bg-white border border-slate-300 rounded-xl py-2 text-center text-xs font-bold text-slate-900"
                              keyboardType="numeric"
                              placeholder="Custom"
                              value={vipInputText}
                              onChangeText={(txt) => {
                                const clean = txt.replace(/[^0-9]/g, "");
                                setVipInputText(clean);
                                const n = parseInt(clean, 10);
                                if (!isNaN(n) && n >= 1) setVipVisitThreshold(n);
                              }}
                              maxLength={3}
                            />
                          </View>
                        </View>
                      ) : (
                        <View className="mt-1 p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex-row items-center">
                          <Ionicons name="information-circle-outline" size={17} color="#64748B" />
                          <Text className="text-[11px] text-slate-600 ml-1.5 flex-1 font-medium">
                            VIP Scheme is switched off. Diners will not receive VIP discounts at checkout.
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={handleSaveProfile}
                    disabled={saving}
                    className="bg-blue-600 py-3.5 rounded-xl flex-row items-center justify-center mb-4 shadow-sm"
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                        <Text className="text-white font-bold text-sm ml-2">Save Profile Settings</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <View className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                    <View className="flex-row items-center mb-2">
                      <Ionicons name="shield-checkmark-outline" size={18} color="#2563EB" />
                      <Text className="text-sm font-bold text-slate-900 ml-2">Account Security</Text>
                    </View>
                    <Text className="text-xs text-slate-500 mb-3">
                      Protect your billing account with password & OTP-verified email updates.
                    </Text>
                    <View className="flex-row gap-2">
                      <TouchableOpacity
                        onPress={openEmailChangeModal}
                        className="flex-1 bg-blue-50 border border-blue-200 py-2.5 px-3 rounded-xl flex-row items-center justify-center"
                      >
                        <Ionicons name="mail-outline" size={16} color="#1D4ED8" />
                        <Text className="text-blue-700 font-bold text-xs ml-1.5">Reset / Change Email</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={openPasswordModal}
                        className="flex-1 bg-slate-100 border border-slate-300 py-2.5 px-3 rounded-xl flex-row items-center justify-center"
                      >
                        <Ionicons name="key-outline" size={16} color="#334155" />
                        <Text className="text-slate-700 font-bold text-xs ml-1.5">Change Password</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                    <View className="flex-row items-center justify-between mb-2">
                      <View className="flex-row items-center flex-1 pr-2">
                        <Ionicons name="fast-food-outline" size={18} color="#2563EB" />
                        <Text className="text-sm font-bold text-slate-900 ml-2">
                          Swiggy / Zomato Webhook (Live Orders)
                        </Text>
                      </View>
                      <Switch
                        value={aggregatorEnabled}
                        onValueChange={setAggregatorEnabled}
                        trackColor={{ false: "#CBD5E1", true: "#93C5FD" }}
                        thumbColor={aggregatorEnabled ? "#2563EB" : "#F8FAFC"}
                      />
                    </View>
                    <Text className="text-xs text-slate-500 mb-3">
                      Receive automatic Swiggy & Zomato orders via UrbanPiper or POS Partner webhooks (orders auto-create bills & update stock).
                    </Text>
                    <View className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 mb-3">
                      <Text className="text-[10px] font-bold text-slate-500 uppercase">Your Webhook URL</Text>
                      <Text selectable className="text-[11px] font-mono text-blue-700 mt-0.5">
                        {`${getApiBaseUrl()}/invoices/webhook/aggregator/${user?._id || "<store-id>"}`}
                      </Text>
                    </View>
                    <View className="mb-2.5">
                      <Text className="text-xs font-bold text-slate-700 mb-1">Outlet / Store ID (Optional)</Text>
                      <TextInput
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900"
                        placeholder="e.g. outlet_8392"
                        placeholderTextColor="#64748B"
                        value={aggregatorOutletId}
                        onChangeText={setAggregatorOutletId}
                        autoCapitalize="none"
                      />
                    </View>
                    <View className="mb-1">
                      <View className="flex-row items-center justify-between mb-1">
                        <Text className="text-xs font-bold text-slate-700">Webhook Secret (x-webhook-secret)</Text>
                        <TouchableOpacity
                          onPress={() => {
                            const rnd = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
                            setAggregatorSecret(`whsec_${rnd}`);
                          }}
                        >
                          <Text className="text-xs font-bold text-blue-600">Generate Secret</Text>
                        </TouchableOpacity>
                      </View>
                      <TextInput
                        className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm font-mono text-slate-900"
                        placeholder="Paste or generate secret, then Save"
                        placeholderTextColor="#64748B"
                        value={aggregatorSecret}
                        onChangeText={setAggregatorSecret}
                        autoCapitalize="none"
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={onLogout}
                    className="w-full bg-red-50 border border-red-200 py-3.5 rounded-xl flex-row items-center justify-center mb-8"
                  >
                    <Ionicons name="log-out-outline" size={17} color="#DC2626" />
                    <Text className="text-red-600 font-bold text-sm ml-1.5">Logout Account</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {activeTab === "printer" && (
              <View style={isWide ? { flexDirection: "row", gap: 16, alignItems: "flex-start" } : undefined}>
                <View style={isWide ? { flex: 1.05 } : undefined}>
                  <View className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                    <View className="flex-row items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
                      <View className="flex-1 pr-2">
                        <Text className="text-sm font-extrabold text-slate-900">
                          1. Choose a Receipt & PDF Template
                        </Text>
                        <Text className="text-[11px] text-slate-500 mt-0.5">
                          Tap any card to apply & preview your bill design
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setShowPreview(true)}
                        className="bg-slate-900 px-3 py-1.5 rounded-xl flex-row items-center"
                      >
                        <Ionicons name="eye-outline" size={13} color="#FFFFFF" />
                        <Text className="text-[11px] text-white font-bold ml-1">Full Preview</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
                      {INVOICE_STYLES.map((style) => {
                        const preset = THEME_PRESET_DEFAULTS[style.id] || THEME_PRESET_DEFAULTS.modern_zudio;
                        const activeAccent = isSelectedAccent(style.id);
                        function isSelectedAccent(id) {
                          return invoiceStyle === id ? invoiceThemeConfig.accentColor : preset.accentColor;
                        }
                        const isSelected = invoiceStyle === style.id;
                        const isBannerPreset = preset.headerStyle === "banner";
                        const isBorderedPreset = preset.headerStyle === "bordered";
                        return (
                          <TouchableOpacity
                            key={style.id}
                            onPress={() => handleSelectThemePreset(style.id)}
                            activeOpacity={0.85}
                            style={{ width: isWide ? "48.6%" : "48.2%" }}
                            className={`p-2.5 rounded-2xl border ${isSelected ? "bg-blue-50/70 border-blue-600 shadow-xs" : "bg-slate-50 border-slate-200"}`}
                          >
                            <View
                              style={{
                                backgroundColor: "#FFFFFF",
                                borderRadius: 10,
                                padding: 8,
                                borderWidth: isBorderedPreset ? 1.5 : 1,
                                borderColor: isSelected ? activeAccent : "#E2E8F0",
                                marginBottom: 8,
                              }}
                            >
                              <View
                                style={{
                                  backgroundColor: isBannerPreset ? activeAccent : preset.headerStyle === "tinted" ? "#E2E8F0" : "#F8FAFC",
                                  borderRadius: 5,
                                  paddingVertical: 5,
                                  paddingHorizontal: 6,
                                  alignItems: "center",
                                  marginBottom: 6,
                                  borderTopWidth: preset.headerStyle === "tinted" ? 3 : 0,
                                  borderTopColor: activeAccent,
                                }}
                              >
                                <View style={{ width: "62%", height: 5, borderRadius: 3, backgroundColor: isBannerPreset ? "#FFFFFF" : activeAccent }} />
                                <View style={{ width: "38%", height: 3, borderRadius: 2, backgroundColor: isBannerPreset ? "rgba(255,255,255,0.65)" : "#94A3B8", marginTop: 3 }} />
                              </View>
                              <View style={{ gap: 4, marginBottom: 6 }}>
                                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                  <View style={{ width: "54%", height: 3.5, borderRadius: 2, backgroundColor: "#CBD5E1" }} />
                                  <View style={{ width: "22%", height: 3.5, borderRadius: 2, backgroundColor: "#94A3B8" }} />
                                </View>
                                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                                  <View style={{ width: "44%", height: 3.5, borderRadius: 2, backgroundColor: "#CBD5E1" }} />
                                  <View style={{ width: "20%", height: 3.5, borderRadius: 2, backgroundColor: "#94A3B8" }} />
                                </View>
                              </View>
                              <View style={{ height: 6, borderRadius: 3, backgroundColor: activeAccent, opacity: 0.9 }} />
                            </View>

                            <View className="flex-row items-center justify-between mb-0.5">
                              <Text className={`text-xs font-extrabold flex-1 pr-1 ${isSelected ? "text-blue-900" : "text-slate-900"}`} numberOfLines={1}>
                                {style.name}
                              </Text>
                              <View
                                className={`w-5 h-5 rounded-full border items-center justify-center ${isSelected ? "border-blue-600 bg-blue-600" : "border-slate-300 bg-white"}`}
                              >
                                {isSelected ? <Ionicons name="checkmark" size={11} color="#FFFFFF" /> : null}
                              </View>
                            </View>
                            <View className="flex-row items-center justify-between mt-1">
                              <View className={`px-1.5 py-0.5 rounded ${isSelected ? "bg-blue-100" : "bg-slate-200"}`}>
                                <Text className={`text-[9px] font-bold ${isSelected ? "text-blue-700" : "text-slate-700"}`}>
                                  {style.badge}
                                </Text>
                              </View>
                              <TouchableOpacity
                                onPress={() => {
                                  handleSelectThemePreset(style.id);
                                  setShowPreview(true);
                                }}
                              >
                                <Text className="text-[10.5px] font-bold text-blue-600">Preview</Text>
                              </TouchableOpacity>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <View className="pt-3 border-t border-slate-100">
                      <View className="flex-row items-center justify-between mb-2">
                        <View className="flex-row items-center">
                          <Ionicons name="move-outline" size={16} color="#2563EB" />
                          <Text className="text-xs font-extrabold text-slate-900 ml-1.5">
                            2. Customize & Arrange Your Receipt
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() =>
                            setInvoiceThemeConfig({
                              ...resolveReceiptTheme(invoiceStyle, {}),
                              sectionOrder: ["header", "billInfo", "items", "totals", "upiQr", "footer"],
                              hiddenSections: [],
                            })
                          }
                          className="bg-slate-100 px-2.5 py-1 rounded-lg"
                        >
                          <Text className="text-[10.5px] font-bold text-slate-600">Reset Layout</Text>
                        </TouchableOpacity>
                      </View>
                      <Text className="text-[11px] text-slate-500 mb-3">
                        Pick a color, drag & drop sections (or tap arrows) to reorder them, and check the live preview below.
                      </Text>

                      <Text className="text-[11px] font-bold text-slate-700 mb-1.5">Pick Color</Text>
                      <View className="flex-row flex-wrap gap-2 mb-3">
                        {THEME_ACCENT_SWATCHES.map((swatch) => {
                          const active = invoiceThemeConfig.accentColor?.toLowerCase() === swatch.color.toLowerCase();
                          return (
                            <TouchableOpacity
                              key={swatch.color}
                              onPress={() => setInvoiceThemeConfig((prev) => ({ ...prev, accentColor: swatch.color }))}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                paddingHorizontal: 9,
                                paddingVertical: 6,
                                borderRadius: 12,
                                borderWidth: 1.5,
                                borderColor: active ? swatch.color : "#E2E8F0",
                                backgroundColor: active ? "#EFF6FF" : "#F8FAFC",
                              }}
                            >
                              <View
                                style={{
                                  width: 14,
                                  height: 14,
                                  borderRadius: 7,
                                  backgroundColor: swatch.color,
                                  marginRight: 5,
                                }}
                              />
                              <Text style={{ fontSize: 10.5, fontWeight: "700", color: "#1E293B" }}>
                                {swatch.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <View style={isWide ? { flexDirection: "row", gap: 10 } : undefined}>
                        <View style={isWide ? { flex: 1 } : undefined} className="mb-3">
                          <Text className="text-[11px] font-bold text-slate-700 mb-1.5">Receipt Size</Text>
                          <View className="flex-row gap-1.5">
                            {[
                              { id: "compact", label: "Small" },
                              { id: "balanced", label: "Normal" },
                              { id: "spacious", label: "Large" },
                            ].map((d) => {
                              const active = invoiceThemeConfig.density === d.id;
                              return (
                                <TouchableOpacity
                                  key={d.id}
                                  onPress={() => setInvoiceThemeConfig((prev) => ({ ...prev, density: d.id }))}
                                  className={`flex-1 py-2 rounded-xl border items-center ${active ? "bg-blue-600 border-blue-600" : "bg-slate-50 border-slate-200"}`}
                                >
                                  <Text className={`text-[11px] font-bold ${active ? "text-white" : "text-slate-700"}`}>
                                    {d.label}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                        <View style={isWide ? { flex: 1.2 } : undefined} className="mb-3">
                          <Text className="text-[11px] font-bold text-slate-700 mb-1.5">Top Title Badge</Text>
                          <TextInput
                            placeholderTextColor="#64748B"
                            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
                            placeholder="e.g. TAX INVOICE or CASH MEMO"
                            value={invoiceThemeConfig.headerTag || ""}
                            onChangeText={(txt) => setInvoiceThemeConfig((prev) => ({ ...prev, headerTag: txt }))}
                            maxLength={32}
                          />
                        </View>
                      </View>

                      <View className="flex-row items-center justify-between mb-1.5">
                        <Text className="text-[11px] font-bold text-slate-700">
                          {Platform.OS === "web" ? "Drag & Drop Section Order" : "Tap Arrows to Reorder Sections"}
                        </Text>
                        <Text className="text-[10px] text-slate-400 font-semibold">Show / Hide Blocks</Text>
                      </View>
                      <View className="gap-1.5 mb-3">
                        {normalizeSectionOrder(invoiceThemeConfig.sectionOrder).map((secId, idx, arr) => {
                          const meta = RECEIPT_SECTION_META[secId] || { id: secId, label: secId, desc: "", icon: "cube-outline" };
                          const isHidden = (invoiceThemeConfig.hiddenSections || []).includes(secId);
                          const isLocked = secId === "items" || secId === "totals";
                          const isDragTarget = dragOverSectionId === secId && draggedSectionId && draggedSectionId !== secId;
                          return (
                            <View
                              key={secId}
                              {...(Platform.OS === "web"
                                ? {
                                  draggable: true,
                                  onDragStart: () => setDraggedSectionId(secId),
                                  onDragOver: (e) => {
                                    e.preventDefault();
                                    if (dragOverSectionId !== secId) setDragOverSectionId(secId);
                                  },
                                  onDrop: (e) => {
                                    e.preventDefault();
                                    reorderReceiptSection(draggedSectionId, secId);
                                    setDraggedSectionId(null);
                                    setDragOverSectionId(null);
                                  },
                                  onDragEnd: () => {
                                    setDraggedSectionId(null);
                                    setDragOverSectionId(null);
                                  },
                                }
                                : {})}
                              style={{
                                borderWidth: isDragTarget ? 2 : 1,
                                borderColor: isDragTarget ? "#2563EB" : isHidden ? "#E2E8F0" : "#CBD5E1",
                                backgroundColor: isDragTarget ? "#EFF6FF" : isHidden ? "#F8FAFC" : "#FFFFFF",
                                opacity: isHidden ? 0.6 : 1,
                              }}
                              className="rounded-xl px-2.5 py-2 flex-row items-center justify-between"
                            >
                              <View className="flex-row items-center flex-1 pr-2">
                                <Ionicons name="reorder-three-outline" size={18} color="#64748B" style={{ marginRight: 6 }} />
                                <View className="w-7 h-7 rounded-lg bg-slate-100 items-center justify-center mr-2">
                                  <Ionicons name={meta.icon} size={14} color="#1E293B" />
                                </View>
                                <View className="flex-1">
                                  <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
                                    {meta.label}
                                  </Text>
                                  <Text className="text-[10px] text-slate-500" numberOfLines={1}>
                                    {meta.desc}
                                  </Text>
                                </View>
                              </View>
                              <View className="flex-row items-center gap-1">
                                <TouchableOpacity
                                  onPress={() => moveReceiptSection(idx, -1)}
                                  disabled={idx === 0}
                                  className={`p-1.5 rounded-lg border ${idx === 0 ? "bg-slate-50 border-slate-100" : "bg-slate-100 border-slate-200"}`}
                                >
                                  <Ionicons name="chevron-up" size={13} color={idx === 0 ? "#CBD5E1" : "#334155"} />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  onPress={() => moveReceiptSection(idx, 1)}
                                  disabled={idx === arr.length - 1}
                                  className={`p-1.5 rounded-lg border ${idx === arr.length - 1 ? "bg-slate-50 border-slate-100" : "bg-slate-100 border-slate-200"}`}
                                >
                                  <Ionicons name="chevron-down" size={13} color={idx === arr.length - 1 ? "#CBD5E1" : "#334155"} />
                                </TouchableOpacity>
                                {!isLocked ? (
                                  <TouchableOpacity
                                    onPress={() => toggleReceiptSectionVisibility(secId)}
                                    className={`px-2 py-1.5 rounded-lg border ${isHidden ? "bg-slate-100 border-slate-200" : "bg-emerald-50 border-emerald-200"}`}
                                  >
                                    <Ionicons name={isHidden ? "eye-off-outline" : "eye-outline"} size={13} color={isHidden ? "#64748B" : "#059669"} />
                                  </TouchableOpacity>
                                ) : (
                                  <View className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                                    <Ionicons name="lock-closed-outline" size={12} color="#94A3B8" />
                                  </View>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      <TouchableOpacity
                        onPress={saveBillFormatSettings}
                        disabled={savingBillFormat}
                        className="bg-blue-600 py-3 rounded-xl flex-row items-center justify-center shadow-xs"
                      >
                        {savingBillFormat ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                            <Text className="text-white text-xs font-bold ml-1.5">Save My Receipt Design</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                    <View className="flex-row items-center justify-between mb-3 pb-2 border-b border-slate-100">
                      <View>
                        <Text className="text-sm font-extrabold text-slate-900">
                          Live Receipt & PDF Preview
                        </Text>
                        <Text className="text-[11px] text-slate-500">
                          Updates automatically as you customize above
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setShowPreview(true)}
                        className="bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg flex-row items-center"
                      >
                        <Ionicons name="expand-outline" size={13} color="#2563EB" />
                        <Text className="text-[10.5px] font-bold text-blue-700 ml-1">Expand</Text>
                      </TouchableOpacity>
                    </View>

                    <View className="flex-row bg-slate-100 rounded-xl p-1 mb-3">
                      {[
                        { id: "customer", label: "Customer Copy" },
                        { id: "cooker", label: "Cooker KOT" },
                        { id: "both", label: "Both Slips" },
                      ].map((tab) => (
                        <TouchableOpacity
                          key={tab.id}
                          onPress={() => setInlinePreviewMode(tab.id)}
                          className={`flex-1 py-1.5 rounded-lg items-center ${inlinePreviewMode === tab.id ? "bg-white shadow-xs" : ""}`}
                        >
                          <Text className={`text-[11px] font-bold ${inlinePreviewMode === tab.id ? "text-blue-700" : "text-slate-600"}`}>
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View className="bg-slate-100 rounded-2xl p-3 border border-slate-200">
                      <StyledReceiptPreview
                        invoiceStyle={invoiceStyle}
                        themeConfig={invoiceThemeConfig}
                        store={{
                          businessName: businessName || user?.businessName || "MY STORE",
                          address: address || user?.address || "",
                          phone: user?.phone || "",
                          email: email || user?.email || "",
                          gstin: gstin || user?.gstin || "",
                          fssaiNumber: fssaiNumber || user?.fssaiNumber || "",
                          logo: logo || user?.logo || "",
                          upiId: upiId || user?.upiId || "",
                          googleMapLocation: googleMapLocation || user?.googleMapLocation || "",
                        }}
                        options={{
                          paperWidth: printerSize,
                          printTarget,
                          showLogo: billShowLogo,
                          showTokenNumber: billShowToken,
                          showCustomerPhone: billShowPhone,
                          showEmail: billShowEmail,
                          showGstin: billShowGstin,
                          showBillType: billShowType,
                          showGoogleMapLocation: billShowMapLocation,
                          showDynamicUpiQr: billShowDynamicQr,
                          footerNote: billFooter,
                        }}
                        mode={inlinePreviewMode}
                      />
                    </View>
                  </View>
                </View>

                <View style={isWide ? { flex: 1.15 } : undefined} className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                  <View className="flex-row items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
                    <View>
                      <Text className="text-sm font-extrabold text-slate-900">
                        Printer & Slip Configuration
                      </Text>
                      <Text className="text-[11px] text-slate-500">
                        Default copies, thermal width & receipt visibility
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={saveBillFormatSettings}
                      disabled={savingBillFormat}
                      className="bg-blue-600 px-3.5 py-2 rounded-xl flex-row items-center shadow-xs"
                    >
                      {savingBillFormat ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Ionicons name="save-outline" size={14} color="#FFFFFF" />
                          <Text className="text-white text-xs font-bold ml-1.5">Save Format</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                  <Text className="text-xs font-bold text-slate-700 mb-2">Print Target / Default Copies</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                    {[
                      {
                        key: "both",
                        label: "Both (Cust+KOT)",
                        icon: "copy-outline",
                      },
                      { key: "customer", label: "Customer Only", icon: "receipt-outline" },
                      {
                        key: "kot",
                        label: "Cooker KOT",
                        icon: "restaurant-outline",
                      },
                      { key: "none", label: "No Print", icon: "close-circle-outline" },
                    ].map((t) => (
                      <TouchableOpacity
                        key={t.key}
                        onPress={() => {
                          setPrintTarget(t.key);
                          setPreviewTab(t.key === "kot" ? "cooker" : t.key === "customer" ? "customer" : "both");
                        }}
                        style={{ flexBasis: isWide ? "23%" : "48%", flexGrow: 1 }}
                        className={`py-2.5 px-2 rounded-xl border items-center justify-center ${printTarget === t.key
                          ? "bg-blue-600 border-blue-600 shadow-xs"
                          : "bg-slate-50 border-slate-200"
                          }`}
                      >
                        <Ionicons
                          name={t.icon}
                          size={15}
                          color={printTarget === t.key ? "#FFFFFF" : "#475569"}
                        />
                        <Text
                          className={`text-[10.5px] font-bold mt-1 text-center ${printTarget === t.key ? "text-white" : "text-slate-700"
                            }`}
                        >
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text className="text-xs font-bold text-slate-700 mb-2">Paper / Print Width</Text>
                  <View className="flex-row gap-2 mb-4">
                    {["2inch", "3inch", "A4", "A5"].map((size) => (
                      <TouchableOpacity
                        key={size}
                        onPress={() => setPrinterSize(size)}
                        className={`flex-1 py-2.5 rounded-xl border items-center ${printerSize === size
                          ? "bg-blue-600 border-blue-600 shadow-xs"
                          : "bg-slate-50 border-slate-200"
                          }`}
                      >
                        <Text
                          className={`text-xs font-bold ${printerSize === size ? "text-white" : "text-slate-700"
                            }`}
                        >
                          {size}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text className="text-xs font-bold text-slate-700 mb-2">Bill Header & Content Toggles</Text>
                  {[
                    { label: "Auto-Print Bill on Save (Launch printer dialog on every invoice)", state: autoPrintBill, set: setAutoPrintBill },
                    { label: "Show Receipt Popup Modal After Billing", state: showReceiptModalOnSave, set: setShowReceiptModalOnSave },
                    { label: "Show Store Logo", state: billShowLogo, set: setBillShowLogo },
                    { label: "Show Bill / Token Number", state: billShowToken, set: setBillShowToken },
                    { label: "Show Customer Phone on Bill", state: billShowPhone, set: setBillShowPhone },
                    { label: "Show Store Email in Header", state: billShowEmail, set: setBillShowEmail },
                    { label: "Show GSTIN in Header", state: billShowGstin, set: setBillShowGstin },
                    { label: "Show Bill Type (Cash Sale / Credit)", state: billShowType, set: setBillShowType },
                    { label: "Print Dynamic UPI Payment QR Code on Bill", state: billShowDynamicQr, set: setBillShowDynamicQr },
                    { label: "Show Google Maps Location on Bill & WhatsApp", state: billShowMapLocation, set: setBillShowMapLocation },
                  ].map(({ label, state, set }) => (
                    <View key={label} className="flex-row items-center justify-between py-2 border-b border-slate-100">
                      <Text className="text-xs text-slate-800 font-medium flex-1 pr-2">{label}</Text>
                      <Switch
                        value={state}
                        onValueChange={set}
                        trackColor={{ false: "#CBD5E1", true: "#2563EB" }}
                        thumbColor={state ? "#FFFFFF" : "#94A3B8"}
                      />
                    </View>
                  ))}
                  <View className="mt-3">
                    <Text className="text-xs font-bold text-slate-700 mb-1.5">Bill Footer Message</Text>
                    <TextInput
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                      placeholder="Thank you! Visit again."
                      placeholderTextColor="#64748B"
                      value={billFooter}
                      onChangeText={setBillFooter}
                    />
                  </View>
                  <View className="flex-row gap-2.5 mt-4">
                    <TouchableOpacity
                      onPress={() => setShowPreview(true)}
                      className="flex-1 bg-slate-900 py-3 rounded-xl flex-row items-center justify-center"
                    >
                      <Ionicons name="receipt-outline" size={16} color="#FFFFFF" />
                      <Text className="text-white text-xs font-bold ml-1.5">Preview Receipt</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleTestPrint}
                      disabled={testingPrinter}
                      className="flex-1 bg-blue-600 py-3 rounded-xl flex-row items-center justify-center"
                    >
                      {testingPrinter ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons name="bluetooth" size={16} color="#FFFFFF" />
                          <Text className="text-white text-xs font-bold ml-1.5">Test Print Slip</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                  <View className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 mt-3.5">
                    <View className="flex-row items-center mb-1">
                      <Ionicons name="information-circle" size={16} color="#2563EB" />
                      <Text className="text-blue-900 font-bold text-xs ml-1.5">
                        Bluetooth Thermal Printer Guide (VEER B41 / Everycom)
                      </Text>
                    </View>
                    <Text className="text-[11px] text-blue-800 leading-4">
                      1. Turn ON thermal printer.{"\n"}
                      2. Open Phone Bluetooth, pair with printer device (PIN is <Text className="font-bold">1234</Text> or <Text className="font-bold">0000</Text>).{"\n"}
                      3. For instant 1-tap USB & Bluetooth spooling without searching dialogs, install RawBT driver below.
                    </Text>
                    <TouchableOpacity
                      onPress={() => Linking.openURL("https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter")}
                      className="bg-emerald-600 py-2.5 rounded-xl items-center mt-2.5 flex-row justify-center shadow-xs"
                    >
                      <Ionicons name="download-outline" size={14} color="#FFFFFF" />
                      <Text className="text-white text-xs font-bold ml-1.5">
                        Install Free VEER B41 Driver (RawBT)
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
            {activeTab === "whatsapp" && (
              <View style={isWide ? { flexDirection: "row", gap: 16, alignItems: "flex-start" } : undefined}>
                <View style={isWide ? { flex: 1.15 } : undefined} className="bg-white rounded-2xl p-4 mb-4 border border-slate-200 shadow-xs">
                  <View className="flex-row items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
                    <View className="flex-row items-center flex-1 pr-2">
                      <View className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 items-center justify-center mr-2.5">
                        <FontAwesome name="whatsapp" size={16} color="#059669" />
                      </View>
                      <View>
                        <Text className="text-sm font-extrabold text-slate-900">
                          WhatsApp 24/7 Multi-Day Sync
                        </Text>
                        <Text className="text-[10.5px] text-slate-500 mt-0.5">
                          Baileys Multi-Device Persistent Cloud Engine
                        </Text>
                      </View>
                    </View>
                    <View className="flex-row items-center bg-slate-50 px-2.5 py-1 rounded-full border border-slate-200">
                      <View
                        className={`w-2.5 h-2.5 rounded-full mr-1.5 ${waStatus === "connected"
                          ? "bg-emerald-500"
                          : waStatus === "reconnecting"
                            ? "bg-amber-500"
                            : waStatus === "scan_qr"
                              ? "bg-blue-500"
                              : "bg-slate-400"
                          }`}
                      />
                      <Text
                        className={`text-xs font-bold ${waStatus === "connected"
                          ? "text-emerald-700"
                          : waStatus === "reconnecting"
                            ? "text-amber-700"
                            : waStatus === "scan_qr"
                              ? "text-blue-700"
                              : "text-slate-600"
                          }`}
                      >
                        {waStatus === "connected"
                          ? "Connected"
                          : waStatus === "reconnecting"
                            ? "Reconnecting..."
                            : waStatus === "scan_qr"
                              ? "Scan QR Code"
                              : "Not Linked"}
                      </Text>
                    </View>
                  </View>
                  {waStatus === "connected" ? (
                    <View className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 mb-2">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-1 pr-2">
                          <Text className="text-xs font-bold text-slate-900">
                            Linked Phone: +{waPhone || user?.whatsappNumber || user?.phone}
                          </Text>
                          <Text className="text-[11px] text-slate-600 mt-1">
                            Automatic bill delivery, catalogue distribution and broadcast marketing are active.
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={handleDisconnectWa}
                          disabled={waLoading}
                          className="bg-red-100 border border-red-300 px-3 py-1.5 rounded-xl"
                        >
                          {waLoading ? (
                            <ActivityIndicator size="small" color="#B91C1C" />
                          ) : (
                            <Text className="text-red-700 text-xs font-bold">Unlink</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : waStatus === "reconnecting" ? (
                    <View className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 mb-2">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center flex-1 pr-2">
                          <ActivityIndicator size="small" color="#D97706" style={{ marginRight: 10 }} />
                          <View className="flex-1">
                            <Text className="text-xs font-bold text-amber-900">
                              Reconnecting WhatsApp Session...
                            </Text>
                            <Text className="text-[11px] text-amber-800 mt-0.5">
                              Restoring your previous session. Tap Reset & Logout to link a fresh number instead.
                            </Text>
                          </View>
                        </View>
                        <TouchableOpacity
                          onPress={handleDisconnectWa}
                          disabled={waLoading}
                          className="bg-red-100 border border-red-300 px-3 py-1.5 rounded-xl"
                        >
                          <Text className="text-red-700 text-xs font-bold">Logout</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : waStatus === "scan_qr" || pairingCode ? (
                    <View className="items-center bg-slate-50 border border-slate-200 rounded-xl p-4">
                      {waQr ? (
                        <>
                          <Text className="text-xs font-bold text-slate-800 mb-2">
                            Scan this QR code with WhatsApp:
                          </Text>
                          <Image
                            source={{ uri: waQr }}
                            style={{ width: 220, height: 220, borderRadius: 12, backgroundColor: "#FFFFFF" }}
                          />
                          <View className="mt-3 bg-white p-3 rounded-xl border border-slate-200 w-full">
                            <Text className="text-[11px] text-slate-700 font-medium">1. Open WhatsApp on your phone</Text>
                            <Text className="text-[11px] text-slate-700 font-medium mt-1">2. Tap Settings (or 3 dots) → Linked Devices</Text>
                            <Text className="text-[11px] text-slate-700 font-medium mt-1">3. Tap Link a Device and point your camera here</Text>
                          </View>
                        </>
                      ) : (
                        <View className="py-8 items-center justify-center">
                          <ActivityIndicator size="large" color="#059669" />
                          <Text className="text-xs font-bold text-slate-700 mt-3">Connecting to WhatsApp server...</Text>
                          <Text className="text-[11px] text-slate-500 mt-1">Preparing multi-day sync session</Text>
                        </View>
                      )}
                      <View className="flex-row items-center justify-between w-full mt-3">
                        <TouchableOpacity
                          onPress={() => handleStartWaLink(true)}
                          disabled={waLoading}
                          className="flex-row items-center bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl"
                        >
                          <Ionicons name="refresh" size={13} color="#2563EB" />
                          <Text className="text-[11px] font-bold text-blue-600 ml-1">Refresh QR</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setShowPairingInput(!showPairingInput)}
                          className="flex-row items-center bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl"
                        >
                          <Ionicons name="keypad-outline" size={13} color="#059669" />
                          <Text className="text-[11px] font-bold text-emerald-700 ml-1">
                            {showPairingInput ? "Hide Phone Code" : "Or use Phone Code"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      {showPairingInput && (
                        <View className="mt-3 w-full bg-white p-3 rounded-xl border border-slate-200">
                          <Text className="text-xs font-bold text-slate-800 mb-1">Link with Phone Number:</Text>
                          <Text className="text-[11px] text-slate-500 mb-2">Enter 10-digit phone number:</Text>
                          <View className="flex-row items-center">
                            <TextInput
                              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
                              placeholder="e.g. 9876543210"
                              placeholderTextColor="#64748B"
                              value={pairingPhone}
                              onChangeText={setPairingPhone}
                              keyboardType="phone-pad"
                            />
                            <TouchableOpacity
                              onPress={handleGetPairingCode}
                              disabled={pairingLoading}
                              className="ml-2 bg-emerald-600 px-3.5 py-2 rounded-xl"
                            >
                              {pairingLoading ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                              ) : (
                                <Text className="text-white text-xs font-bold">Get Code</Text>
                              )}
                            </TouchableOpacity>
                          </View>
                          {pairingCode ? (
                            <View className="mt-3 bg-emerald-50 border border-emerald-300 rounded-xl p-3 items-center">
                              <Text className="text-[11px] text-emerald-800 font-bold mb-1">
                                Your WhatsApp Pairing Code:
                              </Text>
                              <Text className="text-2xl font-mono font-black text-emerald-900 tracking-widest my-1 select-all">
                                {pairingCode}
                              </Text>
                              <View className="bg-white border border-emerald-200 rounded-xl p-2.5 my-2 w-full">
                                <Text className="text-[11px] text-slate-800 font-bold mb-0.5">
                                  How to enter in WhatsApp:
                                </Text>
                                <Text className="text-[10.5px] text-slate-600 leading-4">
                              1. Open WhatsApp -> Linked Devices -> Link a Device{"\n"}
                                  2. Tap "Link with phone number instead" at the bottom{"\n"}
                                  3. Type: <Text className="font-mono font-bold text-emerald-900">{pairingCode.replace("-", "")}</Text>
                                </Text>
                              </View>
                              <TouchableOpacity
                                onPress={() => {
                                  fetchWaStatus();
                                  Alert.alert("Status", "Checking status with WhatsApp servers...");
                                }}
                                className="bg-emerald-600 px-4 py-2 rounded-xl flex-row items-center mt-1"
                              >
                                <Ionicons name="refresh" size={13} color="#FFFFFF" />
                                <Text className="text-white text-[11px] font-bold ml-1.5">Check Status</Text>
                              </TouchableOpacity>
                            </View>
                          ) : null}
                        </View>
                      )}
                    </View>
                  ) : (
                    <View>
                      {waError ? (
                        <View className="bg-red-50 border border-red-200 rounded-xl p-2.5 mb-2.5 flex-row items-center">
                          <Ionicons name="alert-circle" size={16} color="#DC2626" />
                          <Text className="text-red-700 text-[11px] font-semibold ml-1.5 flex-1">
                            {waError}
                          </Text>
                        </View>
                      ) : null}
                      <TouchableOpacity
                        onPress={() => handleStartWaLink(true)}
                        disabled={waLoading}
                        className="bg-emerald-600 py-3 rounded-xl flex-row items-center justify-center shadow-xs"
                      >
                        {waLoading ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <FontAwesome name="whatsapp" size={18} color="#FFFFFF" />
                            <Text className="text-white font-bold text-xs ml-2">
                              Link WhatsApp (QR Code Scan)
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setShowPairingInput(!showPairingInput)}
                        className="mt-2.5 bg-blue-50 border border-blue-200 py-2.5 rounded-xl flex-row items-center justify-center"
                      >
                        <Ionicons name="keypad-outline" size={15} color="#2563EB" />
                        <Text className="text-blue-700 font-bold text-xs ml-1.5">
                          {showPairingInput ? "Hide Phone Number Linking" : "Or Link with 10-Digit Phone Number"}
                        </Text>
                      </TouchableOpacity>
                      {showPairingInput && (
                        <View className="mt-3 w-full bg-slate-50 p-3 rounded-xl border border-slate-200">
                          <Text className="text-xs font-bold text-slate-800 mb-1">Link with Phone Number:</Text>
                          <Text className="text-[11px] text-slate-500 mb-2">Enter 10-digit WhatsApp number to get an 8-digit pairing code:</Text>
                          <View className="flex-row items-center">
                            <TextInput
                              className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
                              placeholder="e.g. 9876543210"
                              placeholderTextColor="#64748B"
                              value={pairingPhone}
                              onChangeText={setPairingPhone}
                              keyboardType="phone-pad"
                            />
                            <TouchableOpacity
                              onPress={handleGetPairingCode}
                              disabled={pairingLoading}
                              className="ml-2 bg-emerald-600 px-3.5 py-2 rounded-xl"
                            >
                              {pairingLoading ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                              ) : (
                                <Text className="text-white text-xs font-bold">Get Code</Text>
                              )}
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  )}
                </View>

                <View style={isWide ? { flex: 0.85 } : undefined} className="bg-slate-900 rounded-2xl p-4 mb-4">
                  <View className="flex-row items-center mb-3">
                    <View className="w-8 h-8 rounded-xl bg-emerald-500/20 items-center justify-center mr-2.5">
                      <Ionicons name="sparkles-outline" size={16} color="#34D399" />
                    </View>
                    <View>
                      <Text className="text-sm font-extrabold text-white">What 24/7 Sync Unlocks</Text>
                      <Text className="text-[11px] text-slate-400">Runs automatically on cloud workers</Text>
                    </View>
                  </View>
                  {[
                    { icon: "receipt-outline", title: "Instant Digital Receipts", desc: "Send itemized PDF invoices & UPI links directly after sale." },
                    { icon: "megaphone-outline", title: "Automated VIP Campaigns", desc: "Reach loyal diners and festival guests from Marketing Hub." },
                    { icon: "shield-checkmark-outline", title: "Persistent Multi-Day Session", desc: "Remains paired even when your browser or phone restarts." },
                  ].map((item) => (
                    <View key={item.title} className="flex-row items-start bg-slate-800/70 rounded-xl p-3 mb-2 border border-slate-700/70">
                      <Ionicons name={item.icon} size={16} color="#34D399" style={{ marginTop: 2, marginRight: 10 }} />
                      <View className="flex-1">
                        <Text className="text-xs font-bold text-white">{item.title}</Text>
                        <Text className="text-[11px] text-slate-300 mt-0.5 leading-4">{item.desc}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </ResponsiveContainer>
        </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={showPreview} animationType="slide" transparent={true}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: isWide ? "center" : "flex-end", alignItems: isWide ? "center" : "stretch", padding: isWide ? 24 : 0 }}>
          <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: isWide ? 20 : 0, borderBottomRightRadius: isWide ? 20 : 0, padding: 16, maxHeight: "90%", width: "100%", maxWidth: isWide ? 520 : undefined }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: "#111" }}>
                Receipt Preview ({INVOICE_STYLES.find((s) => s.id === invoiceStyle)?.name || invoiceStyle})
              </Text>
              <TouchableOpacity onPress={() => setShowPreview(false)}>
                <Ionicons name="close" size={22} color="#6B7280" />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: "row", backgroundColor: "#F3F4F6", borderRadius: 10, padding: 3, marginBottom: 10 }}>
              <TouchableOpacity
                onPress={() => setPreviewTab("both")}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: previewTab === "both" ? "#FFFFFF" : "transparent",
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "700", color: previewTab === "both" ? "#1D4ED8" : "#6B7280" }}>
                  Both (Cust+KOT)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPreviewTab("customer")}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: previewTab === "customer" ? "#FFFFFF" : "transparent",
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "700", color: previewTab === "customer" ? "#1D4ED8" : "#6B7280" }}>
                  Customer Only
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPreviewTab("cooker")}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: previewTab === "cooker" ? "#FFFFFF" : "transparent",
                }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "700", color: previewTab === "cooker" ? "#2563EB" : "#6B7280" }}>
                  Cooker KOT
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <StyledReceiptPreview
                invoiceStyle={invoiceStyle}
                themeConfig={invoiceThemeConfig}
                store={{
                  businessName: businessName || user?.businessName || "MY STORE",
                  address: address || user?.address || "",
                  phone: user?.phone || "",
                  email: email || user?.email || "",
                  gstin: gstin || user?.gstin || "",
                  fssaiNumber: fssaiNumber || user?.fssaiNumber || "",
                  logo: logo || user?.logo || "",
                  upiId: upiId || user?.upiId || "",
                  googleMapLocation: googleMapLocation || user?.googleMapLocation || "",
                }}
                options={{
                  paperWidth: printerSize,
                  printTarget,
                  showLogo: billShowLogo,
                  showTokenNumber: billShowToken,
                  showCustomerPhone: billShowPhone,
                  showEmail: billShowEmail,
                  showGstin: billShowGstin,
                  showBillType: billShowType,
                  showGoogleMapLocation: billShowMapLocation,
                  showDynamicUpiQr: billShowDynamicQr,
                  footerNote: billFooter,
                }}
                mode={previewTab}
              />
              <Text style={{ fontSize: 11, color: "#9CA3AF", textAlign: "center", marginTop: 10 }}>
                Paper size: {printerSize} · Target: {printTarget.toUpperCase()}
              </Text>
            </ScrollView>
            <TouchableOpacity
              onPress={() => setShowPreview(false)}
              style={{ backgroundColor: "#1D4ED8", borderRadius: 12, paddingVertical: 12, alignItems: "center", marginTop: 12 }}
            >
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>Close Preview</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showEmailModal} transparent animationType="fade" onRequestClose={() => setShowEmailModal(false)}>
        <View className="flex-1 bg-black/50 justify-center items-center px-5">
          <View style={{ width: "100%", maxWidth: 420 }} className="bg-white rounded-2xl p-6 shadow-xl">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center">
                <View className="w-9 h-9 rounded-full bg-blue-50 items-center justify-center mr-2.5">
                  <Ionicons name="mail-outline" size={18} color="#2563EB" />
                </View>
                <Text className="text-lg font-extrabold text-gray-900">Reset / Change Email</Text>
              </View>
              <TouchableOpacity onPress={() => setShowEmailModal(false)} className="p-1">
                <Ionicons name="close" size={22} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-gray-500 mb-4">
              {emailChangeStep === 1
                ? "Verify your current password, then enter your new email address. A 6-digit OTP will be sent to verify ownership."
                : emailChangeMsg}
            </Text>

            <Text className="text-xs font-bold text-gray-700 mb-1">New Store Email</Text>
            <TextInput
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 mb-3"
              placeholder="newstore@email.com"
              placeholderTextColor="#64748B"
              value={newEmailInput}
              onChangeText={setNewEmailInput}
              editable={emailChangeStep === 1}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            {emailChangeStep === 1 ? (
              <>
                <Text className="text-xs font-bold text-gray-700 mb-1">Current Password</Text>
                <TextInput
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 mb-4"
                  placeholder="Enter current password"
                  placeholderTextColor="#64748B"
                  value={emailChangePassword}
                  onChangeText={setEmailChangePassword}
                  secureTextEntry
                />
                <TouchableOpacity
                  onPress={handleRequestEmailChange}
                  disabled={emailChangeLoading}
                  className="w-full bg-blue-600 py-3.5 rounded-xl items-center"
                >
                  {emailChangeLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-bold text-sm">Verify & Send OTP</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text className="text-xs font-bold text-gray-700 mb-1">6-Digit Verification OTP</Text>
                <TextInput
                  className="w-full bg-blue-50/60 border border-blue-200 rounded-xl px-4 py-3 text-sm text-center font-bold tracking-widest text-gray-900 mb-4"
                  placeholder="Enter 6-digit OTP"
                  placeholderTextColor="#64748B"
                  value={emailChangeOtp}
                  onChangeText={setEmailChangeOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <TouchableOpacity
                  onPress={handleConfirmEmailChange}
                  disabled={emailChangeLoading}
                  className="w-full bg-blue-600 py-3.5 rounded-xl items-center mb-2"
                >
                  {emailChangeLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-white font-bold text-sm">Confirm Email Update</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleRequestEmailChange}
                  disabled={emailChangeLoading}
                  className="items-center py-2"
                >
                  <Text className="text-xs font-bold text-blue-600">Resend OTP</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={showPasswordModal} transparent animationType="fade" onRequestClose={() => setShowPasswordModal(false)}>
        <View className="flex-1 bg-black/50 justify-center items-center px-5">
          <View style={{ width: "100%", maxWidth: 420 }} className="bg-white rounded-2xl p-6 shadow-xl">
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center">
                <View className="w-9 h-9 rounded-full bg-slate-100 items-center justify-center mr-2.5">
                  <Ionicons name="key-outline" size={18} color="#334155" />
                </View>
                <Text className="text-lg font-extrabold text-gray-900">Change Password</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPasswordModal(false)} className="p-1">
                <Ionicons name="close" size={22} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-gray-500 mb-4">
              Choose a strong password of at least 6 characters. Alerts will be sent to your WhatsApp & Email.
            </Text>

            <Text className="text-xs font-bold text-gray-700 mb-1">Current Password</Text>
            <TextInput
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 mb-3"
              placeholder="Enter current password"
              placeholderTextColor="#64748B"
              value={curPassword}
              onChangeText={setCurPassword}
              secureTextEntry
            />

            <Text className="text-xs font-bold text-gray-700 mb-1">New Password (min 6 chars)</Text>
            <TextInput
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 mb-3"
              placeholder="Enter new password"
              placeholderTextColor="#64748B"
              value={newPwd}
              onChangeText={setNewPwd}
              secureTextEntry
            />

            <Text className="text-xs font-bold text-gray-700 mb-1">Confirm New Password</Text>
            <TextInput
              className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 mb-4"
              placeholder="Re-enter new password"
              placeholderTextColor="#64748B"
              value={confirmPwd}
              onChangeText={setConfirmPwd}
              secureTextEntry
            />

            <TouchableOpacity
              onPress={handleChangePassword}
              disabled={pwdLoading}
              className="w-full bg-blue-600 py-3.5 rounded-xl items-center"
            >
              {pwdLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-white font-bold text-sm">Update Password</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}