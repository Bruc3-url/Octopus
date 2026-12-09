import AsyncStorage from "@react-native-async-storage/async-storage";
import { obtenerUsuarioIdActual } from "./registrar";

const MASCOTA_STORAGE_KEY = "@octopus/mascota_v1";

async function getMascotaStorageKey() {
  const userId = await obtenerUsuarioIdActual();
  return `${MASCOTA_STORAGE_KEY}:${userId}`;
}
const VITALITY_INTERVAL_MS = 15 * 60 * 1000;
const VITALITY_DECAY_STEP = 5;
const TASK_COMPLETION_VITALITY_BOOST = 5;

const DEFAULT_STATE = {
  level: 1,
  feedingsInLevel: 0,
  fish1: 0,
  fish3: 0,
  vitality: 100,
  vitalityUpdatedAt: null,
};

let listeners = [];

export function getRequiredFeedingsForLevel(level) {
  return level * 2 + 1;
}

function formatMascotaState(raw) {
  const level = typeof raw?.level === "number" && raw.level >= 1 ? raw.level : 1;
  const feedingsInLevel =
    typeof raw?.feedingsInLevel === "number" && raw.feedingsInLevel >= 0
      ? raw.feedingsInLevel
      : 0;
  const fish1 =
    typeof raw?.fish1 === "number" && raw.fish1 >= 0 ? raw.fish1 : 0;
  const fish3 =
    typeof raw?.fish3 === "number" && raw.fish3 >= 0 ? raw.fish3 : 0;
  const vitality =
    typeof raw?.vitality === "number"
      ? Math.max(0, Math.min(100, raw.vitality))
      : 100;
  const vitalityUpdatedAt =
    typeof raw?.vitalityUpdatedAt === "number"
      ? raw.vitalityUpdatedAt
      : Date.now();

  return {
    level,
    feedingsInLevel,
    requiredFeedings: getRequiredFeedingsForLevel(level),
    fish1,
    fish3,
    vitality,
    vitalityUpdatedAt,
  };
}

export function subscribeMascota(listener) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function notifyListeners(state) {
  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch (_err) {
      // Ignorar errores en callback
    }
  });
}

export async function obtenerEstadoMascota() {
  try {
    const key = await getMascotaStorageKey();
    const now = Date.now();
    const json = await AsyncStorage.getItem(key);
    if (!json) {
      const initialRaw = { ...DEFAULT_STATE, vitalityUpdatedAt: now };
      const formatted = formatMascotaState(initialRaw);
      await AsyncStorage.setItem(key, JSON.stringify(initialRaw));
      return formatted;
    }

    const parsed = JSON.parse(json);
    const base = formatMascotaState(parsed);
    const hasSavedTimestamp = typeof parsed?.vitalityUpdatedAt === "number";
    const elapsedMs = Math.max(0, now - base.vitalityUpdatedAt);
    const steps = Math.floor(elapsedMs / VITALITY_INTERVAL_MS);

    if (!hasSavedTimestamp || steps > 0) {
      const nextVitality = Math.max(
        0,
        base.vitality - steps * VITALITY_DECAY_STEP,
      );
      const nextUpdatedAt = !hasSavedTimestamp
        ? now
        : nextVitality === 0
          ? now
          : base.vitalityUpdatedAt + steps * VITALITY_INTERVAL_MS;

      const updatedRaw = {
        level: base.level,
        feedingsInLevel: base.feedingsInLevel,
        fish1: base.fish1,
        fish3: base.fish3,
        vitality: nextVitality,
        vitalityUpdatedAt: nextUpdatedAt,
      };
      await AsyncStorage.setItem(key, JSON.stringify(updatedRaw));
      const formatted = formatMascotaState(updatedRaw);
      if (steps > 0) {
        notifyListeners(formatted);
      }
      return formatted;
    }

    return base;
  } catch (_e) {
    return formatMascotaState({ ...DEFAULT_STATE, vitalityUpdatedAt: Date.now() });
  }
}

async function saveMascotaState(nextRaw) {
  const key = await getMascotaStorageKey();
  await AsyncStorage.setItem(key, JSON.stringify(nextRaw));
  const formatted = formatMascotaState(nextRaw);
  notifyListeners(formatted);
  return formatted;
}

export async function agregarAlimentoPorTarea(cantidad = 1) {
  try {
    const current = await obtenerEstadoMascota();
    return await saveMascotaState({
      level: current.level,
      feedingsInLevel: current.feedingsInLevel,
      fish1: current.fish1 + cantidad,
      fish3: current.fish3,
      vitality: Math.min(
        100,
        current.vitality + TASK_COMPLETION_VITALITY_BOOST * cantidad,
      ),
      vitalityUpdatedAt: Date.now(),
    });
  } catch (_e) {
    return null;
  }
}

export async function agregarAlimentoPorProyecto(cantidad = 1) {
  try {
    const current = await obtenerEstadoMascota();
    return await saveMascotaState({
      level: current.level,
      feedingsInLevel: current.feedingsInLevel,
      fish1: current.fish1,
      fish3: current.fish3 + cantidad,
      vitality: Math.min(100, current.vitality + 20 * cantidad),
      vitalityUpdatedAt: Date.now(),
    });
  } catch (_e) {
    return null;
  }
}

export async function alimentarMascotaConPez(tipo) {
  try {
    const current = await obtenerEstadoMascota();
    const isBigFish = tipo === "fish3";
    const available = isBigFish ? current.fish3 : current.fish1;

    if (available <= 0) {
      return {
        ok: false,
        reason: "no_food",
        state: current,
      };
    }

    const value = isBigFish ? 3 : 1;
    let nextLevel = current.level;
    let nextFeedings = current.feedingsInLevel + value;
    let leveledUp = false;

    while (nextFeedings >= getRequiredFeedingsForLevel(nextLevel)) {
      nextFeedings -= getRequiredFeedingsForLevel(nextLevel);
      nextLevel += 1;
      leveledUp = true;
    }

    const vitalityBoost = isBigFish ? 45 : 15;
    const nextVitality = Math.min(100, current.vitality + vitalityBoost);

    const updated = await saveMascotaState({
      level: nextLevel,
      feedingsInLevel: nextFeedings,
      fish1: isBigFish ? current.fish1 : current.fish1 - 1,
      fish3: isBigFish ? current.fish3 - 1 : current.fish3,
      vitality: nextVitality,
      vitalityUpdatedAt: Date.now(),
    });

    return {
      ok: true,
      leveledUp,
      value,
      state: updated,
    };
  } catch (_e) {
    return {
      ok: false,
      reason: "error",
      state: await obtenerEstadoMascota(),
    };
  }
}
