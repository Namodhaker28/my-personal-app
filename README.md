# My Personal App

Personal daily tools built for how you want them — React Native (Expo) + Node.js + MongoDB.

## Stack

| Layer | Tech |
|---|---|
| Mobile | Expo / React Native (TypeScript) |
| API | Node.js + Express |
| Database | MongoDB (Mongoose) |

## First tool: Morning Flow

Interactive 6:00 AM checklist with:

- 9 routine steps (Fitness / Productivity / Peace of Mind)
- Progress + category bars
- Top 3 priorities (auto-saved)
- Built-in focus timers
- Streaks (7/9 steps = streak day)
- Light / dark theme
- Midnight daily reset

## Setup

### 1. MongoDB

```bash
# if not already running locally
mongod --dbpath ./ .mongo-data
# or use your existing MongoDB service
```

Default URI: `mongodb://127.0.0.1:27017/my-personal-app`

### 2. API

```bash
cd server
cp .env.example .env   # already present if you cloned this scaffold
npm install
npm run dev
```

API: `http://localhost:4000`  
Health: `GET /health`  
Morning Flow: `GET /api/morning-flow/today`

### 3. Mobile

```bash
cd mobile
npm install
npm start
```

Then open iOS Simulator, Android Emulator, or Expo Go.

**Physical device:** set your Mac’s LAN IP:

```bash
EXPO_PUBLIC_API_HOST=192.168.x.x npm start
```

## Project layout

```
/
  mobile/          Expo React Native app
  server/          Express + MongoDB API
  package.json     Root scripts
```

## API overview

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/morning-flow/today` | Load today's state |
| PATCH | `/api/morning-flow/today/toggle/:taskId` | Check / uncheck a step |
| PATCH | `/api/morning-flow/today/priorities` | Save Top 3 |
| POST | `/api/morning-flow/today/reset` | Reset today's checklist |
| PATCH | `/api/morning-flow/theme` | Persist theme preference |
| GET | `/api/todos` | Load todo list (`daily` + `task`) |
| POST | `/api/todos` | Add a todo (`title`, optional `kind`) |
| PATCH | `/api/todos/:id/toggle` | Check / uncheck |
| PATCH | `/api/todos/:id` | Rename or move kind |
| DELETE | `/api/todos/:id` | Delete a todo |
| POST | `/api/todos/clear-completed` | Remove finished todos (optional `kind`) |

Personal single-user mode uses `USER_ID` / `x-user-id` (default: `personal`).
# my-personal-app
