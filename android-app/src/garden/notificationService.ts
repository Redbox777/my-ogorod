import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { buildPlantingEvents, sortGardenEvents, type GardenEvent } from './calendarEngine';
import { getGardenRemindersEnabled, listCompletedGardenTasks, listGardenPlannerTasks, listPlantings, type GardenPlannerTask } from './repository';

const APP_MARKER = 'my-ogorod';
const ANDROID_CHANNEL_ID = 'garden-work';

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
      description: 'Напоминания о посадках, уходе и сборе урожая',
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

export async function syncGardenReminders(
  events: GardenEvent[],
  completedEventIds: ReadonlySet<string>,
  enabled: boolean,
  plannerTasks: readonly GardenPlannerTask[] = []
): Promise<number> {
  await cancelGardenNotifications();
  if (!enabled || !(await getGardenReminderPermission())) return 0;

  const now = new Date();
  const selectedEventIds = new Set(plannerTasks.filter(task => task.event_id && task.status !== 'completed').map(task => task.event_id as string));
  const candidates = events
    .filter(event => !completedEventIds.has(event.id) && !selectedEventIds.has(event.id))
    .map(event => {
      const [year, month, day] = event.date.split('-').map(Number);
      const triggerDate = new Date(year, month - 1, day, 9, 0, 0, 0);
      return { event, triggerDate };
    })
    .filter(item => item.triggerDate.getTime() > now.getTime())
    .sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime())
    .slice(0, 50);

  let scheduledCount = 0;
  for (const { event, triggerDate } of candidates) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: event.title,
        body: `${event.cropName} · ${event.bedName}. ${event.details}`,
        data: { app: APP_MARKER, eventId: event.id, plantingId: event.plantingId },
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
      }
    });
    scheduledCount += 1;
  }
  const taskCandidates = plannerTasks.filter(task => task.status === 'planned' || task.status === 'postponed').map(task => {
    const [year, month, day] = task.task_date.split('-').map(Number);
    const atNine = new Date(year, month - 1, day, 9, 0, 0, 0);
    // If a task is added to today's plan after 09:00, notify once shortly afterwards.
    const triggerDate = atNine.getTime() > now.getTime() ? atNine
      : (task.task_date === localToday() ? new Date(now.getTime() + 60_000) : atNine);
    return { task, triggerDate };
  }).filter(item => item.triggerDate.getTime() > now.getTime())
    .sort((a,b)=>a.triggerDate.getTime()-b.triggerDate.getTime()).slice(0,50);
  for (const { task, triggerDate } of taskCandidates) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: task.title,
        body: [task.crop_name, task.bed_name, task.description].filter(Boolean).join(' · '),
        data: { app: APP_MARKER, taskId: task.id, source: 'planner' },
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
      }
    });
    scheduledCount += 1;
  }
  return scheduledCount;
}

export async function sendTestGardenNotification(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Мой огород',
      body: 'Уведомления работают. Можно включить напоминания о работах.',
      data: { app: APP_MARKER, test: true },
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {})
    },
    trigger: null
  });
}


function localToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function refreshGardenRemindersFromDatabase(): Promise<number> {
  const [plantings, completed, enabled] = await Promise.all([
    listPlantings(),
    listCompletedGardenTasks(),
    getGardenRemindersEnabled()
  ]);
  const events = sortGardenEvents(plantings.flatMap(planting => buildPlantingEvents(
    planting,
    planting.crop_catalog_id && planting.catalog_slug ? {
      slug: planting.catalog_slug,
      category: planting.catalog_category ?? '',
      days_to_harvest_min: planting.catalog_harvest_min,
      days_to_harvest_max: planting.catalog_harvest_max,
      harvest_basis: planting.catalog_harvest_basis ?? '',
      repeat_sowing_days: planting.catalog_repeat_sowing_days
    } : null
  ))).filter(event => event.date >= localToday());
  const plannerTasks = await listGardenPlannerTasks();
  return syncGardenReminders(events, new Set(completed), enabled, plannerTasks);
}
