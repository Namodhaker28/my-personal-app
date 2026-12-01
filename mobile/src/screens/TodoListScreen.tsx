import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import * as Haptics from "expo-haptics";
import { fetchToday, savePriorities } from "../api/morningFlow";
import {
  addTodo,
  clearCompletedTodos,
  deleteTodo,
  fetchTodos,
  toggleTodo,
  updateTodo,
} from "../api/todos";
import { ProgressBar } from "../components/ProgressBar";
import { SectionLoader, SyncBadge } from "../components/SectionLoader";
import { useSyncing } from "../hooks/useSyncing";
import { optimisticUpdate } from "../lib/optimistic";
import { normalizeTodoKind, withTodoItems } from "../lib/progress";
import { colors, palette, type ThemeMode } from "../theme";
import type { TodoItem, TodoKind, TodoListState } from "../types/todos";

type KindFilter = "all" | TodoKind;
type StatusFilter = "all" | "active" | "done";
type ConfirmState =
  | { type: "delete"; item: TodoItem }
  | { type: "clear" }
  | null;
type IconName = ComponentProps<typeof Ionicons>["name"];

const KIND_META: Record<
  TodoKind,
  { label: string; short: string; icon: IconName; accent: string; soft: string }
> = {
  daily: {
    label: "Daily",
    short: "Today",
    icon: "sunny",
    accent: colors.amber500,
    soft: colors.amber100,
  },
  task: {
    label: "Task",
    short: "Longer",
    icon: "flag",
    accent: colors.serenity500,
    soft: colors.serenity100,
  },
};

