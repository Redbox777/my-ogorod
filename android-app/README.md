# Мой огород — Android

Native Android application built with React Native, Expo SDK 58 and TypeScript.

## Implemented
- Expo Router with a five-item bottom navigation: Home, Garden, Calendar, Diary, More.
- Local SQLite database with schema migration; no account or mandatory network connection.
- Beds and plantings CRUD, crop catalog, calculated calendar events and local reminders.
- Diary notes CRUD.
- Display name preference.
- JSON backup export and restore for beds, crops, crop catalog, plantings, completed calendar tasks, settings and diary notes.
- Local diagnostic journal and SQLite health check.
- Home dashboard with live local counts, today's calculated tasks and navigation shortcuts.

## Setup
Node.js 22.13+.

```bash
cd android-app
npm install
npx expo install --check
npm run typecheck
npx expo start
```

## Important validation
CI verifies dependency compatibility, TypeScript and release APK compilation. A successful cloud build does not replace installation and interaction testing on a physical Android device.

The previous PWA remains in `my-ogorod-v1/` on `main`. Do not merge this Android branch into `main` as part of routine Android development.
