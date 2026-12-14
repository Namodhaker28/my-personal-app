const mongoose = require("mongoose");

const exerciseSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true },
    name: { type: String, required: true },
    sets: { type: String, default: "3" },
    reps: { type: String, default: "10" },
    muscleGroup: { type: String, default: "Core" },
    session: { type: String, enum: ["Morning", "Evening"], default: "Morning" },
  },
  { _id: false }
);

const dailyEntrySchema = new mongoose.Schema(
  {
    dateKey: { type: String, required: true },
    completedIds: { type: [Number], default: [] },
    /** When set, overrides the default weekly template for that day */
    customExercises: { type: [exerciseSchema], default: null },
  },
  { _id: false }
);

const workoutPlanSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    streakCount: { type: Number, default: 0 },
    lastCompletedDate: { type: String, default: null },
    days: { type: [dailyEntrySchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("WorkoutPlan", workoutPlanSchema);
