const express = require("express");
const TodoList = require("../models/TodoList");

const router = express.Router();

async function getOrCreateDoc(userId) {
  let doc = await TodoList.findOne({ userId });
  if (!doc) {
    doc = await TodoList.create({ userId, nextId: 1, items: [] });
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
  return {
    items,
    progress: buildProgress(items),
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

/** Ensure every item has a unique numeric id; bump nextId past the max. */
async function repairDuplicateIds(doc) {
  if (!doc || !hasDuplicateIds(doc.items)) return doc;

  let nextId = 1;
  const repaired = (doc.items || []).map((item) => {
    const id = nextId++;
    return {
      id,
      title: item.title,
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

async function loadReadyDoc(userId) {
  const doc = await getOrCreateDoc(userId);
  return (await repairDuplicateIds(doc)) || doc;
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
    const doc = await TodoList.findOneAndUpdate(
      { userId: req.userId },
      { $pull: { items: { completed: true } } },
      { new: true }
    );
    res.json(serialize(doc || { items: [] }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to clear completed todos" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { title } = req.body || {};
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }

    await loadReadyDoc(req.userId);

    // Atomically reserve the next id, then push the item.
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
    res.json({
      ...state,
      events: {
        allComplete:
          state.progress.total > 0 &&
          state.progress.completed === state.progress.total,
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

    const { title } = req.body || {};
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }

    await loadReadyDoc(req.userId);

    const updated = await TodoList.findOneAndUpdate(
      { userId: req.userId, "items.id": todoId },
      { $set: { "items.$.title": title.trim() } },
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
