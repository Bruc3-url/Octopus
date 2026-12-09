import { useEffect } from "react";
import { Alert } from "react-native";
import { Stack } from "expo-router";
import { initializeTaskNotifications } from "../Backend/notificacionesTareas";
import TaskTimerScheduler from "../Frontend/TaskTimerScheduler";

export default function RootLayout() {
  useEffect(() => {
    let isMounted = true;
    let unsubscribe;

    initializeTaskNotifications()
      .then((cleanup) => {
        if (isMounted) {
          unsubscribe = cleanup;
        } else {
          cleanup();
        }
      })
      .catch(() => {
        if (isMounted) {
          Alert.alert(
            "Notificaciones no disponibles",
            "No se pudieron preparar las acciones de los recordatorios.",
          );
        }
      });

    return () => {
      isMounted = false;
      unsubscribe?.();
    };
  }, []);

  return (
    <>
      <TaskTimerScheduler />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="registro" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="nueva-tarea" options={{ presentation: "card" }} />
        <Stack.Screen name="nuevo-proyecto" options={{ presentation: "card" }} />
        <Stack.Screen
          name="task-timer"
          options={{ gestureEnabled: false }}
        />
      </Stack>
    </>
  );
}
