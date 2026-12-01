export type Category = "Fitness" | "Productivity" | "Peace of Mind";

export type RoutineItem = {
  id: number;
  title: string;
  category: Category;
  timeBlock: string;
  description: string;
  timers: number[];
  /** When true, shown under Optional — not required for the daily streak */
  optional?: boolean;
};

export type CategoryProgress = {
  name: Category;
  done: number;
  total: number;
  percentage: number;
};

export type MorningFlowState = {
  dateKey: string;
  displayDate: string;
  completedIds: number[];
  priorities: [string, string, string] | string[];
  streakCount: number;
  lastCompletedDate: string | null;
  theme: "light" | "dark" | "system";
  progress: {
    completed: number;
    total: number;
    percentage: number;
    message: string;
    categories: CategoryProgress[];
  };
  routineItems: RoutineItem[];
  events?: {
    allComplete?: boolean;
    streakUpdated?: boolean;
  };
};
