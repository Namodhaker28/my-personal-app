/**
 * Complete 6-day workout plan, split into two sessions:
 * - Morning (outdoors / ground, no bar, ~1.5 h total): running (~30 min incl.
 *   warm-up and rest) + 35–45 min bands / bodyweight workout
 * - Evening (home, pull-up bar): first-pull-up progression + short calorie burn
 * Legs are Saturday-only. Bicep curls are in every morning (Mon–Sat).
 * Days use JS getDay() keys (0 = Sunday).
 * Hard bar days (Mon / Wed / Fri) alternate with light bar days so the
 * back, biceps, and grip recover between negative / assisted sessions.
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
  "Grip",
  "Legs",
  "Mobility",
];

const SESSIONS = ["Morning", "Evening"];

function jogExercise(km = 3) {
  return {
    name: `Running ${km} km`,
    sets: "1",
    reps: `${km} km`,
    muscleGroup: "Cardio",
  };
}

function buildDay({ morning, evening = [], km = 3 }) {
  const all = [
    ...[jogExercise(km), ...morning, COOL_DOWN].map((ex) => ({
      ...ex,
      session: "Morning",
    })),
    ...evening.map((ex) => ({ ...ex, session: "Evening" })),
  ];
  return all.map((ex, index) => ({ ...ex, id: index + 1 }));
}

const PUSH_UPS = { name: "Push-ups", sets: "3", reps: "10", muscleGroup: "Chest" };

const BICEP_CURLS = {
  name: "Bicep curls",
  sets: "3",
  reps: "12",
  muscleGroup: "Biceps",
};

const COOL_DOWN = {
  name: "Cool-down stretch (chest, shoulders, hamstrings)",
  sets: "1",
  reps: "5 min",
  muscleGroup: "Mobility",
};

const BAR_WARMUP = {
  name: "Arm circles + band pull-aparts (warm-up)",
  sets: "1",
  reps: "2 min",
  muscleGroup: "Mobility",
};

const DEAD_HANG = {
  name: "Dead hang (relaxed, full grip)",
  sets: "3",
  reps: "20–30 sec",
  muscleGroup: "Grip",
};

const SCAP_PULLS = {
  name: "Scapular pull-ups (arms straight, pull shoulders down)",
  sets: "3",
  reps: "8",
  muscleGroup: "Back",
};

const NEGATIVES = {
  name: "Negative pull-ups (jump up, lower in 5 sec)",
  sets: "3",
  reps: "3–5",
  muscleGroup: "Back",
};

const FLEXED_HANG = {
  name: "Flexed-arm hang (chin over bar)",
  sets: "3",
  reps: "10–20 sec",
  muscleGroup: "Biceps",
};

const BAND_ASSISTED = {
  name: "Band-assisted pull-ups",
  sets: "3",
  reps: "5–8",
  muscleGroup: "Back",
};

const HANGING_KNEE_RAISES = {
  name: "Hanging knee raises",
  sets: "2",
  reps: "8–10",
  muscleGroup: "Abs",
};

const CALORIE_CIRCUIT = {
  name: "Calorie burn: jumping jacks, high knees, mountain climbers (40s on / 20s off)",
  sets: "1",
  reps: "10 min",
  muscleGroup: "Cardio",
};

const BRISK_WALK = {
  name: "Brisk walk",
  sets: "1",
  reps: "15–20 min",
  muscleGroup: "Cardio",
};

const WEEKLY_PLAN = {
  0: {
    dayName: "Sunday",
    focus: "Rest & Recovery",
    isRestDay: true,
    durationNote: "Recovery day — no compulsory running or bar work",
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
    focus: "Chest + Triceps · Pull-up A",
    isRestDay: false,
    durationNote: "AM: 3 km run (~30 min) + 40 min push · PM: 20 min bar (hard) + walk",
    emoji: "🔥",
    exercises: buildDay({
      morning: [
        PUSH_UPS,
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
        {
          name: "Decline push-ups (feet on chair)",
          sets: "3",
          reps: "8",
          muscleGroup: "Chest",
        },
        { name: "Chair triceps dips", sets: "3", reps: "10", muscleGroup: "Triceps" },
        {
          name: "Resistance band triceps extension",
          sets: "3",
          reps: "12",
          muscleGroup: "Triceps",
        },
        BICEP_CURLS,
        { name: "Plank", sets: "3", reps: "30 sec", muscleGroup: "Core" },
      ],
      evening: [BAR_WARMUP, DEAD_HANG, SCAP_PULLS, NEGATIVES, BAND_ASSISTED, BRISK_WALK],
    }),
  },
  2: {
    dayName: "Tuesday",
    focus: "Abs + Core · Grip (light bar)",
    isRestDay: false,
    durationNote: "AM: 3 km run (~30 min) + 40 min core · PM: 10 min bar (light) + calorie burn",
    emoji: "🎯",
    exercises: buildDay({
      morning: [
        PUSH_UPS,
        { name: "Hollow body hold", sets: "3", reps: "20 sec", muscleGroup: "Core" },
        { name: "Crunches", sets: "3", reps: "15", muscleGroup: "Abs" },
        { name: "Leg raises", sets: "3", reps: "12", muscleGroup: "Abs" },
        { name: "Bicycle crunches", sets: "3", reps: "20", muscleGroup: "Abs" },
        { name: "Russian twists", sets: "3", reps: "20", muscleGroup: "Abs" },
        {
          name: "Side plank",
          sets: "2",
          reps: "20 sec each side",
          muscleGroup: "Core",
        },
        { name: "Plank", sets: "3", reps: "30 sec", muscleGroup: "Core" },
        BICEP_CURLS,
      ],
      evening: [DEAD_HANG, { ...SCAP_PULLS, sets: "2" }, CALORIE_CIRCUIT],
    }),
  },
  3: {
    dayName: "Wednesday",
    focus: "Shoulders + Triceps · Pull-up B",
    isRestDay: false,
    durationNote: "AM: 3 km run (~30 min) + 40 min shoulders · PM: 20 min bar (hard) + walk",
    emoji: "💪",
    exercises: buildDay({
      morning: [
        PUSH_UPS,
        {
          name: "Resistance band shoulder press",
          sets: "3",
          reps: "12",
          muscleGroup: "Shoulders",
        },
        { name: "Lateral raises", sets: "3", reps: "12", muscleGroup: "Shoulders" },
        { name: "Front raises", sets: "3", reps: "12", muscleGroup: "Shoulders" },
        {
          name: "Resistance band reverse fly",
          sets: "3",
          reps: "15",
          muscleGroup: "Shoulders",
        },
        { name: "Pike push-ups", sets: "3", reps: "8", muscleGroup: "Shoulders" },
        { name: "Triceps extensions", sets: "3", reps: "12", muscleGroup: "Triceps" },
        BICEP_CURLS,
      ],
      evening: [
        BAR_WARMUP,
        DEAD_HANG,
        FLEXED_HANG,
        BAND_ASSISTED,
        { ...NEGATIVES, sets: "2" },
        BRISK_WALK,
      ],
    }),
  },
  4: {
    dayName: "Thursday",
    focus: "Back + Biceps (bands) · Light bar",
    isRestDay: false,
    durationNote: "AM: 3 km run (~30 min) + 40 min back & biceps · PM: 10 min bar (light) + calorie burn",
    emoji: "🏋️",
    exercises: buildDay({
      morning: [
        PUSH_UPS,
        { name: "Resistance band rows", sets: "4", reps: "12", muscleGroup: "Back" },
        {
          name: "Resistance band straight-arm pulldown",
          sets: "3",
          reps: "12",
          muscleGroup: "Back",
        },
        {
          name: "Resistance band pull-aparts",
          sets: "3",
          reps: "15",
          muscleGroup: "Back",
        },
        { name: "Superman hold", sets: "3", reps: "20 sec", muscleGroup: "Back" },
        BICEP_CURLS,
        { name: "Hammer curls", sets: "3", reps: "12", muscleGroup: "Biceps" },
        { name: "Plank", sets: "2", reps: "30 sec", muscleGroup: "Core" },
      ],
      evening: [DEAD_HANG, HANGING_KNEE_RAISES, CALORIE_CIRCUIT],
    }),
  },
  5: {
    dayName: "Friday",
    focus: "Chest + Arms · Pull-up C",
    isRestDay: false,
    durationNote: "AM: 3 km run (~30 min) + 40 min chest & arms · PM: 20 min bar (hard + test) + walk",
    emoji: "🚀",
    exercises: buildDay({
      morning: [
        { ...PUSH_UPS, reps: "12" },
        { name: "Diamond push-ups", sets: "3", reps: "8", muscleGroup: "Triceps" },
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
        { name: "Chair triceps dips", sets: "3", reps: "10", muscleGroup: "Triceps" },
        { name: "Triceps extensions", sets: "3", reps: "12", muscleGroup: "Triceps" },
        BICEP_CURLS,
        { name: "Plank", sets: "3", reps: "40 sec", muscleGroup: "Core" },
      ],
      evening: [
        BAR_WARMUP,
        SCAP_PULLS,
        {
          name: "Pull-up attempt — 1 max-effort try (log your best)",
          sets: "1",
          reps: "Max",
          muscleGroup: "Back",
        },
        NEGATIVES,
        FLEXED_HANG,
        BRISK_WALK,
      ],
    }),
  },
  6: {
    dayName: "Saturday",
    focus: "Legs · Easy hang",
    isRestDay: false,
    durationNote: "AM: 5 km run (~40 min) + 40 min legs · PM: 5 min hang + easy walk",
    emoji: "🦵",
    exercises: buildDay({
      km: 5,
      morning: [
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
          sets: "3",
          reps: "8 each leg",
          muscleGroup: "Legs",
        },
        { name: "Calf raises", sets: "3", reps: "15", muscleGroup: "Legs" },
        { name: "Wall sit", sets: "2", reps: "30 sec", muscleGroup: "Legs" },
        BICEP_CURLS,
        { name: "Plank", sets: "2", reps: "30 sec", muscleGroup: "Core" },
      ],
      evening: [{ ...DEAD_HANG, sets: "2" }, BRISK_WALK],
    }),
  },
};

const WORKOUT_RULES = [
  "Morning (~1.5 h): ~30 min running incl. warm-up and rest, then a 35–45 min workout.",
  "Run 3 km Mon–Fri, 5 km on Saturday (leg day).",
  "Evening: pull-up bar work — hard on Mon / Wed / Fri, light on Tue / Thu / Sat.",
  "Legs are Saturday-only — keep other days upper, push, pull, or core.",
  "Push-ups and bicep curls are daily (Mon–Sat) — build arm size consistently.",
  "Negatives: jump or step up to chin-over-bar, then lower as slowly as you can (aim for 5 sec).",
  "Band-assisted pull-ups: loop the band over the bar under one knee or foot; use a thinner band as you get stronger.",
  "Progress weekly: add 5 sec to hangs, 1 rep to negatives, or a lighter band.",
  "Friday test: when you can do 3×5 slow negatives and a 20 sec flexed-arm hang, the first pull-up is close.",
  "Rest 45–60 seconds between morning sets; 60–90 seconds between bar sets.",
  "Maintain correct form rather than rushing repetitions.",
  "If elbows or shoulders hurt, skip negatives and curls that day and only do dead hangs.",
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
  SESSIONS,
  WORKOUT_RULES,
  JOG_PROTOCOL,
  getPlanForDay,
};
