const express = require("express");
const WorkoutPlan = require("../models/WorkoutPlan");
const {
  WEEKLY_PLAN,
  SESSIONS,
  WORKOUT_RULES,
  JOG_PROTOCOL,
  getPlanForDay,
} = require("../data/workoutPlan");

const router = express.Router();
const STREAK_THRESHOLD = 0.7; // 70% of today's exercises

function getTodayDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getYesterdayDateKey(date = new Date()) {
  const yesterday = new Date(date);
  yesterday.setDate(yesterday.getDate() - 1);
  return getTodayDateKey(yesterday);
}

function formatDisplayDate(date = new Date()) {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

async function getOrCreateDoc(userId) {
  let doc = await WorkoutPlan.findOne({ userId });
  if (!doc) {
    doc = await WorkoutPlan.create({ userId });
  }
  return doc;
}

function getOrCreateToday(doc, dateKey) {
  let day = doc.days.find((d) => d.dateKey === dateKey);
  if (!day) {
    doc.days.push({ dateKey, completedIds: [], customExercises: null });
    day = doc.days[doc.days.length - 1];
  }
  return day;
}

function touchDays(doc) {
  doc.markModified("days");
}

const LEGACY_JOG_NAMES = new Set([
  "Brisk walking warm-up",
  "Comfortable jogging",
  "Slow walking cool-down",
  "30 min cardio jogging",
]);

function jogForDay(dayIndex) {
  const km = dayIndex === 6 ? 5 : 3;
  return {
    name: `Running ${km} km`,
    sets: "1",
    reps: `${km} km`,
    muscleGroup: "Cardio",
    session: "Morning",
  };
}

function collapseLegacyJogExercises(exercises, dayIndex = new Date().getDay()) {
  const hasLegacy = exercises.some((e) => LEGACY_JOG_NAMES.has(e.name));
  if (!hasLegacy) return exercises;

  const rest = exercises.filter((e) => !LEGACY_JOG_NAMES.has(e.name));
  if (rest.some((e) => /^Running \d+ km$/.test(e.name))) {
    return rest;
  }

  const firstJog = exercises.find((e) => LEGACY_JOG_NAMES.has(e.name));
  return [
    {
      id: firstJog?.id ?? 1,
      ...jogForDay(dayIndex),
    },
    ...rest,
  ];
}

function resolveExercises(day, date = new Date()) {
  const dayIndex = date.getDay();
  if (Array.isArray(day.customExercises) && day.customExercises.length > 0) {
    return collapseLegacyJogExercises(
      day.customExercises.map((e) => ({
        id: e.id,
        name: e.name,
        sets: e.sets,
        reps: e.reps,
        muscleGroup: e.muscleGroup,
        session: e.session || "Morning",
      })),
      dayIndex
    );
  }
  return collapseLegacyJogExercises(
    getPlanForDay(dayIndex).exercises,
    dayIndex
  );
}

function buildProgress(exercises, completedIds) {
  const total = exercises.length;
  const completed = completedIds.filter((id) =>
    exercises.some((e) => e.id === id)
  ).length;
  const percentage = total ? Math.round((completed / total) * 100) : 0;

  let message = "Ready to train";
  if (completed === 0) message = "Ready to train";
  else if (percentage < 40) message = "Warming up";
  else if (percentage < 70) message = "In the zone";
  else if (percentage < 100) message = "Almost done";
  else message = "Workout crushed";

  const byGroup = {};
  for (const ex of exercises) {
    if (!byGroup[ex.muscleGroup]) {
      byGroup[ex.muscleGroup] = { name: ex.muscleGroup, done: 0, total: 0 };
    }
    byGroup[ex.muscleGroup].total += 1;
    if (completedIds.includes(ex.id)) byGroup[ex.muscleGroup].done += 1;
  }

  const groups = Object.values(byGroup).map((g) => ({
    ...g,
    percentage: g.total ? Math.round((g.done / g.total) * 100) : 0,
  }));

  return { completed, total, percentage, message, groups };
}

function evaluateStreak(doc, dateKey, completed, total) {
  const thresholdMet = total > 0 && completed / total >= STREAK_THRESHOLD;
  let streakUpdated = false;

  if (doc.lastCompletedDate) {
    const yesterdayKey = getYesterdayDateKey();
    if (
      doc.lastCompletedDate !== dateKey &&
      doc.lastCompletedDate !== yesterdayKey
    ) {
      doc.streakCount = 0;
      doc.lastCompletedDate = null;
    }
  }

  if (thresholdMet && doc.lastCompletedDate !== dateKey) {
    doc.streakCount += 1;
    doc.lastCompletedDate = dateKey;
    streakUpdated = true;
  } else if (!thresholdMet && doc.lastCompletedDate === dateKey) {
    doc.streakCount = Math.max(0, doc.streakCount - 1);
    doc.lastCompletedDate = doc.streakCount > 0 ? getYesterdayDateKey() : null;
  }

  return streakUpdated;
}

function buildWeekOverview(date = new Date()) {
  // Today first, then the rest of the week (Sun → Sat when today is Sunday)
  const today = date.getDay();
  const order = Array.from({ length: 7 }, (_, i) => (today + i) % 7);
  return order.map((dayIndex) => {
    const plan = WEEKLY_PLAN[dayIndex];
    return {
      dayIndex,
      dayName: plan.dayName,
      shortName: plan.dayName.slice(0, 3),
      focus: plan.focus,
      emoji: plan.emoji,
      durationNote: plan.durationNote,
      isRestDay: plan.isRestDay,
      exerciseCount: plan.exercises.length,
      isToday: dayIndex === date.getDay(),
    };
  });
}

function serializeState(doc, dateKey, date = new Date()) {
  const day = getOrCreateToday(doc, dateKey);
  const template = getPlanForDay(date.getDay());
  const exercises = resolveExercises(day, date);
  const progress = buildProgress(exercises, day.completedIds);

  const weekPlan = Object.fromEntries(
    Object.entries(WEEKLY_PLAN).map(([key, value]) => [
      key,
      {
        dayName: value.dayName,
        focus: value.focus,
        emoji: value.emoji,
        durationNote: value.durationNote,
        isRestDay: value.isRestDay,
        exercises: collapseLegacyJogExercises(value.exercises),
      },
    ])
  );

  return {
    dateKey,
    displayDate: formatDisplayDate(date),
    dayName: template.dayName,
    focus: template.focus,
    emoji: template.emoji,
    durationNote: template.durationNote,
    isRestDay: template.isRestDay,
    completedIds: day.completedIds,
    exercises,
    isCustomPlan: Array.isArray(day.customExercises) && day.customExercises.length > 0,
    streakCount: doc.streakCount,
    lastCompletedDate: doc.lastCompletedDate,
    progress,
    week: buildWeekOverview(date),
    weekPlan,
    jogProtocol: template.isRestDay ? [] : JOG_PROTOCOL,
    rules: WORKOUT_RULES,
    planSummary:
      "6 days/week · AM run + bands/bodyweight · PM pull-up bar + calorie burn",
  };
}

router.get("/week", (_req, res) => {
  res.json({
    week: buildWeekOverview(),
    jogProtocol: JOG_PROTOCOL,
    rules: WORKOUT_RULES,
    plan: Object.fromEntries(
      Object.entries(WEEKLY_PLAN).map(([key, value]) => [
        key,
        {
          dayName: value.dayName,
          focus: value.focus,
          emoji: value.emoji,
          durationNote: value.durationNote,
          isRestDay: value.isRestDay,
          exercises: collapseLegacyJogExercises(value.exercises),
        },
      ])
    ),
  });
});

router.get("/today", async (req, res) => {
  try {
    const userId = req.userId;
    const now = new Date();
    const dateKey = getTodayDateKey(now);
    const doc = await getOrCreateDoc(userId);

    if (doc.lastCompletedDate) {
      const yesterdayKey = getYesterdayDateKey(now);
      if (
        doc.lastCompletedDate !== dateKey &&
        doc.lastCompletedDate !== yesterdayKey
      ) {
        doc.streakCount = 0;
        doc.lastCompletedDate = null;
      }
    }

    getOrCreateToday(doc, dateKey);
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey, now));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load workout plan" });
  }
});

