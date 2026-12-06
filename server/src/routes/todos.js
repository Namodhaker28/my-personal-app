const express = require("express");
const TodoList = require("../models/TodoList");

const router = express.Router();
const VALID_KINDS = new Set(["daily", "task", "wishlist"]);
const VALID_PRIORITIES = new Set(["none", "low", "medium", "high"]);

function normalizeKind(raw, fallback = "daily") {
  if (typeof raw !== "string") return fallback;
  const kind = raw.trim().toLowerCase();
  return VALID_KINDS.has(kind) ? kind : fallback;
}

function normalizePriority(raw, fallback = "none") {
  if (typeof raw !== "string") return fallback;
  const priority = raw.trim().toLowerCase();
  return VALID_PRIORITIES.has(priority) ? priority : fallback;
}

function hasPosition(item) {
  return typeof item.position === "number" && Number.isFinite(item.position);
}

function toPlainItem(item, overrides = {}) {
  return {
    id: item.id,
    title: item.title,
    kind: normalizeKind(item.kind, "task"),
    priority: normalizePriority(item.priority),
    position: hasPosition(item) ? item.position : undefined,
    completed: Boolean(item.completed),
    createdAt: item.createdAt || new Date(),
    completedAt: item.completedAt || null,
    ...overrides,
  };
}

function compareItems(a, b) {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  const aPos = hasPosition(a) ? a.position : Number.POSITIVE_INFINITY;
  const bPos = hasPosition(b) ? b.position : Number.POSITIVE_INFINITY;
  if (aPos !== bPos) return aPos - bPos;
  const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  return bTime - aTime;
}

async function getOrCreateDoc(userId) {
  let doc = await TodoList.findOne({ userId });
  if (!doc) {
    doc = await TodoList.create({
      userId,
      nextId: 1,
      items: [],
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
      priority: normalizePriority(item.priority),
      position: hasPosition(item) ? item.position : null,
      completed: Boolean(item.completed),
      createdAt: item.createdAt
        ? new Date(item.createdAt).toISOString()
        : null,
      completedAt: item.completedAt
        ? new Date(item.completedAt).toISOString()
        : null,
    }))
    .sort(compareItems);
}

function serialize(doc) {
  const items = serializeItems(doc.items);
  const daily = items.filter((item) => item.kind === "daily");
  const tasks = items.filter((item) => item.kind === "task");
  const wishlist = items.filter((item) => item.kind === "wishlist");

  return {
    items,
    progress: buildProgress(items),
    byKind: {
      daily: buildProgress(daily),
      task: buildProgress(tasks),
      wishlist: buildProgress(wishlist),
    },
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

function needsPositionBackfill(items) {
  return (items || []).some((item) => !hasPosition(item));
}

/** Unique ids + backfill missing kind as "task" and missing positions (legacy items). */
async function repairItems(doc) {
  if (!doc) return doc;

  const needsIdRepair = hasDuplicateIds(doc.items);
  const needsKind = needsKindBackfill(doc.items);
  const needsPosition = needsPositionBackfill(doc.items);
  if (!needsIdRepair && !needsKind && !needsPosition) return doc;

  let nextId = 1;
  const repaired = (doc.items || []).map((item) => {
    const id = needsIdRepair ? nextId++ : item.id;
    if (!needsIdRepair) nextId = Math.max(nextId, (item.id || 0) + 1);
    return toPlainItem(item, { id });
  });

  if (needsPosition) {
    [...repaired].sort(compareItems).forEach((item, index) => {
      item.position = index;
    });
  }

  return TodoList.findOneAndUpdate(
    { _id: doc._id },
    { $set: { items: repaired, nextId } },
    { new: true }
  );
}

async function loadReadyDoc(userId) {
  let doc = await getOrCreateDoc(userId);
  doc = (await repairItems(doc)) || doc;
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

router.post("/reorder", async (req, res) => {
  try {
    const rawIds = req.body?.ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ error: "ids must be a non-empty array" });
    }
    const ids = rawIds.map(parseTodoId);
    if (ids.some((id) => id == null) || new Set(ids).size !== ids.length) {
      return res.status(400).json({ error: "ids must be unique todo ids" });
    }

    const doc = await loadReadyDoc(req.userId);
    const rank = new Map(ids.map((id, index) => [id, index]));
    const fallbackRank = new Map(
      serializeItems(doc.items)
        .filter((item) => !rank.has(item.id))
        .map((item, index) => [item.id, ids.length + index])
    );

    const items = (doc.items || []).map((item) =>
      toPlainItem(item, {
        position: rank.has(item.id) ? rank.get(item.id) : fallbackRank.get(item.id),
      })
    );

    const updated = await TodoList.findOneAndUpdate(
      { _id: doc._id },
      { $set: { items } },
      { new: true }
    );

    res.json(serialize(updated || { items: [] }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to reorder todos" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { title, kind: rawKind, priority: rawPriority } = req.body || {};
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }
    const kind = normalizeKind(rawKind, "daily");
    const priority = normalizePriority(rawPriority);

    const doc = await loadReadyDoc(req.userId);
    const positions = (doc.items || []).filter(hasPosition).map((t) => t.position);
    const position = positions.length ? Math.min(...positions) - 1 : 0;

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
            priority,
            position,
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

    const { title, kind: rawKind, priority: rawPriority } = req.body || {};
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

    if (rawPriority !== undefined) {
      if (!VALID_PRIORITIES.has(String(rawPriority).trim().toLowerCase())) {
        return res.status(400).json({ error: "Invalid priority" });
      }
      $set["items.$.priority"] = normalizePriority(rawPriority);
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
