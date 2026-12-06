/**
 * Complete 6-day workout plan:
 * Running (3 km most days, 5 km Saturday) + home workout (bands / bodyweight)
 * Legs are Saturday-only. Days use JS getDay() keys (0 = Sunday).
 */
const MUSCLE_GROUPS = [
  "Cardio",
  "Full Body",
  "Chest",
  "Triceps",
  "Back",
  "Biceps",
  "Abs",
  "Core",
  "Shoulders",
  "Arms",
  "Legs",
  "Mobility",
];

function jogExercise(km = 3) {
  return {
    name: `Running ${km} km`,
    sets: "1",
    reps: `${km} km`,
    muscleGroup: "Cardio",
  };
}

function withJog(exercises, km = 3) {
  const all = [jogExercise(km), ...exercises];
  return all.map((ex, index) => ({ ...ex, id: index + 1 }));
}

const WEEKLY_PLAN = {
  0: {
    dayName: "Sunday",
    focus: "Rest & Recovery",
    isRestDay: true,
    durationNote: "Recovery day — no compulsory running",
    emoji: "🧘",
    exercises: [
      {
        id: 1,
        name: "No compulsory running — complete rest",
        sets: "1",
        reps: "All day",
        muscleGroup: "Mobility",
      },
      {
        id: 2,
        name: "Relax and recover",
        sets: "1",
        reps: "All day",
        muscleGroup: "Mobility",
      },
      {
        id: 3,
        name: "Gentle stretching or walking (optional)",
        sets: "1",
        reps: "10–20 min",
        muscleGroup: "Mobility",
      },
      {
        id: 4,
        name: "Adequate sleep and hydration",
        sets: "1",
        reps: "All day",
        muscleGroup: "Mobility",
      },
    ],
  },
  1: {
    dayName: "Monday",
    focus: "Upper + Core",
    isRestDay: false,
    durationNote: "3 km run + 30 min workout",
    emoji: "🔥",
    exercises: withJog([
      { name: "Push-ups", sets: "3", reps: "10", muscleGroup: "Chest" },
      { name: "Resistance band rows", sets: "3", reps: "12", muscleGroup: "Back" },
      { name: "Shoulder press", sets: "2", reps: "12", muscleGroup: "Shoulders" },
      { name: "Bicep curls", sets: "3", reps: "12", muscleGroup: "Arms" },
      { name: "Triceps extensions", sets: "2", reps: "12", muscleGroup: "Arms" },
      { name: "Plank", sets: "2", reps: "30 sec", muscleGroup: "Core" },
    ]),
  },
  2: {
    dayName: "Tuesday",
    focus: "Chest + Triceps",
    isRestDay: false,
    durationNote: "3 km run + 30 min workout",
    emoji: "💪",
    exercises: withJog([
      { name: "Push-ups", sets: "3", reps: "10", muscleGroup: "Chest" },
      {
        name: "Resistance band chest press",
        sets: "3",
        reps: "12",
        muscleGroup: "Chest",
      },
      {
        name: "Resistance band chest fly",
        sets: "3",
        reps: "12",
        muscleGroup: "Chest",
      },
      { name: "Chair triceps dips", sets: "2", reps: "10", muscleGroup: "Triceps" },
      {
        name: "Resistance band triceps extension",
        sets: "3",
        reps: "12",
        muscleGroup: "Triceps",
      },
      { name: "Bicep curls", sets: "3", reps: "12", muscleGroup: "Arms" },
    ]),
  },
  3: {
    dayName: "Wednesday",
    focus: "Back + Biceps",
    isRestDay: false,
    durationNote: "3 km run + 30 min workout",
    emoji: "🏋️",
    exercises: withJog([
      { name: "Push-ups", sets: "3", reps: "10", muscleGroup: "Chest" },
      { name: "Resistance band rows", sets: "3", reps: "12", muscleGroup: "Back" },
      {
        name: "Resistance band bicep curls",
        sets: "3",
        reps: "12",
        muscleGroup: "Biceps",
      },
      {
        name: "Resistance band pull-aparts",
        sets: "3",
        reps: "15",
        muscleGroup: "Back",
      },
      { name: "Superman hold", sets: "3", reps: "20 sec", muscleGroup: "Back" },
      { name: "Hammer curls", sets: "2", reps: "12", muscleGroup: "Biceps" },
    ]),
  },
  4: {
    dayName: "Thursday",
    focus: "Abs + Core",
    isRestDay: false,
    durationNote: "3 km run + 30 min workout",
    emoji: "🎯",
    exercises: withJog([
      { name: "Push-ups", sets: "3", reps: "10", muscleGroup: "Chest" },
      { name: "Crunches", sets: "3", reps: "15", muscleGroup: "Abs" },
      { name: "Leg raises", sets: "3", reps: "12", muscleGroup: "Abs" },
      { name: "Plank", sets: "3", reps: "30 sec", muscleGroup: "Core" },
      { name: "Bicycle crunches", sets: "3", reps: "20", muscleGroup: "Abs" },
      { name: "Mountain climbers", sets: "2", reps: "20", muscleGroup: "Core" },
      { name: "Bicep curls", sets: "3", reps: "12", muscleGroup: "Arms" },
    ]),
  },
  5: {
    dayName: "Friday",
    focus: "Shoulders + Arms",
    isRestDay: false,
    durationNote: "3 km run + 30 min workout",
    emoji: "💪",
    exercises: withJog([
      { name: "Push-ups", sets: "3", reps: "10", muscleGroup: "Chest" },
      {
        name: "Resistance band shoulder press",
        sets: "3",
        reps: "12",
        muscleGroup: "Shoulders",
      },
      { name: "Lateral raises", sets: "3", reps: "12", muscleGroup: "Shoulders" },
      { name: "Front raises", sets: "2", reps: "12", muscleGroup: "Shoulders" },
      { name: "Bicep curls", sets: "3", reps: "12", muscleGroup: "Arms" },
      { name: "Triceps extensions", sets: "3", reps: "12", muscleGroup: "Arms" },
    ]),
  },
  6: {
    dayName: "Saturday",
    focus: "Legs",
    isRestDay: false,
    durationNote: "5 km run + 30 min leg workout",
    emoji: "🦵",
    exercises: withJog(
      [
        { name: "Squats", sets: "3", reps: "15", muscleGroup: "Legs" },
        {
          name: "Reverse lunges",
          sets: "3",
          reps: "10 each leg",
          muscleGroup: "Legs",
        },
        { name: "Glute bridges", sets: "3", reps: "15", muscleGroup: "Legs" },
        {
          name: "Bulgarian split squats",
          sets: "2",
          reps: "8 each leg",
          muscleGroup: "Legs",
        },
        { name: "Calf raises", sets: "3", reps: "15", muscleGroup: "Legs" },
        { name: "Wall sit", sets: "2", reps: "30 sec", muscleGroup: "Legs" },
        { name: "Plank", sets: "2", reps: "30 sec", muscleGroup: "Core" },
      ],
      5
    ),
  },
};

const WORKOUT_RULES = [
  "Warm up for 3–5 minutes before resistance exercises.",
  "Run 3 km on Mon–Fri; Saturday is 5 km + leg day.",
  "Legs are Saturday-only — keep other days upper, pull, push, or core.",
  "Push-ups and bicep curls are daily on non-leg days — build arm size consistently.",
  "Rest 30–60 seconds between sets.",
  "Start with lighter resistance and increase gradually.",
  "Maintain correct form rather than rushing repetitions.",
  "If you're new to exercise, start with 2 sets per exercise and build up.",
  "Stop if you experience sharp pain, dizziness, or unusual breathlessness.",
];

const JOG_PROTOCOL = [
  { duration: "Mon–Fri", activity: "Running 3 km" },
  { duration: "Saturday", activity: "Running 5 km" },
];

function getPlanForDay(dayIndex = new Date().getDay()) {
  return WEEKLY_PLAN[dayIndex] || WEEKLY_PLAN[0];
}

module.exports = {
  WEEKLY_PLAN,
  MUSCLE_GROUPS,
  WORKOUT_RULES,
  JOG_PROTOCOL,
  getPlanForDay,
};
