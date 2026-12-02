import { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  obtenerProyectos,
  subscribeProyectos,
  toggleProyectoCompletado,
  toggleSubtareaProyecto,
} from "../Backend";
import FloatingSpeedDial from "./FloatingSpeedDial";

const COLORS = {
  primary: "#006591",
  primaryContainer: "#0ea5e9",
  onPrimary: "#ffffff",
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
};

export default function ProyectosScreen() {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const isSmall = width < 360;

  const [projects, setProjects] = useState([]);

  useEffect(() => {
    obtenerProyectos().then((guardados) => {
      if (guardados) setProjects(guardados);
    });

    const unsubscribe = subscribeProyectos((actualizados) => {
      setProjects(actualizados);
    });

    return unsubscribe;
  }, []);

  const handleToggleSubtask = async (projectId, subtaskId) => {
    try {
      await toggleSubtareaProyecto(projectId, subtaskId);
    } catch (error) {
      Alert.alert(
        "No se pudo actualizar la checklist",
        error instanceof Error ? error.message : "Inténtalo de nuevo.",
      );
    }
  };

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
        {/* Banner de Hábitat / Visión de Proyectos */}
        <View style={styles.overviewBanner}>
          <View style={styles.bannerGlow} />
          <View style={styles.bannerContent}>
            <View style={styles.bannerIconContainer}>
              <Text style={styles.bannerIcon}>🪸</Text>
            </View>
            <View style={styles.bannerTextContainer}>
              <View style={styles.bannerTitleRow}>
                <Text style={styles.bannerTitle}>Productividad</Text>
              </View>
              <Text style={styles.bannerSubtitle}>
                Los proyectos completados construyen hábitats para Octy.
              </Text>
            </View>
          </View>
        </View>

        {/* Sección de lista de proyectos */}
        <View style={styles.projectsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Tus Proyectos</Text>
          </View>

          {projects.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🌊</Text>
              <Text style={styles.emptyTitle}>Aún no tienes proyectos agendados</Text>
            </View>
          ) : (
            projects.map((proj) => {
              const subtaskCount = proj.subtasks?.length || 0;
              const completedSubtasks =
                proj.subtasks?.filter((s) => s.completed)?.length || 0;
              const progressPercent =
                subtaskCount > 0
                  ? Math.round((completedSubtasks / subtaskCount) * 100)
                  : 0;

              return (
                <View key={proj.id} style={styles.projectCard}>
                  <View style={styles.projectHeader}>
                    <View
                      style={[
                        styles.projectIconCircle,
                        { backgroundColor: proj.color || COLORS.primaryContainer },
                      ]}
                    >
                      <Text style={styles.projectEmoji}>{proj.icon || "🚀"}</Text>
                    </View>

                    <View style={styles.projectTitleContainer}>
                      <Text style={styles.projectName} numberOfLines={1}>
                        {proj.name}
                      </Text>
                      {proj.vision ? (
                        <Text style={styles.projectVision} numberOfLines={2}>
                          {proj.vision}
                        </Text>
                      ) : null}
                    </View>

                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: Boolean(proj.completed) }}
                      accessibilityLabel={`Marcar proyecto ${proj.name} como completado`}
                      onPress={() => toggleProyectoCompletado(proj.id)}
                      hitSlop={8}
                      style={[
                        styles.projectCheckBtn,
                        proj.completed && styles.projectCheckBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.projectCheckText,
                          proj.completed && styles.projectCheckTextActive,
                        ]}
                      >
                        {proj.completed ? "✓" : "○"}
                      </Text>
                    </Pressable>
                  </View>

                  {/* Progreso de subtareas */}
                  <View style={styles.progressContainer}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel}>
                        {subtaskCount === 0
                          ? "Sin subtareas registradas"
                          : `${completedSubtasks} de ${subtaskCount} subtareas (${progressPercent}%)`}
                      </Text>
                      <Text style={styles.targetDateText}>
                        {proj.targetDate ? proj.targetDate : "Flexible"}
                      </Text>
                    </View>
                    <View style={styles.progressBarTrack}>
                      <View
                        style={[
                          styles.progressBarFill,
                          {
                            width: `${progressPercent}%`,
                            backgroundColor: proj.color || COLORS.primaryContainer,
                          },
                        ]}
                      />
                    </View>
                  </View>
                  {subtaskCount > 0 ? (
                    <View style={styles.subtasksList}>
                      {proj.subtasks.map((subtask) => (
                        <Pressable
                          key={subtask.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{
                            checked: Boolean(subtask.completed),
                          }}
                          accessibilityLabel={`Subtarea: ${subtask.title}`}
                          onPress={() =>
                            handleToggleSubtask(proj.id, subtask.id)
                          }
                          style={styles.subtaskRow}
                        >
                          <View
                            style={[
                              styles.subtaskCheckbox,
                              subtask.completed && styles.subtaskCheckboxActive,
                            ]}
                          >
                            {subtask.completed ? (
                              <Text style={styles.subtaskCheckboxMark}>✓</Text>
                            ) : null}
                          </View>
                          <Text
                            style={[
                              styles.subtaskTitle,
                              subtask.completed && styles.subtaskTitleCompleted,
                            ]}
                          >
                            {subtask.title}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <FloatingSpeedDial />
    </View>
  );
}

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
    gap: 8,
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
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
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
    opacity: 0.75,
  },
  contentContainer: {
    paddingTop: 16,
    gap: 18,
  },
  tabletContainer: {
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },

  /* Banner de Hábitat */
  overviewBanner: {
    backgroundColor: COLORS.surfaceContainerLow,
    borderRadius: 20,
    padding: 16,
    position: "relative",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  bannerGlow: {
    position: "absolute",
    right: -20,
    bottom: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(14, 165, 233, 0.12)",
  },
  bannerContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bannerIconContainer: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.surfaceContainerLowest,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  bannerIcon: {
    fontSize: 24,
  },
  bannerTextContainer: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  bannerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bannerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  activeBadge: {
    backgroundColor: "rgba(0, 177, 123, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 8,
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.tertiary,
  },
  bannerSubtitle: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
    lineHeight: 16,
  },

  /* Sección de proyectos */
  projectsSection: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  sectionCount: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
  },
  emptyState: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(226, 231, 255, 0.8)",
  },
  emptyIcon: {
    fontSize: 36,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  emptySubtitle: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 17,
  },
  projectCard: {
    backgroundColor: COLORS.surfaceContainerLowest,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
    borderWidth: 1,
    borderColor: "rgba(226, 231, 255, 0.8)",
  },
  projectHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  projectIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  projectEmoji: {
    fontSize: 22,
  },
  projectTitleContainer: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  projectName: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.onSurface,
  },
  projectVision: {
    fontSize: 12,
    color: COLORS.onSurfaceVariant,
    lineHeight: 16,
  },
  typeBadge: {
    backgroundColor: COLORS.surfaceContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.onSurfaceVariant,
  },
  projectCheckBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceContainer,
    borderWidth: 1.5,
    borderColor: COLORS.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
  },
  projectCheckBtnActive: {
    backgroundColor: COLORS.tertiaryContainer,
    borderColor: COLORS.tertiaryContainer,
  },
  projectCheckText: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.outline,
  },
  projectCheckTextActive: {
    color: "#ffffff",
  },
  progressContainer: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceContainer,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressLabel: {
    fontSize: 11,
    color: COLORS.onSurfaceVariant,
  },
  targetDateText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.primary,
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceContainerHigh,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: 3,
  },
  subtasksList: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceContainer,
    paddingTop: 4,
  },
  subtaskRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  subtaskCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.outlineVariant,
    backgroundColor: COLORS.surfaceContainerLowest,
    alignItems: "center",
    justifyContent: "center",
  },
  subtaskCheckboxActive: {
    backgroundColor: COLORS.tertiaryContainer,
    borderColor: COLORS.tertiaryContainer,
  },
  subtaskCheckboxMark: {
    color: COLORS.onPrimary,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 16,
  },
  subtaskTitle: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.onSurface,
  },
  subtaskTitleCompleted: {
    color: COLORS.outline,
    textDecorationLine: "line-through",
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

