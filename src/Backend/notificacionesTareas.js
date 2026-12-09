import * as Calendar from "expo-calendar";
import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  IosAuthorizationStatus,
} from "expo-notifications";
import { Alert, Platform } from "react-native";
import { marcarTareaCompletada } from "./tareas";

const TASK_NOTIFICATION_CHANNEL = "task-reminders";
const TASK_NOTIFICATION_CATEGORY = "task-reminder";
const COMPLETE_TASK_ACTION = "complete-task";

let notificationSetup;

function hasNotificationPermission(permission) {
  return (
    permission.granted ||
    permission.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
    permission.ios?.status === IosAuthorizationStatus.EPHEMERAL
  );
}

function prepareTaskNotifications() {
  if (Platform.OS === "web") {
    return Promise.resolve();
  }

  if (!notificationSetup) {
    notificationSetup = (async () => {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync(
          TASK_NOTIFICATION_CHANNEL,
          {
            name: "Recordatorios de tareas",
            importance: AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
          },
        );
      }

      await Notifications.setNotificationCategoryAsync(
        TASK_NOTIFICATION_CATEGORY,
        [
          {
            identifier: COMPLETE_TASK_ACTION,
            buttonTitle: "Marcar como hecha",
            options: { opensAppToForeground: false },
          },
        ],
      );
    })().catch((error) => {
      notificationSetup = null;
      throw error;
    });
  }

  return notificationSetup;
}

async function handleTaskNotificationResponse(response) {
  if (response.actionIdentifier !== COMPLETE_TASK_ACTION) {
    return;
  }

  const taskId = response.notification.request.content.data?.taskId;
  if (typeof taskId !== "string") {
    await Notifications.clearLastNotificationResponseAsync();
    Alert.alert("No se pudo completar", "No se encontró la tarea del recordatorio.");
    return;
  }

  const result = await marcarTareaCompletada(taskId);
  await Notifications.clearLastNotificationResponseAsync();
  if (
    result.blocked ||
    !result.tasks ||
    !result.tasks.some((task) => task.id === taskId)
  ) {
    Alert.alert(
      "No se pudo completar",
      result.message || "Intenta de nuevo desde Octopus.",
    );
    return;
  }
  await Notifications.dismissNotificationAsync(
    response.notification.request.identifier,
  );
}

export async function initializeTaskNotifications() {
  if (Platform.OS === "web") {
    return () => {};
  }

  await prepareTaskNotifications();
  const subscription =
    Notifications.addNotificationResponseReceivedListener((response) => {
      handleTaskNotificationResponse(response).catch(() => {
        Alert.alert(
          "No se pudo completar",
          "Intenta de nuevo desde Octopus.",
        );
      });
    });

  const lastResponse = await Notifications.getLastNotificationResponseAsync();
  if (lastResponse) {
    await handleTaskNotificationResponse(lastResponse);
  }

  return () => subscription.remove();
}

export async function scheduleTaskNotifications(
  task,
  scheduledAt,
  reminderEnabled,
  notifyTiming,
) {
  if (Platform.OS === "web") {
    return { supported: false };
  }

  await prepareTaskNotifications();

  let permission = await Notifications.getPermissionsAsync();
  if (!hasNotificationPermission(permission)) {
    permission = await Notifications.requestPermissionsAsync();
  }

  if (!hasNotificationPermission(permission)) {
    return { permissionGranted: false, supported: true };
  }

  const channelId =
    Platform.OS === "android" ? TASK_NOTIFICATION_CHANNEL : undefined;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Tarea agendada",
      body: `Tu tarea ha sido agendada: ${task.title}`,
      data: { taskId: task.id },
      channelId,
    },
    trigger: null,
  });

  if (reminderEnabled) {
    const reminderAt = new Date(scheduledAt);
    if (notifyTiming === "before") {
      reminderAt.setMinutes(reminderAt.getMinutes() - 10);
      if (reminderAt.getTime() <= Date.now()) {
        reminderAt.setTime(new Date(scheduledAt).getTime());
      }
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Recordatorio de tarea",
        body: task.title,
        data: { taskId: task.id },
        categoryIdentifier: TASK_NOTIFICATION_CATEGORY,
        channelId,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminderAt,
        channelId,
      },
    });
  }

  return { permissionGranted: true, supported: true };
}

export async function addTaskToDeviceCalendar(task, scheduledAt) {
  if (Platform.OS === "web") {
    return { supported: false };
  }

  const permission = await Calendar.requestCalendarPermissions(
    Platform.OS === "ios",
  );
  if (!permission.granted) {
    return { permissionGranted: false, supported: true };
  }

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const writableCalendars = calendars.filter(
    (calendar) =>
      calendar.allowsModifications &&
      (Platform.OS !== "android" || calendar.isSynced !== false),
  );
  const calendar =
    Platform.OS === "android"
      ? writableCalendars.find((item) => item.isPrimary) || writableCalendars[0]
      : writableCalendars[0];

  if (!calendar) {
    throw new Error("No hay un calendario del teléfono disponible para guardar la tarea.");
  }

  const startDate = new Date(scheduledAt);
  const durationMinutes =
    task.duration === "15m"
      ? 15
      : task.duration === "1h"
        ? 60
        : task.duration === "2h"
          ? 120
          : 30;
  const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000);

  await calendar.createEvent({
    title: task.title,
    notes: task.desc || "",
    startDate,
    endDate,
    alarms: [{ relativeOffset: 0 }],
  });

  return { permissionGranted: true, supported: true };
}
