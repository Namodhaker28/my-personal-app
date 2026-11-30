export type TodoItem = {
  id: number;
  title: string;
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
  events?: {
    allComplete?: boolean;
  };
};
