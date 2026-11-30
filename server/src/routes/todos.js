const express = require("express");
const TodoList = require("../models/TodoList");

const router = express.Router();

async function getOrCreateDoc(userId) {
  let doc = await TodoList.findOne({ userId });
  if (!doc) {
    doc = await TodoList.create({ userId });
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

function serialize(doc) {
  const items = [...doc.items]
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

  return {
    items,
    progress: buildProgress(items),
  };
}

router.get("/", async (req, res) => {
  try {
    const doc = await getOrCreateDoc(req.userId);
    res.json(serialize(doc));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to load todos" });
  }
});

router.post("/clear-completed", async (req, res) => {
  try {
    const doc = await getOrCreateDoc(req.userId);
    doc.items = doc.items.filter((t) => !t.completed);
    doc.markModified("items");
    await doc.save();

    res.json(serialize(doc));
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

    const doc = await getOrCreateDoc(req.userId);
    const id = doc.nextId;
    doc.nextId += 1;
    doc.items.push({
      id,
      title: title.trim(),
      completed: false,
      createdAt: new Date(),
      completedAt: null,
    });
    doc.markModified("items");
    await doc.save();

    res.status(201).json(serialize(doc));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add todo" });
  }
});

router.patch("/:id/toggle", async (req, res) => {
  try {
    const todoId = Number(req.params.id);
    const doc = await getOrCreateDoc(req.userId);
    const item = doc.items.find((t) => t.id === todoId);

    if (!item) {
      return res.status(404).json({ error: "Todo not found" });
    }

    item.completed = !item.completed;
    item.completedAt = item.completed ? new Date() : null;
    doc.markModified("items");
    await doc.save();

    const state = serialize(doc);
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
    const todoId = Number(req.params.id);
    const { title } = req.body || {};
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }

    const doc = await getOrCreateDoc(req.userId);
    const item = doc.items.find((t) => t.id === todoId);

    if (!item) {
      return res.status(404).json({ error: "Todo not found" });
    }

    item.title = title.trim();
    doc.markModified("items");
    await doc.save();

    res.json(serialize(doc));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update todo" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const todoId = Number(req.params.id);
    const doc = await getOrCreateDoc(req.userId);
    const before = doc.items.length;
    doc.items = doc.items.filter((t) => t.id !== todoId);

    if (doc.items.length === before) {
      return res.status(404).json({ error: "Todo not found" });
    }

    doc.markModified("items");
    await doc.save();

    res.json(serialize(doc));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete todo" });
  }
});

module.exports = router;
