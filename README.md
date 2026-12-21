<p align="center">
  <img src="./assets/readme/hero-banner.svg" alt="Inai — Offline-first daily medicine, blood sugar, and blood pressure companion" width="100%" />
</p>

# Inai

**Offline-first maintenance medicine, blood sugar, and blood pressure companion for daily care.**

Inai is a calm, accessible React Native mobile application built for older adults managing daily maintenance medications and vitals. Designed around an offline-first SQLite database and local device reminders, Inai works reliably without an internet connection while keeping sensitive health records strictly on the device.

> For installation, local development, EAS builds, and Android notification configuration, see the **[Setup Guide](./SETUP.md)**.

---

## Story & Purpose

I originally built **Inai** for my mom to help her stay on top of her daily maintenance medicines, blood sugar checks, and blood pressure readings. Most health apps felt cluttered, clinical, or filled with small text and complex menus that made daily tracking harder than it needed to be.

After using Inai in her daily routine and seeing how comfortable and satisfied she was with it, I decided to release the project publicly so other families, caregivers, and developers can use or build upon it.

---

## Key Features

### Daily Routine Dashboard (`Today`)
- Personalized greeting and daily date header.
- Scheduled medicines grouped by routine slot (**Morning**, **Afternoon**, **Evening**, **Bedtime**).
- One-tap logging to mark doses as **Taken** or **Skipped**, with confirmation safeguards for batch skips.
- Quick view and logging access for today's blood sugar readings.

### Medication Management (`Medicines`)
- Add, edit, and remove maintenance prescriptions with dosage, intake instructions, and notes.
- Multi-slot daily scheduling with customizable reminder times and days of the week.
- Automatic local notification syncing whenever prescriptions or schedules change.

### Blood Sugar Tracking (`Sugar`)
- Log blood glucose readings (`mg/dL`) with clinical context: **Fasting**, **Before Meal**, **After Meal**, **Bedtime**, or **Random Check**.
- Automatic ADA-aligned status badges (**Low Sugar**, **Normal**, **Slightly Elevated**, **High Sugar**) pairing icons, labels, and color.
- Visual trend bar graph, paginated history, and customizable check reminders.

### Blood Pressure Tracking (`BP`)
- Record systolic/diastolic readings (`mmHg`), pulse (`bpm`), measurement arm (`left` / `right`), and notes.
- Automatic clinical categorization (**Normal**, **Elevated**, **Stage 1 High**, **Stage 2 High**, **Crisis High**).
- Visual trend bar graph, paginated history, and customizable check reminders.

### Unified History & Doctor PDF Reports (`History`)
- Consolidated, filterable, paginated timeline across medicines, blood sugar, and blood pressure logs.
- Built-in **PDF Health Report Export** (`expo-print` + `expo-sharing`) generating clean, printable doctor-visit summaries for all records or individual categories.

### Offline Local Reminders
- Local scheduled alarms powered by `@notifee/react-native` with dedicated Android channels (**Medicine**, **Meal**, **Blood Pressure**, **Blood Sugar**).
- Foreground and background notification actions (**Mark as Taken**, **Mark as Done**, **Remind in 10m**).
- Works offline, in the background, and when the phone is locked.

### Personalization & Theme
- Warm **Light Mode** (linen & ivory) and **Dark Mode** (deep warm slate) persisted locally.
- Editable profile name used in daily greetings and exported PDF reports.
- Built-in over-the-air update prompt via `expo-updates`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Expo SDK 57 (`~57.0.20`), React Native `0.86.3`, React `19.2.3` |
| **Language** | TypeScript `6.0.3` (Strict Mode) |
| **Navigation** | Expo Router (`~57.0.19`) with typed routes & custom animated bottom tab bar |
| **Styling** | NativeWind `4.2.7` & Tailwind CSS `3.4.19` |
| **Local Database** | `expo-sqlite` (`~57.0.4`) |
| **State Management** | Zustand `5.0.15` (lightweight UI/session state) |
| **Notifications** | `@notifee/react-native` `9.1.8` |
| **PDF & File Export** | `expo-print`, `expo-sharing`, `expo-file-system` |
| **Motion & Gestures** | `react-native-reanimated`, `react-native-gesture-handler` |
| **Updates & Builds** | `expo-updates`, EAS Build |

---

## Architecture

<p align="center">
  <img src="./assets/readme/architecture-diagram.svg" alt="Inai SOLID Layered Offline-First Architecture" width="100%" />
</p>

- **Offline-First & Private**: SQLite (`src/database/schema.ts`) is the single source of truth for all persistent records (`user_profiles`, `medicines`, `medicine_schedules`, `medicine_logs`, `meals`, `meal_logs`, `blood_pressure_logs`, `blood_sugar_logs`, `reminders`, and `app_settings`). No external backend or cloud account is required.
- **Decoupled Notifications**: Business services depend on the `INotificationProvider` interface rather than calling `@notifee/react-native` directly.
- **Lightweight Client State**: Zustand (`src/store/app.store.ts`) manages only session/UI state such as database readiness, refresh triggers, active theme, and user display name.

---

## Design System & Accessibility

<p align="center">
  <img src="./assets/readme/color-palette.svg" alt="Inai Warm and Accessible Color Palette" width="100%" />
</p>

Visual and interaction guidelines are documented in [`DESIGN.md`](./DESIGN.md):

- **Warm, Calm Visual Identity**: Soft warm linen/ivory surfaces, muted calming sage accents, and deep warm charcoal text—strictly **no gradients**.
- **WCAG AA Readability**: Large, legible typography, generous spacing, and high-contrast solid surfaces.
- **Multi-Cue Status Indicators**: Health and dose statuses always pair descriptive text, iconography, and color rather than relying on color alone.
- **Comfortable Touch Targets**: Minimum `44×44 px` interactive controls and subtle, purposeful transitions.

---

## Getting Started

Ready to run or build Inai locally? Follow the step-by-step instructions in **[SETUP.md](./SETUP.md)**.

---

## License

This project is licensed under the MIT License. See [`LICENSE`](./LICENSE) for details.
