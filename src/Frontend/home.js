import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  escucharCambiosDeSesion,
  obtenerEstadoMascota,
  obtenerNombreUsuario,
  obtenerRacha,
  obtenerTareas,
  subscribeMascota,
  subscribeRacha,
  subscribeTasks,
  toggleTareaCompletada,
  verificarTareaCompletable,
} from "../Backend";
import FloatingSpeedDial from "./FloatingSpeedDial";

/* ------------------------------------------------------------------ */
/* Tokens de color extraídos de la configuración de diseño            */
/* ------------------------------------------------------------------ */
const COLORS = {
  primary: "#006591",
  primaryContainer: "#0ea5e9",
  onPrimary: "#ffffff",
  onPrimaryContainer: "#003751",
  secondary: "#9d4300",
  secondaryContainer: "#fd761a",
  tertiary: "#006c49",
  tertiaryContainer: "#00b17b",
  surface: "#faf8ff",
  surfaceContainer: "#eaedff",
  surfaceContainerLow: "#f2f3ff",
  surfaceContainerHigh: "#e2e7ff",
  surfaceContainerLowest: "#ffffff",
  onSurface: "#131b2e",
  onSurfaceVariant: "#3e4850",
  outline: "#6e7881",
  outlineVariant: "#bec8d2",
  error: "#ba1a1a",
};

const WEEKDAY_LABELS = ["L", "M", "M", "J", "V", "S", "D"];
const TUTORIAL_TASK_IDS = new Set(["1", "2"]);
const TUTORIAL_TASK_TITLES = new Set([
  "Agendar una tarea",
  "Agendar un proyecto",
]);

function isTutorialTask(task) {
  return (
    task.tutorial === true ||
    TUTORIAL_TASK_IDS.has(String(task.id)) ||
    TUTORIAL_TASK_TITLES.has(task.title)
  );
}

function isTaskCompleted(task) {
  return task.completed === true || task.completed === "true";
}

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTaskDateKey(task) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(task.date || "")) {
    return task.date;
  }

  const createdAt = new Date(task.createdAt);
  const scheduledDate = Number.isNaN(createdAt.getTime())
    ? new Date()
    : createdAt;

  if (task.date === "Mañana") {
    scheduledDate.setDate(scheduledDate.getDate() + 1);
  }

  return getLocalDateKey(scheduledDate);
}

function isTaskScheduledForDay(task, dayKey) {
  if (!isTutorialTask(task)) {
    return getTaskDateKey(task) === dayKey;
  }

  if (!isTaskCompleted(task)) return true;

  const completedAt = new Date(task.completedAt ?? task.createdAt);
  const completionDate = Number.isNaN(completedAt.getTime())
    ? new Date()
    : completedAt;
  return getLocalDateKey(completionDate) === dayKey;
}

function getWeekDays(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - daysSinceMonday);

  return WEEKDAY_LABELS.map((label, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return { label, date: day, key: getLocalDateKey(day) };
  });
}

const STREAK_TIERS = [
  {
    min: 30,
    border: "#f59e0b",
    bg: "rgba(245, 158, 11, 0.18)",
    text: "#b45309",
    ring: "rgba(245, 158, 11, 0.36)",
    pulseDuration: 750,
    pulseScale: 1.12,
  },
  {
    min: 14,
    border: "#8b5cf6",
    bg: "rgba(139, 92, 246, 0.16)",
    text: "#5b21b6",
    ring: "rgba(139, 92, 246, 0.32)",
    pulseDuration: 900,
    pulseScale: 1.1,
  },
  {
    min: 7,
    border: "#fd761a",
    bg: "rgba(253, 118, 26, 0.16)",
    text: "#9d4300",
    ring: "rgba(253, 118, 26, 0.3)",
    pulseDuration: 1050,
    pulseScale: 1.08,
  },
  {
    min: 3,
    border: "#00b17b",
    bg: "rgba(0, 177, 123, 0.15)",
    text: "#006c49",
    ring: "rgba(0, 177, 123, 0.26)",
    pulseDuration: 1250,
    pulseScale: 1.06,
  },
  {
    min: 1,
    border: "#0ea5e9",
    bg: "rgba(14, 165, 233, 0.12)",
    text: "#006591",
    ring: "rgba(14, 165, 233, 0.22)",
    pulseDuration: 1500,
    pulseScale: 1.04,
  },
  {
    min: 0,
    border: "#bec8d2",
    bg: "rgba(110, 120, 129, 0.08)",
    text: "#6e7881",
    ring: "transparent",
    pulseDuration: 0,
    pulseScale: 1,
  },
];

