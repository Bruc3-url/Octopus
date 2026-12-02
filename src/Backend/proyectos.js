import AsyncStorage from "@react-native-async-storage/async-storage";
import { agregarAlimentoPorProyecto } from "./mascota";

const PROJECTS_STORAGE_KEY = "@octopus/projects_v2";
const LEGACY_PROJECTS_STORAGE_KEY = "@octopus/projects_v1";

const DEFAULT_PROJECTS = [];

let listeners = [];

export function subscribeProyectos(listener) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function notifyListeners(proyectos) {
  listeners.forEach((listener) => {
    try {
      listener(proyectos);
    } catch (_err) {
      // Ignorar errores en callback
    }
  });
}

export async function obtenerProyectos() {
  try {
    const json = await AsyncStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!json) {
      const legacyJson = await AsyncStorage.getItem(LEGACY_PROJECTS_STORAGE_KEY);
      if (legacyJson) {
        const legacyParsed = JSON.parse(legacyJson);
        if (Array.isArray(legacyParsed)) {
          const filtered = legacyParsed.filter((p) => p.id !== "proj-1");
          await AsyncStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(filtered));
          return filtered;
        }
      }
      await AsyncStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(DEFAULT_PROJECTS));
      return DEFAULT_PROJECTS;
    }
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter((p) => p.id !== "proj-1");
      if (filtered.length !== parsed.length) {
        await AsyncStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(filtered));
      }
      return filtered;
    }
    return DEFAULT_PROJECTS;
  } catch (_e) {
    return DEFAULT_PROJECTS;
  }
}

export async function guardarNuevoProyecto(proyecto) {
  try {
    const actual = await obtenerProyectos();
    const nuevo = {
      id: "proj-" + Date.now(),
      name: proyecto.name.trim(),
      vision: proyecto.vision?.trim() || "",
      icon: proyecto.icon || "🚀",
      color: proyecto.color || "#0ea5e9",
      colorName: proyecto.colorName || "Turquesa Octy",
      type: proyecto.type || "continuous",
      startDate: proyecto.startDate || "Hoy, 24 Oct",
      targetDate: proyecto.targetDate || "Flexible",
      cadence: proyecto.cadence || "Semanal",
      subtasks: Array.isArray(proyecto.subtasks) ? proyecto.subtasks : [],
      createdAt: Date.now(),
    };
    const listaActualizada = [nuevo, ...actual];
    await AsyncStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(listaActualizada));
    notifyListeners(listaActualizada);
    return nuevo;
  } catch (_e) {
    return null;
  }
}

export async function toggleProyectoCompletado(projectId) {
  try {
    const actual = await obtenerProyectos();
    const target = actual.find((p) => p.id === projectId);
    const wasCompleted = Boolean(target?.completed);

    const listaActualizada = actual.map((p) =>
      p.id === projectId ? { ...p, completed: !p.completed } : p,
    );
    await AsyncStorage.setItem(
      PROJECTS_STORAGE_KEY,
      JSON.stringify(listaActualizada),
    );
    if (target && !wasCompleted) {
      await agregarAlimentoPorProyecto(1);
    }
    notifyListeners(listaActualizada);
    return listaActualizada;
  } catch (_e) {
    return null;
  }
}

