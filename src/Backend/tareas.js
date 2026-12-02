import AsyncStorage from "@react-native-async-storage/async-storage";
import { agregarAlimentoPorTarea } from "./mascota";
import { obtenerProyectos } from "./proyectos";
import { registrarTareaCompletadaEnRacha } from "./racha";
import { obtenerUsuarioIdActual } from "./registrar";

const TASKS_STORAGE_KEY = "@octopus/tasks_v2";

async function getTasksStorageKey() {
  const userId = await obtenerUsuarioIdActual();
  return `${TASKS_STORAGE_KEY}:${userId}`;
}

const DEFAULT_TASKS = [
  {
    id: "1",
    title: "Agendar una tarea",
    desc: "",
    time: "09:00 AM",
    category: "Personal",
    priority: "Alta",
    completed: false,
    createdAt: Date.now(),
  },
  {
    id: "2",
    title: "Agendar un proyecto",
    desc: "",
    time: "11:30 AM",
    category: "Profesional",
    priority: "Media",
    completed: false,
    createdAt: Date.now() + 1,
  },
];

let listeners = [];

export function subscribeTasks(listener) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

function notifyListeners(tasks) {
  listeners.forEach((listener) => {
    try {
      listener(tasks);
    } catch (_err) {
      // Ignorar errores de callback
    }
  });
}

export async function obtenerTareas() {
  try {
    const key = await getTasksStorageKey();
    const json = await AsyncStorage.getItem(key);
    if (!json) {
      await AsyncStorage.setItem(key, JSON.stringify(DEFAULT_TASKS));
      return DEFAULT_TASKS;
    }
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : DEFAULT_TASKS;
  } catch (_e) {
    return DEFAULT_TASKS;
  }
}

export async function guardarNuevaTarea(tarea) {
  try {
    const key = await getTasksStorageKey();
    const actual = await obtenerTareas();
    const nueva = {
      id: "task-" + Date.now(),
      title: tarea.title.trim(),
      desc: tarea.desc?.trim() || "",
      time: tarea.time || "15:00",
      category: tarea.category || "Personal",
      priority: tarea.priority || "Media",
      duration: tarea.duration || "30m",
      date: tarea.date || "Hoy",
      validationMethod: tarea.validationMethod || "timer",
      completed: false,
      createdAt: Date.now(),
    };
    const listaActualizada = [...actual, nueva];
    await AsyncStorage.setItem(key, JSON.stringify(listaActualizada));
    notifyListeners(listaActualizada);
    return nueva;
  } catch (_e) {
    return null;
  }
}

export async function verificarTareaCompletable(taskId, existingTasks) {
  try {
    const actual = existingTasks ?? (await obtenerTareas());
    const target = actual.find((t) => t.id === taskId);
    if (!target || target.completed) {
      return { blocked: false };
    }

    if (taskId === "1") {
      const hasCreatedTask = actual.some((t) => t.id !== "1" && t.id !== "2");
      if (!hasCreatedTask) {
        return {
          blocked: true,
          message: "Aun no has completado esta tarea",
        };
      }
    } else if (taskId === "2") {
      const proyectos = await obtenerProyectos();
      if (!proyectos || proyectos.length === 0) {
        return {
          blocked: true,
          message: "Aun no has completado esta tarea",
        };
      }
    }

    return { blocked: false };
  } catch (_e) {
    return { blocked: false };
  }
}

export async function toggleTareaCompletada(taskId) {
  try {
    const actual = await obtenerTareas();
    const validation = await verificarTareaCompletable(taskId, actual);
    if (validation.blocked) {
      return {
        tasks: null,
        blocked: true,
        message: validation.message,
      };
    }

    const target = actual.find((t) => t.id === taskId);
    const wasCompleted = Boolean(target?.completed);

    const listaActualizada = actual.map((t) =>
      t.id === taskId ? { ...t, completed: !t.completed } : t,
    );
    const key = await getTasksStorageKey();
    await AsyncStorage.setItem(key, JSON.stringify(listaActualizada));
    if (target && !wasCompleted) {
      await registrarTareaCompletadaEnRacha();
      await agregarAlimentoPorTarea(1);
    }
    notifyListeners(listaActualizada);
    return { tasks: listaActualizada, blocked: false };
  } catch (_e) {
    return { tasks: null, blocked: false };
  }
}

