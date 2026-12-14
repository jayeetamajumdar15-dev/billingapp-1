import React from "react";
import { View, Text, Image, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { resolveReceiptTheme } from "../utils/receiptPdfGenerator";

function DividerLine({ styleType = "dashed", color = "#94A3B8", gap = 8 }) {
  if (styleType === "double") {
    return (
      <View style={{ marginVertical: gap }}>
        <View style={{ borderTopWidth: 1, borderColor: color }} />
        <View style={{ borderTopWidth: 1, borderColor: color, marginTop: 2 }} />
      </View>
    );
  }
  return (
    <View
      style={{
        borderTopWidth: styleType === "solid" ? 1 : 1,
        borderStyle: styleType === "solid" ? "solid" : styleType === "dotted" ? "dotted" : "dashed",
        borderColor: styleType === "solid" ? color : "#94A3B8",
        marginVertical: gap,
      }}
    />
  );
}

export default function StyledReceiptPreview({
  invoiceStyle = "modern_zudio",
  themeConfig = {},
  store = {},
  options = {},
  mode = "customer",
}) {
  const theme = resolveReceiptTheme(invoiceStyle, themeConfig);
  const {
    paperWidth = "2inch",
    showLogo = true,
    showTokenNumber = true,
    showCustomerPhone = true,
    showEmail = true,
    showGstin = true,
    showBillType = true,
    showGoogleMapLocation = true,
    showDynamicUpiQr = true,
    footerNote = "Thank you! Visit again.",
  } = options;

  const fontFamily =
    theme.fontStyle === "mono"
      ? Platform.OS === "ios"
        ? "Courier"
        : "monospace"
      : theme.fontStyle === "serif"
      ? Platform.OS === "ios"
        ? "Georgia"
        : "serif"
      : undefined;

  const isCompact = theme.density === "compact";
  const isSpacious = theme.density === "spacious";
  const cardPad = isCompact ? 10 : isSpacious ? 18 : 14;
  const dividerGap = isCompact ? 5 : isSpacious ? 10 : 7;
  const textBase = isCompact ? 10 : isSpacious ? 11.5 : 10.5;

  const isBanner = theme.headerStyle === "banner";
  const isTinted = theme.headerStyle === "tinted";
  const isBordered = theme.headerStyle === "bordered";
  const isGst = invoiceStyle === "gst_detailed";

  const businessName = (store.businessName || "MY STORE").trim();
  const address = (store.address || "").trim();
  const phone = (store.phone || "9876543210").trim();
  const email = (store.email || "").trim();
  const gstin = (store.gstin || "").trim();
  const fssai = (store.fssaiNumber || "").trim();
  const logo = store.logo || "";
  const upiId = (store.upiId || "").trim();
  const mapUrl = (store.googleMapLocation || "").trim();

  const headerContainerStyle = isBanner
    ? {
        backgroundColor: theme.accentColor,
        padding: cardPad,
        borderRadius: 10,
        marginBottom: dividerGap,
        alignItems: "center",
      }
    : isTinted
    ? {
        backgroundColor: "#F1F5F9",
        borderTopWidth: 4,
        borderTopColor: theme.accentColor,
        padding: cardPad - 2,
        borderRadius: 8,
        marginBottom: dividerGap,
        alignItems: "center",
      }
    : {
        alignItems: "center",
        marginBottom: dividerGap,
      };

  const titleColor = isBanner ? "#FFFFFF" : theme.accentColor;
  const subColor = isBanner ? "#E2E8F0" : "#475569";

  return (
    <View>
      {(mode === "both" || mode === "customer") && (
        <View
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 12,
            padding: cardPad,
            borderWidth: isBordered || isBanner ? 2 : 1,
            borderColor: isBordered || isBanner || isTinted ? theme.accentColor : "#E2E8F0",
            marginBottom: mode === "both" ? 10 : 0,
            maxWidth: paperWidth === "2inch" ? 290 : paperWidth === "3inch" ? 340 : 420,
            width: "100%",
            alignSelf: "center",
          }}
        >
          {(() => {
            const hidden = new Set(theme.hiddenSections || []);
            const blocks = {
              header: (
                <View key="header">
                  <View style={headerContainerStyle}>
                    <View
                      style={{
                        borderWidth: 1,
                        borderColor: isBanner ? "rgba(255,255,255,0.45)" : theme.accentColor,
                        backgroundColor: isBanner ? "rgba(255,255,255,0.14)" : isTinted ? "#FFFFFF" : "transparent",
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 4,
                        marginBottom: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily,
                          fontSize: 9,
                          fontWeight: "800",
                          color: isBanner ? "#FFFFFF" : theme.accentColor,
                          textTransform: "uppercase",
                          letterSpacing: 1,
                        }}
                      >
                        {theme.headerTag || "CUSTOMER COPY"}
                      </Text>
                    </View>

                    {showLogo && logo ? (
                      <Image
                        source={{ uri: logo }}
                        style={{ width: isCompact ? 40 : 50, height: isCompact ? 40 : 50, borderRadius: 8, marginBottom: 4 }}
                      />
                    ) : null}

                    <Text
                      style={{
                        fontFamily,
                        fontSize: isCompact ? 13 : 15,
                        fontWeight: "900",
                        letterSpacing: 0.6,
                        textTransform: "uppercase",
                        color: titleColor,
                        textAlign: "center",
                      }}
                    >
                      {businessName}
                    </Text>

                    {address ? (
                      <Text style={{ fontFamily, fontSize: textBase - 0.5, color: subColor, marginTop: 2, textAlign: "center" }}>
                        {address}
                      </Text>
                    ) : null}
                    {phone ? (
                      <Text style={{ fontFamily, fontSize: textBase - 0.5, color: subColor, textAlign: "center" }}>
                        Phone: {phone}
                      </Text>
                    ) : null}
                    {showEmail && email ? (
                      <Text style={{ fontFamily, fontSize: textBase - 1, color: subColor, textAlign: "center" }}>
                        @: {email}
                      </Text>
                    ) : null}
                    {showGstin && (gstin || isGst) ? (
                      <Text style={{ fontFamily, fontSize: textBase - 0.5, fontWeight: "700", color: titleColor, textAlign: "center" }}>
                        GSTIN: {gstin || "19AAACB1234F1Z5"}
                      </Text>
                    ) : null}
                    {fssai ? (
                      <Text style={{ fontFamily, fontSize: textBase - 1, color: subColor, textAlign: "center" }}>
                        FSSAI: {fssai}
                      </Text>
                    ) : null}
                    {showGoogleMapLocation && mapUrl ? (
                      <Text
                        style={{
                          fontFamily,
                          fontSize: textBase - 1,
                          color: isBanner ? "#93C5FD" : "#2563EB",
                          fontWeight: "700",
                          textAlign: "center",
                          marginTop: 2,
                        }}
                      >
                        Locate Us on Google Maps
                      </Text>
                    ) : null}
                  </View>
                  <DividerLine styleType={theme.dividerStyle} color={theme.accentColor} gap={dividerGap} />
                </View>
              ),
              billInfo: (
                <View key="billInfo">
                  {showTokenNumber ? (
                    <Text style={{ fontFamily, fontSize: textBase + 0.5, fontWeight: "800", color: theme.accentColor }}>
                      Bill No: #21
                    </Text>
                  ) : null}
                  <Text style={{ fontFamily, fontSize: textBase, color: "#1E293B", marginTop: 1 }}>
                    Created On: 14/12/26 09:30 AM
                  </Text>
                  {showBillType ? (
                    <Text style={{ fontFamily, fontSize: textBase, color: "#1E293B", marginTop: 1 }}>
                      Bill To: Cash Sale
                    </Text>
                  ) : null}
                  {showCustomerPhone ? (
                    <Text style={{ fontFamily, fontSize: textBase, color: "#1E293B", marginTop: 1 }}>
                      Customer: Aarav | 9876543210
                    </Text>
                  ) : null}
                  <DividerLine styleType={theme.dividerStyle} color={theme.accentColor} gap={dividerGap} />
                </View>
              ),
              items: (
                <View key="items">
                  <View
                    style={{
                      flexDirection: "row",
                      borderBottomWidth: 1,
                      borderColor: theme.accentColor,
                      backgroundColor: isGst ? "#E2E8F0" : "transparent",
                      paddingVertical: isGst ? 4 : 2,
                      paddingHorizontal: isGst ? 4 : 0,
                      marginBottom: 4,
                    }}
                  >
                    <Text style={{ fontFamily, fontSize: textBase, fontWeight: "800", flex: 3, color: theme.accentColor }}>
                      {isGst ? "Item (HSN)" : "Item Name"}
                    </Text>
                    <Text style={{ fontFamily, fontSize: textBase, fontWeight: "800", width: 28, textAlign: "center", color: theme.accentColor }}>
                      Qty
                    </Text>
                    <Text style={{ fontFamily, fontSize: textBase, fontWeight: "800", width: 38, textAlign: "right", color: theme.accentColor }}>
                      Rate
                    </Text>
                    <Text style={{ fontFamily, fontSize: textBase, fontWeight: "800", width: 42, textAlign: "right", color: theme.accentColor }}>
                      Total
                    </Text>
                  </View>

                  {[
                    { name: isGst ? "Cappuccino (2101)" : "Cappuccino (Hot)", qty: "1", rate: "159", total: "159" },
                    { name: isGst ? "Veg Club Sandwich (2106)" : "Veg Club Sandwich", qty: "1", rate: "180", total: "180" },
                  ].map((row) => (
                    <View
                      key={row.name}
                      style={{
                        flexDirection: "row",
                        paddingVertical: isCompact ? 1.5 : isSpacious ? 4 : 2.5,
                        borderBottomWidth: isGst ? 1 : 0,
                        borderBottomColor: "#E2E8F0",
                      }}
                    >
                      <Text style={{ fontFamily, fontSize: textBase, flex: 3, color: "#0F172A" }}>{row.name}</Text>
                      <Text style={{ fontFamily, fontSize: textBase, width: 28, textAlign: "center", color: "#0F172A" }}>{row.qty}</Text>
                      <Text style={{ fontFamily, fontSize: textBase, width: 38, textAlign: "right", color: "#0F172A" }}>{row.rate}</Text>
                      <Text style={{ fontFamily, fontSize: textBase, width: 42, textAlign: "right", fontWeight: "700", color: "#0F172A" }}>
                        {row.total}
                      </Text>
                    </View>
                  ))}
                  <DividerLine styleType={theme.dividerStyle} color={theme.accentColor} gap={dividerGap} />
                </View>
              ),
              totals: (
                <View key="totals">
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      paddingVertical: isBanner || isTinted ? 5 : 4,
                      paddingHorizontal: isBanner || isTinted ? 6 : 0,
                      borderRadius: isBanner ? 6 : 0,
                      backgroundColor: isBanner ? theme.accentColor : isTinted ? "#F1F5F9" : "transparent",
                      borderTopWidth: isBanner ? 0 : 1.5,
                      borderBottomWidth: isBanner ? 0 : 1.5,
                      borderColor: theme.accentColor,
                    }}
                  >
                    <Text style={{ fontFamily, fontSize: textBase + 1, fontWeight: "900", color: isBanner ? "#FFFFFF" : theme.accentColor }}>
                      GRAND TOTAL
                    </Text>
                    <Text style={{ fontFamily, fontSize: textBase + 1, fontWeight: "900", color: isBanner ? "#FFFFFF" : theme.accentColor }}>
                      Rs. 339.00
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                    <Text style={{ fontFamily, fontSize: textBase - 0.5, color: "#475569" }}>Payment</Text>
                    <Text style={{ fontFamily, fontSize: textBase - 0.5, fontWeight: "700", color: "#0F172A" }}>CASH (PAID)</Text>
                  </View>
                  {isGst ? (
                    <View style={{ marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderColor: theme.accentColor, alignItems: "flex-end" }}>
                      <Text style={{ fontFamily, fontSize: 9.5, fontWeight: "700", color: theme.accentColor }}>
                        Authorised Signatory
                      </Text>
                    </View>
                  ) : null}
                  <DividerLine styleType={theme.dividerStyle} color={theme.accentColor} gap={dividerGap} />
                </View>
              ),
              upiQr: showDynamicUpiQr ? (
                <View key="upiQr" style={{ alignItems: "center", paddingVertical: 6 }}>
                  <Text style={{ fontFamily, fontSize: 9, fontWeight: "800", color: theme.accentColor }}>
                    SCAN TO PAY VIA UPI
                  </Text>
                  <View
                    style={{
                      width: 54,
                      height: 54,
                      marginVertical: 4,
                      borderRadius: 8,
                      borderWidth: 1.5,
                      borderColor: theme.accentColor,
                      backgroundColor: "#F8FAFC",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="qr-code-outline" size={34} color={theme.accentColor} />
                  </View>
                  <Text style={{ fontFamily, fontSize: 8.5, color: "#64748B" }}>
                    UPI: {upiId || "store@okaxis"}
                  </Text>
                  <DividerLine styleType={theme.dividerStyle} color={theme.accentColor} gap={dividerGap} />
                </View>
              ) : null,
              footer: (
                <View key="footer" style={{ paddingTop: 2 }}>
                  <Text style={{ fontFamily, fontSize: textBase, fontWeight: "700", textAlign: "center", color: theme.accentColor }}>
                    {footerNote || "Thank you! Visit again."}
                  </Text>
                </View>
              ),
            };
            return theme.sectionOrder.filter((id) => !hidden.has(id)).map((id) => blocks[id] || null);
          })()}
        </View>
      )}

      {mode === "both" && (
        <View style={{ alignItems: "center", marginVertical: 4 }}>
          <Text style={{ color: "#94A3B8", fontSize: 10, letterSpacing: 2 }}>
            - - - - - - - - - - - - - - - - - - - - - -
          </Text>
        </View>
      )}

      {(mode === "both" || mode === "cooker") && (
        <View
          style={{
            backgroundColor: "#F8FAFC",
            borderRadius: 12,
            padding: 12,
            borderWidth: 2,
            borderColor: theme.accentColor,
            maxWidth: paperWidth === "2inch" ? 290 : 340,
            width: "100%",
            alignSelf: "center",
          }}
        >
          <View style={{ alignItems: "center", marginBottom: 6 }}>
            <Text style={{ fontSize: 10, fontWeight: "900", color: theme.accentColor, textTransform: "uppercase", letterSpacing: 1 }}>
              *** COOKER / KITCHEN KOT ***
            </Text>
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#334155", marginTop: 2 }}>
              {businessName}
            </Text>
          </View>
          <DividerLine styleType="dashed" color="#0F172A" gap={6} />
          <Text
            style={{
              fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
              fontSize: 28,
              fontWeight: "900",
              textAlign: "center",
              letterSpacing: 2,
              color: theme.accentColor,
            }}
          >
            TOKEN: #21
          </Text>
          <DividerLine styleType="dashed" color="#0F172A" gap={6} />
          <View style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: "#0F172A", paddingBottom: 3, marginBottom: 4 }}>
            <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11, fontWeight: "900", flex: 3 }}>
              ORDERED ITEM
            </Text>
            <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11, fontWeight: "900", width: 40, textAlign: "right" }}>
              QTY
            </Text>
          </View>
          <View style={{ flexDirection: "row", paddingVertical: 2 }}>
            <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11.5, fontWeight: "700", flex: 3 }}>
              1. Cappuccino (Hot)
            </Text>
            <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 13, fontWeight: "900", width: 40, textAlign: "right" }}>
              x 1
            </Text>
          </View>
          <View style={{ flexDirection: "row", paddingVertical: 2 }}>
            <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11.5, fontWeight: "700", flex: 3 }}>
              2. Veg Club Sandwich
            </Text>
            <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 13, fontWeight: "900", width: 40, textAlign: "right" }}>
              x 1
            </Text>
          </View>
          <DividerLine styleType="dashed" color="#0F172A" gap={6} />
          <Text style={{ fontFamily: Platform.OS === "ios" ? "Courier" : "monospace", fontSize: 11.5, fontWeight: "900", textAlign: "center" }}>
            TOTAL QUANTITY: 2
          </Text>
        </View>
      )}
    </View>
  );
}
