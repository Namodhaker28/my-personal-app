import type { Category, MorningFlowState, RoutineItem } from "../types/morningFlow";
import type {
  TodoItem,
  TodoKind,
  TodoListState,
  TodoPriority,
  TodoProgress,
} from "../types/todos";
import type { WorkoutExercise, WorkoutPlanState } from "../types/workoutPlan";

export function buildTodoProgress(items: TodoItem[]): TodoProgress {
  const total = items.length;
  const completed = items.filter((item) => item.completed).length;
  const active = total - completed;
  const percentage = total ? Math.round((completed / total) * 100) : 0;

  let message = "Nothing on the list";
  if (total === 0) message = "Nothing on the list";
  else if (completed === 0) message = "Let's get started";
  else if (completed === total) message = "All clear";
  else if (percentage >= 70) message = "Almost there";
  else message = "Making progress";

  return { total, completed, active, percentage, message };
}

export function buildTodoByKind(items: TodoItem[]) {
  const daily = items.filter((item) => item.kind === "daily");
  const task = items.filter((item) => item.kind === "task");
  const wishlist = items.filter((item) => item.kind === "wishlist");
  return {
    daily: buildTodoProgress(daily),
    task: buildTodoProgress(task),
    wishlist: buildTodoProgress(wishlist),
  };
}

export function sortTodoItems(items: TodoItem[]): TodoItem[] {
  return [...items].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const aPos = a.position ?? Number.POSITIVE_INFINITY;
    const bPos = b.position ?? Number.POSITIVE_INFINITY;
    if (aPos !== bPos) return aPos - bPos;
    const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
    return bTime - aTime;
  });
}

export function withTodoItems(
  state: TodoListState,
  items: TodoItem[]
): TodoListState {
  const sorted = sortTodoItems(items);
  return {
    ...state,
    items: sorted,
    progress: buildTodoProgress(sorted),
    byKind: buildTodoByKind(sorted),
  };
}

export function normalizeTodoKind(kind?: TodoKind | string | null): TodoKind {
  if (kind === "task" || kind === "wishlist") return kind;
  return "daily";
}

export const TODO_KIND_ORDER: TodoKind[] = ["daily", "task", "wishlist"];

export const TODO_PRIORITY_ORDER: TodoPriority[] = ["none", "low", "medium", "high"];

export function normalizeTodoPriority(
  priority?: TodoPriority | string | null
): TodoPriority {
  if (priority === "low" || priority === "medium" || priority === "high") {
    return priority;
  }
  return "none";
}

export function nextTodoKind(kind?: TodoKind | string | null): TodoKind {
  const current = normalizeTodoKind(kind);
  const index = TODO_KIND_ORDER.indexOf(current);
  return TODO_KIND_ORDER[(index + 1) % TODO_KIND_ORDER.length];
}

export function buildWorkoutProgress(
  exercises: WorkoutExercise[],
  completedIds: number[]
): WorkoutPlanState["progress"] {
  const total = exercises.length;
  const completed = completedIds.filter((id) =>
    exercises.some((e) => e.id === id)
  ).length;
  const percentage = total ? Math.round((completed / total) * 100) : 0;

  let message = "Ready to train";
  if (completed === 0) message = "Ready to train";
  else if (percentage < 40) message = "Warming up";
  else if (percentage < 70) message = "In the zone";
  else if (percentage < 100) message = "Almost done";
  else message = "Workout crushed";

  const byGroup: Record<string, { name: string; done: number; total: number }> =
    {};
  for (const ex of exercises) {
    if (!byGroup[ex.muscleGroup]) {
      byGroup[ex.muscleGroup] = {
        name: ex.muscleGroup,
        done: 0,
        total: 0,
      };
    }
    byGroup[ex.muscleGroup].total += 1;
    if (completedIds.includes(ex.id)) byGroup[ex.muscleGroup].done += 1;
  }

  const groups = Object.values(byGroup).map((g) => ({
    ...g,
    percentage: g.total ? Math.round((g.done / g.total) * 100) : 0,
  }));

  return { completed, total, percentage, message, groups };
}

const MORNING_CATEGORIES: Category[] = [
  "Fitness",
  "Productivity",
  "Peace of Mind",
];

export function buildMorningProgress(
  routineItems: RoutineItem[],
  completedIds: number[]
): MorningFlowState["progress"] {
  const total = routineItems.length;
  const completed = completedIds.filter((id) =>
    routineItems.some((item) => item.id === id)
  ).length;
  const percentage = total ? Math.round((completed / total) * 100) : 0;

  let message = "Ready to start";
  if (completed === 0) message = "Ready to start";
  else if (completed < 4) message = "Building momentum";
  else if (completed < 7) message = "Strong morning flow";
  else if (completed < 9) message = "Almost there!";
  else message = "Morning mastered";

  const categories = MORNING_CATEGORIES.map((name) => {
    const itemsInCat = routineItems.filter((item) => item.category === name);
    const doneInCat = itemsInCat.filter((item) =>
      completedIds.includes(item.id)
    ).length;
    return {
      name,
      done: doneInCat,
      total: itemsInCat.length,
      percentage: itemsInCat.length
        ? Math.round((doneInCat / itemsInCat.length) * 100)
        : 0,
    };
  });

  return { completed, total, percentage, message, categories };
}
