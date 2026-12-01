const express = require("express");
const TodoList = require("../models/TodoList");

const router = express.Router();
const VALID_KINDS = new Set(["daily", "task"]);

function getTodayDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeKind(raw, fallback = "daily") {
  if (typeof raw !== "string") return fallback;
  const kind = raw.trim().toLowerCase();
  return VALID_KINDS.has(kind) ? kind : fallback;
}

async function getOrCreateDoc(userId) {
  let doc = await TodoList.findOne({ userId });
  if (!doc) {
    doc = await TodoList.create({
      userId,
      nextId: 1,
      items: [],
      dailyResetDateKey: getTodayDateKey(),
    });
  }
  return doc;
}

function buildProgress(items) {
  const total = items.length;
  const completed = items.filter((item) => item.completed).length;
  const active = total - completed;
  const percentage = total ? Math.round((completed / total) * 100) : 0;

  let message = "Nothing on the list";
  if (total === 0) message = "Nothing on the list";
  else if (completed === 0) message = "Let's get started";
  else if (completed === total) message = "All clear";
  else if (percentage >= 70) message = "Almost there";
  else message = "Making progress";

  return { total, completed, active, percentage, message };
}

function serializeItems(rawItems) {
  return [...(rawItems || [])]
    .map((item) => ({
      id: item.id,
      title: item.title,
      kind: normalizeKind(item.kind, "task"),
      completed: Boolean(item.completed),
      createdAt: item.createdAt
        ? new Date(item.createdAt).toISOString()
        : null,
      completedAt: item.completedAt
        ? new Date(item.completedAt).toISOString()
        : null,
    }))
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
      return bTime - aTime;
    });
}

function serialize(doc) {
  const items = serializeItems(doc.items);
  const daily = items.filter((item) => item.kind === "daily");
  const tasks = items.filter((item) => item.kind === "task");

  return {
    items,
    progress: buildProgress(items),
    byKind: {
      daily: buildProgress(daily),
      task: buildProgress(tasks),
    },
    dailyResetDateKey: doc.dailyResetDateKey || null,
  };
}

function parseTodoId(raw) {
  const id = Number(raw);
  return Number.isFinite(id) ? id : null;
}

function hasDuplicateIds(items) {
  const seen = new Set();
  for (const item of items || []) {
    if (seen.has(item.id)) return true;
    seen.add(item.id);
  }
  return false;
}

function needsKindBackfill(items) {
  return (items || []).some(
    (item) => !item.kind || !VALID_KINDS.has(String(item.kind))
  );
}

/** Unique ids + backfill missing kind as "task" (legacy lingering items). */
async function repairItems(doc) {
  if (!doc) return doc;

  const needsIdRepair = hasDuplicateIds(doc.items);
  const needsKind = needsKindBackfill(doc.items);
  if (!needsIdRepair && !needsKind) return doc;

  let nextId = 1;
  const repaired = (doc.items || []).map((item) => {
    const id = needsIdRepair ? nextId++ : item.id;
    if (!needsIdRepair) nextId = Math.max(nextId, (item.id || 0) + 1);
    return {
      id,
      title: item.title,
      kind: normalizeKind(item.kind, "task"),
      completed: Boolean(item.completed),
      createdAt: item.createdAt || new Date(),
      completedAt: item.completedAt || null,
    };
  });

  return TodoList.findOneAndUpdate(
    { _id: doc._id },
    { $set: { items: repaired, nextId } },
    { new: true }
  );
}

/** Uncheck daily items at the start of a new local day. */
async function resetDailyIfNeeded(doc) {
  if (!doc) return doc;
  const todayKey = getTodayDateKey();
  if (doc.dailyResetDateKey === todayKey) return doc;

  const items = (doc.items || []).map((item) => {
    const kind = normalizeKind(item.kind, "task");
    if (kind !== "daily") {
      return {
        id: item.id,
        title: item.title,
        kind,
        completed: Boolean(item.completed),
        createdAt: item.createdAt || new Date(),
        completedAt: item.completedAt || null,
      };
    }
    return {
      id: item.id,
      title: item.title,
      kind: "daily",
      completed: false,
      createdAt: item.createdAt || new Date(),
      completedAt: null,
    };
  });

  return TodoList.findOneAndUpdate(
    { _id: doc._id },
    { $set: { items, dailyResetDateKey: todayKey } },
    { new: true }
  );
}

