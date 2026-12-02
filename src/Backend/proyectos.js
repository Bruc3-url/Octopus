import AsyncStorage from "@react-native-async-storage/async-storage";
import { agregarAlimentoPorProyecto } from "./mascota";
import { obtenerUsuarioIdActual } from "./registrar";

const PROJECTS_STORAGE_KEY = "@octopus/projects_v2";

async function getProjectsStorageKey() {
  const userId = await obtenerUsuarioIdActual();
  return `${PROJECTS_STORAGE_KEY}:${userId}`;
}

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
    const key = await getProjectsStorageKey();
    const json = await AsyncStorage.getItem(key);
    if (!json) {
      await AsyncStorage.setItem(key, JSON.stringify(DEFAULT_PROJECTS));
      return DEFAULT_PROJECTS;
    }
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter((p) => p.id !== "proj-1");
      if (filtered.length !== parsed.length) {
        await AsyncStorage.setItem(key, JSON.stringify(filtered));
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
    const key = await getProjectsStorageKey();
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
    await AsyncStorage.setItem(key, JSON.stringify(listaActualizada));
    notifyListeners(listaActualizada);
    return nuevo;
  } catch (_e) {
    return null;
  }
}

export async function toggleProyectoCompletado(projectId) {
  try {
    const key = await getProjectsStorageKey();
    const actual = await obtenerProyectos();
    const target = actual.find((p) => p.id === projectId);
    const wasCompleted = Boolean(target?.completed);

    const listaActualizada = actual.map((p) =>
      p.id === projectId ? { ...p, completed: !p.completed } : p,
    );
    await AsyncStorage.setItem(key, JSON.stringify(listaActualizada));
    if (target && !wasCompleted) {
      await agregarAlimentoPorProyecto(1);
    }
    notifyListeners(listaActualizada);
    return listaActualizada;
  } catch (_e) {
    return null;
  }
}

export async function toggleSubtareaProyecto(projectId, subtaskId) {
  const actual = await obtenerProyectos();
  const proyecto = actual.find((item) => item.id === projectId);

  if (!proyecto) {
    throw new Error("No se encontró el proyecto seleccionado.");
  }

  if (!Array.isArray(proyecto.subtasks)) {
    throw new Error("El proyecto no tiene una checklist válida.");
  }

  if (!proyecto.subtasks.some((subtask) => subtask.id === subtaskId)) {
    throw new Error("No se encontró la subtarea seleccionada.");
  }

  const listaActualizada = actual.map((item) =>
    item.id === projectId
      ? {
          ...item,
          subtasks: item.subtasks.map((subtask) =>
            subtask.id === subtaskId
              ? { ...subtask, completed: !subtask.completed }
              : subtask,
          ),
        }
      : item,
  );
  const key = await getProjectsStorageKey();
  await AsyncStorage.setItem(key, JSON.stringify(listaActualizada));
  notifyListeners(listaActualizada);
  return listaActualizada;
}