router.patch("/today/toggle/:exerciseId", async (req, res) => {
  try {
    const userId = req.userId;
    const exerciseId = Number(req.params.exerciseId);
    const now = new Date();
    const dateKey = getTodayDateKey(now);
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);
    const exercises = resolveExercises(day, now);

    if (!exercises.some((e) => e.id === exerciseId)) {
      return res.status(400).json({ error: "Invalid exercise id" });
    }

    const index = day.completedIds.indexOf(exerciseId);
    const wasAllCompleted =
      day.completedIds.filter((id) => exercises.some((e) => e.id === id))
        .length === exercises.length;

    if (index === -1) day.completedIds.push(exerciseId);
    else day.completedIds.splice(index, 1);

    const progress = buildProgress(exercises, day.completedIds);
    const streakUpdated = evaluateStreak(
      doc,
      dateKey,
      progress.completed,
      progress.total
    );
    touchDays(doc);
    await doc.save();

    const allComplete =
      !wasAllCompleted && progress.completed === progress.total && progress.total > 0;

    res.json({
      ...serializeState(doc, dateKey, now),
      events: { allComplete, streakUpdated },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to toggle exercise" });
  }
});

router.post("/today/reset", async (req, res) => {
  try {
    const userId = req.userId;
    const now = new Date();
    const dateKey = getTodayDateKey(now);
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);
    const exercises = resolveExercises(day, now);

    day.completedIds = [];
    evaluateStreak(doc, dateKey, 0, exercises.length);
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey, now));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to reset workout" });
  }
});

router.post("/today/exercises", async (req, res) => {
  try {
    const userId = req.userId;
    const {
      name,
      sets = "3",
      reps = "10",
      muscleGroup = "Core",
      session = "Morning",
    } = req.body || {};
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Exercise name is required" });
    }
    if (!SESSIONS.includes(session)) {
      return res.status(400).json({ error: "Session must be Morning or Evening" });
    }

    const now = new Date();
    const dateKey = getTodayDateKey(now);
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);
    const current = resolveExercises(day, now);
    const nextId = current.reduce((max, e) => Math.max(max, e.id), 0) + 1;

    const next = [
      ...current,
      {
        id: nextId,
        name: name.trim(),
        sets: String(sets),
        reps: String(reps),
        muscleGroup: String(muscleGroup),
        session,
      },
    ];
    day.customExercises = next;
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey, now));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add exercise" });
  }
});

router.delete("/today/exercises/:exerciseId", async (req, res) => {
  try {
    const userId = req.userId;
    const exerciseId = Number(req.params.exerciseId);
    const now = new Date();
    const dateKey = getTodayDateKey(now);
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);
    const current = resolveExercises(day, now);

    if (!current.some((e) => e.id === exerciseId)) {
      return res.status(400).json({ error: "Invalid exercise id" });
    }

    day.customExercises = current.filter((e) => e.id !== exerciseId);
    day.completedIds = day.completedIds.filter((id) => id !== exerciseId);
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey, now));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to remove exercise" });
  }
});

module.exports = router;
