import AsyncStorage from "@react-native-async-storage/async-storage";

const MASCOTA_STORAGE_KEY = "@octopus/mascota_v1";

const DEFAULT_STATE = {
  level: 1,
  feedingsInLevel: 0,
  fish1: 0,
  fish3: 0,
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

  return {
    level,
    feedingsInLevel,
    requiredFeedings: getRequiredFeedingsForLevel(level),
    fish1,
    fish3,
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
    const json = await AsyncStorage.getItem(MASCOTA_STORAGE_KEY);
    if (!json) {
      const formatted = formatMascotaState(DEFAULT_STATE);
      await AsyncStorage.setItem(
        MASCOTA_STORAGE_KEY,
        JSON.stringify(DEFAULT_STATE),
      );
      return formatted;
    }
    return formatMascotaState(JSON.parse(json));
  } catch (_e) {
    return formatMascotaState(DEFAULT_STATE);
  }
}

async function saveMascotaState(nextRaw) {
  await AsyncStorage.setItem(MASCOTA_STORAGE_KEY, JSON.stringify(nextRaw));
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

    const updated = await saveMascotaState({
      level: nextLevel,
      feedingsInLevel: nextFeedings,
      fish1: isBigFish ? current.fish1 : current.fish1 - 1,
      fish3: isBigFish ? current.fish3 - 1 : current.fish3,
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
