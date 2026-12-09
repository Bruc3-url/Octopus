import { useEffect, useRef } from "react";
import { Alert, AppState } from "react-native";
import { router, usePathname } from "expo-router";
import {
  actualizarEstadoTemporizador,
  escucharCambiosDeSesion,
  obtenerTareas,
  subscribeTasks,
} from "../Backend";

const TIMER_ROUTE = "/task-timer";

function isTaskCompleted(task) {
  return task.completed === true || task.completed === "true";
}

function getTaskStartTime(task) {
  if (
    task.validationMethod !== "timer" ||
    isTaskCompleted(task) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(task.date || "") ||
    !/^\d{2}:\d{2}$/.test(task.time || "")
  ) {
    return null;
  }

  const [year, month, day] = task.date.split("-").map(Number);
  const [hours, minutes] = task.time.split(":").map(Number);
  const startTime = new Date(year, month - 1, day, hours, minutes).getTime();
  return Number.isNaN(startTime) ? null : startTime;
}

export default function TaskTimerScheduler() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const scheduleRef = useRef(null);

  useEffect(() => {
    let tasks = [];
    let timeout;
    let isInitialized = false;
    let isAppActive = AppState.currentState === "active";
    let backgroundedAt = null;
    const knownTaskIds = new Set();
    const ignoredTaskIds = new Set();
    const launchedTaskIds = new Set();

    const startTimer = async (task) => {
      if (
        !isAppActive ||
        pathnameRef.current === TIMER_ROUTE ||
        launchedTaskIds.has(task.id)
      ) {
        return;
      }

      launchedTaskIds.add(task.id);
      let startedAt = Number(task.timerStartedAt);
      if (!Number.isFinite(startedAt) || startedAt <= 0) {
        startedAt = Date.now();
        const updatedTask = await actualizarEstadoTemporizador(task.id, {
          timerStartedAt: startedAt,
          timerPausedRemainingMs: null,
          timerPausedByNavigation: false,
        });
        if (!updatedTask) {
          launchedTaskIds.delete(task.id);
          Alert.alert(
            "No se pudo iniciar el cronómetro",
            "Intenta abrir la tarea de nuevo desde Octopus.",
          );
          return;
        }
      }

      router.push(
        `${TIMER_ROUTE}?taskId=${encodeURIComponent(task.id)}&startedAt=${startedAt}`,
      );
    };

    const scheduleNextTask = () => {
      if (timeout) clearTimeout(timeout);
      if (
        !isInitialized ||
        !isAppActive ||
        pathnameRef.current === TIMER_ROUTE
      ) {
        return;
      }

      const activeTask = tasks.find(
        (task) =>
          Number(task.timerStartedAt) > 0 &&
          task.timerPausedByNavigation !== true &&
          !isTaskCompleted(task) &&
          !launchedTaskIds.has(task.id),
      );
      if (activeTask) {
        startTimer(activeTask);
        return;
      }

      const now = Date.now();
      const nextTask = tasks
        .filter(
          (task) =>
            !ignoredTaskIds.has(task.id) &&
            !launchedTaskIds.has(task.id) &&
            getTaskStartTime(task) > now,
        )
        .sort(
          (first, second) =>
            getTaskStartTime(first) - getTaskStartTime(second),
        )[0];

      if (!nextTask) return;

      timeout = setTimeout(() => {
        startTimer(nextTask);
      }, Math.max(0, getTaskStartTime(nextTask) - Date.now()));
    };

    scheduleRef.current = scheduleNextTask;

    const updateTasks = (nextTasks, initialLoad = false) => {
      const now = Date.now();
      nextTasks.forEach((task) => {
        if (knownTaskIds.has(task.id)) return;
        knownTaskIds.add(task.id);

        const startTime = getTaskStartTime(task);
        if (Number(task.timerStartedAt) > 0) {
          if (isAppActive && task.timerPausedByNavigation !== true) {
            startTimer(task);
          }
        } else if (startTime !== null && startTime <= now) {
          if (initialLoad || !isAppActive) {
            ignoredTaskIds.add(task.id);
          } else {
            startTimer(task);
          }
        }
      });

      tasks = nextTasks;
      isInitialized = true;
      scheduleNextTask();
    };

    const loadTasks = async (initialLoad = false) => {
      try {
        updateTasks(await obtenerTareas(), initialLoad);
      } catch (_error) {
        isInitialized = false;
      }
    };

    const unsubscribeTasks = subscribeTasks((nextTasks) => {
      updateTasks(nextTasks);
    });
    const authSubscription = escucharCambiosDeSesion(() => {
      knownTaskIds.clear();
      ignoredTaskIds.clear();
      launchedTaskIds.clear();
      loadTasks(true);
    });
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextState) => {
        if (nextState !== "active") {
          if (isAppActive) backgroundedAt = Date.now();
          isAppActive = false;
          if (timeout) clearTimeout(timeout);
          return;
        }

        if (!isAppActive && backgroundedAt !== null) {
          const resumedAt = Date.now();
          tasks.forEach((task) => {
            const startTime = getTaskStartTime(task);
            if (startTime > backgroundedAt && startTime <= resumedAt) {
              ignoredTaskIds.add(task.id);
            }
          });
        }

        isAppActive = true;
        backgroundedAt = null;
        scheduleNextTask();
      },
    );

    loadTasks(true);

    return () => {
      if (timeout) clearTimeout(timeout);
      scheduleRef.current = null;
      unsubscribeTasks();
      authSubscription?.unsubscribe?.();
      appStateSubscription.remove();
    };
  }, []);

  useEffect(() => {
    pathnameRef.current = pathname;
    scheduleRef.current?.();
  }, [pathname]);

  return null;
}
