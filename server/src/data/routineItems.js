/**
 * Exact 9 morning routine items with time blocks, categories, and timer presets.
 */
const ROUTINE_ITEMS = [
  {
    id: 1,
    title: "Hydrate & Prime",
    category: "Fitness",
    timeBlock: "6:00 AM",
    description:
      "Drink a large glass of warm lemon water with soaked chia seeds right after waking up to rehydrate and kickstart digestion, then step outside for 10 minutes of morning sunlight.",
    timers: [10],
  },
  {
    id: 2,
    title: "Mobility & Posture",
    category: "Fitness",
    timeBlock: "6:15 AM",
    description:
      "Do 15–20 minutes of bodyweight movement, posture stretches, or light mobility work to wake up your muscles and joints.",
    timers: [15, 20],
  },
  {
    id: 3,
    title: "Peace of Mind Reset",
    category: "Peace of Mind",
    timeBlock: "6:35 AM",
    description:
      "Sit quietly without screens for 15 minutes—practice slow breathwork, read 10–15 pages of a book, or write down your top three priorities for the day.",
    timers: [15],
  },
  {
    id: 4,
    title: "Delay Caffeine & Prep",
    category: "Productivity",
    timeBlock: "6:50 AM",
    description:
      "Wash up, tidy your workspace, and keep your phone on silent/away from your desk before starting work.",
    timers: [],
  },
  {
    id: 5,
    title: "Timed Coffee Boost",
    category: "Productivity",
    timeBlock: "7:05 AM",
    description:
      "Have a cup of black coffee (or your preferred coffee) about 60–90 minutes after waking so it hits when your natural cortisol starts dipping, maximizing focus without an afternoon crash.",
    timers: [],
  },
  {
    id: 6,
    title: "Deep Work Sprint",
    category: "Productivity",
    timeBlock: "7:15 AM",
    description:
      "Dedicate 60–90 uninterrupted minutes to your single highest-leverage task—writing code, editing videos, studying, or building a project.",
    timers: [60, 90],
  },
  {
    id: 7,
    title: "Screen Break & Walk",
    category: "Fitness",
    timeBlock: "8:30 AM",
    description:
      "Step away from your desk, stretch your back and neck, or take a brisk 10-minute walk to reset your eyes and posture.",
    timers: [10],
  },
  {
    id: 8,
    title: "Shower & High-Protein Fuel",
    category: "Fitness",
    timeBlock: "8:40 AM",
    description:
      "Take a refreshing shower and eat a solid high-protein breakfast (such as 250 ml of milk alongside besan chilla, soya, or eggs) to support muscle recovery and steady energy.",
    timers: [],
  },
  {
    id: 9,
    title: "Chores & Errands Batch",
    category: "Productivity",
    timeBlock: "9:15 AM",
    description:
      "Knock out high-friction admin—prepping lunch, clearing your inbox, or running early errands while traffic is light—so your evening stays stress-free.",
    timers: [],
  },
];

const STREAK_THRESHOLD = 7;
const CATEGORIES = ["Fitness", "Productivity", "Peace of Mind"];

module.exports = { ROUTINE_ITEMS, STREAK_THRESHOLD, CATEGORIES };
