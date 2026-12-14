export type MuscleGroup =
  | "Chest"
  | "Back"
  | "Shoulders"
  | "Arms"
  | "Legs"
  | "Core"
  | "Abs"
  | "Triceps"
  | "Biceps"
  | "Cardio"
  | "Mobility"
  | "Full Body"
  | "Grip"
  | string;

export type WorkoutSession = "Morning" | "Evening";

export type WorkoutExercise = {
  id: number;
  name: string;
  sets: string;
  reps: string;
  muscleGroup: MuscleGroup;
  session?: WorkoutSession;
};

export type MuscleGroupProgress = {
  name: string;
  done: number;
  total: number;
  percentage: number;
};

export type WeekDayOverview = {
  dayIndex: number;
  dayName: string;
  shortName: string;
  focus: string;
  emoji?: string;
  durationNote?: string;
  isRestDay: boolean;
  exerciseCount: number;
  isToday: boolean;
};

export type JogStep = {
  duration: string;
  activity: string;
};

export type DayPlan = {
  dayName: string;
  focus: string;
  emoji?: string;
  durationNote?: string;
  isRestDay: boolean;
  exercises: WorkoutExercise[];
};

export type WorkoutPlanState = {
  dateKey: string;
  displayDate: string;
  dayName: string;
  focus: string;
  emoji?: string;
  durationNote?: string;
  isRestDay: boolean;
  completedIds: number[];
  exercises: WorkoutExercise[];
  isCustomPlan: boolean;
  streakCount: number;
  lastCompletedDate: string | null;
  progress: {
    completed: number;
    total: number;
    percentage: number;
    message: string;
    groups: MuscleGroupProgress[];
  };
  week: WeekDayOverview[];
  weekPlan?: Record<string, DayPlan>;
  jogProtocol?: JogStep[];
  rules?: string[];
  planSummary?: string;
  events?: {
    allComplete?: boolean;
    streakUpdated?: boolean;
  };
};