async function loadReadyDoc(userId) {
  let doc = await getOrCreateDoc(userId);
  doc = (await repairItems(doc)) || doc;
  doc = (await resetDailyIfNeeded(doc)) || doc;
  return doc;
}

router.get("/", async (req, res) => {
  try {
    const doc = await loadReadyDoc(req.userId);
    res.json(serialize(doc));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load todos" });
  }
});

router.post("/clear-completed", async (req, res) => {
  try {
    await loadReadyDoc(req.userId);
    const kind = req.body?.kind ? normalizeKind(req.body.kind) : null;

    let doc;
    if (kind) {
      doc = await TodoList.findOneAndUpdate(
        { userId: req.userId },
        { $pull: { items: { completed: true, kind } } },
        { new: true }
      );
    } else {
      doc = await TodoList.findOneAndUpdate(
        { userId: req.userId },
        { $pull: { items: { completed: true } } },
        { new: true }
      );
    }

    res.json(serialize(doc || { items: [] }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to clear completed todos" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { title, kind: rawKind } = req.body || {};
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }
    const kind = normalizeKind(rawKind, "daily");

    await loadReadyDoc(req.userId);

    const counter = await TodoList.findOneAndUpdate(
      { userId: req.userId },
      { $inc: { nextId: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    const id = Math.max(1, (counter.nextId || 1) - 1);

    const updated = await TodoList.findOneAndUpdate(
      { userId: req.userId },
      {
        $push: {
          items: {
            id,
            title: title.trim(),
            kind,
            completed: false,
            createdAt: new Date(),
            completedAt: null,
          },
        },
      },
      { new: true }
    );

    res.status(201).json(serialize(updated || { items: [] }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add todo" });
  }
});

router.patch("/:id/toggle", async (req, res) => {
  try {
    const todoId = parseTodoId(req.params.id);
    if (todoId == null) {
      return res.status(400).json({ error: "Invalid todo id" });
    }

    const doc = await loadReadyDoc(req.userId);
    const item = (doc.items || []).find((t) => t.id === todoId);
    if (!item) {
      return res.status(404).json({ error: "Todo not found" });
    }

    const completed = !item.completed;
    const updated = await TodoList.findOneAndUpdate(
      { userId: req.userId, "items.id": todoId },
      {
        $set: {
          "items.$.completed": completed,
          "items.$.completedAt": completed ? new Date() : null,
        },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: "Todo not found" });
    }

    const state = serialize(updated);
    const kind = normalizeKind(item.kind, "task");
    const kindProgress = state.byKind[kind];
    res.json({
      ...state,
      events: {
        allComplete:
          kindProgress.total > 0 &&
          kindProgress.completed === kindProgress.total,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to toggle todo" });
  }
});

router.patch("/:id", async (req, res) => {
  try {
    const todoId = parseTodoId(req.params.id);
    if (todoId == null) {
      return res.status(400).json({ error: "Invalid todo id" });
    }

    const { title, kind: rawKind } = req.body || {};
    const $set = {};

    if (title !== undefined) {
      if (!title || typeof title !== "string" || !title.trim()) {
        return res.status(400).json({ error: "Title is required" });
      }
      $set["items.$.title"] = title.trim();
    }

    if (rawKind !== undefined) {
      $set["items.$.kind"] = normalizeKind(rawKind);
    }

    if (Object.keys($set).length === 0) {
      return res.status(400).json({ error: "Nothing to update" });
    }

    await loadReadyDoc(req.userId);

    const updated = await TodoList.findOneAndUpdate(
      { userId: req.userId, "items.id": todoId },
      { $set },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: "Todo not found" });
    }

    res.json(serialize(updated));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update todo" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const todoId = parseTodoId(req.params.id);
    if (todoId == null) {
      return res.status(400).json({ error: "Invalid todo id" });
    }

    await loadReadyDoc(req.userId);

    const existing = await TodoList.findOne({
      userId: req.userId,
      "items.id": todoId,
    });
    if (!existing) {
      return res.status(404).json({ error: "Todo not found" });
    }

    const updated = await TodoList.findOneAndUpdate(
      { userId: req.userId },
      { $pull: { items: { id: todoId } } },
      { new: true }
    );

    res.json(serialize(updated || { items: [] }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete todo" });
  }
});

module.exports = router;
