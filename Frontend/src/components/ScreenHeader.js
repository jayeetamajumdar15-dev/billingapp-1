import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useResponsive, ResponsiveContainer } from "../utils/responsive";
import { THEME } from "../config/theme";

export default function ScreenHeader({
  title,
  subtitle,
  icon,
  badge,
  onOpenDrawer,
  onBack,
  rightActions,
  maxWidth = 1200,
}) {
  const { isWide, headerTopPadding } = useResponsive();

  if (isWide) {
    return (
      <View
        style={{
          backgroundColor: "#FFFFFF",
          borderBottomWidth: 1,
          borderBottomColor: "#E2E8F0",
          paddingHorizontal: 24,
          paddingVertical: 14,
        }}
      >
        <ResponsiveContainer
          maxWidth={maxWidth}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
            {icon ? (
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: THEME.primaryLight,
                  borderWidth: 1,
                  borderColor: THEME.primaryBorder,
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 12,
                }}
              >
                <Ionicons name={icon} size={20} color={THEME.primary} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text
                  style={{
                    fontSize: 19,
                    fontWeight: "900",
                    color: THEME.textPrimary,
                    letterSpacing: -0.3,
                  }}
                  numberOfLines={1}
                >
                  {title}
                </Text>
                {badge !== undefined && badge !== null && badge !== "" ? (
                  <View
                    style={{
                      backgroundColor: THEME.primaryLight,
                      borderWidth: 1,
                      borderColor: THEME.primaryBorder,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 999,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "800",
                        color: THEME.primaryDark,
                      }}
                    >
                      {badge}
                    </Text>
                  </View>
                ) : null}
              </View>
              {subtitle ? (
                <Text
                  style={{
                    fontSize: 12,
                    color: THEME.textMuted,
                    fontWeight: "500",
                    marginTop: 2,
                  }}
                  numberOfLines={1}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>

          {rightActions ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {rightActions}
            </View>
          ) : null}
        </ResponsiveContainer>
      </View>
    );
  }

  return (
    <View
      style={{
        paddingTop: headerTopPadding,
        paddingHorizontal: 14,
        paddingBottom: 12,
        backgroundColor: THEME.primary,
      }}
    >
      <ResponsiveContainer
        maxWidth={maxWidth}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 }}>
          {onOpenDrawer ? (
            <TouchableOpacity
              onPress={onOpenDrawer}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                backgroundColor: "rgba(255,255,255,0.16)",
                alignItems: "center",
                justifyContent: "center",
                marginRight: 8,
              }}
            >
              <Ionicons name="menu" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: "rgba(255,255,255,0.16)",
                alignItems: "center",
                justifyContent: "center",
                marginRight: 8,
              }}
            >
              <Ionicons name="arrow-back" size={17} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 17,
                  fontWeight: "900",
                  letterSpacing: -0.2,
                  flexShrink: 1,
                }}
                numberOfLines={1}
              >
                {title}
              </Text>
              {badge !== undefined && badge !== null && badge !== "" ? (
                <View
                  style={{
                    backgroundColor: "rgba(255,255,255,0.2)",
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.28)",
                    paddingHorizontal: 7,
                    paddingVertical: 1,
                    borderRadius: 999,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "800" }}>
                    {badge}
                  </Text>
                </View>
              ) : null}
            </View>
            {subtitle ? (
              <Text
                style={{
                  color: "#DBEAFE",
                  fontSize: 11,
                  fontWeight: "500",
                  marginTop: 1,
                }}
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {rightActions ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {rightActions}
          </View>
        ) : null}
      </ResponsiveContainer>
    </View>
  );
}
