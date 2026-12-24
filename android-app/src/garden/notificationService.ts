import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getGardenRemindersEnabled, listGardenPlannerTasks, type GardenPlannerTask } from './repository';

const APP_MARKER = 'my-ogorod';
const ANDROID_CHANNEL_ID = 'garden-work';
let notificationSyncQueue: Promise<number> = Promise.resolve(0);

export function configureGardenNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true
    })
  });
}

async function ensureAndroidChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Работы в огороде',
      description: 'Напоминания о выбранных задачах в огороде',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180, 120, 180],
      lightColor: '#477A45'
    });
  }
}

export async function requestGardenReminderPermission(): Promise<boolean> {
  await ensureAndroidChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.status === 'granted') return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted || requested.status === 'granted';
}

export async function getGardenReminderPermission(): Promise<boolean> {
  await ensureAndroidChannel();
  const current = await Notifications.getPermissionsAsync();
  return current.granted || current.status === 'granted';
}

async function cancelGardenNotifications() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const request of scheduled) {
    if (request.content.data?.app === APP_MARKER) {
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
  }
}

function localToday() {
  const now = new Date();
  return now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
}

async function performGardenReminderSync(tasks: readonly GardenPlannerTask[], enabled: boolean): Promise<number> {
  await cancelGardenNotifications();
  if (!enabled || !(await getGardenReminderPermission())) return 0;

  const now = new Date();
  const candidates = tasks
    .filter(task => task.status === 'planned' || task.status === 'postponed')
    .map(task => {
      const [year, month, day] = task.task_date.split('-').map(Number);
      const atNine = new Date(year, month - 1, day, 9, 0, 0, 0);
      // A task added to today's plan after 09:00 gets one reminder shortly after selection.
      const triggerDate = atNine.getTime() > now.getTime() ? atNine
        : (task.task_date === localToday() ? new Date(now.getTime() + 60_000) : atNine);
      return { task, triggerDate };
    })
    .filter(item => item.triggerDate.getTime() > now.getTime())
    .sort((a,b) => a.triggerDate.getTime() - b.triggerDate.getTime())
    .slice(0, 50);

  for (const { task, triggerDate } of candidates) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: task.title,
        body: [task.crop_name, task.bed_name, task.description].filter(Boolean).join(' · ') || 'Запланированная работа в огороде',
        data: { app: APP_MARKER, taskId: task.id, source: 'planner' },
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
      }
    });
  }
  return candidates.length;
}

// Serialize resyncs: a rapid complete/postpone sequence must not leave duplicate alarms.
export function syncGardenReminders(tasks: readonly GardenPlannerTask[], enabled: boolean): Promise<number> {
  const next = notificationSyncQueue.catch(() => 0).then(() => performGardenReminderSync(tasks, enabled));
  notificationSyncQueue = next;
  return next;
}

export async function sendTestGardenNotification(): Promise<void> {
  await ensureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Мой огород',
      body: 'Уведомления работают. Напоминания будут приходить по выбранным задачам.',
      data: { app: APP_MARKER, test: true },
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
    },
    trigger: null
  });
}

export async function refreshGardenRemindersFromDatabase(): Promise<number> {
  const [tasks, enabled] = await Promise.all([listGardenPlannerTasks(), getGardenRemindersEnabled()]);
  return syncGardenReminders(tasks, enabled);
}