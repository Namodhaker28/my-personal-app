export type TodoKind = "daily" | "task" | "wishlist";

export type TodoPriority = "none" | "low" | "medium" | "high";

export type TodoItem = {
  id: number;
  title: string;
  kind: TodoKind;
  priority: TodoPriority;
  position: number | null;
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
    wishlist: TodoProgress;
  };
  events?: {
    allComplete?: boolean;
  };
};
