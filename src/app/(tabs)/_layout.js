import { router, Slot, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  cerrarSesion,
  escucharCambiosDeSesion,
  obtenerNombreUsuario,
} from "../../Backend";

const COLORS = {
  primary: "#006591",
  surface: "#faf8ff",
  surfaceContainerLow: "#f2f3ff",
  onSurface: "#131b2e",
  onSurfaceVariant: "#3e4850",
  outlineVariant: "#bec8d2",
};

function PersistentBottomNav({ activeTab, onSignOut }) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bottomNav,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          height: 58 + Math.max(insets.bottom, 8),
        },
      ]}
    >
      <Pressable
        style={styles.navItem}
        onPress={() => {
          if (activeTab !== "home") router.replace("/home");
        }}
      >
        <Text
          style={[
            styles.navIcon,
            activeTab === "home" && styles.navIconActive,
          ]}
        >
          📅
        </Text>
        <Text
          style={[
            styles.navLabel,
            activeTab === "home" && styles.navLabelActive,
          ]}
        >
          Hoy
        </Text>
      </Pressable>

      <Pressable
        style={styles.navItem}
        onPress={() => {
          if (activeTab !== "proyectos") router.replace("/proyectos");
        }}
      >
        <Text
          style={[
            styles.navIcon,
            activeTab === "proyectos" && styles.navIconActive,
          ]}
        >
          📁
        </Text>
        <Text
          style={[
            styles.navLabel,
            activeTab === "proyectos" && styles.navLabelActive,
          ]}
        >
          Proyectos
        </Text>
      </Pressable>

      <Pressable
        style={styles.navItem}
        onPress={() => {
          if (activeTab !== "mascota") router.replace("/mascota");
        }}
      >
        <Text
          style={[
            styles.navIcon,
            activeTab === "mascota" && styles.navIconActive,
          ]}
        >
          🐙
        </Text>
        <Text
          style={[
            styles.navLabel,
            activeTab === "mascota" && styles.navLabelActive,
          ]}
        >
          Mascota
        </Text>
      </Pressable>

      <Pressable style={styles.navItem} onPress={onSignOut}>
        <Text style={styles.navIcon}>⚙️</Text>
        <Text style={styles.navLabel}>Ajustes</Text>
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const pathname = usePathname();
  const [userName, setUserName] = useState("Usuario");

  useEffect(() => {
    obtenerNombreUsuario().then((name) => {
      if (name) setUserName(name);
    });

    const authSubscription = escucharCambiosDeSesion(() => {
      obtenerNombreUsuario().then((name) => {
        if (name) setUserName(name);
      });
    });

    return () => {
      authSubscription?.unsubscribe?.();
    };
  }, []);

  const activeTab = pathname.includes("proyectos")
    ? "proyectos"
    : pathname.includes("mascota")
      ? "mascota"
      : "home";

  const sectionTitle =
    activeTab === "proyectos"
      ? "Proyectos"
      : activeTab === "mascota"
        ? "Mascota"
        : "Hoy";

  const handleSignOut = () => {
    Alert.alert("Cerrar sesión", "¿Deseas salir a la pantalla de ingreso?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Salir",
        style: "destructive",
        onPress: async () => {
          await cerrarSesion();
          router.replace("/login");
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "right", "left"]}>
      {/* ----------------- Header superior persistente ----------------- */}
      <View style={styles.header}>
        <View style={styles.brandContainer}>
          <Image
            source={require("../../../assets/images/Logo.png")}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.brandText}>Octopus</Text>
          <Text style={styles.brandSeparator}>/</Text>
          <Text style={styles.sectionHeaderTitle} numberOfLines={1}>
            {sectionTitle}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Perfil y opciones de sesión"
            hitSlop={8}
            onPress={handleSignOut}
            style={({ pressed }) => [
              styles.profileAvatar,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.profileAvatarText}>
              {userName.charAt(0).toUpperCase()}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* ----------------- Vistas con footer persistente ----------------- */}
      <View style={styles.content}>
        <Slot />
      </View>

      <PersistentBottomNav activeTab={activeTab} onSignOut={handleSignOut} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  content: {
    flex: 1,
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
