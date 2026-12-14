import React, { useState, useEffect, useRef } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { View, Text, TouchableOpacity, ActivityIndicator, BackHandler, Alert, Image, ScrollView, Modal, AppState } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import "./global.css";
import { api, setAuthToken, getStoredSession, getAuthToken, clearAuthToken, prefetchCoreData } from "./src/config/api";
import { THEME } from "./src/config/theme";
import { useResponsive } from "./src/utils/responsive";
import { syncAllOfflineData } from "./src/utils/offlineQueue";
import WelcomeScreen from "./src/screens/WelcomeScreen";
import LoginScreen from "./src/screens/LoginScreen";
import RegisterScreen from "./src/screens/RegisterScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import PartyScreen from "./src/screens/PartyScreen";
import InventoryScreen from "./src/screens/InventoryScreen";
import InvoiceScreen from "./src/screens/InvoiceScreen";
import TableScreen from "./src/screens/TableScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import ReportsScreen from "./src/screens/ReportsScreen";
import MarketingScreen from "./src/screens/MarketingScreen";
import SideDrawerModal from "./src/screens/SideDrawerModal";
import {
  checkForAppUpdates,
  applyOtaUpdate,
  openApkDownload,
  markUpdateSeen,
} from "./src/services/updateService";
import UpdateModal from "./src/components/UpdateModal";
import OnboardingTourModal from "./src/components/OnboardingTourModal";
import ErrorBoundary from "./src/components/ErrorBoundary";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Toast from "react-native-toast-message";

const ONBOARDING_STORAGE_KEY = "bistromate_onboarding_done_v1";

const NAV_TABS = [
  { key: "dashboard", label: "Dashboard", shortLabel: "Home", section: "Operations", icon: "home", iconOutline: "home-outline" },
  { key: "tables", label: "Tables & Floor", shortLabel: "Tables", section: "Operations", icon: "restaurant", iconOutline: "restaurant-outline" },
  { key: "inventory", label: "Menu & Stock", shortLabel: "Menu", section: "Operations", icon: "cube", iconOutline: "cube-outline" },
  { key: "party", label: "Customers", shortLabel: "Party", section: "Operations", icon: "people", iconOutline: "people-outline" },
  { key: "reports", label: "Reports", shortLabel: "Reports", section: "Insights & Growth", icon: "bar-chart", iconOutline: "bar-chart-outline" },
  { key: "marketing", label: "Marketing", shortLabel: "Promo", section: "Insights & Growth", icon: "megaphone", iconOutline: "megaphone-outline" },
  { key: "setting", label: "Settings", shortLabel: "Settings", section: "System", icon: "settings", iconOutline: "settings-outline" },
];

