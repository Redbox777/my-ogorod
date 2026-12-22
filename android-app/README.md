# Мой огород — Android

Native Android-first application built with React Native, Expo and TypeScript.

## Current implementation

- Expo Router navigation and Russian-language screens.
- Local SQLite database stored on the device as `my-ogorod.db`.
- Beds: create, list, edit and delete.
- Crops: created automatically and reused by normalized name.
- Plantings: create, list, edit and delete; each planting is linked to a bed and a crop.
- Planting dates are validated in YYYY-MM-DD format.
- Calendar tab lists saved planting dates.
- Deleting a bed also deletes its plantings; crop reference rows are retained.
- No account, server or internet connection is required for garden data.

## Local setup

Use Node.js 22.13 or newer for Expo SDK 58.

```bash
cd android-app
npm install
npx expo install --check
npm run typecheck
npx expo start
```

If Expo reports dependency mismatches, run `npx expo install --fix` and commit the updated package manifest / lockfile.

## Next implementation milestones

1. Add culture catalog management and richer crop reference data.
2. Add planting-derived care and harvest estimates, repeat harvests and repeat sowing.
3. Add local notifications and backup export/import.
4. Add Open-Meteo weather integration with local cache.

The previous PWA in `my-ogorod-v1/` is retained unchanged as a reference. This folder is the separate native Android application.
