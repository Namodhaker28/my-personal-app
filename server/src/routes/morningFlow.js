const express = require("express");
const MorningFlow = require("../models/MorningFlow");
const {
  ROUTINE_ITEMS,
  STREAK_THRESHOLD,
  CATEGORIES,
} = require("../data/routineItems");

const router = express.Router();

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
  let doc = await MorningFlow.findOne({ userId });
  if (!doc) {
    doc = await MorningFlow.create({ userId });
  }
  return doc;
}

function getOrCreateToday(doc, dateKey) {
  let day = doc.days.find((d) => d.dateKey === dateKey);
  if (!day) {
    doc.days.push({ dateKey, completedIds: [], priorities: ["", "", ""] });
    day = doc.days[doc.days.length - 1];
  }
  return day;
}

function touchDays(doc) {
  doc.markModified("days");
}

function countEssentialCompleted(completedIds) {
  const essentialIds = new Set(
    ROUTINE_ITEMS.filter((item) => !item.optional).map((item) => item.id)
  );
  return completedIds.filter((id) => essentialIds.has(id)).length;
}

function evaluateStreak(doc, dateKey, completedIds) {
  const completedCount = Array.isArray(completedIds)
    ? countEssentialCompleted(completedIds)
    : Number(completedIds) || 0;
  const thresholdMet = completedCount >= STREAK_THRESHOLD;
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

function buildProgress(completedIds) {
  const total = ROUTINE_ITEMS.length;
  const completed = completedIds.length;
  const percentage = Math.round((completed / total) * 100);

  let message = "Ready to start";
  if (completed === 0) message = "Ready to start";
  else if (completed < 4) message = "Building momentum";
  else if (completed < 7) message = "Strong morning flow";
  else if (completed < 9) message = "Almost there!";
  else message = "Morning mastered";

  const categories = CATEGORIES.map((name) => {
    const itemsInCat = ROUTINE_ITEMS.filter((item) => item.category === name);
    const doneInCat = itemsInCat.filter((item) =>
      completedIds.includes(item.id)
    ).length;
    return {
      name,
      done: doneInCat,
      total: itemsInCat.length,
      percentage: itemsInCat.length
        ? Math.round((doneInCat / itemsInCat.length) * 100)
        : 0,
    };
  });

  return { completed, total, percentage, message, categories };
}

function serializeState(doc, dateKey) {
  const day = getOrCreateToday(doc, dateKey);
  return {
    dateKey,
    displayDate: formatDisplayDate(),
    completedIds: day.completedIds,
    priorities: day.priorities,
    streakCount: doc.streakCount,
    lastCompletedDate: doc.lastCompletedDate,
    theme: doc.theme,
    progress: buildProgress(day.completedIds),
    routineItems: ROUTINE_ITEMS,
  };
}

router.get("/routine", (_req, res) => {
  res.json({ items: ROUTINE_ITEMS, streakThreshold: STREAK_THRESHOLD });
});

router.get("/today", async (req, res) => {
  try {
    const userId = req.userId;
    const dateKey = getTodayDateKey();
    const doc = await getOrCreateDoc(userId);

    if (doc.lastCompletedDate) {
      const yesterdayKey = getYesterdayDateKey();
      if (
        doc.lastCompletedDate !== dateKey &&
        doc.lastCompletedDate !== yesterdayKey
      ) {
        doc.streakCount = 0;
        doc.lastCompletedDate = null;
        await doc.save();
      }
    }

    getOrCreateToday(doc, dateKey);
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load morning flow" });
  }
});

router.patch("/today/toggle/:taskId", async (req, res) => {
  try {
    const userId = req.userId;
    const taskId = Number(req.params.taskId);
    if (!ROUTINE_ITEMS.some((item) => item.id === taskId)) {
      return res.status(400).json({ error: "Invalid task id" });
    }

    const dateKey = getTodayDateKey();
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);

    const index = day.completedIds.indexOf(taskId);
    const wasEssentialsDone =
      countEssentialCompleted(day.completedIds) >= STREAK_THRESHOLD;

    if (index === -1) day.completedIds.push(taskId);
    else day.completedIds.splice(index, 1);

    const streakUpdated = evaluateStreak(doc, dateKey, day.completedIds);
    touchDays(doc);
    await doc.save();

    const essentialsDone =
      countEssentialCompleted(day.completedIds) >= STREAK_THRESHOLD;
    const allComplete = !wasEssentialsDone && essentialsDone;

    res.json({
      ...serializeState(doc, dateKey),
      events: {
        allComplete,
        streakUpdated,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to toggle task" });
  }
});

router.patch("/today/priorities", async (req, res) => {
  try {
    const userId = req.userId;
    const { priorities } = req.body;

    if (!Array.isArray(priorities) || priorities.length !== 3) {
      return res.status(400).json({ error: "priorities must be an array of 3 strings" });
    }

    const dateKey = getTodayDateKey();
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);
    day.priorities = priorities.map((p) => String(p ?? ""));
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to save priorities" });
  }
});

router.post("/today/reset", async (req, res) => {
  try {
    const userId = req.userId;
    const dateKey = getTodayDateKey();
    const doc = await getOrCreateDoc(userId);
    const day = getOrCreateToday(doc, dateKey);

    day.completedIds = [];
    evaluateStreak(doc, dateKey, []);
    touchDays(doc);
    await doc.save();

    res.json(serializeState(doc, dateKey));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to reset checklist" });
  }
});

router.patch("/theme", async (req, res) => {
  try {
    const userId = req.userId;
    const { theme } = req.body;
    if (!["light", "dark", "system"].includes(theme)) {
      return res.status(400).json({ error: "Invalid theme" });
    }

    const dateKey = getTodayDateKey();
    const doc = await getOrCreateDoc(userId);
    doc.theme = theme;
    await doc.save();

    res.json(serializeState(doc, dateKey));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update theme" });
  }
});

module.exports = router;
