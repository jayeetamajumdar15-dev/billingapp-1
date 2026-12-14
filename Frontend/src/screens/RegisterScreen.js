import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api, setAuthToken } from "../config/api";
import { useResponsive } from "../utils/responsive";
import { THEME } from "../config/theme";

export default function RegisterScreen({ onNavigate, onRegisterSuccess }) {
  const { isWide } = useResponsive();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpInfoMsg, setOtpInfoMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const showNotice = (title, message) => {
    if (Platform.OS === "web") {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const handleRequestRegisterOtp = async () => {
    const cleanPhone = phone.replace(/[^0-9]/g, "").slice(-10);
    if (cleanPhone.length !== 10) {
      showNotice("Invalid WhatsApp Number", "Please enter a valid 10-digit WhatsApp number");
      return;
    }

    if (!password || password.length < 6) {
      showNotice("Weak Password", "Password must be at least 6 characters long");
      return;
    }

    if (password !== confirmPassword) {
      showNotice("Mismatch", "Password and Confirm Password do not match");
      return;
    }

    setLoading(true);
    const res = await api.auth.sendOtp(cleanPhone, "whatsapp", "", "register");
    setLoading(false);

    if (res?.success) {
      setOtpStep(true);
      setOtpInfoMsg(res.message || "Enter the 6-digit verification code sent to your WhatsApp.");
      if (!res.sentViaWhatsApp && !res.sentViaSms && !res.sentViaEmail && res.code) {
        setOtpCode(String(res.code));
      }
      showNotice(
        "Verification Code Sent",
        res.message || "OTP sent to your WhatsApp number."
      );
    } else {
      showNotice("Notice", res?.message || "Could not start registration verification");
    }
  };

  const handleRegister = async () => {
    if (!otpCode.trim()) {
      showNotice("OTP Required", "Please enter the 6-digit WhatsApp verification code");
      return;
    }

    const cleanPhone = phone.replace(/[^0-9]/g, "").slice(-10);
    setLoading(true);
    const res = await api.auth.register({
      phone: cleanPhone,
      whatsappNumber: cleanPhone,
      password,
      otpCode: otpCode.trim(),
    });
    setLoading(false);

    if (res.success && res.token) {
      setAuthToken(res.token, res.user);
      onRegisterSuccess(res.user);
    } else {
      showNotice("Registration Failed", res.message || "Failed to create account");
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: isWide ? "#F1F5F9" : "#FFFFFF" }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: isWide ? "center" : "flex-start",
          alignItems: "center",
          paddingHorizontal: 20,
          paddingTop: isWide ? 28 : 24,
          paddingBottom: 32,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View
          style={{
            width: "100%",
            maxWidth: isWide ? 920 : 460,
            backgroundColor: "#FFFFFF",
            borderRadius: isWide ? 28 : 0,
            overflow: isWide ? "hidden" : "visible",
            flexDirection: isWide ? "row" : "column",
            borderWidth: isWide ? 1 : 0,
            borderColor: "#E2E8F0",
            shadowColor: isWide ? "#0F172A" : "transparent",
            shadowOpacity: isWide ? 0.08 : 0,
            shadowRadius: 28,
            elevation: isWide ? 5 : 0,
          }}
        >
          {isWide && (
            <View
              style={{
                flex: 0.9,
                backgroundColor: "#0F172A",
                padding: 34,
                justifyContent: "space-between",
              }}
            >
              <View>
                <TouchableOpacity
                  onPress={() => (otpStep ? setOtpStep(false) : onNavigate("welcome"))}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    alignSelf: "flex-start",
                    backgroundColor: "rgba(255,255,255,0.08)",
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    marginBottom: 28,
                  }}
                >
                  <Ionicons name="arrow-back" size={14} color="#E2E8F0" />
                  <Text style={{ color: "#E2E8F0", fontSize: 11.5, fontWeight: "700", marginLeft: 6 }}>
                    Back
                  </Text>
                </TouchableOpacity>

                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}>
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      backgroundColor: "#10353B",
                      alignItems: "center",
                      justifyContent: "center",
                      marginRight: 12,
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.18)",
                    }}
                  >
                    <Image
                      source={require("../../assets/bistromate_logo.png")}
                      style={{ width: 40, height: 40 }}
                      resizeMode="contain"
                    />
                  </View>
                  <View>
                    <Text style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "900" }}>
                      Bistromate
                    </Text>
                    <Text style={{ color: "#93C5FD", fontSize: 10, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1.2 }}>
                      Store Onboarding
                    </Text>
                  </View>
                </View>

                <Text style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "900", lineHeight: 30, marginBottom: 10 }}>
                  Launch your store workspace in 60 seconds.
                </Text>
                <Text style={{ color: "#94A3B8", fontSize: 13, lineHeight: 19, marginBottom: 20 }}>
                  Verify your WhatsApp number once and start creating thermal bills, floor tables, and customer offers.
                </Text>

                <View style={{ gap: 10 }}>
                  {[
                    "Instant 2-inch & 3-inch thermal receipts",
                    "Dynamic UPI QR code on every bill",
                    "55+ daily, GST, and customer PDF reports",
                  ].map((item) => (
                    <View key={item} style={{ flexDirection: "row", alignItems: "center" }}>
                      <Ionicons name="checkmark-circle" size={16} color="#34D399" />
                      <Text style={{ color: "#E2E8F0", fontSize: 12, fontWeight: "600", marginLeft: 8 }}>
                        {item}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              <Text style={{ color: "#64748B", fontSize: 11 }}>
                Each store can also link its own 24/7 WhatsApp inside Settings.
              </Text>
            </View>
          )}

          <View style={{ flex: 1.1, padding: isWide ? 36 : 0 }}>
            {!isWide && (
              <View className="flex-row items-center justify-between mb-4">
                <TouchableOpacity
                  onPress={() => (otpStep ? setOtpStep(false) : onNavigate("welcome"))}
                  className="w-10 h-10 rounded-xl bg-slate-100 items-center justify-center"
                >
                  <Ionicons name="arrow-back" size={20} color="#334155" />
                </TouchableOpacity>
                <View className="bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
                  <Text className="text-[10px] font-extrabold text-blue-700 uppercase">
                    {otpStep ? "Step 2 of 2" : "Step 1 of 2"}
                  </Text>
                </View>
              </View>
            )}

            <View className={isWide ? "mb-5" : "items-center mb-5"}>
              {!isWide && (
                <View className="w-16 h-16 rounded-2xl overflow-hidden bg-[#10353B] items-center justify-center shadow-sm mb-3 border border-slate-200">
                  <Image
                    source={require("../../assets/bistromate_logo.png")}
                    style={{ width: 52, height: 52 }}
                    resizeMode="contain"
                  />
                </View>
              )}
              <View className={`flex-row items-center gap-2 mb-2 ${isWide ? "" : "justify-center"}`}>
                <View className={`h-1.5 w-10 rounded-full ${!otpStep ? "bg-blue-600" : "bg-emerald-500"}`} />
                <View className={`h-1.5 w-10 rounded-full ${otpStep ? "bg-blue-600" : "bg-slate-200"}`} />
              </View>
              <Text className={`text-2xl font-black text-slate-900 tracking-tight ${isWide ? "text-left" : "text-center"}`}>
                {otpStep ? "Verify WhatsApp OTP" : "Create Store Account"}
              </Text>
              <Text className={`text-xs font-medium text-slate-500 mt-1 ${isWide ? "text-left" : "text-center"}`}>
                {otpStep
                  ? otpInfoMsg || "Enter the 6-digit code sent to your WhatsApp number."
                  : "Set up your restaurant, billing & kitchen workspace"}
              </Text>
            </View>

            {!otpStep ? (
              <>
                <View className="mb-3.5">
                  <Text className="text-xs font-bold text-slate-700 mb-1.5">WhatsApp Mobile Number</Text>
                  <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3.5">
                    <Ionicons name="logo-whatsapp" size={17} color={THEME.success} />
                    <TextInput
                      className="flex-1 py-3 ml-2.5 text-sm text-slate-900 font-medium"
                      placeholder="10-digit WhatsApp number"
                      placeholderTextColor="#64748B"
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                      maxLength={13}
                    />
                  </View>
                </View>

                <View className="mb-3.5">
                  <Text className="text-xs font-bold text-slate-700 mb-1.5">Password (min 6 characters)</Text>
                  <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3.5">
                    <Ionicons name="lock-closed-outline" size={17} color="#64748B" />
                    <TextInput
                      className="flex-1 py-3 ml-2.5 text-sm text-slate-900 font-medium"
                      placeholder="Enter password"
                      placeholderTextColor="#64748B"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                    />
                    <TouchableOpacity onPress={() => setShowPassword(!showPassword)} className="p-1.5">
                      <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={18} color="#64748B" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View className="mb-5">
                  <Text className="text-xs font-bold text-slate-700 mb-1.5">Confirm Password</Text>
                  <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3.5">
                    <Ionicons name="shield-checkmark-outline" size={17} color="#64748B" />
                    <TextInput
                      className="flex-1 py-3 ml-2.5 text-sm text-slate-900 font-medium"
                      placeholder="Confirm password"
                      placeholderTextColor="#64748B"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  onPress={handleRequestRegisterOtp}
                  disabled={loading}
                  activeOpacity={0.85}
                  className="w-full bg-blue-600 py-3.5 rounded-xl items-center shadow-sm flex-row justify-center"
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Text className="text-white font-extrabold text-sm">Get WhatsApp OTP</Text>
                      <Ionicons name="arrow-forward" size={16} color="#FFFFFF" style={{ marginLeft: 6 }} />
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View className="mb-5">
                  <View className="flex-row justify-between items-center mb-1.5">
                    <Text className="text-xs font-bold text-slate-700">6-Digit Verification OTP</Text>
                    <TouchableOpacity onPress={handleRequestRegisterOtp} disabled={loading}>
                      <Text className="text-xs font-extrabold text-blue-600">Resend OTP</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 text-lg text-slate-900 tracking-widest text-center font-black"
                    placeholder="000000"
                    placeholderTextColor="#64748B"
                    value={otpCode}
                    onChangeText={setOtpCode}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>

                <TouchableOpacity
                  onPress={handleRegister}
                  disabled={loading}
                  activeOpacity={0.85}
                  className="w-full bg-emerald-600 py-3.5 rounded-xl items-center shadow-sm flex-row justify-center"
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                      <Text className="text-white font-extrabold text-sm ml-2">Confirm OTP & Create Account</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setOtpStep(false)}
                  className="items-center mt-4"
                >
                  <Text className="text-xs font-bold text-blue-600">Edit WhatsApp number</Text>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              onPress={() => onNavigate("login")}
              className="items-center mt-5"
            >
              <Text className="text-xs font-semibold text-slate-600">
                Already have an account? <Text className="text-blue-600 font-extrabold">Sign in</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
