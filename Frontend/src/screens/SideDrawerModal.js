import React from "react";
import { View, Text, TouchableOpacity, Modal, ScrollView, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { THEME } from "../config/theme";

const DRAWER_SECTIONS = [
  {
    title: "Core Operations",
    items: [
      { id: "dashboard", label: "Dashboard", icon: "home-outline", activeIcon: "home" },
      { id: "tables", label: "Tables & Dine-In", icon: "restaurant-outline", activeIcon: "restaurant" },
      { id: "inventory", label: "Menu & Inventory", icon: "cube-outline", activeIcon: "cube" },
      { id: "party", label: "Customers & Parties", icon: "people-outline", activeIcon: "people" },
    ],
  },
  {
    title: "Growth & Analytics",
    items: [
      { id: "reports", label: "Reports & Analytics", icon: "bar-chart-outline", activeIcon: "bar-chart" },
      { id: "sales", label: "Recent Sales", icon: "receipt-outline", activeIcon: "receipt" },
      { id: "marketing", label: "WhatsApp Marketing", icon: "megaphone-outline", activeIcon: "megaphone" },
    ],
  },
  {
    title: "System",
    items: [
      { id: "setting", label: "Store & Printer Settings", icon: "settings-outline", activeIcon: "settings" },
    ],
  },
];

export default function SideDrawerModal({
  visible,
  onClose,
  user,
  activeTab = "dashboard",
  onNavigateTab,
  onStartGuide,
  onLogout,
}) {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-slate-900/55 flex-row">
        <View className="w-4/5 max-w-xs bg-white h-full shadow-2xl justify-between">
          <View className="flex-1">
            <View style={{ backgroundColor: "#0F172A" }} className="px-5 pt-12 pb-5">
              <View className="flex-row items-start justify-between mb-3">
                <View className="w-14 h-14 rounded-2xl bg-[#10353B] border-2 border-white/25 items-center justify-center overflow-hidden">
                  {user?.logo ? (
                    <Image
                      source={{ uri: user.logo }}
                      style={{ width: 56, height: 56, borderRadius: 14 }}
                    />
                  ) : (
                    <Image
                      source={require("../../assets/bistromate_logo.png")}
                      style={{ width: 52, height: 52 }}
                      resizeMode="contain"
                    />
                  )}
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  className="w-8 h-8 rounded-full bg-white/10 items-center justify-center"
                >
                  <Ionicons name="close" size={18} color="#E2E8F0" />
                </TouchableOpacity>
              </View>

              <Text className="text-white text-base font-black uppercase tracking-wide" numberOfLines={1}>
                {user?.businessName || "Bistromate"}
              </Text>

              <View className="flex-row items-center flex-wrap gap-1.5 mt-1.5">
                {user?.phone ? (
                  <View className="bg-white/10 px-2 py-0.5 rounded-full flex-row items-center">
                    <View className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5" />
                    <Text className="text-slate-200 text-[10.5px] font-semibold">
                      +91 {user.phone}
                    </Text>
                  </View>
                ) : null}
                {user?.gstin ? (
                  <View className="bg-blue-500/20 px-2 py-0.5 rounded-full">
                    <Text className="text-blue-200 text-[10px] font-bold">
                      GST: {user.gstin}
                    </Text>
                  </View>
                ) : null}
              </View>
              {user?.address ? (
                <Text className="text-slate-400 text-[11px] font-medium mt-1.5" numberOfLines={1}>
                  {user.address}
                </Text>
              ) : null}
            </View>

            <ScrollView className="flex-1 py-3 px-3" showsVerticalScrollIndicator={false}>
              {DRAWER_SECTIONS.map((section) => (
                <View key={section.title} className="mb-3">
                  <Text className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-2.5 mb-1.5">
                    {section.title}
                  </Text>
                  {section.items.map((item) => {
                    const isSelected = activeTab === item.id;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => {
                          onClose();
                          if (item.id === "sales") {
                            onNavigateTab("dashboard");
                          } else {
                            onNavigateTab(item.id);
                          }
                        }}
                        style={
                          isSelected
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
                          name={isSelected ? item.activeIcon : item.icon}
                          size={19}
                          color={isSelected ? THEME.primary : THEME.textMuted}
                        />
                        <Text
                          style={{ color: isSelected ? THEME.primaryDark : THEME.textPrimary }}
                          className={`text-sm ml-3 flex-1 ${isSelected ? "font-extrabold" : "font-semibold"}`}
                        >
                          {item.label}
                        </Text>
                        {isSelected ? <View className="w-1.5 h-1.5 rounded-full bg-blue-600" /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </View>

          <View className="p-3 border-t border-slate-200 gap-2">
            {onStartGuide ? (
              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onStartGuide();
                }}
                className="flex-row items-center px-3 py-2.5 rounded-xl bg-blue-50 border border-blue-200"
              >
                <Ionicons name="compass-outline" size={19} color="#2563EB" />
                <Text className="text-blue-700 font-bold text-xs ml-2.5">
                  App Walkthrough Guide
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() => {
                onClose();
                onLogout();
              }}
              className="flex-row items-center px-3 py-2.5 rounded-xl bg-red-50 border border-red-200"
            >
              <Ionicons name="log-out-outline" size={19} color="#DC2626" />
              <Text className="text-red-700 font-bold text-xs ml-2.5">
                Sign Out
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          className="flex-1"
          activeOpacity={1}
          onPress={onClose}
        />
      </View>
    </Modal>
  );
}
