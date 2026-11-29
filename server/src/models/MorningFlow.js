const mongoose = require("mongoose");

const dailyEntrySchema = new mongoose.Schema(
  {
    dateKey: { type: String, required: true },
    completedIds: { type: [Number], default: [] },
    priorities: {
      type: [String],
      default: ["", "", ""],
      validate: {
        validator: (v) => Array.isArray(v) && v.length === 3,
        message: "priorities must be exactly 3 strings",
      },
    },
  },
  { _id: false }
);

const morningFlowSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    streakCount: { type: Number, default: 0 },
    lastCompletedDate: { type: String, default: null },
    theme: { type: String, enum: ["light", "dark", "system"], default: "system" },
    days: { type: [dailyEntrySchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("MorningFlow", morningFlowSchema);
