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
import { withTodoItems } from "../lib/progress";
import { colors, palette, type ThemeMode } from "../theme";
import type { TodoItem, TodoListState } from "../types/todos";

type Filter = "all" | "active" | "done";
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
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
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

  const showError = useCallback((message: string) => {
    showToast(message);
  }, [showToast]);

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

  const items = useMemo(() => {
    const all = state?.items ?? [];
    if (filter === "active") return all.filter((item) => !item.completed);
    if (filter === "done") return all.filter((item) => item.completed);
    return all;
  }, [state?.items, filter]);

  async function onAdd() {
    const title = draft.trim();
    const current = stateRef.current;
    if (!title || !current) return;

    const previous = current;
    const optimisticItem: TodoItem = {
      id: tempId.current--,
      title,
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
      request: () => addTodo(title),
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
    const willCompleteAll =
      next.progress.total > 0 &&
      next.progress.completed === next.progress.total &&
      !previous.items.find((i) => i.id === id)?.completed;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => toggleTodo(id),
      onSuccess: (data) => {
        if (data.events?.allComplete || willCompleteAll) {
          showToast("All todos done — nice work!");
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
    const result = await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => updateTodo(id, title),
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
    void result;
  }

  async function clearCompleted() {
    const current = stateRef.current;
    if (!current?.progress.completed) return;

    const previous = current;
    const next = withTodoItems(
      current,
      current.items.filter((item) => !item.completed)
    );
    setConfirm(null);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => clearCompletedTodos(),
      onSuccess: () => showToast("Completed todos cleared."),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Clear failed");
      },
    });
    endSync();
  }

  const track = dark ? colors.stone800 : colors.sand100;
  const progress = state?.progress;

  function renderItem({ item }: { item: TodoItem }) {
    const editing = editingId === item.id;
    return (
      <View
        style={[
          styles.row,
          {
            backgroundColor: p.card,
            borderColor: editing ? colors.serenity500 : p.border,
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
                  ? colors.serenity500
                  : dark
                    ? colors.stone500
                    : colors.stone300,
                backgroundColor: item.completed
                  ? colors.serenity500
                  : "transparent",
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
                <Ionicons
                  name="checkmark-circle"
                  size={22}
                  color={colors.serenity500}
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
            {progress?.message ?? "Capture what needs doing."}
          </Text>

          {progress && progress.total > 0 ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={[styles.meta, { color: p.textSoft }]}>
                  {progress.completed}/{progress.total} done
                </Text>
                <Text style={[styles.meta, { color: colors.serenity600 }]}>
                  {progress.percentage}%
                </Text>
              </View>
              <ProgressBar
                value={progress.completed}
                max={progress.total}
                color={colors.serenity500}
                trackColor={track}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Add a todo…"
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
              { opacity: draft.trim() ? (pressed ? 0.85 : 1) : 0.45 },
            ]}
            disabled={!draft.trim()}
          >
            <Ionicons name="add" size={24} color={colors.white} />
          </Pressable>
        </View>

        <View style={styles.filters}>
          {(["all", "active", "done"] as Filter[]).map((key) => {
            const active = filter === key;
            const label =
              key === "all"
                ? `All${progress ? ` (${progress.total})` : ""}`
                : key === "active"
                  ? `Active${progress ? ` (${progress.active})` : ""}`
                  : `Done${progress ? ` (${progress.completed})` : ""}`;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? colors.serenity500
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
                name="checkbox-outline"
                size={36}
                color={p.textSoft}
              />
              <Text style={[styles.emptyTitle, { color: p.text }]}>
                {filter === "done"
                  ? "No completed todos"
                  : filter === "active"
                    ? "Nothing active"
                    : "Your list is empty"}
              </Text>
              <Text style={[styles.emptyBody, { color: p.textMuted }]}>
                {filter === "all"
                  ? "Add something above to get started."
                  : "Switch filters or add a new task."}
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
    backgroundColor: colors.serenity500,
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
