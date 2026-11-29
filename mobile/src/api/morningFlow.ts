import { API_BASE_URL, USER_ID } from "../config";
import type { MorningFlowState } from "../types/morningFlow";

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

export function fetchToday() {
  return request<MorningFlowState>("/api/morning-flow/today");
}

export function toggleTask(taskId: number) {
  return request<MorningFlowState>(`/api/morning-flow/today/toggle/${taskId}`, {
    method: "PATCH",
  });
}

export function savePriorities(priorities: string[]) {
  return request<MorningFlowState>("/api/morning-flow/today/priorities", {
    method: "PATCH",
    body: JSON.stringify({ priorities }),
  });
}

export function resetToday() {
  return request<MorningFlowState>("/api/morning-flow/today/reset", {
    method: "POST",
  });
}

export function updateTheme(theme: "light" | "dark" | "system") {
  return request<MorningFlowState>("/api/morning-flow/theme", {
    method: "PATCH",
    body: JSON.stringify({ theme }),
  });
}
