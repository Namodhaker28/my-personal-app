const mongoose = require("mongoose");

const todoItemSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    /** daily | task | wishlist */
    kind: {
      type: String,
      enum: ["daily", "task", "wishlist"],
      default: "daily",
    },
    /** none | low | medium | high */
    priority: {
      type: String,
      enum: ["none", "low", "medium", "high"],
      default: "none",
    },
    /** Manual sort order (ascending). No default so legacy items can be detected and backfilled. */
    position: { type: Number },
    completed: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const todoListSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    items: { type: [todoItemSchema], default: [] },
    nextId: { type: Number, default: 1 },
    /** Last dateKey when daily todos were reset */
    dailyResetDateKey: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("TodoList", todoListSchema);
