import { API_BASE_URL, USER_ID } from "../config";
import type { WorkoutPlanState, WorkoutSession } from "../types/workoutPlan";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-user-id": USER_ID,
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
}

export function fetchTodayWorkout() {
  return request<WorkoutPlanState>("/api/workout-plan/today");
}

export function toggleExercise(exerciseId: number) {
  return request<WorkoutPlanState>(
    `/api/workout-plan/today/toggle/${exerciseId}`,
    { method: "PATCH" }
  );
}

export function resetTodayWorkout() {
  return request<WorkoutPlanState>("/api/workout-plan/today/reset", {
    method: "POST",
  });
}

export function addExercise(input: {
  name: string;
  sets?: string;
  reps?: string;
  muscleGroup?: string;
  session?: WorkoutSession;
}) {
  return request<WorkoutPlanState>("/api/workout-plan/today/exercises", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function removeExercise(exerciseId: number) {
  return request<WorkoutPlanState>(
    `/api/workout-plan/today/exercises/${exerciseId}`,
    { method: "DELETE" }
  );
}
