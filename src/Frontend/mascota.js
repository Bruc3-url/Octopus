import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  AppState,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  alimentarMascotaConPez,
  obtenerEstadoMascota,
  subscribeMascota,
} from "../Backend";

/* ------------------------------------------------------------------ */
/* Tokens de color extraídos de la configuración de diseño            */
/* ------------------------------------------------------------------ */
const COLORS = {
  primary: "#006591",
  primaryContainer: "#0ea5e9",
  onPrimary: "#ffffff",
  secondary: "#9d4300",
  secondaryContainer: "#fd761a",
  tertiary: "#006c49",
  tertiaryContainer: "#00b17b",
  tertiaryFixed: "#6ffbbe",
  surface: "#faf8ff",
  surfaceContainer: "#eaedff",
  surfaceContainerLow: "#f2f3ff",
  surfaceContainerHigh: "#e2e7ff",
  surfaceContainerHighest: "#dae2fd",
  surfaceContainerLowest: "#ffffff",
  onSurface: "#131b2e",
  onSurfaceVariant: "#3e4850",
  outline: "#6e7881",
  outlineVariant: "#bec8d2",
};

function DraggableFish({
  emoji,
  label,
  valueText,
  count,
  accentColor,
  onDragStart,
  onDragMove,
  onDropOnRelease,
}) {
  const [pan] = useState(() => new Animated.ValueXY());
  const [isDragging, setIsDragging] = useState(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setIsDragging(true);
          onDragStart?.();
        },
        onPanResponderMove: (_evt, gestureState) => {
          pan.setValue({ x: gestureState.dx, y: gestureState.dy });
          onDragMove?.(gestureState.moveX, gestureState.moveY);
        },
        onPanResponderRelease: (_evt, gestureState) => {
          setIsDragging(false);
          onDropOnRelease?.(gestureState.moveX, gestureState.moveY);
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            friction: 6,
            tension: 70,
            useNativeDriver: false,
          }).start();
        },
        onPanResponderTerminate: () => {
          setIsDragging(false);
          onDropOnRelease?.(-1, -1);
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            friction: 6,
            tension: 70,
            useNativeDriver: false,
          }).start();
        },
      }),
    [pan, onDragStart, onDragMove, onDropOnRelease],
  );

  const isEmpty = count <= 0;

  return (
    <View style={[styles.fishSlot, isDragging && styles.fishSlotDragging]}>
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.fishCard,
          isEmpty && styles.fishCardEmpty,
          isDragging && styles.fishCardDragging,
          {
            borderColor: isDragging ? accentColor : "rgba(226, 231, 255, 0.9)",
            transform: [
              { translateX: pan.x },
              { translateY: pan.y },
              { scale: isDragging ? 1.15 : 1 },
            ],
          },
        ]}
      >
        <View style={[styles.fishCountBadge, { backgroundColor: accentColor }]}>
          <Text style={styles.fishCountText}>×{count}</Text>
        </View>
        <Text style={[styles.fishEmoji, isEmpty && styles.fishEmojiEmpty]}>
          {emoji}
        </Text>
        <Text style={styles.fishLabel}>{label}</Text>
        <Text style={[styles.fishValueText, { color: accentColor }]}>
          {valueText}
        </Text>
      </Animated.View>
    </View>
  );
}

