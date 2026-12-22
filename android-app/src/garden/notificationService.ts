// Android notification scheduling will be enabled after the notification package is added
// and permission UX is verified on a device. Calendar events remain available in-app.
export async function requestGardenReminderPermission(): Promise<boolean> {
  return false;
}

export async function scheduleGardenReminders(): Promise<number> {
  return 0;
}
