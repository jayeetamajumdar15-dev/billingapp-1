import React, { useState, useEffect } from "react";
import { View, Text, TouchableOpacity, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const TOUR_STEPS = [
  {
    key: "dashboard",
    tab: "dashboard",
    title: "Create Fast Bills",
    subtitle: "Step 1 of 6 • Quick POS Billing",
    description:
      "Tap the blue '+ Sale Invoice' button at the bottom anytime to start a Dine-in, Parcel, Swiggy, or Zomato bill.",
    arrowDirection: "down",
    arrowLabel: "Tap '+ Sale Invoice' below",
    icon: "receipt-outline",
    cardAlign: "flex-end",
  },
  {
    key: "tables",
    tab: "tables",
    title: "Manage Dining Tables",
    subtitle: "Step 2 of 6 • Floor & KOTs",
    description:
      "Track Available, Occupied, and Billed tables by section (AC Hall, Garden, etc.) and settle running orders in 1 tap.",
    arrowDirection: "up",
    arrowLabel: "Use '+ Table' & tap any table above",
    icon: "restaurant-outline",
    cardAlign: "flex-start",
  },
  {
    key: "inventory",
    tab: "inventory",
    title: "Menu, Stock & Sold Today",
    subtitle: "Step 3 of 6 • Dishes & Inventory",
    description:
      "Add menu items with '+ Add Item', monitor today's Sold Today counts, toggle Dine-in/Online availability, and track stock.",
    arrowDirection: "up",
    arrowLabel: "Add items & check Sold Today above",
    icon: "cube-outline",
    cardAlign: "flex-start",
  },
  {
    key: "party",
    tab: "party",
    title: "Customers & VIP Perks",
    subtitle: "Step 4 of 6 • Automatic CRM",
    description:
      "Customers are auto-saved from phone numbers during billing. Set automatic VIP discounts and send WhatsApp offers.",
    arrowDirection: "up",
    arrowLabel: "Manage VIP rules & customers above",
    icon: "people-outline",
    cardAlign: "flex-start",
  },
  {
    key: "reports",
    tab: "reports",
    title: "Daily Sales & Reports",
    subtitle: "Step 5 of 6 • Analytics & GST",
    description:
      "View live Cash vs UPI collections, top selling dishes, and export 55+ formatted PDF or CSV business reports.",
    arrowDirection: "up",
    arrowLabel: "Switch Overview & All Reports above",
    icon: "bar-chart-outline",
    cardAlign: "flex-start",
  },
  {
    key: "setting",
    tab: "setting",
    title: "WhatsApp & Printer Setup",
    subtitle: "Step 6 of 6 • Automation",
    description:
      "Connect your Bluetooth thermal printer and link WhatsApp once for 24/7 automatic customer bills and updated bill PDFs.",
    arrowDirection: "up",
    arrowLabel: "Open Printer & WhatsApp tabs above",
    icon: "settings-outline",
    cardAlign: "flex-start",
  },
];

export default function OnboardingTourModal({
  visible,
  onClose,
  onNavigateStep,
}) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (visible) {
      setStepIndex(0);
      if (onNavigateStep) {
        onNavigateStep(TOUR_STEPS[0].tab);
      }
    }
  }, [visible]);

  if (!visible) return null;

  const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const goToStep = (nextIdx) => {
    const bounded = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
    setStepIndex(bounded);
    if (onNavigateStep) {
      onNavigateStep(TOUR_STEPS[bounded].tab);
    }
  };

  const ArrowBadge = ({ direction, label }) => (
    <View
      style={{
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#2563EB",
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        marginVertical: 8,
      }}
    >
      <Ionicons
        name={direction === "up" ? "arrow-up" : "arrow-down"}
        size={15}
        color="#FFFFFF"
      />
      <Text
        style={{
          color: "#FFFFFF",
          fontSize: 11,
          fontWeight: "800",
          marginLeft: 6,
        }}
      >
        {label}
      </Text>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(15, 23, 42, 0.52)",
          justifyContent: currentStep.cardAlign,
          alignItems: "center",
          paddingHorizontal: 16,
          paddingTop: currentStep.cardAlign === "flex-start" ? 96 : 24,
          paddingBottom: currentStep.cardAlign === "flex-end" ? 84 : 24,
        }}
      >
        <View style={{ width: "100%", maxWidth: 400 }}>
          {currentStep.arrowDirection === "up" ? (
            <ArrowBadge direction="up" label={currentStep.arrowLabel} />
          ) : null}

          <View
            style={{
              backgroundColor: "#FFFFFF",
              borderRadius: 18,
              padding: 16,
              borderWidth: 1.5,
              borderColor: "#2563EB",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 8,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: "#EFF6FF",
                    borderWidth: 1,
                    borderColor: "#BFDBFE",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 10,
                  }}
                >
                  <Ionicons name={currentStep.icon} size={18} color="#2563EB" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: "800", color: "#2563EB", textTransform: "uppercase" }}>
                    {currentStep.subtitle}
                  </Text>
                  <Text style={{ fontSize: 15, fontWeight: "900", color: "#0F172A" }}>
                    {currentStep.title}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={onClose}
                style={{ paddingHorizontal: 8, paddingVertical: 4 }}
              >
                <Text style={{ fontSize: 11, fontWeight: "700", color: "#64748B" }}>
                  Skip
                </Text>
              </TouchableOpacity>
            </View>

            <Text
              style={{
                fontSize: 12.5,
                color: "#475569",
                lineHeight: 18,
                marginBottom: 12,
              }}
            >
              {currentStep.description}
            </Text>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                marginBottom: 12,
              }}
            >
              {TOUR_STEPS.map((step, idx) => (
                <TouchableOpacity
                  key={step.key}
                  onPress={() => goToStep(idx)}
                  style={{
                    width: idx === stepIndex ? 20 : 7,
                    height: 7,
                    borderRadius: 999,
                    backgroundColor: idx === stepIndex ? "#2563EB" : "#CBD5E1",
                  }}
                />
              ))}
            </View>

            <View style={{ flexDirection: "row", gap: 8 }}>
              {!isFirst ? (
                <TouchableOpacity
                  onPress={() => goToStep(stepIndex - 1)}
                  style={{
                    flex: 1,
                    backgroundColor: "#F1F5F9",
                    paddingVertical: 10,
                    borderRadius: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="arrow-back" size={14} color="#0F172A" />
                  <Text style={{ fontSize: 12, fontWeight: "800", color: "#0F172A", marginLeft: 4 }}>
                    Back
                  </Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={() => {
                  if (isLast) {
                    onClose();
                  } else {
                    goToStep(stepIndex + 1);
                  }
                }}
                style={{
                  flex: 2,
                  backgroundColor: isLast ? "#0F172A" : "#2563EB",
                  paddingVertical: 10,
                  borderRadius: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "800", color: "#FFFFFF", marginRight: 6 }}>
                  {isLast ? "Finish Guide" : "Next Step"}
                </Text>
                <Ionicons
                  name={isLast ? "checkmark-circle" : "arrow-forward"}
                  size={15}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </View>

          {currentStep.arrowDirection === "down" ? (
            <ArrowBadge direction="down" label={currentStep.arrowLabel} />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