export default function App() {
  const { isWide, isDesktop } = useResponsive();
  const [currentScreen, setCurrentScreen] = useState("loading");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [visitedTabs, setVisitedTabs] = useState({ dashboard: true });
  const [isCreatingInvoice, setIsCreatingInvoice] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [tableForInvoice, setTableForInvoice] = useState(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [user, setUser] = useState(null);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showOnboardingGuide, setShowOnboardingGuide] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState("profile");
  const [waDisconnectModal, setWaDisconnectModal] = useState({
    visible: false,
    title: "WhatsApp Service Disconnected",
    message: "",
  });
  const lastWaStatusRef = useRef(null);
  const hasShownInitialWaPopupRef = useRef(false);

  const navigateTab = (tab, settingsTab = null) => {
    if (tab === "setting" && settingsTab) {
      setSettingsInitialTab(settingsTab);
    } else if (tab === "setting" && !settingsTab) {
      setSettingsInitialTab("profile");
    }
    setActiveTab(tab);
    setIsCreatingInvoice(false);
    setTableForInvoice(null);
    setVisitedTabs((prev) => (prev[tab] ? prev : { ...prev, [tab]: true }));
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        const { token, user: cachedUser } = await getStoredSession();
        if (token) {
          if (cachedUser) {
            setUser(cachedUser);
            setCurrentScreen("main");
          }
          prefetchCoreData().catch(() => {});
          const res = await api.auth.getMe();
          if (res.success && res.user) {
            setUser(res.user);
            setAuthToken(token, res.user);
            setCurrentScreen("main");
            return;
          }
          if (cachedUser) {
            return;
          }
        }
      } catch {}
      setCurrentScreen("welcome");
    };
    initAuth();

    const trySyncOfflineQueue = async () => {
      try {
        if (getAuthToken()) {
          await syncAllOfflineData(api, () => {
            prefetchCoreData().catch(() => {});
          });
        }
      } catch {}
    };

    trySyncOfflineQueue();
    const syncTimer = setInterval(trySyncOfflineQueue, 20000);
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("online", trySyncOfflineQueue);
    }

    const checkUpdates = async () => {
      try {
        const update = await checkForAppUpdates(false);
        if (update && update.hasUpdate) {
          setUpdateInfo(update);
          setShowUpdateModal(true);
          if (update.version) {
            markUpdateSeen(update.version);
          }
        }
      } catch {}
    };
    checkUpdates();

    return () => {
      clearInterval(syncTimer);
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("online", trySyncOfflineQueue);
      }
    };
  }, []);

  useEffect(() => {
    const backAction = () => {
      if (drawerVisible) {
        setDrawerVisible(false);
        return true;
      }
      if (isCreatingInvoice) {
        setIsCreatingInvoice(false);
        setActiveTab("dashboard");
        return true;
      }
      if (currentScreen === "main" && activeTab !== "dashboard") {
        setActiveTab("dashboard");
        return true;
      }
      if (currentScreen === "login" || currentScreen === "register") {
        setCurrentScreen("welcome");
        return true;
      }
      if (currentScreen === "main" && activeTab === "dashboard") {
        Alert.alert(
          "Exit App",
          "Do you want to exit Bistromate?",
          [
            { text: "Cancel", style: "cancel", onPress: () => null },
            { text: "Exit", style: "destructive", onPress: () => BackHandler.exitApp() },
          ]
        );
        return true;
      }
      return false;
    };
    const backHandler = BackHandler.addEventListener("hardwareBackPress", backAction);
    return () => backHandler.remove();
  }, [drawerVisible, isCreatingInvoice, currentScreen, activeTab]);

  useEffect(() => {
    if (currentScreen !== "main" || !user) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const done = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY);
        if (!cancelled && done !== "true") {
          setShowOnboardingGuide(true);
        }
      } catch {}
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentScreen, user?._id]);

  const handleCloseOnboardingGuide = () => {
    setShowOnboardingGuide(false);
    AsyncStorage.setItem(ONBOARDING_STORAGE_KEY, "true").catch(() => {});
    navigateTab("dashboard");
  };

  useEffect(() => {
    if (currentScreen !== "main" || !user) return;
    let cancelled = false;

    const checkWhatsAppStatus = async () => {
      try {
        if (!getAuthToken()) return;
        const res = await api.whatsapp.getStatus();
        if (cancelled || !res || !res.success) return;

        const status = res.status || "disconnected";
        const prevStatus = lastWaStatusRef.current;

        if (status === "connected") {
          if (prevStatus && prevStatus !== "connected") {
            Toast.show({
              type: "success",
              text1: "WhatsApp Connected",
              text2: "Your WhatsApp billing service is online.",
              position: "top",
              visibilityTime: 3000,
            });
          }
          setWaDisconnectModal((m) => (m.visible ? { ...m, visible: false } : m));
          lastWaStatusRef.current = "connected";
          hasShownInitialWaPopupRef.current = true;
          return;
        }

        if (status === "reconnecting" || (status === "disconnected" && res.isInitializing)) {
          lastWaStatusRef.current = "reconnecting";
          return;
        }

        const wasPreviouslyConnected =
          prevStatus === "connected" || Boolean(user?.whatsappLinked);
        const transitionedToDisconnected =
          prevStatus === "connected" || prevStatus === "reconnecting";
        const shouldAlert = !hasShownInitialWaPopupRef.current || transitionedToDisconnected;

        lastWaStatusRef.current = status;
        hasShownInitialWaPopupRef.current = true;

        if (shouldAlert) {
          const title = wasPreviouslyConnected
            ? "WhatsApp Service Disconnected"
            : "WhatsApp Not Connected";
          const baseMsg = wasPreviouslyConnected
            ? "Your WhatsApp connection was disconnected. Automatic customer bills and updated bills will not be sent until you reconnect."
            : "Your WhatsApp service is not connected. Connect WhatsApp in Settings to send customer bills automatically.";
          const detailMsg = res.lastError ? `${baseMsg}\n\nReason: ${res.lastError}` : baseMsg;

          Toast.show({
            type: "error",
            text1: title,
            text2: "Tap Connect WhatsApp in Settings to resume automatic bill delivery.",
            position: "top",
            visibilityTime: 4500,
          });

          setWaDisconnectModal({
            visible: true,
            title,
            message: detailMsg,
          });
        }
      } catch {}
    };

    const initialTimer = setTimeout(checkWhatsAppStatus, 2500);
    const pollInterval = setInterval(checkWhatsAppStatus, 45000);
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        checkWhatsAppStatus();
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(pollInterval);
      appStateSub?.remove?.();
    };
  }, [currentScreen, user?._id, user?.whatsappLinked]);

  const handleLoginSuccess = (userData) => {
    setUser(userData);
    setAuthToken(getAuthToken(), userData);
    setVisitedTabs({ dashboard: true });
    setActiveTab("dashboard");
    setCurrentScreen("main");
    prefetchCoreData().catch(() => {});
  };

  const handleLogout = async () => {
    await clearAuthToken();
    setUser(null);
    lastWaStatusRef.current = null;
    hasShownInitialWaPopupRef.current = false;
    setWaDisconnectModal({ visible: false, title: "", message: "" });
    setVisitedTabs({ dashboard: true });
    setCurrentScreen("welcome");
    setIsCreatingInvoice(false);
    setDrawerVisible(false);
  };

  const handleInvoiceSaved = () => {
    setIsCreatingInvoice(false);
    setEditingInvoice(null);
    setTableForInvoice(null);
    navigateTab("dashboard");
    prefetchCoreData().catch(() => {});
  };

  const phoneBottomTabs = NAV_TABS.filter((t) => t.key !== "marketing");

  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <ErrorBoundary>
        <StatusBar style={currentScreen === "main" ? "light" : "dark"} />
      {currentScreen === "loading" && (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#FFFFFF" }}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      )}
      {currentScreen === "welcome" && (
        <SafeAreaView style={{ flex: 1, backgroundColor: isWide ? THEME.surface : THEME.card }}>
          <WelcomeScreen onNavigate={(screen) => setCurrentScreen(screen)} />
        </SafeAreaView>
      )}
      {currentScreen === "login" && (
        <SafeAreaView style={{ flex: 1, backgroundColor: isWide ? THEME.surface : THEME.card }}>
          <LoginScreen
            onNavigate={(screen) => setCurrentScreen(screen)}
            onLoginSuccess={handleLoginSuccess}
          />
        </SafeAreaView>
      )}
      {currentScreen === "register" && (
        <SafeAreaView style={{ flex: 1, backgroundColor: isWide ? THEME.surface : THEME.card }}>
          <RegisterScreen
            onNavigate={(screen) => setCurrentScreen(screen)}
            onRegisterSuccess={handleLoginSuccess}
          />
        </SafeAreaView>
      )}
      {currentScreen === "main" && (
        <SafeAreaView style={{ flex: 1, backgroundColor: THEME.primary }}>
          <View style={{ flex: 1, flexDirection: isWide ? "row" : "column", backgroundColor: THEME.surface }}>
            {isWide && (
              <View
                style={{
                  width: isDesktop ? 250 : 214,
                  backgroundColor: THEME.card,
                  borderRightWidth: 1,
                  borderRightColor: THEME.border,
                  justifyContent: "space-between",
                }}
              >
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      backgroundColor: "#0F172A",
                      marginHorizontal: 12,
                      marginTop: 12,
                      borderRadius: 16,
                      padding: 12,
                    }}
                    className="flex-row items-center"
                  >
                    {user?.logo ? (
                      <Image
                        source={{ uri: user.logo }}
                        style={{ width: 38, height: 38, borderRadius: 11, marginRight: 10, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.25)" }}
                      />
                    ) : (
                      <Image
                        source={require("./assets/bistromate_logo.png")}
                        style={{ width: 38, height: 38, borderRadius: 11, marginRight: 10, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.25)" }}
                      />
                    )}
                    <View className="flex-1">
                      <Text className="text-white text-xs font-black uppercase tracking-wide" numberOfLines={1}>
                        {user?.businessName || "Bistromate"}
                      </Text>
                      <View className="flex-row items-center mt-0.5">
                        <View className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5" />
                        <Text className="text-slate-300 text-[10px] font-semibold" numberOfLines={1}>
                          {user?.phone || "POS Online"}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View className="px-3 pt-3 pb-2">
                    <TouchableOpacity
                      onPress={() => {
                        setEditingInvoice(null);
                        setIsCreatingInvoice(true);
                      }}
                      activeOpacity={0.85}
                      style={{
                        backgroundColor: THEME.primary,
                        shadowColor: THEME.primary,
                        shadowOpacity: 0.25,
                        shadowRadius: 8,
                        elevation: 3,
                      }}
                      className="py-2.5 px-3 rounded-xl flex-row items-center justify-center"
                    >
                      <Ionicons name="add-circle" size={17} color="#FFFFFF" />
                      <Text className="text-white font-extrabold text-xs ml-1.5 tracking-wide">New Bill / POS</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView className="flex-1 px-3 pt-1" showsVerticalScrollIndicator={false}>
                    {["Operations", "Insights & Growth", "System"].map((sectionName) => {
                      const sectionItems = NAV_TABS.filter((t) => t.section === sectionName);
                      return (
                        <View key={sectionName} className="mb-3">
                          <Text className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-2.5 mb-1.5">
                            {sectionName}
                          </Text>
                          {sectionItems.map((item) => {
                            const isActive = !isCreatingInvoice && activeTab === item.key;
                            return (
                              <TouchableOpacity
                                key={item.key}
                                onPress={() => navigateTab(item.key)}
                                style={
                                  isActive
                                    ? {
                                        backgroundColor: THEME.primaryLight,
                                        borderWidth: 1,
                                        borderColor: THEME.primaryBorder,
                                      }
                                    : undefined
                                }
                                className="flex-row items-center px-3 py-2.5 rounded-xl mb-1"
                              >
                                <Ionicons
                                  name={isActive ? item.icon : item.iconOutline}
                                  size={18}
                                  color={isActive ? THEME.primary : THEME.textMuted}
                                />
                                <Text
                                  style={{ color: isActive ? THEME.primaryDark : THEME.textSecondary }}
                                  className={`text-[13px] ml-3 flex-1 ${isActive ? "font-extrabold" : "font-semibold"}`}
                                  numberOfLines={1}
                                >
                                  {item.label}
                                </Text>
                                {isActive ? (
                                  <View className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                                ) : null}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={{ borderTopWidth: 1, borderTopColor: THEME.border }} className="p-3 gap-1.5">
                  <TouchableOpacity
                    onPress={() => setShowOnboardingGuide(true)}
                    className="flex-row items-center px-3 py-2 rounded-xl bg-blue-50 border border-blue-200"
                  >
                    <Ionicons name="compass-outline" size={17} color="#2563EB" />
                    <Text className="text-blue-700 font-bold text-xs ml-2.5">Walkthrough Guide</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleLogout}
                    className="flex-row items-center px-3 py-2 rounded-xl bg-slate-100 border border-slate-200"
                  >
                    <Ionicons name="log-out-outline" size={17} color="#475569" />
                    <Text style={{ color: "#334155" }} className="font-bold text-xs ml-2.5">Sign Out</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={{ flex: 1 }}>
              {isCreatingInvoice ? (
                <InvoiceScreen
                  user={user}
                  editingInvoice={editingInvoice}
                  initialTable={tableForInvoice}
                  onOpenWhatsAppSettings={() => navigateTab("setting", "whatsapp")}
                  onBack={() => {
                    setIsCreatingInvoice(false);
                    setEditingInvoice(null);
                    setTableForInvoice(null);
                  }}
                  onInvoiceSaved={handleInvoiceSaved}
                />
              ) : (
                <View style={{ flex: 1 }}>
                  {visitedTabs.dashboard && (
                    <View style={{ flex: 1, display: activeTab === "dashboard" ? "flex" : "none" }}>
                      <DashboardScreen
                        user={user}
                        isActive={activeTab === "dashboard" && !isCreatingInvoice}
                        onOpenDrawer={() => setDrawerVisible(true)}
                        onNavigateTab={navigateTab}
                        onCreateInvoice={() => {
                          setEditingInvoice(null);
                          setTableForInvoice(null);
                          setIsCreatingInvoice(true);
                        }}
                        onEditInvoice={(inv) => {
                          setEditingInvoice(inv);
                          setTableForInvoice(null);
                          setIsCreatingInvoice(true);
                        }}
                      />
                    </View>
                  )}

                  {visitedTabs.tables && (
                    <View style={{ flex: 1, display: activeTab === "tables" ? "flex" : "none" }}>
                      <TableScreen
                        user={user}
                        isActive={activeTab === "tables" && !isCreatingInvoice}
                        onOpenDrawer={() => setDrawerVisible(true)}
                        onBack={() => navigateTab("dashboard")}
                        onStartOrder={(table) => {
                          setEditingInvoice(null);
                          setTableForInvoice(table);
                          setIsCreatingInvoice(true);
                        }}
                        onStartTableOrder={(table) => {
                          setEditingInvoice(null);
                          setTableForInvoice(table);
                          setIsCreatingInvoice(true);
                        }}
                        onOpenInvoice={(invoiceId) => {
                          api.invoices.getOne(invoiceId).then((res) => {
                            if (res?.success && res.invoice) {
                              setEditingInvoice(res.invoice);
                              setIsCreatingInvoice(true);
                            }
                          }).catch(() => {});
                        }}
                      />
                    </View>
                  )}

                  {visitedTabs.party && (
                    <View style={{ flex: 1, display: activeTab === "party" ? "flex" : "none" }}>
                      <PartyScreen
                        user={user}
                        isActive={activeTab === "party" && !isCreatingInvoice}
                        onProfileUpdated={(updated) => {
                          setUser(updated);
                          setAuthToken(getAuthToken(), updated);
                        }}
                        onOpenDrawer={() => setDrawerVisible(true)}
                        onBack={() => navigateTab("dashboard")}
                      />
                    </View>
                  )}

                  {visitedTabs.inventory && (
                    <View style={{ flex: 1, display: activeTab === "inventory" ? "flex" : "none" }}>
                      <InventoryScreen
                        user={user}
                        isActive={activeTab === "inventory" && !isCreatingInvoice}
                        onOpenDrawer={() => setDrawerVisible(true)}
                        onBack={() => navigateTab("dashboard")}
                      />
                    </View>
                  )}

                  {visitedTabs.reports && (
                    <View style={{ flex: 1, display: activeTab === "reports" ? "flex" : "none" }}>
                      <ErrorBoundary>
                        <ReportsScreen
                          isActive={activeTab === "reports" && !isCreatingInvoice}
                          onOpenDrawer={() => setDrawerVisible(true)}
                          onBack={() => navigateTab("dashboard")}
                        />
                      </ErrorBoundary>
                    </View>
                  )}

                  {visitedTabs.marketing && (
                    <View style={{ flex: 1, display: activeTab === "marketing" ? "flex" : "none" }}>
                      <MarketingScreen
                        user={user}
                        isActive={activeTab === "marketing" && !isCreatingInvoice}
                        onOpenDrawer={() => setDrawerVisible(true)}
                        onBack={() => navigateTab("dashboard")}
                      />
                    </View>
                  )}

                  {visitedTabs.setting && (
                    <View style={{ flex: 1, display: activeTab === "setting" ? "flex" : "none" }}>
                      <SettingsScreen
                        user={user}
                        initialTab={settingsInitialTab}
                        onOpenDrawer={() => setDrawerVisible(true)}
                        onBack={() => navigateTab("dashboard")}
                        onLogout={handleLogout}
                        onProfileUpdated={(updated) => {
                          setUser(updated);
                          setAuthToken(getAuthToken(), updated);
                        }}
                      />
                    </View>
                  )}
                </View>
              )}

              {!isWide && !isCreatingInvoice && (
                <View className="bg-white border-t border-slate-200 flex-row justify-around py-1.5 px-1 shadow-lg">
                  {phoneBottomTabs.map((tab) => {
                    const isActive = activeTab === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        onPress={() => navigateTab(tab.key)}
                        className="items-center py-0.5 flex-1"
                      >
                        <View className={`px-3 py-1 rounded-full ${isActive ? "bg-blue-50" : "bg-transparent"}`}>
                          <Ionicons
                            name={isActive ? tab.icon : tab.iconOutline}
                            size={20}
                            color={isActive ? "#2563EB" : "#64748B"}
                          />
                        </View>
                        <Text
                          className={`text-[10px] mt-0.5 ${
                            isActive ? "text-blue-600 font-extrabold" : "text-slate-500 font-semibold"
                          }`}
                          numberOfLines={1}
                        >
                          {tab.shortLabel || tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </View>

          <SideDrawerModal
            visible={drawerVisible}
            onClose={() => setDrawerVisible(false)}
            user={user}
            activeTab={activeTab}
            onNavigateTab={navigateTab}
            onStartGuide={() => setShowOnboardingGuide(true)}
            onLogout={handleLogout}
          />
        </SafeAreaView>
      )}
      <UpdateModal
        visible={showUpdateModal}
        updateInfo={updateInfo}
        onApplyOta={applyOtaUpdate}
        onDownloadApk={(url) => {
          setShowUpdateModal(false);
          if (updateInfo?.version) markUpdateSeen(updateInfo.version);
          openApkDownload(url);
        }}
        onDismiss={() => {
          setShowUpdateModal(false);
          if (updateInfo?.version) markUpdateSeen(updateInfo.version);
        }}
      />

      <OnboardingTourModal
        visible={showOnboardingGuide}
        onClose={handleCloseOnboardingGuide}
        onNavigateStep={(tab) => navigateTab(tab)}
      />

      <Modal
        visible={waDisconnectModal.visible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setWaDisconnectModal((m) => ({ ...m, visible: false }))}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(15, 23, 42, 0.58)", justifyContent: "center", alignItems: "center", padding: 16 }}>
          <View style={{ backgroundColor: "#FFFFFF", borderRadius: 22, width: "100%", maxWidth: 390, padding: 20, borderWidth: 1, borderColor: "#E2E8F0", shadowColor: "#0F172A", shadowOpacity: 0.15, shadowRadius: 24, elevation: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
              <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: "#FFFBEB", borderWidth: 1, borderColor: "#FDE68A", alignItems: "center", justifyContent: "center", marginRight: 12 }}>
                <Ionicons name="warning" size={20} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: "900", color: "#0F172A" }}>
                  {waDisconnectModal.title || "WhatsApp Not Connected"}
                </Text>
                <Text style={{ fontSize: 11, color: "#64748B", marginTop: 1 }}>
                  Automatic Bill & Update Delivery Alert
                </Text>
              </View>
            </View>

            <Text style={{ fontSize: 12.5, color: "#475569", lineHeight: 18, marginBottom: 14 }}>
              {waDisconnectModal.message}
            </Text>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity
                onPress={() => setWaDisconnectModal((m) => ({ ...m, visible: false }))}
                style={{ flex: 1, backgroundColor: "#F1F5F9", paddingVertical: 10, borderRadius: 10, alignItems: "center" }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#0F172A" }}>Dismiss</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setWaDisconnectModal((m) => ({ ...m, visible: false }));
                  navigateTab("setting", "whatsapp");
                }}
                style={{ flex: 1.4, backgroundColor: "#2563EB", paddingVertical: 10, borderRadius: 10, alignItems: "center", flexDirection: "row", justifyContent: "center" }}
              >
                <Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
                <Text style={{ fontSize: 12.5, fontWeight: "800", color: "#FFFFFF", marginLeft: 6 }}>
                  Connect WhatsApp
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Toast />
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
