import AsyncStorage from "@react-native-async-storage/async-storage";
import { obtenerUsuarioIdActual } from "./registrar";

const STREAK_STORAGE_KEY = "@octopus/streak_v2";

async function getStreakStorageKey() {
  const userId = await obtenerUsuarioIdActual();
  return `${STREAK_STORAGE_KEY}:${userId}`;
}

let listeners = [];

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getYesterdayDateKey() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getLocalDateKey(yesterday);
}

function formatStreakResult(data) {
  const today = getLocalDateKey();
  return {
    count: data.count || 0,
    lastCompletedDate: data.lastCompletedDate || null,
    completedToday: data.lastCompletedDate === today,
  };
}

export function subscribeRacha(listener) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function notifyListeners(streak) {
  listeners.forEach((listener) => {
    try {
      listener(streak);
    } catch (_err) {
      // Ignorar errores en callback
    }
  });
}

export async function obtenerRacha() {
  try {
    const key = await getStreakStorageKey();
    const json = await AsyncStorage.getItem(key);
    if (!json) {
      return formatStreakResult({ count: 0, lastCompletedDate: null });
    }

    const parsed = JSON.parse(json);
    const today = getLocalDateKey();
    const yesterday = getYesterdayDateKey();
    const last = parsed?.lastCompletedDate || null;

    if (last && last !== today && last !== yesterday && parsed.count > 0) {
      const reset = { count: 0, lastCompletedDate: null };
      await AsyncStorage.setItem(key, JSON.stringify(reset));
      return formatStreakResult(reset);
    }

    return formatStreakResult({
      count: typeof parsed?.count === "number" ? parsed.count : 0,
      lastCompletedDate: last,
    });
  } catch (_e) {
    return formatStreakResult({ count: 0, lastCompletedDate: null });
  }
}

export async function registrarTareaCompletadaEnRacha() {
  try {
    const key = await getStreakStorageKey();
    const current = await obtenerRacha();
    const today = getLocalDateKey();

    if (current.lastCompletedDate === today) {
      return current;
    }

    const yesterday = getYesterdayDateKey();
    const nextCount =
      current.lastCompletedDate === yesterday ? current.count + 1 : 1;

    const updatedRaw = {
      count: nextCount,
      lastCompletedDate: today,
    };

    await AsyncStorage.setItem(key, JSON.stringify(updatedRaw));
    const formatted = formatStreakResult(updatedRaw);
    notifyListeners(formatted);
    return formatted;
  } catch (_e) {
    return formatStreakResult({ count: 0, lastCompletedDate: null });
  }
}
