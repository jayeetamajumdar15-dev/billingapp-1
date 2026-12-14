import { Platform, Linking, Alert } from "react-native";
import * as Updates from "expo-updates";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiBaseUrl } from "../config/api";

export const CURRENT_APP_VERSION = "1.2.4";
export const GITHUB_RELEASES_URL = "https://github.com/jayeetamajumdar15-dev/billingapp/raw/main/BillingApp-release.apk";

export async function markUpdateSeen(version) {
  try {
    if (version) {
      await AsyncStorage.setItem("seen_update_version", String(version));
    }
  } catch { }
}

export function compareVersions(v1, v2) {
  if (!v1 || !v2) return 0;
  const p1 = v1.replace(/^v/, "").split(".").map(Number);
  const p2 = v2.replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

export async function checkForAppUpdates(manual = false) {
  if (!__DEV__ && Platform.OS !== "web" && Updates.isEnabled) {
    try {
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        await Updates.fetchUpdateAsync();
        return {
          hasUpdate: true,
          type: "ota",
          notes: "A new in-app update is downloaded and ready to apply.",
        };
      }
    } catch (e) {
      console.log("[Updates] OTA check error:", e?.message);
    }
  }

  try {
    const baseUrl = getApiBaseUrl();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(`${baseUrl}/app-version`, {
      signal: controller.signal,
    }).catch(() => null);
    clearTimeout(timeoutId);

    if (res && res.ok) {
      const data = await res.json();
      if (data && data.latestVersion) {
        const isNewer = compareVersions(data.latestVersion, CURRENT_APP_VERSION) > 0;
        if (isNewer) {
          if (!manual && !data.forceUpdate) {
            try {
              const seen = await AsyncStorage.getItem("seen_update_version");
              if (seen === data.latestVersion) {
                return { hasUpdate: false, type: null };
              }
            } catch { }
          }

          return {
            hasUpdate: true,
            type: "apk",
            version: data.latestVersion,
            apkUrl: data.apkUrl || GITHUB_RELEASES_URL,
            notes: data.releaseNotes || "Bug fixes, performance boosts, and latest features.",
            forceUpdate: !!data.forceUpdate,
          };
        }
      }
    }
  } catch (err) {
    console.log("[Updates] Version check error:", err?.message);
  }

  return { hasUpdate: false, type: null };
}

export async function applyOtaUpdate() {
  try {
    await Updates.reloadAsync();
  } catch (e) {
    Alert.alert("Notice", "Please close and reopen the app to apply changes.");
  }
}

export async function openApkDownload(url) {
  const targetUrl = url || GITHUB_RELEASES_URL;
  try {
    const supported = await Linking.canOpenURL(targetUrl);
    if (supported) {
      await Linking.openURL(targetUrl);
    } else {
      Alert.alert("Download Error", "Cannot open download link: " + targetUrl);
    }
  } catch (e) {
    Alert.alert("Download Error", e?.message || "Failed to open link");
  }
}