function getStreakTier(count) {
  return (
    STREAK_TIERS.find((tier) => count >= tier.min) ||
    STREAK_TIERS[STREAK_TIERS.length - 1]
  );
}

function StreakCircle({ count }) {
  const tier = getStreakTier(count);
  const [pulseScale] = useState(() => new Animated.Value(1));
  const [ringScale] = useState(() => new Animated.Value(1));
  const [ringOpacity] = useState(() => new Animated.Value(0));
  const [popScale] = useState(() => new Animated.Value(1));
  const prevCountRef = useRef(count);

  useEffect(() => {
    if (count > prevCountRef.current) {
      Animated.sequence([
        Animated.spring(popScale, {
          toValue: 1.25,
          friction: 4,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.spring(popScale, {
          toValue: 1,
          friction: 5,
          tension: 90,
          useNativeDriver: true,
        }),
      ]).start();
    }
    prevCountRef.current = count;
  }, [count, popScale]);

  useEffect(() => {
    if (count <= 0 || tier.pulseDuration === 0) {
      pulseScale.setValue(1);
      ringScale.setValue(1);
      ringOpacity.setValue(0);
      return;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseScale, {
            toValue: tier.pulseScale,
            duration: tier.pulseDuration,
            useNativeDriver: true,
          }),
          Animated.timing(ringScale, {
            toValue: tier.pulseScale + 0.28,
            duration: tier.pulseDuration,
            useNativeDriver: true,
          }),
          Animated.timing(ringOpacity, {
            toValue: 0,
            duration: tier.pulseDuration,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseScale, {
            toValue: 1,
            duration: tier.pulseDuration,
            useNativeDriver: true,
          }),
          Animated.timing(ringScale, {
            toValue: 1,
            duration: 0,
            useNativeDriver: true,
          }),
          Animated.timing(ringOpacity, {
            toValue: 0.75,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );

    ringOpacity.setValue(0.75);
    pulseLoop.start();

    return () => {
      pulseLoop.stop();
    };
  }, [count, tier.pulseDuration, tier.pulseScale, pulseScale, ringScale, ringOpacity]);

  return (
    <View style={styles.streakCircleWrapper}>
      {count > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.streakPulseRing,
            {
              borderColor: tier.ring,
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />
      ) : null}
      <Animated.View
        style={[
          styles.progressCircle,
          {
            borderColor: tier.border,
            backgroundColor: tier.bg,
            transform: [{ scale: Animated.multiply(pulseScale, popScale) }],
          },
        ]}
      >
        <Text style={[styles.progressCircleText, { color: tier.text }]}>
          {count}
        </Text>
      </Animated.View>
    </View>
  );
}

function TaskCard({ task, isRemoving, onToggle, onResumeTimer }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (isRemoving) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 350,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.94,
          duration: 350,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      opacity.setValue(1);
      scale.setValue(1);
    }
  }, [isRemoving, opacity, scale]);

  const isChecked = isTaskCompleted(task) || isRemoving;
  const showTaskTime = !isTutorialTask(task) && Boolean(task.time);
  const canResumeTimer =
    task.validationMethod === "timer" &&
    task.timerPausedByNavigation === true &&
    typeof task.timerPausedRemainingMs === "number" &&
    !isChecked;

  return (
    <Animated.View
      style={[
        styles.taskCard,
        isChecked && styles.taskCardCompleted,
        { opacity, transform: [{ scale }] },
      ]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isChecked }}
        accessibilityLabel={`Marcar ${task.title}`}
        disabled={isRemoving}
        onPress={() => onToggle(task.id)}
        hitSlop={8}
        style={[styles.checkButton, isChecked && styles.checkButtonActive]}
      >
        {isChecked ? <Text style={styles.checkIcon}>✓</Text> : null}
      </Pressable>

      <View style={styles.taskBody}>
        <View style={styles.taskTitleRow}>
          <Text
            style={[styles.taskTitle, isChecked && styles.taskTitleCompleted]}
            numberOfLines={2}
          >
            {task.title}
          </Text>
          {showTaskTime ? (
            <Text style={styles.taskTime}>{task.time}</Text>
          ) : null}
        </View>

        <View style={styles.taskMetaRow}>
          <View style={styles.taskTags}>
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeText}>{task.category}</Text>
            </View>

            <View
              style={[
                styles.priorityBadge,
                task.priority === "Alta"
                  ? styles.priorityBadgeHigh
                  : styles.priorityBadgeMedium,
              ]}
            >
              <Text
                style={[
                  styles.priorityBadgeText,
                  task.priority === "Alta"
                    ? styles.priorityBadgeTextHigh
                    : styles.priorityBadgeTextMedium,
                ]}
              >
                {task.priority === "Alta" ? "▲ " : ""}
                {task.priority}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Opciones de tarea"
            onPress={() =>
              Alert.alert(
                task.title,
                [
                  `Categoría: ${task.category}`,
                  `Prioridad: ${task.priority}`,
                  showTaskTime ? `Horario: ${task.time}` : null,
                ]
                  .filter(Boolean)
                  .join("\n"),
                [{ text: "Cerrar" }],
              )
            }
            hitSlop={8}
            style={styles.moreOptionsButton}
          >
            <Text style={styles.moreOptionsText}>⋮</Text>
          </Pressable>
        </View>
        {canResumeTimer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reanudar cronómetro de ${task.title}`}
            onPress={() => onResumeTimer(task)}
            style={styles.resumeTimerButton}
          >
            <Text style={styles.resumeTimerText}>Reanudar cronómetro</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

export default function HomeScreen() {
  const { width } = useWindowDimensions();

  const isSmall = width < 360;
  const isTablet = width >= 768;
  const petContainerSize = isSmall ? 74 : 84;
  const petImageSize = isSmall ? 66 : 76;

  const [tasks, setTasks] = useState([
    {
      id: "1",
      title: "Agendar una tarea",
      category: "Personal",
      priority: "Alta",
      completed: false,
      recurrence: "daily",
      tutorial: true,
    },
    {
      id: "2",
      title: "Agendar un proyecto",
      category: "Profesional",
      priority: "Media",
      completed: false,
      recurrence: "daily",
      tutorial: true,
    },
  ]);

  const [filter, setFilter] = useState("pendientes");
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [weekDate, setWeekDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() =>
    getLocalDateKey(currentDate),
  );
  const [userName, setUserName] = useState("Usuario");
  const [streak, setStreak] = useState({ count: 0, completedToday: false });
  const [petState, setPetState] = useState({
    level: 1,
    feedingsInLevel: 0,
    requiredFeedings: 3,
    vitality: 100,
  });
  const [removingIds, setRemovingIds] = useState([]);
  const [hiddenInTodas, setHiddenInTodas] = useState([]);
  const petScale = useState(new Animated.Value(1))[0];
  const weekDays = getWeekDays(weekDate);
  const petLevelProgress =
    petState.requiredFeedings > 0
      ? Math.min(
          100,
          Math.round(
            (petState.feedingsInLevel / petState.requiredFeedings) * 100,
          ),
        )
      : 0;

  useEffect(() => {
    const nextMidnight = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      currentDate.getDate() + 1,
    );
    const timeout = setTimeout(() => {
      const today = new Date();
      setCurrentDate(today);
      setWeekDate(today);
      setSelectedDay(getLocalDateKey(today));
    }, Math.max(0, nextMidnight.getTime() - Date.now()));

    return () => clearTimeout(timeout);
  }, [currentDate]);

  useEffect(() => {
    const syncPetState = () => {
      obtenerEstadoMascota().then((state) => {
        if (state) setPetState(state);
      });
    };

    syncPetState();

    const unsubscribe = subscribeMascota((nextState) => {
      setPetState(nextState);
    });

    const interval = setInterval(syncPetState, 30000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    obtenerNombreUsuario().then((name) => {
      if (name) setUserName(name);
    });

    const authSubscription = escucharCambiosDeSesion(() => {
      obtenerNombreUsuario().then((name) => {
        if (name) setUserName(name);
      });
    });

    obtenerTareas().then((guardadas) => {
      if (guardadas && guardadas.length > 0) {
        setTasks(guardadas);
      }
    });

    const unsubscribe = subscribeTasks((nuevasTareas) => {
      setTasks(nuevasTareas);
    });

    obtenerRacha().then((rachaActual) => {
      if (rachaActual) setStreak(rachaActual);
    });

    const unsubscribeRacha = subscribeRacha((nuevaRacha) => {
      setStreak(nuevaRacha);
    });

    return () => {
      unsubscribe();
      unsubscribeRacha();
      authSubscription?.unsubscribe?.();
    };
  }, []);

  const toggleTask = async (taskId) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target || removingIds.includes(taskId)) return;

    if (!isTaskCompleted(target)) {
      const validation = await verificarTareaCompletable(taskId);
      if (validation.blocked) {
        Alert.alert("Aviso", validation.message);
        return;
      }

      setRemovingIds((prev) =>
        prev.includes(taskId) ? prev : [...prev, taskId],
      );

      setTimeout(async () => {
        const result = await toggleTareaCompletada(taskId);
        setRemovingIds((prev) => prev.filter((id) => id !== taskId));
        setHiddenInTodas((prev) =>
          prev.includes(taskId) ? prev : [...prev, taskId],
        );
        if (result?.tasks) {
          setTasks(result.tasks);
        }
      }, 350);
      return;
    }

    const result = await toggleTareaCompletada(taskId);
    setHiddenInTodas((prev) => prev.filter((id) => id !== taskId));
    if (result?.tasks) {
      setTasks(result.tasks);
    }
  };

  const resumeTimer = (task) => {
    router.push(
      `/task-timer?taskId=${encodeURIComponent(task.id)}&startedAt=${task.timerStartedAt}`,
    );
  };

  const cheerPet = () => {
    Animated.sequence([
      Animated.timing(petScale, {
        toValue: 1.15,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(petScale, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const navigateWeek = (weekOffset) => {
    const nextWeekDate = new Date(weekDate);
    nextWeekDate.setDate(nextWeekDate.getDate() + weekOffset * 7);
    setWeekDate(nextWeekDate);

    const [year, month, day] = selectedDay.split("-").map(Number);
    const nextSelectedDate = new Date(year, month - 1, day + weekOffset * 7);
    setSelectedDay(getLocalDateKey(nextSelectedDate));
  };

  const tasksForSelectedDay = tasks.filter(
    (task) => isTaskScheduledForDay(task, selectedDay),
  );
  const completedCount = tasksForSelectedDay.filter(isTaskCompleted).length;
  const pendingCount = tasksForSelectedDay.length - completedCount;

  const filteredTasks = tasksForSelectedDay.filter((task) => {
    if (removingIds.includes(task.id)) return true;
    if (filter === "pendientes") return !isTaskCompleted(task);
    if (filter === "completadas") return isTaskCompleted(task);
    return !hiddenInTodas.includes(task.id);
  });

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.contentContainer,
          isTablet && styles.tabletContainer,
          {
            paddingHorizontal: isSmall ? 14 : 18,
            paddingBottom: 96,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ----------------- 1. Saludo y Racha ----------------- */}
        <View style={styles.greetingSection}>
          <View style={styles.greetingTitles}>
            <Text
              style={[
                styles.greetingTitle,
                isSmall && styles.greetingTitleSmall,
              ]}
            >
              Hola, {userName}
            </Text>
          </View>

          {/* Banner de progreso de racha */}
          <View style={styles.streakProgressBanner}>
            <View style={styles.streakProgressLeft}>
              <View style={styles.boltIconContainer}>
                <Text style={styles.boltIcon}>⚡</Text>
              </View>
              <View style={styles.streakTextContainer}>
                <Text style={styles.streakBannerTitle} numberOfLines={1}>
                  {streak.count > 0
                    ? "Racha activa en curso"
                    : "Comienza tu racha hoy"}
                </Text>
                <Text style={styles.streakBannerSubtitle} numberOfLines={1}>
                  {streak.completedToday
                    ? `¡Meta diaria cumplida!`
                    : `Completa al menos 1 tarea hoy`}
                </Text>
              </View>
            </View>

            <StreakCircle count={streak.count} />
          </View>
        </View>

        {/* ----------------- 2. Estado de la Mascota Octy ----------------- */}
        <View style={styles.petCard}>
          <View style={styles.petCardGlowPrimary} />
          <View style={styles.petCardGlowTertiary} />

          <View
            style={[
              styles.petCardContent,
              { gap: isSmall ? 10 : 16 },
            ]}
          >
            {/* Imagen del Pulpo_sano con dimensiones responsivas */}
            <Pressable
              onPress={cheerPet}
              accessibilityRole="button"
              accessibilityLabel="Animar a Octy"
              style={[
                styles.petImageContainer,
                {
                  width: petContainerSize,
                  height: petContainerSize,
                  borderRadius: petContainerSize / 2,
                },
              ]}
            >
              <Animated.Image
                source={require("../../assets/images/Pulpo_sano.png")}
                style={[
                  styles.petImage,
                  {
                    width: petImageSize,
                    height: petImageSize,
                    transform: [{ scale: petScale }],
                  },
                ]}
                resizeMode="contain"
              />
            </Pressable>

            {/* Metadatos y vitalidad */}
            <View style={styles.petMeta}>
              <View style={styles.petStatusPill}>
                <Text style={styles.petStatusText}>Octy está Radiante</Text>
              </View>

              <Text
                style={[styles.petSubtitle, isSmall && styles.petSubtitleSmall]}
                numberOfLines={2}
              >
                Mantén el ritmo hoy para que no pierda su brillo acuático.
              </Text>

              <View style={[styles.vitalsRow, { gap: isSmall ? 8 : 12 }]}>
                <View style={styles.vitalColumn}>
                  <View style={styles.vitalHeader}>
                    <Text style={styles.vitalLabel}>
                      Nivel{" "}
                      <Text style={styles.vitalValuePrimary}>
                        {petState.level}
                      </Text>
                    </Text>
                  </View>
                  <View style={styles.vitalTrack}>
                    <View
                      style={[
                        styles.vitalFillPrimary,
                        { width: `${petLevelProgress}%` },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.vitalColumn}>
                  <View style={styles.vitalHeader}>
                    <Text style={styles.vitalLabel}>Ánimo</Text>
                  </View>
                  <View style={styles.vitalTrack}>
                    <View
                      style={[
                        styles.vitalFillTertiary,
                        { width: `${petState.vitality}%` },
                      ]}
                    />
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* ----------------- 3. Tira de Días y Filtros (Responsive) ----------------- */}
        <View style={styles.quickActionBar}>
          <View style={styles.weekNavigation}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Semana anterior"
              onPress={() => navigateWeek(-1)}
              style={styles.weekNavigationButton}
            >
              <Text style={styles.weekNavigationArrow}>‹</Text>
            </Pressable>
            <Text style={styles.weekNavigationLabel}>
              {weekDays[0].date.toLocaleDateString("es", {
                month: "long",
                year: "numeric",
              })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Semana siguiente"
              onPress={() => navigateWeek(1)}
              style={styles.weekNavigationButton}
            >
              <Text style={styles.weekNavigationArrow}>›</Text>
            </Pressable>
          </View>

          <View style={styles.weekStrip}>
            {weekDays.map((item) => {
              const isSelected = selectedDay === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setSelectedDay(item.key)}
                  style={[
                    styles.dayPill,
                    isSelected && styles.dayPillSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayPillLabel,
                      isSelected && styles.dayPillTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                  <Text
                    style={[
                      styles.dayPillNumber,
                      isSelected && styles.dayPillTextSelected,
                    ]}
                  >
                    {item.date.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Chips de filtro en ScrollView horizontal para evitar desbordamiento */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsScroll}
          >
            <Pressable
              onPress={() => setFilter("todas")}
              style={[
                styles.filterChip,
                filter === "todas" && styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filter === "todas" && styles.filterChipTextActive,
                ]}
              >
                Todas ({tasks.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setFilter("pendientes")}
              style={[
                styles.filterChip,
                filter === "pendientes" && styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filter === "pendientes" && styles.filterChipTextActive,
                ]}
              >
                Pendientes ({pendingCount})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setFilter("completadas")}
              style={[
                styles.filterChip,
                filter === "completadas" && styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  filter === "completadas" && styles.filterChipTextActive,
                ]}
              >
                Completadas ({completedCount})
              </Text>
            </Pressable>
          </ScrollView>
        </View>

        {/* ----------------- 4. Agenda Diaria (2 Tareas Iniciales) ----------------- */}
        <View style={styles.agendaSection}>
          <View style={styles.agendaHeader}>
            <Text style={styles.agendaTitle}>Agenda Diaria</Text>
          </View>

          {filteredTasks.length === 0 ? (
            <Text style={styles.emptyAgendaText}>
              No hay tareas programadas para este día.
            </Text>
          ) : null}

          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              isRemoving={removingIds.includes(task.id)}
              onToggle={toggleTask}
              onResumeTimer={resumeTimer}
            />
          ))}
        </View>
      </ScrollView>

      <FloatingSpeedDial />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Estilos adaptados para dispositivos móviles                       */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  header: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(250, 248, 255, 0.98)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.04)",
  },
  brandContainer: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoImage: {
    width: 28,
    height: 28,
  },
  brandText: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.primary,
    letterSpacing: -0.3,
  },
  brandSeparator: {
    fontSize: 15,
    color: COLORS.outlineVariant,
  },
  sectionHeaderTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.onSurface,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  iconButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    backgroundColor: COLORS.surfaceContainerLow,
  },
  notificationIcon: {
    fontSize: 18,
  },
  profileAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  pressed: {
    opacity: 0.7,
  },
  contentContainer: {
    paddingTop: 14,
    gap: 18,
  },
  tabletContainer: {
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },

  /* 1. Saludo y racha */
  greetingSection: {
    gap: 8,
  },
  dateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  dateText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    flexShrink: 1,
  },
  dateTextSmall: {
    fontSize: 11,
  },
  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(253, 118, 26, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
    flexShrink: 0,
  },
  streakBadgeIcon: {
    fontSize: 13,
  },
  streakBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.secondary,
  },
  greetingTitles: {
    marginTop: 2,
  },
  greetingTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.onSurface,
    letterSpacing: -0.4,
  },
  greetingTitleSmall: {
    fontSize: 21,
  },
  greetingSubtitle: {
    fontSize: 13,
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
    lineHeight: 18,
  },
  streakProgressBanner: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: 18,
    padding: 14,
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  streakProgressLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  streakTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  boltIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(253, 118, 26, 0.15)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  boltIcon: {
    fontSize: 18,
  },
  streakBannerTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.onSurface,
  },
  streakBannerSubtitle: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
    marginTop: 1,
  },
  streakCircleWrapper: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  streakPulseRing: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
  },
  progressCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3.5,
    borderColor: COLORS.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(14, 165, 233, 0.08)",
    flexShrink: 0,
  },
  progressCircleText: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.primary,
  },

  /* 2. Tarjeta de la mascota */
  petCard: {
    backgroundColor: "#ffffff",
    borderRadius: 22,
    padding: 16,
    position: "relative",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "rgba(226, 231, 255, 0.7)",
  },
  petCardGlowPrimary: {
    position: "absolute",
    top: -20,
    right: -20,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(14, 165, 233, 0.12)",
  },
  petCardGlowTertiary: {
    position: "absolute",
    bottom: -15,
    left: -15,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(0, 177, 123, 0.1)",
  },
  petCardContent: {
    flexDirection: "row",
    alignItems: "center",
    zIndex: 1,
  },
  petImageContainer: {
    backgroundColor: "rgba(14, 165, 233, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  petImage: {
    alignSelf: "center",
  },
  petMeta: {
    flex: 1,
    minWidth: 0,
  },
  petStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 177, 123, 0.14)",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
    marginBottom: 5,
  },
  petStatusSparkle: {
    fontSize: 11,
  },
  petStatusText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.tertiary,
  },
  petSubtitle: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
    lineHeight: 16,
  },
  petSubtitleSmall: {
    fontSize: 11,
    lineHeight: 15,
  },
  vitalsRow: {
    flexDirection: "row",
    marginTop: 8,
  },
  vitalColumn: {
    flex: 1,
    minWidth: 0,
  },
  vitalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  vitalLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
  },
  vitalValuePrimary: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.primary,
  },
  vitalValueTertiary: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.tertiary,
  },
  vitalTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceContainer,
    borderRadius: 3,
    overflow: "hidden",
  },
  vitalFillPrimary: {
    height: "100%",
    backgroundColor: COLORS.primaryContainer,
    borderRadius: 3,
  },
  vitalFillTertiary: {
    height: "100%",
    backgroundColor: COLORS.tertiaryContainer,
    borderRadius: 3,
  },

  /* 3. Tira de días y chips */
  quickActionBar: {
    gap: 10,
  },
  weekNavigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  weekNavigationButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: COLORS.surfaceContainer,
  },
  weekNavigationArrow: {
    color: COLORS.primary,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: "700",
  },
  weekNavigationLabel: {
    color: COLORS.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  weekStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceContainerLowest,
    padding: 6,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  dayPill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    borderRadius: 12,
    minWidth: 0,
  },
  dayPillSelected: {
    backgroundColor: COLORS.primary,
  },
  dayPillLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
  },
  dayPillNumber: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.onSurface,
    marginTop: 2,
  },
  dayPillTextSelected: {
    color: "#ffffff",
  },
  filterChipsScroll: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceContainer,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
  },
  filterChipTextActive: {
    color: "#ffffff",
  },

  /* 4. Agenda diaria */
  agendaSection: {
    gap: 10,
  },
  agendaHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  agendaTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  emptyAgendaText: {
    color: COLORS.onSurfaceVariant,
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 24,
  },
  agendaCounter: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
  },
  taskCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: 16,
    padding: 13,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  taskCardCompleted: {
    backgroundColor: "rgba(242, 243, 255, 0.8)",
    opacity: 0.85,
  },
  checkButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceContainer,
    borderWidth: 1.5,
    borderColor: COLORS.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
    flexShrink: 0,
  },
  checkButtonActive: {
    backgroundColor: COLORS.tertiaryContainer,
    borderColor: COLORS.tertiaryContainer,
  },
  checkIcon: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
  },
  taskBody: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  taskTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.onSurface,
    flex: 1,
    flexShrink: 1,
  },
  taskTitleCompleted: {
    textDecorationLine: "line-through",
    color: COLORS.onSurfaceVariant,
  },
  taskTime: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.primary,
    flexShrink: 0,
  },
  taskMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  resumeTimerButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: COLORS.primaryFixed,
  },
  resumeTimerText: {
    color: COLORS.onPrimaryFixed,
    fontSize: 11,
    fontWeight: "700",
  },
  taskTags: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    flexWrap: "wrap",
  },
  categoryBadge: {
    backgroundColor: COLORS.surfaceContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  priorityBadgeHigh: {
    backgroundColor: "rgba(253, 118, 26, 0.15)",
  },
  priorityBadgeMedium: {
    backgroundColor: COLORS.surfaceContainer,
  },
  priorityBadgeText: {
    fontSize: 10,
    fontWeight: "600",
  },
  priorityBadgeTextHigh: {
    color: COLORS.secondary,
  },
  priorityBadgeTextMedium: {
    color: COLORS.onSurfaceVariant,
  },
  moreOptionsButton: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    flexShrink: 0,
  },
  moreOptionsText: {
    fontSize: 16,
    color: COLORS.onSurfaceVariant,
    fontWeight: "700",
  },

  /* Barra inferior fija */
  bottomNav: {
    backgroundColor: "rgba(250, 248, 255, 0.98)",
    borderTopWidth: 1,
    borderTopColor: "rgba(0, 0, 0, 0.05)",
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  navIcon: {
    fontSize: 19,
    opacity: 0.6,
  },
  navIconActive: {
    opacity: 1,
  },
  navLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
  },
  navLabelActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },
});