export default function MascotaScreen() {
  const { width } = useWindowDimensions();

  const isSmall = width < 360;
  const isTablet = width >= 768;
  const avatarSize = Math.min(Math.max(width * 0.5, 165), 210);

  // Estado persistente de nivel y alimento
  const [petState, setPetState] = useState({
    level: 1,
    feedingsInLevel: 0,
    requiredFeedings: 3,
    fish1: 0,
    fish3: 0,
    vitality: 100,
  });
  const [showDialogue, setShowDialogue] = useState(false);
  const [dialogueText, setDialogueText] = useState({
    title: "¡Yum! +1 alimentación 🐙💖",
    subtitle: "¡Octy está creciendo!",
  });
  const [isDraggingFish, setIsDraggingFish] = useState(false);
  const [isHoveringOcty, setIsHoveringOcty] = useState(false);

  const petDropRef = useRef(null);
  const dropZoneRef = useRef(null);
  const dialogueTimerRef = useRef(null);

  // Animaciones (compatibles con React 19 y React Compiler)
  const [floatAnim] = useState(() => new Animated.Value(0));
  const [danceAnim] = useState(() => new Animated.Value(0));
  const [auraScale] = useState(() => new Animated.Value(1));
  const [dialogueAnim] = useState(() => new Animated.Value(0));
  const [progressAnim] = useState(() => new Animated.Value(0));
  const [vitalityAnim] = useState(() => new Animated.Value(100));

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
    const appStateSub = AppState.addEventListener("change", (nextStatus) => {
      if (nextStatus === "active") {
        syncPetState();
      }
    });

    return () => {
      unsubscribe();
      clearInterval(interval);
      appStateSub.remove();
      if (dialogueTimerRef.current) clearTimeout(dialogueTimerRef.current);
    };
  }, []);

  useEffect(() => {
    Animated.timing(vitalityAnim, {
      toValue: petState.vitality,
      duration: 450,
      useNativeDriver: false,
    }).start();
  }, [petState.vitality, vitalityAnim]);

  useEffect(() => {
    const pct =
      petState.requiredFeedings > 0
        ? Math.min(
          100,
          Math.round(
            (petState.feedingsInLevel / petState.requiredFeedings) * 100,
          ),
        )
        : 0;
    Animated.timing(progressAnim, {
      toValue: pct,
      duration: 450,
      useNativeDriver: false,
    }).start();
  }, [petState.feedingsInLevel, petState.requiredFeedings, progressAnim]);

  // Animación suave de flotación continua (idle float)
  useEffect(() => {
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -8,
          duration: 1600,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: true,
        }),
      ]),
    );

    floatLoop.start();
    return () => floatLoop.stop();
  }, [floatAnim]);

  // Disparar baile de Octy
  const triggerDance = () => {
    danceAnim.setValue(0);
    Animated.sequence([
      Animated.timing(danceAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(danceAnim, {
        toValue: -1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(danceAnim, {
        toValue: 0.5,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(danceAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const measureDropZone = () => {
    petDropRef.current?.measureInWindow((x, y, w, h) => {
      dropZoneRef.current = { x, y, w, h };
    });
  };

  const isPointOverOcty = (moveX, moveY) => {
    const zone = dropZoneRef.current;
    if (!zone || moveX < 0 || moveY < 0) return false;
    return (
      moveX >= zone.x - 24 &&
      moveX <= zone.x + zone.w + 24 &&
      moveY >= zone.y - 24 &&
      moveY <= zone.y + zone.h + 24
    );
  };

  const handleFishDragStart = () => {
    setIsDraggingFish(true);
    measureDropZone();
  };

  const handleFishDragMove = (moveX, moveY) => {
    const over = isPointOverOcty(moveX, moveY);
    setIsHoveringOcty(over);
    Animated.spring(auraScale, {
      toValue: over ? 1.18 : 1,
      friction: 6,
      useNativeDriver: true,
    }).start();
  };

  const handleFishDrop = async (tipo, moveX, moveY) => {
    setIsDraggingFish(false);
    setIsHoveringOcty(false);

    const over = isPointOverOcty(moveX, moveY);
    if (!over) {
      Animated.spring(auraScale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }).start();
      return;
    }

    const result = await alimentarMascotaConPez(tipo);
    if (!result.ok) {
      Animated.spring(auraScale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }).start();
      Alert.alert(
        "Sin alimento disponible",
        tipo === "fish3"
          ? "Completa proyectos para conseguir peces dorados (🐠 = 3 alimentaciones)."
          : "Completa tareas para conseguir peces azules (🐟 = 1 alimentación).",
      );
      return;
    }

    setPetState(result.state);
    triggerDance();

    Animated.sequence([
      Animated.timing(auraScale, {
        toValue: 1.28,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(auraScale, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }),
    ]).start();

    setDialogueText(
      result.leveledUp
        ? {
          title: `¡Subiste a Nivel ${result.state.level}! 🎉`,
          subtitle: "¡Octy está evolucionando contigo!",
        }
        : {
          title: `¡Yum! +${result.value} ${result.value === 1 ? "alimentación" : "alimentaciones"} 🐙💖`,
          subtitle: `Faltan ${result.state.requiredFeedings - result.state.feedingsInLevel} para el nivel ${result.state.level + 1}`,
        },
    );

    setShowDialogue(true);
    dialogueAnim.setValue(0);
    Animated.spring(dialogueAnim, {
      toValue: 1,
      friction: 5,
      tension: 40,
      useNativeDriver: true,
    }).start();

    if (dialogueTimerRef.current) clearTimeout(dialogueTimerRef.current);
    dialogueTimerRef.current = setTimeout(() => {
      setShowDialogue(false);
    }, 2400);
  };

  // Interpolación de rotación del baile
  const danceRotate = danceAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ["-8deg", "0deg", "8deg"],
  });

  const danceScale = danceAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1.08, 1, 1.12],
  });

  return (
    <View style={styles.screen}>
      <ScrollView
        scrollEnabled={!isDraggingFish}
        contentContainerStyle={[
          styles.contentContainer,
          isTablet && styles.tabletContainer,
          {
            paddingHorizontal: isSmall ? 16 : 22,
            paddingBottom: 24,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ----------------- Nivel e Información ----------------- */}
        <View style={styles.topInfoSection}>
          <View style={styles.levelBadge}>
            <Text style={styles.levelBadgeIcon}>⭐</Text>
            <Text style={styles.levelBadgeText}>
              Nivel {petState.level} · Explorador Marino
            </Text>
          </View>

          <Text style={styles.title}>Octy</Text>
          <Text style={styles.subtitle}>
            Tu compañero de concentración y hábitos
          </Text>

          {/* Diálogo emergente */}
          {showDialogue && (
            <Animated.View
              style={[
                styles.dialogueBubble,
                {
                  transform: [
                    { scale: dialogueAnim },
                    {
                      translateY: dialogueAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [15, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              <View style={styles.dialogueRow}>
                <Text style={styles.dialogueSparkle}>✨</Text>
                <Text style={styles.dialogueTitle}>{dialogueText.title}</Text>
              </View>
              <Text style={styles.dialogueSubtitle}>
                {dialogueText.subtitle}
              </Text>
              <View style={styles.dialogueTail} />
            </Animated.View>
          )}
        </View>

        {/* ----------------- Avatar Mascota y Auras ----------------- */}
        <View
          ref={petDropRef}
          onLayout={measureDropZone}
          style={styles.petContainer}
        >
          {/* Halos luminosos */}
          <Animated.View
            style={[
              styles.haloAura,
              isHoveringOcty && styles.haloAuraActive,
              {
                width: avatarSize + 70,
                height: avatarSize + 70,
                borderRadius: (avatarSize + 70) / 2,
                transform: [{ scale: auraScale }],
              },
            ]}
          />
          <View
            style={[
              styles.haloGlow,
              {
                width: avatarSize + 30,
                height: avatarSize + 30,
                borderRadius: (avatarSize + 30) / 2,
              },
            ]}
          />

          {/* Imagen de Octy con animaciones */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tocar a Octy"
            onPress={triggerDance}
          >
            <Animated.Image
              source={require("../../assets/images/Pulpo_sano.png")}
              style={[
                styles.avatarImage,
                {
                  width: avatarSize,
                  height: avatarSize,
                  transform: [
                    { translateY: floatAnim },
                    { rotate: danceRotate },
                    { scale: danceScale },
                  ],
                },
              ]}
              resizeMode="contain"
            />
          </Pressable>

          {/* Badge de estado */}
          <View
            style={[
              styles.statusBadge,
              isHoveringOcty ? styles.statusBadgeFed : styles.statusBadgeNormal,
            ]}
          >
            <Text style={styles.statusBadgeIcon}>
              {isHoveringOcty ? "😋" : "😊"}
            </Text>
            <Text
              style={[
                styles.statusBadgeText,
                isHoveringOcty
                  ? styles.statusBadgeTextFed
                  : styles.statusBadgeTextNormal,
              ]}
            >
              {isHoveringOcty
                ? "¡Suelta el pez para alimentar!"
                : "¡Octy se siente radiante!"}
            </Text>
          </View>
        </View>

        {/* ----------------- Tarjetas de Nivel y Vitalidad ----------------- */}
        <View style={styles.statsRow}>
          <View style={styles.vitalCard}>
            <View style={styles.vitalHeader}>
              <View style={styles.vitalTitleRow}>
                <Text style={styles.vitalIcon}>⭐</Text>
                <Text style={styles.vitalTitle} numberOfLines={1}>
                  Nivel {petState.level}
                </Text>
              </View>

              <Text style={[styles.energyText, styles.energyTextNormal]}>
                {petState.feedingsInLevel}/{petState.requiredFeedings}
              </Text>
            </View>

            <View style={styles.vitalTrack}>
              <Animated.View
                style={[
                  styles.vitalFill,
                  {
                    width: progressAnim.interpolate({
                      inputRange: [0, 100],
                      outputRange: ["0%", "100%"],
                    }),
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.vitalCard}>
            <View style={styles.vitalHeader}>
              <View style={styles.vitalTitleRow}>
                <Text style={styles.vitalIcon}>⚡</Text>
                <Text style={styles.vitalTitle} numberOfLines={1}>
                  Ánimo
                </Text>
              </View>

              <Text
                style={[
                  styles.energyText,
                  {
                    color:
                      petState.vitality > 50
                        ? COLORS.tertiary
                        : petState.vitality >= 25
                          ? COLORS.secondary
                          : "#ba1a1a",
                  },
                ]}
              >
                {petState.vitality}%
              </Text>
            </View>

            <View style={styles.vitalTrack}>
              <Animated.View
                style={[
                  styles.vitalFill,
                  {
                    backgroundColor:
                      petState.vitality > 50
                        ? COLORS.tertiaryContainer
                        : petState.vitality >= 25
                          ? COLORS.secondaryContainer
                          : "#ba1a1a",
                    width: vitalityAnim.interpolate({
                      inputRange: [0, 100],
                      outputRange: ["0%", "100%"],
                    }),
                  },
                ]}
              />
            </View>
          </View>
        </View>

        {/* ----------------- Peces Arrastrables para Alimentar ----------------- */}
        <View style={styles.actionSection}>
          <Text style={styles.dragHintText}>
            Arrastra un pez hasta Octy para alimentarlo
          </Text>

          <View style={styles.fishRow}>
            <DraggableFish
              emoji="🐟"
              label="Por tarea"
              valueText="+1 alimentación"
              count={petState.fish1}
              accentColor={COLORS.primaryContainer}
              onDragStart={handleFishDragStart}
              onDragMove={handleFishDragMove}
              onDropOnRelease={(x, y) => handleFishDrop("fish1", x, y)}
            />

            <DraggableFish
              emoji="🐠"
              label="Por proyecto"
              valueText="+3 alimentaciones"
              count={petState.fish3}
              accentColor={COLORS.secondaryContainer}
              onDragStart={handleFishDragStart}
              onDragMove={handleFishDragMove}
              onDropOnRelease={(x, y) => handleFishDrop("fish3", x, y)}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Estilos                                                            */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  header: {
    minHeight: 56,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(250, 248, 255, 0.98)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.04)",
  },
  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  brandText: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.primary,
    letterSpacing: -0.4,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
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
  pressed: {
    opacity: 0.7,
  },
  contentContainer: {
    paddingTop: 16,
    alignItems: "center",
    gap: 20,
  },
  tabletContainer: {
    maxWidth: 540,
    width: "100%",
    alignSelf: "center",
  },

  /* Top info */
  topInfoSection: {
    alignItems: "center",
    width: "100%",
    position: "relative",
  },
  levelBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(201, 230, 255, 0.6)",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    gap: 5,
    marginBottom: 8,
  },
  levelBadgeIcon: {
    fontSize: 13,
  },
  levelBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: COLORS.onSurface,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
    textAlign: "center",
  },

  /* Diálogo flotante */
  dialogueBubble: {
    position: "absolute",
    top: 96,
    zIndex: 30,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 1,
    borderColor: "rgba(0, 177, 123, 0.3)",
    alignItems: "center",
  },
  dialogueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  dialogueSparkle: {
    fontSize: 13,
  },
  dialogueTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.tertiary,
  },
  dialogueSubtitle: {
    fontSize: 11,
    color: COLORS.onSurfaceVariant,
    marginTop: 2,
  },
  dialogueTail: {
    position: "absolute",
    bottom: -6,
    width: 12,
    height: 12,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    transform: [{ rotate: "45deg" }],
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(0, 177, 123, 0.3)",
  },

  /* Mascota y halos */
  petContainer: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    position: "relative",
    paddingVertical: 10,
  },
  haloAura: {
    position: "absolute",
    backgroundColor: "rgba(111, 251, 190, 0.3)",
  },
  haloGlow: {
    position: "absolute",
    backgroundColor: "rgba(14, 165, 233, 0.15)",
  },
  avatarImage: {
    zIndex: 10,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 6,
    marginTop: 14,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  statusBadgeNormal: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderColor: "rgba(0, 101, 145, 0.2)",
  },
  statusBadgeFed: {
    backgroundColor: "rgba(0, 177, 123, 0.14)",
    borderColor: "rgba(0, 177, 123, 0.35)",
  },
  statusBadgeIcon: {
    fontSize: 13,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  statusBadgeTextNormal: {
    color: COLORS.primary,
  },
  statusBadgeTextFed: {
    color: COLORS.tertiary,
  },

  /* Vital card */
  statsRow: {
    width: "100%",
    flexDirection: "row",
    gap: 10,
  },
  vitalCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: 20,
    padding: 14,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
    borderWidth: 1,
    borderColor: "rgba(226, 231, 255, 0.8)",
  },
  vitalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  vitalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  vitalIcon: {
    fontSize: 16,
  },
  vitalTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  vitalValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  bonusTag: {
    backgroundColor: "rgba(111, 251, 190, 0.4)",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  bonusTagText: {
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.tertiary,
  },
  energyText: {
    fontSize: 14,
    fontWeight: "800",
  },
  energyTextNormal: {
    color: COLORS.primary,
  },
  energyTextFed: {
    color: COLORS.tertiary,
  },
  vitalTrack: {
    height: 12,
    backgroundColor: COLORS.surfaceContainerHigh,
    borderRadius: 6,
    overflow: "hidden",
    padding: 2,
  },
  vitalFill: {
    height: "100%",
    borderRadius: 5,
    backgroundColor: COLORS.primaryContainer,
  },
  vitalFillFed: {
    backgroundColor: COLORS.tertiaryContainer,
  },

  /* Acción / Alimentación */
  actionSection: {
    width: "100%",
    gap: 10,
    zIndex: 20,
  },
  haloAuraActive: {
    backgroundColor: "rgba(0, 177, 123, 0.2)",
  },
  dragHintText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
    textAlign: "center",
  },
  fishRow: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
    zIndex: 30,
  },
  fishSlot: {
    flex: 1,
    zIndex: 10,
  },
  fishSlotDragging: {
    zIndex: 99,
  },
  fishCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 4,
    borderWidth: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  fishCardEmpty: {
    opacity: 0.65,
  },
  fishCardDragging: {
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  fishCountBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  fishCountText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#ffffff",
  },
  fishEmoji: {
    fontSize: 38,
    marginTop: 4,
  },
  fishEmojiEmpty: {
    opacity: 0.55,
  },
  fishLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  fishValueText: {
    fontSize: 11,
    fontWeight: "700",
  },
  feedButton: {
    width: "100%",
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 3,
  },
  feedButtonPressed: {
    transform: [{ scale: 0.98 }],
  },
  feedButtonFeeding: {
    backgroundColor: COLORS.tertiary,
  },
  feedButtonFed: {
    backgroundColor: COLORS.surfaceContainerHighest,
    borderWidth: 1,
    borderColor: COLORS.surfaceContainerHigh,
    shadowOpacity: 0.05,
  },
  feedButtonLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  feedIconWrapper: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(201, 230, 255, 0.6)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  feedIconWrapperFed: {
    backgroundColor: "rgba(0, 177, 123, 0.2)",
  },
  feedIconText: {
    fontSize: 18,
    color: COLORS.primary,
    fontWeight: "700",
  },
  feedTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  feedMainText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  feedMainTextFed: {
    color: COLORS.onSurface,
  },
  feedSubText: {
    fontSize: 12,
    color: "rgba(201, 230, 255, 0.9)",
    marginTop: 1,
  },
  feedSubTextFed: {
    color: COLORS.onSurfaceVariant,
  },
  feedActionPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  feedActionPillFed: {
    backgroundColor: "rgba(0, 177, 123, 0.2)",
  },
  feedActionPillText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#ffffff",
  },
  resetButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
  },
  resetButtonIcon: {
    fontSize: 13,
  },
  resetButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.primary,
    textDecorationLine: "underline",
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