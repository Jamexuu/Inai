# Setup & Development Guide

This guide covers everything needed to install, run, build, and configure **Inai** locally. For a high-level overview of the project and its features, see [`README.md`](./README.md).

---

## Prerequisites

- **Node.js** `>= 18` (LTS recommended) and **npm**
- **Android Studio** (Android SDK, platform tools, and an emulator or physical Android device with USB debugging enabled)
- **Xcode** (macOS only, required for iOS simulator/device builds)
- **EAS CLI** *(optional, for cloud/internal builds)*:
  ```bash
  npm install -g eas-cli
  ```

> **Important Note on Native Modules:** Inai relies on native modules including `@notifee/react-native` (for offline scheduled alarms) and `expo-sqlite`. Use a **native development build** (`npm run android`, `npm run ios`, or an EAS `development` build) rather than Expo Go for full notification and alarm functionality.

---

## 1. Installation

Clone the repository and install dependencies:

```bash
git clone <repository-url>
cd Inai
npm install
```

---

## 2. Running Locally

| Command | Description |
| --- | --- |
| `npm run android` | Compiles the native Android app and launches it on a connected device or emulator (`expo run:android`). |
| `npm run ios` | Compiles the native iOS app and launches it on an iOS simulator (`expo run:ios`, macOS only). |
| `npm start` | Starts the Expo Metro bundler (`expo start`) for use with an installed development build. |
| `npm run web` | Launches the web preview (`expo start --web`). Note: native Notifee alarms are mobile-only. |
| `npm run lint` | Runs Expo ESLint checks across the codebase (`expo lint`). |

On first launch, Inai automatically:
1. Initializes the local SQLite database schema (`src/database/schema.ts`).
2. Seeds default routine meal entries if the database is empty (`src/database/seed.ts`).
3. Prompts for a display name (used in greetings and exported PDF reports).
4. Prompts for notification permissions so scheduled reminders can be delivered.

---

## 3. Project Structure

```text
Inai/
├── assets/                     # App icons, adaptive icons, and splash assets
├── src/
│   ├── app/                    # Expo Router screens and root layout
│   │   ├── _layout.tsx         # App bootstrap, DB init, onboarding & update modals
│   │   ├── index.tsx           # Today dashboard (daily medicines & sugar snapshot)
│   │   ├── explore.tsx         # Medicines list, prescription management & recent logs
│   │   ├── sugar.tsx           # Blood sugar monitor, trend graph & reminders
│   │   ├── bp.tsx              # Blood pressure monitor, trend graph & reminders
│   │   ├── history.tsx         # Unified filterable history & PDF export entry
│   │   ├── meals.tsx           # Meal routine tracking screen
│   │   └── settings.tsx        # Profile, theme switcher & notification controls
│   ├── components/             # Modals, navigation chrome & reusable UI primitives
│   │   ├── ui/                 # Cards, status badges, bar graphs, pickers & dialogs
│   │   └── *.tsx               # Add/Edit modals, PDF export, permissions & updates
│   ├── constants/              # Design tokens and light/dark theme palettes
│   ├── database/               # SQLite initialization, schema & initial seeding
│   ├── hooks/                  # Theme and color-scheme hooks
│   ├── notifications/          # INotificationProvider, Notifee provider & event handlers
│   ├── repositories/           # SQLite data-access repositories per domain entity
│   ├── services/               # Domain business logic & PDF report generation
│   ├── store/                  # Zustand lightweight app state
│   ├── types/                  # Shared domain TypeScript interfaces and unions
│   └── utils/                  # Date formatting, BP/sugar classification & grouping helpers
├── app.json                    # Expo configuration, icons & Android permissions
├── DESIGN.md                   # Visual identity, palette & accessibility guidelines
├── eas.json                    # EAS Build profiles (development, preview, production)
├── package.json                # Dependencies and npm scripts
└── tailwind.config.js          # NativeWind / Tailwind design tokens
```

---

## 4. Building with EAS

Build profiles are configured in [`eas.json`](./eas.json):

| Profile | Channel | Distribution / Artifact |
| --- | --- | --- |
| `development` | `development` | Internal Expo Development Client |
| `preview` | `preview` | Internal installable Android APK |
| `production` | `production` | Auto-incremented Android App Bundle (`.aab`) |

### Common Build Commands

```bash
# Log in to your Expo account
eas login

# Build an internal development client for Android
eas build --profile development --platform android

# Build a standalone installable APK for testing or family sharing
eas build --profile preview --platform android

# Build a production Android App Bundle (.aab)
eas build --profile production --platform android
```

> **Forking / Customizing EAS:** If you fork this project for your own Expo account, update `expo.android.package`, `expo.extra.eas.projectId`, and `expo.updates.url` in [`app.json`](./app.json) (or run `eas init`).

---

## 5. Over-the-Air (OTA) Updates

Inai is configured with `expo-updates` using the `appVersion` runtime version policy in [`app.json`](./app.json). When a new JS update is published to a build's channel, `src/components/update-restart-modal.tsx` fetches it in the background and prompts the user to restart cleanly.

```bash
# Publish an OTA update to the preview channel
eas update --channel preview --message "Describe your update"
```

---

## 6. Android Permissions & Offline Notifications

Inai declares the following Android permissions in [`app.json`](./app.json) to support reliable offline local reminders:

- `POST_NOTIFICATIONS` — Required on Android 13+ to display reminder banners.
- `SCHEDULE_EXACT_ALARM` — Enables time-critical reminders to fire on schedule.
- `RECEIVE_BOOT_COMPLETED` — Preserves scheduled notification reliability after device restarts.
- `VIBRATE` — Provides gentle vibration alongside reminder chimes.

### Verifying Reminders on Device

1. Open **Settings** inside the app (gear icon in the header).
2. Confirm **Notifications** are enabled and **Exact Alarms** are permitted.
3. Use the built-in **Test Notification** action in Settings to verify local delivery and action buttons (**Mark as Taken**, **Remind in 10m**).
4. On some Android manufacturers (e.g., Xiaomi, Samsung, Oppo, Vivo), disabling aggressive battery optimization for Inai in Android system settings further improves background alarm reliability.
