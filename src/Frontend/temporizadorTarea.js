import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  actualizarEstadoTemporizador,
  marcarTareaCompletada,
  obtenerTareas,
} from "../Backend";

const COLORS = {
  background: "#071b2b",
  panel: "#102b40",
  accent: "#48d8c8",
  text: "#f7fbff",
  muted: "#a7bdcc",
  error: "#ffb4ab",
};
const TIMER_PROGRESS_SEGMENTS = 72;

function isTaskCompleted(task) {
  return task.completed === true || task.completed === "true";
}

function getDurationMs(duration) {
  const durationMinutes = {
    "15m": 15,
    "30m": 30,
    "1h": 60,
    "2h": 120,
  };
  return (durationMinutes[duration] || 30) * 60 * 1000;
}

function formatRemainingTime(milliseconds) {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function TemporizadorTareaScreen() {
  const params = useLocalSearchParams();
  const taskId = Array.isArray(params.taskId) ? params.taskId[0] : params.taskId;
  const startedAtParam = Array.isArray(params.startedAt)
    ? params.startedAt[0]
    : params.startedAt;

  const [task, setTask] = useState(null);
  const [remainingMs, setRemainingMs] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [status, setStatus] = useState("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const remainingMsRef = useRef(0);
  const endTimeRef = useRef(null);
  const completionStartedRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    let isMounted = true;

    obtenerTareas()
      .then((tasks) => {
        const scheduledTask = tasks.find((item) => item.id === taskId);
        if (!scheduledTask || scheduledTask.validationMethod !== "timer") {
          throw new Error("No se encontró una tarea con cronómetro activa.");
        }
        if (isTaskCompleted(scheduledTask)) {
          router.replace("/home");
          return;
        }

        if (!isMounted) return;

        const durationMs = getDurationMs(scheduledTask.duration);
        const startedAt = Number(startedAtParam);
        const validStartTime =
          Number(scheduledTask.timerStartedAt) > 0
            ? Number(scheduledTask.timerStartedAt)
            : Number.isFinite(startedAt) && startedAt > 0
              ? startedAt
              : Date.now();
        const savedRemaining = scheduledTask.timerPausedRemainingMs;
        const hasSavedRemaining =
          typeof savedRemaining === "number" && savedRemaining >= 0;
        const remaining =
          hasSavedRemaining
            ? savedRemaining
            : Math.max(
                0,
                durationMs - Math.max(0, Date.now() - validStartTime),
              );

        remainingMsRef.current = remaining;
        endTimeRef.current = Date.now() + remaining;
        setTask(scheduledTask);
        setRemainingMs(remaining);
        setStatus("running");
        if (hasSavedRemaining) {
          actualizarEstadoTemporizador(scheduledTask.id, {
            timerStartedAt: Date.now() - (durationMs - remaining),
            timerPausedRemainingMs: null,
            timerPausedByNavigation: false,
          });
        }
      })
      .catch((error) => {
        if (!isMounted) return;
        setErrorMessage(error.message || "No se pudo cargar la tarea.");
        setStatus("error");
      });

    return () => {
      isMounted = false;
    };
  }, [startedAtParam, taskId]);

  const completeTask = useCallback(async () => {
    if (!task || completionStartedRef.current) return;
    completionStartedRef.current = true;
    setStatus("completing");

    const result = await marcarTareaCompletada(task.id);
    if (
      result.blocked ||
      !result.tasks ||
      !result.tasks.some((item) => item.id === task.id)
    ) {
      completionStartedRef.current = false;
      setErrorMessage(
        result.message || "No se pudo guardar la tarea como completada.",
      );
      setStatus("error");
      return;
    }

    setStatus("completed");
  }, [task]);

  const handleGoHome = useCallback(async () => {
    if (!task || status === "completed" || status === "completing") {
      router.replace("/home");
      return;
    }

    const remaining =
      endTimeRef.current === null
        ? remainingMsRef.current
        : Math.max(0, endTimeRef.current - Date.now());
    if (remaining === 0) {
      await completeTask();
      return;
    }

    endTimeRef.current = null;
    remainingMsRef.current = remaining;
    setRemainingMs(remaining);
    setIsPaused(true);
    const updatedTask = await actualizarEstadoTemporizador(task.id, {
      timerPausedRemainingMs: remaining,
      timerPausedByNavigation: true,
    });

    if (!updatedTask) {
      endTimeRef.current = Date.now() + remaining;
      setIsPaused(false);
      Alert.alert(
        "No se pudo pausar el cronómetro",
        "Intenta volver al Home de nuevo.",
      );
      return;
    }

    router.replace("/home");
  }, [completeTask, status, task]);

  useEffect(() => {
    if (!task || status !== "running" || isPaused) return undefined;

    const updateCountdown = () => {
      if (endTimeRef.current === null) return;

      const nextRemaining = Math.max(0, endTimeRef.current - Date.now());
      remainingMsRef.current = nextRemaining;
      setRemainingMs(nextRemaining);
      if (nextRemaining === 0) {
        completeTask();
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [completeTask, isPaused, status, task]);

  useEffect(() => {
    if (!task) return undefined;

    const subscription = AppState.addEventListener("change", (nextState) => {
      const wasActive = appStateRef.current === "active";
      const shouldPause = task.strictMode !== false;

      if (
        shouldPause &&
        wasActive &&
        nextState !== "active" &&
        endTimeRef.current !== null
      ) {
        const pausedRemaining = Math.max(
          0,
          endTimeRef.current - Date.now(),
        );
        remainingMsRef.current = pausedRemaining;
        endTimeRef.current = null;
        setRemainingMs(pausedRemaining);
        setIsPaused(true);
        actualizarEstadoTemporizador(task.id, {
          timerPausedRemainingMs: pausedRemaining,
          timerPausedByNavigation: false,
        });
      } else if (
        shouldPause &&
        !wasActive &&
        nextState === "active" &&
        isPaused
      ) {
        const resumedAt = Date.now();
        endTimeRef.current = resumedAt + remainingMsRef.current;
        setIsPaused(false);
        actualizarEstadoTemporizador(task.id, {
          timerStartedAt:
            resumedAt -
            (getDurationMs(task.duration) - remainingMsRef.current),
          timerPausedRemainingMs: null,
          timerPausedByNavigation: false,
        });
      }

      appStateRef.current = nextState;
    });

    return () => subscription.remove();
  }, [isPaused, task]);

  useEffect(() => {
    if (status !== "completed") return undefined;
    const timeout = setTimeout(() => router.replace("/home"), 1800);
    return () => clearTimeout(timeout);
  }, [status]);

  useEffect(() => {
    if (status === "completed") return undefined;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );
    return () => subscription.remove();
  }, [status]);

  const handleRetry = () => {
    completionStartedRef.current = false;
    setErrorMessage("");
    setStatus("running");
    endTimeRef.current = Date.now();
    remainingMsRef.current = 0;
    setRemainingMs(0);
    completeTask();
  };

  const formattedRemaining =
    remainingMs === null ? "--:--" : formatRemainingTime(remainingMs);
  const durationMs = task ? getDurationMs(task.duration) : 0;
  const progressFraction =
    durationMs > 0 && remainingMs !== null
      ? Math.min(1, Math.max(0, remainingMs / durationMs))
      : 0;
  const activeProgressSegments = Math.ceil(
    progressFraction * TIMER_PROGRESS_SEGMENTS,
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver al Home y pausar el cronómetro"
            onPress={handleGoHome}
            style={styles.backButton}
          >
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>
          <Text style={styles.brand}>OCTOPUS · MODO ENFOQUE</Text>
          <View style={styles.backButtonSpacer} />
        </View>

        <View style={styles.focusContent}>
          {task ? (
            <>
              <View style={styles.taskCard}>
                <Text style={styles.taskEyebrow}>TAREA EN CURSO</Text>
                <Text style={styles.taskTitle}>{task.title}</Text>
                {task.desc ? (
                  <Text style={styles.taskDescription}>{task.desc}</Text>
                ) : null}

                <View style={styles.timerFace}>
                  <View
                    pointerEvents="none"
                    style={styles.progressRing}
                  >
                    {Array.from({ length: TIMER_PROGRESS_SEGMENTS }, (_, index) => (
                      <View
                        key={index}
                        pointerEvents="none"
                        style={[
                          styles.progressTickRotation,
                          {
                            transform: [
                              {
                                rotate: `${(index * 360) / TIMER_PROGRESS_SEGMENTS}deg`,
                              },
                            ],
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.progressTick,
                            index < activeProgressSegments
                              ? styles.progressTickActive
                              : styles.progressTickInactive,
                          ]}
                        />
                      </View>
                    ))}
                  </View>
                  <View style={styles.timerCenter}>
                    <Text style={styles.timerLabel}>
                      {status === "completed"
                        ? "TIEMPO COMPLETADO"
                        : "TIEMPO RESTANTE"}
                    </Text>
                    <Text style={styles.timerText}>{formattedRemaining}</Text>
                    {isPaused && status === "running" ? (
                      <Text style={styles.pausedLabel}>
                        PAUSADO · vuelve a Octopus para continuar
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>

              {status === "running" ? (
                <Text style={styles.helperText}>
                  {task.strictMode !== false
                    ? "Modo estricto: se pausa si sales de Octopus. La flecha guarda el tiempo y vuelve al Home."
                    : "Sigue corriendo en segundo plano; la flecha lo pausa y vuelve al Home."}
                </Text>
              ) : null}

              {status === "completing" ? (
                <Text style={styles.resultText}>
                  Guardando la tarea como completada…
                </Text>
              ) : null}
              {status === "completed" ? (
                <Text style={styles.resultText}>
                  ¡Tiempo cumplido! La tarea quedó marcada como hecha.
                </Text>
              ) : null}
            </>
          ) : null}

          {status === "error" ? (
            <View style={styles.errorPanel}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              {task && remainingMs === 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleRetry}
                  style={styles.retryButton}
                >
                  <Text style={styles.retryButtonText}>Reintentar</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.replace("/home")}
                  style={styles.retryButton}
                >
                  <Text style={styles.retryButtonText}>Volver al inicio</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: 620,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  topBar: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: COLORS.panel,
  },
  backArrow: {
    color: COLORS.text,
    fontSize: 34,
    lineHeight: 38,
    marginTop: -4,
  },
  backButtonSpacer: {
    width: 40,
  },
  brand: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.5,
    textAlign: "center",
  },
  focusContent: {
    flex: 1,
    justifyContent: "center",
    gap: 16,
    paddingVertical: 16,
  },
  taskCard: {
    alignItems: "center",
    padding: 20,
    borderRadius: 24,
    backgroundColor: COLORS.panel,
  },
  taskEyebrow: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.3,
    marginBottom: 8,
  },
  taskTitle: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: "800",
    textAlign: "center",
  },
  taskDescription: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
    textAlign: "center",
  },
  timerFace: {
    width: 250,
    height: 250,
    maxWidth: "100%",
    maxHeight: "100%",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  progressRing: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  progressTickRotation: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
  },
  progressTick: {
    width: 4,
    height: 10,
    marginTop: 5,
    borderRadius: 2,
  },
  progressTickActive: {
    backgroundColor: COLORS.accent,
  },
  progressTickInactive: {
    backgroundColor: "#28465d",
  },
  timerCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  timerLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  timerText: {
    color: COLORS.text,
    fontSize: 52,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
    marginTop: 8,
  },
  pausedLabel: {
    color: COLORS.accent,
    fontSize: 11,
    fontWeight: "700",
    marginHorizontal: 14,
    marginTop: 8,
    textAlign: "center",
  },
  helperText: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  resultText: {
    color: COLORS.accent,
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 24,
    textAlign: "center",
  },
  errorPanel: {
    alignItems: "center",
    gap: 16,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  retryButton: {
    alignItems: "center",
    borderRadius: 16,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  retryButtonText: {
    color: COLORS.background,
    fontSize: 15,
    fontWeight: "800",
  },
});
