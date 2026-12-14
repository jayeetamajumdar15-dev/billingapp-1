import AsyncStorage from "@react-native-async-storage/async-storage";

const memoryCache = new Map();

export function getMemoryCachedData(key) {
  return memoryCache.has(key) ? memoryCache.get(key) : null;
}

export async function getCachedData(key) {
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  try {
    const raw = await AsyncStorage.getItem(`cache_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {}
  return null;
}

export async function setCachedData(key, data) {
  memoryCache.set(key, data);
  try {
    await AsyncStorage.setItem(`cache_${key}`, JSON.stringify(data));
  } catch {}
}

export async function removeCachedData(key) {
  memoryCache.delete(key);
  try {
    await AsyncStorage.removeItem(`cache_${key}`);
  } catch {}
}

export async function clearAllLocalCache() {
  memoryCache.clear();
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith("cache_"));
    if (cacheKeys.length > 0) {
      await AsyncStorage.multiRemove(cacheKeys);
    }
  } catch {}
}
