import { API_BASE_URL, USER_ID } from "../config";
import type { TodoListState } from "../types/todos";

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

export function fetchTodos() {
  return request<TodoListState>("/api/todos");
}

export function addTodo(title: string) {
  return request<TodoListState>("/api/todos", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export function toggleTodo(id: number) {
  return request<TodoListState>(`/api/todos/${id}/toggle`, {
    method: "PATCH",
  });
}

export function updateTodo(id: number, title: string) {
  return request<TodoListState>(`/api/todos/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export function deleteTodo(id: number) {
  return request<TodoListState>(`/api/todos/${id}`, {
    method: "DELETE",
  });
}

export function clearCompletedTodos() {
  return request<TodoListState>("/api/todos/clear-completed", {
    method: "POST",
  });
}
