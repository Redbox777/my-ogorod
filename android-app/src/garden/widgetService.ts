import GardenSummaryWidget from '../widgets/GardenSummaryWidget';
import GardenTasksWidget from '../widgets/GardenTasksWidget';
import { getDatabase } from './database';

function localDateKey() {
  const date = new Date();
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

/**
 * Updates Android home-screen widgets from local SQLite data.
 * Widget refresh is deliberately best-effort: a widget failure must never block a garden action.
 */
export async function refreshGardenWidgets(): Promise<void> {
  try {
    const db = await getDatabase();
    const [beds, plantings, notes, tasks] = await Promise.all([
      db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM beds'),
      db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM plantings'),
      db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM garden_notes'),
      db.getAllAsync<{ title: string; crop_name: string; bed_name: string; status: string }>(
        'SELECT title,crop_name,bed_name,status FROM garden_planner_tasks WHERE task_date=? AND status IN (\'planned\',\'postponed\') ORDER BY created_at ASC LIMIT 50',
        localDateKey()
      )
    ]);

    GardenSummaryWidget.updateSnapshot({
      bedCount: beds?.count ?? 0,
      plantingCount: plantings?.count ?? 0,
      noteCount: notes?.count ?? 0,
      language: 'ru'
    });

    const first = tasks[0];
    const firstTaskTitle = first
      ? [first.title, first.crop_name, first.bed_name].filter(Boolean).join(' · ')
      : '';
    GardenTasksWidget.updateSnapshot({
      taskCount: tasks.length,
      firstTaskTitle,
      language: 'ru'
    });
  } catch (error) {
    // Widget refresh is optional and must not interrupt CRUD or backup/restore operations.
    try {
      const db = await getDatabase();
      const message = error instanceof Error ? error.name + ': ' + error.message : 'Widget refresh failed';
      await db.runAsync(
        'INSERT INTO diagnostic_logs (area,message) VALUES (?,?)',
        'widgets.refresh',
        message.slice(0, 1000)
      );
    } catch {
      // If SQLite is unavailable, preserve the primary app flow and avoid recursive logging.
    }
  }
}
