# Nexora

Nexora is an offline-first React Native app for milk and dairy distribution teams.
It manages shops, suppliers, orders, inventory, invoices, crates, and account ledgers
in a single mobile workflow.

## Current Features

- Multi-business support (tenant-based data isolation)
- Shop and supplier ledgers with opening and closing balance support
- Bidirectional settlements:
	- shop owes you -> collect payment
	- you owe shop -> record payout
	- you owe supplier -> pay supplier
	- supplier owes you -> collect from supplier
- Order lifecycle: create, edit, deliver, invoice generation and sharing
- Supplier purchase records with optional invoice/doc attachment
- Inventory management with stock add/discard and low-stock thresholds
- Shop and supplier product-wise price presets
- Supplier crate movement tracking with daily summaries
- Transaction detail pages with linked order/purchase/account navigation
- Local SQLite storage for offline use

## Tech Stack

- Expo + React Native + Expo Router
- TypeScript
- SQLite (expo-sqlite)
- Zustand state management

## Prerequisites

- Node.js 18+
- npm 9+
- Expo CLI (installed via npm scripts is enough)
- Android Studio / emulator (optional)
- Expo Go app on phone (optional)

## Run Locally

```bash
npm install
npm run start
```

Then use one of:

- Press `a` in terminal to open Android
- Press `w` in terminal to open Web
- Scan QR code in Expo Go

## Useful Commands

```bash
# start dev server
npm run start

# open android
npm run android

# open web
npm run web

# type-check
npx tsc --noEmit

# build preview apk (EAS)
npm run build:apk

# build production aab (EAS)
npm run build:aab
```

## Project Structure

```text
src/
	app/           # Expo Router screens and layouts
	components/    # Reusable UI components
	db/            # SQLite initialization and migrations
	services/      # Business logic and data access
	store/         # Zustand stores
	utils/         # Formatting and invoice template helpers
```

## Data and Offline Notes

- App data is stored locally in SQLite.
- Tenant model isolates records per business account.
- Migrations are handled in startup DB initialization.

## App Integrity Guard

- Production startup now performs integrity checks before DB/app bootstrap.
- Local checks validate app identity:
	- Android package / iOS bundle id
	- EAS project id
- If checks fail, the app is blocked with an integrity-failed screen.
- Optional server verification hook is implemented in:
	- `src/services/securityService.ts`

To enable stronger validation (recommended):

- Configure a backend endpoint in `INTEGRITY_ENDPOINT` inside `src/services/securityService.ts`.
- Verify Play Integrity / Apple App Attest verdict on server and return `{ valid: true }` only for trusted builds.

## GitHub Push (Nexora)

Repository target:

- https://github.com/Himanshu-u-rai/Nexora.git

If remote is not configured yet:

```bash
git remote add origin https://github.com/Himanshu-u-rai/Nexora.git
git branch -M main
git push -u origin main
```