import React from "react";
import { View, Text, TouchableOpacity, Image, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useResponsive } from "../utils/responsive";
import { THEME } from "../config/theme";

const HIGHLIGHTS = [
  {
    icon: "flash",
    color: "#2563EB",
    bg: "#EFF6FF",
    title: "2-Tap Thermal & PDF Billing",
    desc: "Fast 58mm/80mm slips, KOT tokens & GST breakdown",
  },
  {
    icon: "restaurant",
    color: "#059669",
    bg: "#ECFDF5",
    title: "Live Floor & Table KOT",
    desc: "Track occupied tables, areas & split running bills",
  },
  {
    icon: "logo-whatsapp",
    color: "#16A34A",
    bg: "#F0FDF4",
    title: "24/7 Automated WhatsApp Bills",
    desc: "Instant digital receipts, loyalty & broadcast offers",
  },
  {
    icon: "bar-chart",
    color: "#4F46E5",
    bg: "#EEF2FF",
    title: "55+ Executive Reports",
    desc: "Daily sales, Swiggy/Zomato split, stock & Khata PDFs",
  },
];

export default function WelcomeScreen({ onNavigate }) {
  const { isWide } = useResponsive();

  if (isWide) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#F1F5F9",
          justifyContent: "center",
          alignItems: "center",
          padding: 28,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 980,
            backgroundColor: "#FFFFFF",
            borderRadius: 28,
            overflow: "hidden",
            flexDirection: "row",
            borderWidth: 1,
            borderColor: "#E2E8F0",
            shadowColor: "#0F172A",
            shadowOpacity: 0.09,
            shadowRadius: 32,
            elevation: 6,
          }}
        >
          <View
            style={{
              flex: 1.1,
              backgroundColor: "#0F172A",
              padding: 36,
              justifyContent: "space-between",
            }}
          >
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 28 }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: "#10353B",
                    borderWidth: 1.5,
                    borderColor: "rgba(255,255,255,0.2)",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Image
                    source={require("../../assets/bistromate_logo.png")}
                    style={{ width: 40, height: 40 }}
                    resizeMode="contain"
                  />
                </View>
                <View>
                  <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900", letterSpacing: -0.3 }}>
                    Bistromate
                  </Text>
                  <Text style={{ color: "#93C5FD", fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1.4 }}>
                    Smart Kitchen & POS OS
                  </Text>
                </View>
              </View>

              <Text style={{ color: "#FFFFFF", fontSize: 28, fontWeight: "900", lineHeight: 34, letterSpacing: -0.5, marginBottom: 10 }}>
                Run your entire restaurant from one clean workspace.
              </Text>
              <Text style={{ color: "#94A3B8", fontSize: 13.5, lineHeight: 20, marginBottom: 24 }}>
                Built for speed at the counter and clarity in the back office—online or offline.
              </Text>

              <View style={{ gap: 10 }}>
                {HIGHLIGHTS.map((h) => (
                  <View
                    key={h.title}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      backgroundColor: "rgba(255,255,255,0.06)",
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.1)",
                      borderRadius: 14,
                      padding: 11,
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: "rgba(37,99,235,0.22)",
                        alignItems: "center",
                        justifyContent: "center",
                        marginRight: 12,
                      }}
                    >
                      <Ionicons name={h.icon} size={17} color="#93C5FD" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: "#FFFFFF", fontSize: 12.5, fontWeight: "800" }}>
                        {h.title}
                      </Text>
                      <Text style={{ color: "#94A3B8", fontSize: 11, marginTop: 1 }}>
                        {h.desc}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 24,
                paddingTop: 16,
                borderTopWidth: 1,
                borderTopColor: "rgba(255,255,255,0.1)",
              }}
            >
              <Text style={{ color: "#94A3B8", fontSize: 11, fontWeight: "600" }}>
                Bluetooth 58mm/80mm • Cloud Sync • GST Ready
              </Text>
            </View>
          </View>

          <View
            style={{
              flex: 0.9,
              padding: 40,
              justifyContent: "center",
              backgroundColor: "#FFFFFF",
            }}
          >
            <View
              style={{
                alignSelf: "flex-start",
                backgroundColor: THEME.primaryLight,
                borderWidth: 1,
                borderColor: THEME.primaryBorder,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                marginBottom: 14,
              }}
            >
              <Text style={{ color: THEME.primaryDark, fontSize: 10.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.8 }}>
                Welcome Back
              </Text>
            </View>

            <Text style={{ fontSize: 26, fontWeight: "900", color: THEME.textPrimary, letterSpacing: -0.5, marginBottom: 8 }}>
              Start billing in seconds
            </Text>
            <Text style={{ fontSize: 13.5, color: THEME.textMuted, lineHeight: 20, marginBottom: 28 }}>
              Sign in to access your counter, live tables, customer CRM, and financial PDFs, or register a new store.
            </Text>

            <TouchableOpacity
              onPress={() => onNavigate("login")}
              activeOpacity={0.85}
              style={{
                backgroundColor: THEME.primary,
                paddingVertical: 15,
                borderRadius: 14,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                marginBottom: 12,
                shadowColor: THEME.primary,
                shadowOpacity: 0.25,
                shadowRadius: 10,
                elevation: 3,
              }}
            >
              <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 15, marginLeft: 8 }}>
                Sign In to Workspace
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onNavigate("register")}
              activeOpacity={0.85}
              style={{
                backgroundColor: "#F8FAFC",
                borderWidth: 1.5,
                borderColor: "#E2E8F0",
                paddingVertical: 15,
                borderRadius: 14,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
              }}
            >
              <Ionicons name="storefront-outline" size={18} color={THEME.textPrimary} />
              <Text style={{ color: THEME.textPrimary, fontWeight: "800", fontSize: 15, marginLeft: 8 }}>
                Create New Store Account
              </Text>
            </TouchableOpacity>

            <View
              style={{
                marginTop: 28,
                padding: 14,
                borderRadius: 14,
                backgroundColor: "#F8FAFC",
                borderWidth: 1,
                borderColor: "#E2E8F0",
                flexDirection: "row",
                alignItems: "center",
              }}
            >
              <Ionicons name="shield-checkmark" size={18} color={THEME.success} />
              <Text style={{ flex: 1, marginLeft: 10, fontSize: 11.5, color: THEME.textSecondary, fontWeight: "600", lineHeight: 16 }}>
                Multi-device WhatsApp sync & offline bill queue keep your counter running even without Wi-Fi.
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "space-between",
        paddingHorizontal: 22,
        paddingTop: 32,
        paddingBottom: 28,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ alignItems: "center", marginTop: 12 }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 26,
            backgroundColor: "#10353B",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
            borderWidth: 2,
            borderColor: "#E2E8F0",
            shadowColor: "#0F172A",
            shadowOpacity: 0.14,
            shadowRadius: 16,
            elevation: 6,
          }}
        >
          <Image
            source={require("../../assets/bistromate_logo.png")}
            style={{ width: 76, height: 76 }}
            resizeMode="contain"
          />
        </View>

        <View
          style={{
            backgroundColor: THEME.primaryLight,
            borderWidth: 1,
            borderColor: THEME.primaryBorder,
            paddingHorizontal: 10,
            paddingVertical: 3,
            borderRadius: 999,
            marginBottom: 8,
          }}
        >
          <Text style={{ color: THEME.primaryDark, fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1 }}>
            Smart Kitchen & POS OS
          </Text>
        </View>

        <Text style={{ fontSize: 30, fontWeight: "900", color: THEME.textPrimary, letterSpacing: -0.6 }}>
          Bistromate
        </Text>
        <Text style={{ fontSize: 13, color: THEME.textMuted, textAlign: "center", marginTop: 6, lineHeight: 19, maxWidth: 300 }}>
          Fast thermal billing, live floor tables, WhatsApp PDF receipts & 55+ analytics built for your store.
        </Text>
      </View>

      <View style={{ gap: 10, marginVertical: 24 }}>
        {HIGHLIGHTS.map((item) => (
          <View
            key={item.title}
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#F8FAFC",
              borderWidth: 1,
              borderColor: "#E2E8F0",
              borderRadius: 16,
              padding: 12,
            }}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: item.bg,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 12,
              }}
            >
              <Ionicons name={item.icon} size={18} color={item.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: THEME.textPrimary }}>
                {item.title}
              </Text>
              <Text style={{ fontSize: 11, color: THEME.textMuted, marginTop: 1 }}>
                {item.desc}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: 10 }}>
        <TouchableOpacity
          onPress={() => onNavigate("login")}
          activeOpacity={0.85}
          style={{
            backgroundColor: THEME.primary,
            paddingVertical: 15,
            borderRadius: 14,
            alignItems: "center",
            flexDirection: "row",
            justifyContent: "center",
            shadowColor: THEME.primary,
            shadowOpacity: 0.25,
            shadowRadius: 8,
            elevation: 3,
          }}
        >
          <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
          <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 15, marginLeft: 8 }}>
            Login to Your Store
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onNavigate("register")}
          activeOpacity={0.85}
          style={{
            backgroundColor: "#F8FAFC",
            borderWidth: 1.5,
            borderColor: "#E2E8F0",
            paddingVertical: 14,
            borderRadius: 14,
            alignItems: "center",
          }}
        >
          <Text style={{ color: THEME.textPrimary, fontWeight: "800", fontSize: 14.5 }}>
            Create New Store Account
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
