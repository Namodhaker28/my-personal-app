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
import * as Haptics from "expo-haptics";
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

type StatusFilter = "all" | "active" | "done";
type ConfirmState =
  | { type: "delete"; item: TodoItem }
  | { type: "clear" }
  | null;

export function TodoListScreen() {
  const systemScheme = useColorScheme();
  const themeMode: ThemeMode = systemScheme === "dark" ? "dark" : "light";
  const p = palette(themeMode);
  const dark = themeMode === "dark";
  const { syncing, beginSync, endSync } = useSyncing();

  const [state, setState] = useState<TodoListState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<TodoKind>("daily");
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tempId = useRef(-1);
  const stateRef = useRef<TodoListState | null>(null);
  const savingRef = useRef(false);
  const editDraftRef = useRef("");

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

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await fetchTodos();
      setState(data);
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
    };
  }, [load]);

  const kindProgress = useMemo(() => {
    if (!state) return null;
    if (state.byKind?.[kind]) return state.byKind[kind];
    const scoped = state.items.filter(
      (item) => normalizeTodoKind(item.kind) === kind
    );
    const total = scoped.length;
    const completed = scoped.filter((item) => item.completed).length;
    return {
      total,
      completed,
      active: total - completed,
      percentage: total ? Math.round((completed / total) * 100) : 0,
      message:
        kind === "daily"
          ? total
            ? "Today’s checklist"
            : "No daily todos yet"
          : total
            ? "Longer-running work"
            : "No open tasks yet",
    };
  }, [state, kind]);

  const items = useMemo(() => {
    const all = (state?.items ?? []).filter(
      (item) => normalizeTodoKind(item.kind) === kind
    );
    if (filter === "active") return all.filter((item) => !item.completed);
    if (filter === "done") return all.filter((item) => item.completed);
    return all;
  }, [state?.items, filter, kind]);

  const dailyCount = state?.byKind?.daily?.active ?? 0;
  const taskCount = state?.byKind?.task?.active ?? 0;

  async function onAdd() {
    const title = draft.trim();
    const current = stateRef.current;
    if (!title || !current) return;

    const previous = current;
    const optimisticItem: TodoItem = {
      id: tempId.current--,
      title,
      kind,
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    const next = withTodoItems(current, [optimisticItem, ...current.items]);

    setDraft("");
    setFilter("all");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();

    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => addTodo(title, kind),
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
    const toggled = previous.items.find((i) => i.id === id);
    const scoped = next.items.filter(
      (item) =>
        normalizeTodoKind(item.kind) ===
        normalizeTodoKind(toggled?.kind ?? kind)
    );
    const willCompleteAll =
      scoped.length > 0 &&
      scoped.every((item) => item.completed) &&
      !(toggled?.completed ?? false);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => toggleTodo(id),
      onSuccess: (data) => {
        if (data.events?.allComplete || willCompleteAll) {
          showToast(
            kind === "daily"
              ? "Daily list complete — nice work!"
              : "All tasks done — nice work!"
          );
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

  async function onMoveKind(item: TodoItem) {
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
          nextKind === "daily" ? "Moved to Daily." : "Moved to Tasks."
        ),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Move failed");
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
    if (!current || !kindProgress?.completed) return;

    const previous = current;
    const next = withTodoItems(
      current,
      current.items.filter(
        (item) =>
          !(item.completed && normalizeTodoKind(item.kind) === kind)
      )
    );
    setConfirm(null);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => clearCompletedTodos(kind),
      onSuccess: () =>
        showToast(
          kind === "daily"
            ? "Completed daily todos cleared."
            : "Completed tasks cleared."
        ),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Clear failed");
      },
    });
    endSync();
  }

  const track = dark ? colors.stone800 : colors.sand100;
  const accent = kind === "daily" ? colors.amber500 : colors.serenity500;
  const accentText = kind === "daily" ? colors.amber600 : colors.serenity600;

  function renderItem({ item }: { item: TodoItem }) {
    const editing = editingId === item.id;
    const itemKind = normalizeTodoKind(item.kind);
    return (
      <View
        style={[
          styles.row,
          {
            backgroundColor: p.card,
            borderColor: editing ? accent : p.border,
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
                  ? accent
                  : dark
                    ? colors.stone500
                    : colors.stone300,
                backgroundColor: item.completed ? accent : "transparent",
                opacity: editing ? 0.45 : 1,
              },
            ]}
          >
            {item.completed ? (
              <Ionicons name="checkmark" size={14} color={colors.white} />
            ) : null}
          </View>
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
                <Ionicons name="checkmark-circle" size={22} color={accent} />
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => onMoveKind(item)}
                hitSlop={8}
                style={styles.actionHit}
                accessibilityLabel={
                  itemKind === "daily" ? "Move to Tasks" : "Move to Daily"
                }
              >
                <Ionicons
                  name={itemKind === "daily" ? "trail-sign-outline" : "sunny-outline"}
                  size={18}
                  color={p.textSoft}
                />
              </Pressable>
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
            <Text style={[styles.eyebrow, { color: accentText }]}>
              {kind === "daily" ? "Today" : "Backlog"}
            </Text>
            <SyncBadge visible={syncing} accent={accent} />
          </View>
          <Text style={[styles.title, { color: p.text }]}>Todo List</Text>
          <Text style={[styles.subtitle, { color: p.textMuted }]}>
            {kind === "daily"
              ? "Short checklist for today — resets each morning."
              : "Longer work that stays until you finish it."}
          </Text>

          <View style={styles.kindTabs}>
            {(
              [
                {
                  key: "daily" as const,
                  label: "Daily",
                  count: dailyCount,
                  icon: "sunny-outline" as const,
                },
                {
                  key: "task" as const,
                  label: "Tasks",
                  count: taskCount,
                  icon: "trail-sign-outline" as const,
                },
              ] as const
            ).map((tab) => {
              const active = kind === tab.key;
              const tabAccent =
                tab.key === "daily" ? colors.amber500 : colors.serenity500;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => {
                    setKind(tab.key);
                    setFilter("all");
                    setEditingId(null);
                  }}
                  style={[
                    styles.kindTab,
                    {
                      backgroundColor: active
                        ? tabAccent
                        : dark
                          ? colors.stone800
                          : colors.sand100,
                    },
                  ]}
                >
                  <Ionicons
                    name={tab.icon}
                    size={14}
                    color={active ? colors.white : p.textMuted}
                  />
                  <Text
                    style={[
                      styles.kindTabText,
                      { color: active ? colors.white : p.textMuted },
                    ]}
                  >
                    {tab.label}
                    {tab.count > 0 ? ` · ${tab.count}` : ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {kindProgress && kindProgress.total > 0 ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={[styles.meta, { color: p.textSoft }]}>
                  {kindProgress.completed}/{kindProgress.total} done
                </Text>
                <Text style={[styles.meta, { color: accentText }]}>
                  {kindProgress.percentage}%
                </Text>
              </View>
              <ProgressBar
                value={kindProgress.completed}
                max={kindProgress.total}
                color={accent}
                trackColor={track}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={
              kind === "daily" ? "Add a daily todo…" : "Add a longer task…"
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
              { backgroundColor: accent },
              { opacity: draft.trim() ? (pressed ? 0.85 : 1) : 0.45 },
            ]}
            disabled={!draft.trim()}
          >
            <Ionicons name="add" size={24} color={colors.white} />
          </Pressable>
        </View>

        <View style={styles.filters}>
          {(["all", "active", "done"] as StatusFilter[]).map((key) => {
            const active = filter === key;
            const label =
              key === "all"
                ? `All${kindProgress ? ` (${kindProgress.total})` : ""}`
                : key === "active"
                  ? `Active${kindProgress ? ` (${kindProgress.active})` : ""}`
                  : `Done${kindProgress ? ` (${kindProgress.completed})` : ""}`;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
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
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.white : p.textMuted },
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
              <Ionicons
                name={kind === "daily" ? "sunny-outline" : "trail-sign-outline"}
                size={36}
                color={p.textSoft}
              />
              <Text style={[styles.emptyTitle, { color: p.text }]}>
                {filter === "done"
                  ? kind === "daily"
                    ? "No completed dailies"
                    : "No completed tasks"
                  : filter === "active"
                    ? kind === "daily"
                      ? "No active dailies"
                      : "No active tasks"
                    : kind === "daily"
                      ? "No daily todos yet"
                      : "No longer tasks yet"}
              </Text>
              <Text style={[styles.emptyBody, { color: p.textMuted }]}>
                {kind === "daily"
                  ? "Add today’s quick checklist above."
                  : "Park bigger work here so it doesn’t get lost."}
              </Text>
            </View>
          }
          ListFooterComponent={
            kindProgress && kindProgress.completed > 0 ? (
              <Pressable
                onPress={() => setConfirm({ type: "clear" })}
                style={styles.clearBtn}
              >
                <Text style={[styles.clearText, { color: accentText }]}>
                  Clear completed ({kindProgress.completed})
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
                  ? `Remove ${kindProgress?.completed ?? 0} finished ${
                      kind === "daily" ? "daily todo" : "task"
                    }${(kindProgress?.completed ?? 0) === 1 ? "" : "s"}.`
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
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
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
  kindTabs: {
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
  },
  kindTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
  kindTabText: {
    fontSize: 13,
    fontWeight: "700",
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
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 24,
    marginTop: 18,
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
    marginBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  filterText: {
    fontSize: 12,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 24,
    paddingTop: 8,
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
  checkHit: {
    padding: 2,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  titleHit: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 22,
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
  actionHit: {
    padding: 4,
  },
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
