-- Historical schema fixture; canonicalized from the database.ts source snapshot in manifest.json.
-- Schema fixture only: not a production migration script or a binary user database.
PRAGMA foreign_keys = ON;
CREATE TABLE beds (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE crops (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, normalized_name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE crop_catalog (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL, sowing_method TEXT NOT NULL, days_to_harvest_min INTEGER, days_to_harvest_max INTEGER, harvest_basis TEXT NOT NULL, sowing_depth_cm TEXT NOT NULL, plant_spacing_cm TEXT NOT NULL, row_spacing_cm TEXT NOT NULL, sunlight TEXT NOT NULL, watering TEXT NOT NULL, soil TEXT NOT NULL, harvest TEXT NOT NULL, repeat_sowing_days INTEGER, care_notes TEXT NOT NULL);
CREATE TABLE plantings (id INTEGER PRIMARY KEY AUTOINCREMENT, bed_id INTEGER NOT NULL, crop_id INTEGER NOT NULL, variety TEXT, planted_on TEXT NOT NULL, quantity TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), crop_catalog_id INTEGER REFERENCES crop_catalog(id) ON DELETE SET NULL, planting_method TEXT NOT NULL DEFAULT 'sowing', FOREIGN KEY (bed_id) REFERENCES beds(id) ON DELETE CASCADE, FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE RESTRICT);
CREATE INDEX idx_plantings_bed_id ON plantings(bed_id);
CREATE INDEX idx_plantings_planted_on ON plantings(planted_on);
CREATE INDEX idx_crop_catalog_category ON crop_catalog(category);
CREATE INDEX idx_plantings_crop_catalog_id ON plantings(crop_catalog_id);
CREATE TABLE garden_task_completions (event_id TEXT PRIMARY KEY, planting_id INTEGER NOT NULL, event_date TEXT NOT NULL, title TEXT NOT NULL, completed_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (planting_id) REFERENCES plantings(id) ON DELETE CASCADE);
CREATE TABLE app_settings (setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL);
CREATE TABLE garden_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE diagnostic_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, area TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE garden_planner_tasks (id TEXT PRIMARY KEY NOT NULL, source TEXT NOT NULL CHECK (source IN ('recommendation','manual')), event_id TEXT, planting_id INTEGER, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', crop_name TEXT NOT NULL DEFAULT '', bed_name TEXT NOT NULL DEFAULT '', task_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','completed','postponed')), created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (planting_id) REFERENCES plantings(id) ON DELETE SET NULL);
CREATE UNIQUE INDEX idx_planner_event_unique ON garden_planner_tasks(event_id) WHERE event_id IS NOT NULL;
CREATE INDEX idx_planner_date_status ON garden_planner_tasks(task_date, status);
ALTER TABLE crop_catalog ADD COLUMN temperature TEXT;
ALTER TABLE crop_catalog ADD COLUMN diseases TEXT;
ALTER TABLE crop_catalog ADD COLUMN pests TEXT;
ALTER TABLE crop_catalog ADD COLUMN companions TEXT;
ALTER TABLE crop_catalog ADD COLUMN rotation TEXT;
PRAGMA user_version = 8;