export function TodoListScreen() {
  const systemScheme = useColorScheme();
  const themeMode: ThemeMode = systemScheme === "dark" ? "dark" : "light";
  const p = palette(themeMode);
  const dark = themeMode === "dark";
  const { syncing, beginSync, endSync } = useSyncing();

  const [state, setState] = useState<TodoListState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createKind, setCreateKind] = useState<TodoKind>("daily");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [priorities, setPriorities] = useState<string[]>(["", "", ""]);
  const [prioritySaveLabel, setPrioritySaveLabel] = useState("Auto-saved");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tempId = useRef(-1);
  const stateRef = useRef<TodoListState | null>(null);
  const savingRef = useRef(false);
  const editDraftRef = useRef("");
  const priorityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPrioritiesRef = useRef<string[] | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    editDraftRef.current = editDraft;
  }, [editDraft]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const showError = useCallback(
    (message: string) => {
      showToast(message);
    },
    [showToast]
  );

  const flushPriorities = useCallback(async () => {
    const next = pendingPrioritiesRef.current;
    if (!next) return;
    pendingPrioritiesRef.current = null;
    if (priorityDebounceRef.current) {
      clearTimeout(priorityDebounceRef.current);
      priorityDebounceRef.current = null;
    }

    setPrioritySaveLabel("Saving…");
    beginSync();
    try {
      const data = await savePriorities(next);
      if (pendingPrioritiesRef.current) {
        // Newer draft typed while request was in flight — keep it.
        setPriorities([...pendingPrioritiesRef.current]);
      } else {
        setPriorities([...(data.priorities || ["", "", ""])].slice(0, 3));
        setPrioritySaveLabel("Auto-saved");
      }
    } catch {
      setPrioritySaveLabel("Save failed — retrying");
      pendingPrioritiesRef.current = next;
      if (priorityDebounceRef.current) clearTimeout(priorityDebounceRef.current);
      priorityDebounceRef.current = setTimeout(() => {
        void flushPriorities();
      }, 5000);
    } finally {
      endSync();
    }
  }, [beginSync, endSync]);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [todos, morning] = await Promise.all([
        fetchTodos(),
        fetchToday().catch(() => null),
      ]);
      setState(todos);
      if (morning?.priorities) {
        setPriorities([...(morning.priorities || ["", "", ""])].slice(0, 3));
        setPrioritySaveLabel("Auto-saved");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (priorityDebounceRef.current) clearTimeout(priorityDebounceRef.current);
      const pending = pendingPrioritiesRef.current;
      if (pending) {
        pendingPrioritiesRef.current = null;
        void savePriorities(pending).catch(() => {});
      }
    };
  }, [load]);

  function onPriorityChange(index: number, value: string) {
    const next = [...priorities];
    next[index] = value;
    while (next.length < 3) next.push("");
    pendingPrioritiesRef.current = next.slice(0, 3);
    setPriorities(next.slice(0, 3));
    setPrioritySaveLabel("Waiting 5s…");
    if (priorityDebounceRef.current) clearTimeout(priorityDebounceRef.current);
    priorityDebounceRef.current = setTimeout(() => {
      void flushPriorities();
    }, 5000);
  }

  const progress = useMemo(() => {
    if (!state) return null;
    if (kindFilter === "all") return state.progress;
    return (
      state.byKind?.[kindFilter] ?? {
        total: 0,
        completed: 0,
        active: 0,
        percentage: 0,
        message: "Nothing on the list",
      }
    );
  }, [state, kindFilter]);

  const items = useMemo(() => {
    let list = state?.items ?? [];
    if (kindFilter !== "all") {
      list = list.filter(
        (item) => normalizeTodoKind(item.kind) === kindFilter
      );
    }
    if (statusFilter === "active") list = list.filter((item) => !item.completed);
    if (statusFilter === "done") list = list.filter((item) => item.completed);
    return list;
  }, [state?.items, kindFilter, statusFilter]);

  const dailyActive = state?.byKind?.daily?.active ?? 0;
  const taskActive = state?.byKind?.task?.active ?? 0;
  const createMeta = KIND_META[createKind];

  async function onAdd() {
    const title = draft.trim();
    const current = stateRef.current;
    if (!title || !current) return;

    const previous = current;
    const optimisticItem: TodoItem = {
      id: tempId.current--,
      title,
      kind: createKind,
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    const next = withTodoItems(current, [optimisticItem, ...current.items]);

    setDraft("");
    setStatusFilter("all");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();

    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => addTodo(title, createKind),
      onError: (err) => {
        setDraft(title);
        showError(err instanceof Error ? err.message : "Add failed");
      },
    });
    endSync();
  }

  async function onToggle(id: number) {
    const current = stateRef.current;
    if (!current || editingId != null) return;

    const previous = current;
    const nextItems = current.items.map((item) => {
      if (item.id !== id) return item;
      const completed = !item.completed;
      return {
        ...item,
        completed,
        completedAt: completed ? new Date().toISOString() : null,
      };
    });
    const next = withTodoItems(current, nextItems);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => toggleTodo(id),
      onSuccess: (data) => {
        if (data.events?.allComplete) {
          showToast("List complete — nice work!");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      },
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Toggle failed");
      },
    });
    endSync();
  }

  async function onDelete(id: number) {
    const current = stateRef.current;
    if (!current) return;

    const previous = current;
    const next = withTodoItems(
      current,
      current.items.filter((item) => item.id !== id)
    );

    if (editingId === id) {
      setEditingId(null);
      setEditDraft("");
    }
    setConfirm(null);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => deleteTodo(id),
      onSuccess: () => showToast("Todo deleted."),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Delete failed");
      },
    });
    endSync();
  }

  async function onCycleKind(item: TodoItem) {
    const current = stateRef.current;
    if (!current) return;
    const nextKind: TodoKind =
      normalizeTodoKind(item.kind) === "daily" ? "task" : "daily";

    const previous = current;
    const next = withTodoItems(
      current,
      current.items.map((row) =>
        row.id === item.id ? { ...row, kind: nextKind } : row
      )
    );

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => updateTodo(item.id, { kind: nextKind }),
      onSuccess: () =>
        showToast(
          nextKind === "daily" ? "Marked as Daily." : "Marked as Task."
        ),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Update failed");
      },
    });
    endSync();
  }

  function startEdit(item: TodoItem) {
    savingRef.current = false;
    setEditingId(item.id);
    setEditDraft(item.title);
    editDraftRef.current = item.title;
  }

  function cancelEdit() {
    savingRef.current = false;
    setEditingId(null);
    setEditDraft("");
  }

  async function saveEdit() {
    if (savingRef.current) return;
    const id = editingId;
    const current = stateRef.current;
    if (id == null || !current) return;

    const title = editDraftRef.current.trim();
    if (!title) {
      showError("Todo title can’t be empty.");
      return;
    }

    const existing = current.items.find((item) => item.id === id);
    if (existing && existing.title === title) {
      setEditingId(null);
      setEditDraft("");
      return;
    }

    savingRef.current = true;
    const previous = current;
    const next = withTodoItems(
      current,
      current.items.map((item) => (item.id === id ? { ...item, title } : item))
    );

    setEditingId(null);
    setEditDraft("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => updateTodo(id, { title }),
      onSuccess: () => showToast("Todo updated."),
      onError: (err) => {
        setEditingId(id);
        setEditDraft(title);
        editDraftRef.current = title;
        showError(err instanceof Error ? err.message : "Update failed");
      },
    });
    endSync();
    savingRef.current = false;
  }

  async function clearCompleted() {
    const current = stateRef.current;
    if (!current || !progress?.completed) return;

    const previous = current;
    const clearKind = kindFilter === "all" ? undefined : kindFilter;
    const next = withTodoItems(
      current,
      current.items.filter((item) => {
        if (!item.completed) return true;
        if (!clearKind) return false;
        return normalizeTodoKind(item.kind) !== clearKind;
      })
    );
    setConfirm(null);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => clearCompletedTodos(clearKind),
      onSuccess: () => showToast("Completed todos cleared."),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Clear failed");
      },
    });
    endSync();
  }

  const track = dark ? colors.stone800 : colors.sand100;

  function renderItem({ item }: { item: TodoItem }) {
    const editing = editingId === item.id;
    const itemKind = normalizeTodoKind(item.kind);
    const meta = KIND_META[itemKind];

    return (
      <View
        style={[
          styles.row,
          {
            backgroundColor: p.card,
            borderColor: editing ? meta.accent : p.border,
            opacity: item.completed && !editing ? 0.72 : 1,
          },
        ]}
      >
        <Pressable
          onPress={() => onToggle(item.id)}
          hitSlop={8}
          style={styles.checkHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.completed }}
          disabled={editing}
        >
          <View
            style={[
              styles.checkbox,
              {
                borderColor: item.completed
                  ? meta.accent
                  : dark
                    ? colors.stone500
                    : colors.stone300,
                backgroundColor: item.completed ? meta.accent : "transparent",
                opacity: editing ? 0.45 : 1,
              },
            ]}
          >
            {item.completed ? (
              <Ionicons name="checkmark" size={14} color={colors.white} />
            ) : null}
          </View>
        </Pressable>

        <Pressable
          onPress={() => onCycleKind(item)}
          hitSlop={6}
          style={[
            styles.kindSign,
            {
              backgroundColor: dark ? `${meta.accent}33` : meta.soft,
            },
          ]}
          accessibilityLabel={`Type ${meta.label}. Tap to switch.`}
        >
          <Ionicons name={meta.icon} size={14} color={meta.accent} />
        </Pressable>

        {editing ? (
          <TextInput
            value={editDraft}
            onChangeText={(value) => {
              editDraftRef.current = value;
              setEditDraft(value);
            }}
            style={[styles.editInput, { color: p.text, borderColor: p.border }]}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={saveEdit}
            blurOnSubmit
            placeholderTextColor={p.textSoft}
          />
        ) : (
          <Pressable
            style={styles.titleHit}
            onPress={() => onToggle(item.id)}
            onLongPress={() => startEdit(item)}
          >
            <Text
              style={[
                styles.itemTitle,
                {
                  color: p.text,
                  textDecorationLine: item.completed ? "line-through" : "none",
                },
              ]}
              numberOfLines={3}
            >
              {item.title}
            </Text>
            <Text style={[styles.kindCaption, { color: meta.accent }]}>
              {meta.label}
            </Text>
          </Pressable>
        )}

        <View style={styles.actions}>
          {editing ? (
            <>
              <Pressable
                onPress={cancelEdit}
                hitSlop={8}
                style={styles.actionHit}
                accessibilityLabel="Cancel edit"
              >
                <Ionicons name="close" size={20} color={p.textSoft} />
              </Pressable>
              <Pressable
                onPress={saveEdit}
                hitSlop={8}
                style={styles.actionHit}
                accessibilityLabel="Save todo"
              >
                <Ionicons
                  name="checkmark-circle"
                  size={22}
                  color={meta.accent}
                />
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => startEdit(item)}
                hitSlop={8}
                style={styles.actionHit}
                accessibilityLabel="Edit todo"
              >
                <Ionicons name="create-outline" size={18} color={p.textSoft} />
              </Pressable>
              <Pressable
                onPress={() => setConfirm({ type: "delete", item })}
                hitSlop={8}
                style={styles.actionHit}
                accessibilityLabel="Delete todo"
              >
                <Ionicons name="trash-outline" size={18} color={p.textSoft} />
              </Pressable>
            </>
          )}
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top"]}>
        <View style={styles.centered}>
          <SectionLoader section="todos" dark={dark} />
        </View>
      </SafeAreaView>
    );
  }

  if (error && !state) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top"]}>
        <View style={styles.centered}>
          <Text style={[styles.errorText, { color: p.text }]}>{error}</Text>
          <Pressable
            onPress={() => {
              setLoading(true);
              load();
            }}
            style={styles.retryBtn}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={8}
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Text style={[styles.eyebrow, { color: colors.serenity600 }]}>
              Tasks
            </Text>
            <SyncBadge visible={syncing} accent={colors.serenity500} />
          </View>
          <Text style={[styles.title, { color: p.text }]}>Todo List</Text>
          <Text style={[styles.subtitle, { color: p.textMuted }]}>
            One list — mark Daily or Task when you add something.
          </Text>

          <View
            style={[
              styles.priorityCard,
              { backgroundColor: p.card, borderColor: p.border },
            ]}
          >
            <View style={styles.priorityHeader}>
              <View style={styles.priorityTitleRow}>
                <View style={styles.priorityBadge}>
                  <Text style={styles.priorityBadgeText}>3</Text>
                </View>
                <Text style={[styles.priorityHeading, { color: p.text }]}>
                  Today's Top 3 Priorities
                </Text>
              </View>
              <Text
                style={[
                  styles.priorityStatus,
                  {
                    color:
                      prioritySaveLabel === "Auto-saved"
                        ? p.textSoft
                        : prioritySaveLabel.startsWith("Save failed")
                          ? colors.rose300
                          : colors.amber600,
                  },
                ]}
              >
                {prioritySaveLabel}
              </Text>
            </View>
            {[0, 1, 2].map((idx) => (
              <View key={idx} style={styles.priorityRow}>
                <Text style={[styles.priorityNum, { color: p.textSoft }]}>
                  {idx + 1}.
                </Text>
                <TextInput
                  value={priorities[idx] || ""}
                  onChangeText={(v) => onPriorityChange(idx, v)}
                  onBlur={() => {
                    if (pendingPrioritiesRef.current) void flushPriorities();
                  }}
                  placeholder={
                    idx === 0
                      ? "Main deep work goal..."
                      : idx === 1
                        ? "Second key outcome..."
                        : "Personal / health win..."
                  }
                  placeholderTextColor={p.textSoft}
                  style={[
                    styles.priorityInput,
                    {
                      backgroundColor: dark ? colors.sand950 : colors.sand50,
                      borderColor: p.border,
                      color: p.text,
                    },
                  ]}
                />
              </View>
            ))}
          </View>

          {progress && progress.total > 0 ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={[styles.meta, { color: p.textSoft }]}>
                  {progress.completed}/{progress.total} done
                  {kindFilter !== "all"
                    ? ` · ${KIND_META[kindFilter].label}`
                    : ""}
                </Text>
                <Text style={[styles.meta, { color: colors.serenity600 }]}>
                  {progress.percentage}%
                </Text>
              </View>
              <ProgressBar
                value={progress.completed}
                max={progress.total}
                color={
                  kindFilter === "daily"
                    ? colors.amber500
                    : kindFilter === "task"
                      ? colors.serenity500
                      : colors.serenity500
                }
                trackColor={track}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.composerBlock}>
          <View style={styles.createKindRow}>
            {(["daily", "task"] as TodoKind[]).map((key) => {
              const meta = KIND_META[key];
              const active = createKind === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setCreateKind(key)}
                  style={[
                    styles.createKindChip,
                    {
                      backgroundColor: active
                        ? meta.accent
                        : dark
                          ? colors.stone800
                          : colors.sand100,
                    },
                  ]}
                >
                  <Ionicons
                    name={meta.icon}
                    size={14}
                    color={active ? colors.white : meta.accent}
                  />
                  <Text
                    style={[
                      styles.createKindText,
                      { color: active ? colors.white : p.textMuted },
                    ]}
                  >
                    {meta.label}
                  </Text>
                  <Text
                    style={[
                      styles.createKindHint,
                      {
                        color: active
                          ? "rgba(255,255,255,0.8)"
                          : p.textSoft,
                      },
                    ]}
                  >
                    {meta.short}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={
                createKind === "daily"
                  ? "Add a daily todo…"
                  : "Add a longer task…"
              }
              placeholderTextColor={p.textSoft}
              style={[
                styles.input,
                {
                  backgroundColor: p.card,
                  borderColor: p.border,
                  color: p.text,
                },
              ]}
              returnKeyType="done"
              onSubmitEditing={onAdd}
              blurOnSubmit={false}
            />
            <Pressable
              onPress={onAdd}
              style={({ pressed }) => [
                styles.addBtn,
                { backgroundColor: createMeta.accent },
                { opacity: draft.trim() ? (pressed ? 0.85 : 1) : 0.45 },
              ]}
              disabled={!draft.trim()}
            >
              <Ionicons name="add" size={24} color={colors.white} />
            </Pressable>
          </View>
        </View>

        <View style={styles.filters}>
          {(
            [
              { key: "all" as const, label: "All", count: state?.progress.active },
              {
                key: "daily" as const,
                label: "Daily",
                count: dailyActive,
                icon: KIND_META.daily.icon,
              },
              {
                key: "task" as const,
                label: "Task",
                count: taskActive,
                icon: KIND_META.task.icon,
              },
            ] as const
          ).map((chip) => {
            const active = kindFilter === chip.key;
            const accent =
              chip.key === "daily"
                ? colors.amber500
                : chip.key === "task"
                  ? colors.serenity500
                  : colors.serenity500;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setKindFilter(chip.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? accent
                      : dark
                        ? colors.stone800
                        : colors.sand100,
                  },
                ]}
              >
                {"icon" in chip && chip.icon ? (
                  <Ionicons
                    name={chip.icon}
                    size={12}
                    color={active ? colors.white : accent}
                  />
                ) : null}
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.white : p.textMuted },
                  ]}
                >
                  {chip.label}
                  {typeof chip.count === "number" && chip.count > 0
                    ? ` ${chip.count}`
                    : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.statusFilters}>
          {(["all", "active", "done"] as StatusFilter[]).map((key) => {
            const active = statusFilter === key;
            const label =
              key === "all" ? "Any status" : key === "active" ? "Open" : "Done";
            return (
              <Pressable
                key={key}
                onPress={() => setStatusFilter(key)}
                style={[
                  styles.statusChip,
                  {
                    borderColor: active ? colors.serenity500 : p.border,
                    backgroundColor: active
                      ? dark
                        ? "#0c4a6e55"
                        : colors.serenity50
                      : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    { color: active ? colors.serenity600 : p.textSoft },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="checkbox-outline" size={36} color={p.textSoft} />
              <Text style={[styles.emptyTitle, { color: p.text }]}>
                Nothing here
              </Text>
              <Text style={[styles.emptyBody, { color: p.textMuted }]}>
                Pick Daily or Task above, then add something to the list.
              </Text>
            </View>
          }
          ListFooterComponent={
            progress && progress.completed > 0 ? (
              <Pressable
                onPress={() => setConfirm({ type: "clear" })}
                style={styles.clearBtn}
              >
                <Text style={[styles.clearText, { color: colors.serenity600 }]}>
                  Clear completed ({progress.completed})
                </Text>
              </Pressable>
            ) : undefined
          }
        />

        {toast ? (
          <View style={[styles.toast, { backgroundColor: colors.slate900 }]}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}

        <Modal
          visible={confirm != null}
          transparent
          animationType="fade"
          onRequestClose={() => setConfirm(null)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setConfirm(null)}
            />
            <View
              style={[
                styles.modalCard,
                { backgroundColor: p.card, borderColor: p.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: p.text }]}>
                {confirm?.type === "clear" ? "Clear completed?" : "Delete todo?"}
              </Text>
              <Text style={[styles.modalBody, { color: p.textMuted }]}>
                {confirm?.type === "clear"
                  ? `Remove ${progress?.completed ?? 0} finished todo${
                      (progress?.completed ?? 0) === 1 ? "" : "s"
                    }${
                      kindFilter !== "all"
                        ? ` from ${KIND_META[kindFilter].label}`
                        : ""
                    }.`
                  : confirm?.type === "delete"
                    ? confirm.item.title
                    : ""}
              </Text>
              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalBtn, { borderColor: p.border }]}
                  onPress={() => setConfirm(null)}
                >
                  <Text style={[styles.modalBtnText, { color: p.text }]}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.modalBtn, styles.modalDanger]}
                  onPress={() => {
                    if (confirm?.type === "delete") onDelete(confirm.item.id);
                    else if (confirm?.type === "clear") clearCompleted();
                  }}
                >
                  <Text style={[styles.modalBtnText, { color: colors.white }]}>
                    {confirm?.type === "clear" ? "Clear" : "Delete"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 15,
    lineHeight: 21,
  },
  priorityCard: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
  },
  priorityHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  priorityTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  priorityBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.serenity100,
    alignItems: "center",
    justifyContent: "center",
  },
  priorityBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.serenity600,
  },
  priorityHeading: {
    fontSize: 14,
    fontWeight: "800",
  },
  priorityStatus: {
    fontSize: 11,
    fontWeight: "600",
  },
  priorityRow: {
    marginBottom: 8,
  },
  priorityNum: {
    position: "absolute",
    left: 12,
    top: 12,
    zIndex: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  priorityInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingLeft: 28,
    paddingRight: 12,
    fontSize: 14,
  },
  progressBlock: {
    marginTop: 16,
    gap: 8,
  },
  progressMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  meta: {
    fontSize: 12,
    fontWeight: "600",
  },
  composerBlock: {
    paddingHorizontal: 24,
    marginTop: 18,
    gap: 10,
  },
  createKindRow: {
    flexDirection: "row",
    gap: 8,
  },
  createKindChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
  createKindText: {
    fontSize: 13,
    fontWeight: "700",
  },
  createKindHint: {
    fontSize: 11,
    fontWeight: "600",
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 10,
    fontSize: 16,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  filters: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 24,
    marginTop: 14,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  filterText: {
    fontSize: 12,
    fontWeight: "700",
  },
  statusFilters: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 24,
    marginTop: 10,
    marginBottom: 4,
  },
  statusChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 40,
    flexGrow: 1,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
    gap: 10,
  },
  checkHit: { padding: 2 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  kindSign: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  titleHit: { flex: 1, gap: 2 },
  itemTitle: {
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 22,
  },
  kindCaption: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  editInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 8 : 4,
    fontSize: 16,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  actionHit: { padding: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "#00000066",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 8,
  },
  modalBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalDanger: {
    backgroundColor: "#BE123C",
    borderColor: "#BE123C",
  },
  modalBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  empty: {
    alignItems: "center",
    paddingTop: 48,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginTop: 4,
  },
  emptyBody: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  clearBtn: {
    alignItems: "center",
    paddingVertical: 16,
  },
  clearText: {
    fontSize: 13,
    fontWeight: "700",
  },
  errorText: {
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.serenity500,
  },
  retryText: {
    color: colors.white,
    fontWeight: "700",
  },
  toast: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 24,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  toastText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
});
