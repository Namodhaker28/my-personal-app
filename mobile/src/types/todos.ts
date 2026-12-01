export type TodoKind = "daily" | "task";

export type TodoItem = {
  id: number;
  title: string;
  kind: TodoKind;
  completed: boolean;
  createdAt: string | null;
  completedAt: string | null;
};

export type TodoProgress = {
  total: number;
  completed: number;
  active: number;
  percentage: number;
  message: string;
};

export type TodoListState = {
  items: TodoItem[];
  progress: TodoProgress;
  byKind?: {
    daily: TodoProgress;
    task: TodoProgress;
  };
  dailyResetDateKey?: string | null;
  events?: {
    allComplete?: boolean;
  };
};
