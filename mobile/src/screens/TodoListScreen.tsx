import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
import {
  addTodo,
  clearCompletedTodos,
  deleteTodo,
  fetchTodos,
  reorderTodos,
  toggleTodo,
  updateTodo,
} from "../api/todos";
import { ProgressBar } from "../components/ProgressBar";
import { SectionLoader, SyncBadge } from "../components/SectionLoader";
import { useSyncing } from "../hooks/useSyncing";
import { optimisticUpdate } from "../lib/optimistic";
import {
  TODO_KIND_ORDER,
  TODO_PRIORITY_ORDER,
  nextTodoKind,
  normalizeTodoKind,
  normalizeTodoPriority,
  withTodoItems,
} from "../lib/progress";
import { colors, palette, type ThemeMode } from "../theme";
import type {
  TodoItem,
  TodoKind,
  TodoListState,
  TodoPriority,
} from "../types/todos";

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
  wishlist: {
    label: "Wishlist",
    short: "Later",
    icon: "gift",
    accent: colors.sage500,
    soft: colors.sage100,
  },
};

const PRIORITY_META: Record<TodoPriority, { label: string; color: string }> = {
  none: { label: "None", color: colors.stone400 },
  low: { label: "Low", color: colors.serenity500 },
  medium: { label: "Medium", color: colors.amber500 },
  high: { label: "High", color: "#BE123C" },
};

function kindAccent(kind: KindFilter) {
  if (kind === "daily") return colors.amber500;
  if (kind === "task") return colors.serenity500;
  if (kind === "wishlist") return colors.sage500;
  return colors.serenity500;
}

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
  const [kindFilter, setKindFilter] = useState<KindFilter>("daily");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editKind, setEditKind] = useState<TodoKind>("daily");
  const [editPriority, setEditPriority] = useState<TodoPriority>("none");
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
      setState(await fetchTodos());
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
  const wishlistActive = state?.byKind?.wishlist?.active ?? 0;
  const createMeta = KIND_META[createKind];

  async function onAdd() {
    const title = draft.trim();
    const current = stateRef.current;
    if (!title || !current) return;

    const previous = current;
    const positions = current.items
      .map((item) => item.position)
      .filter((pos): pos is number => typeof pos === "number");
    const optimisticItem: TodoItem = {
      id: tempId.current--,
      title,
      kind: createKind,
      priority: "none",
      position: positions.length ? Math.min(...positions) - 1 : 0,
      completed: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    const next = withTodoItems(current, [optimisticItem, ...current.items]);

    setDraft("");
    setKindFilter(createKind);
    setStatusFilter("active");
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
    const nextKind = nextTodoKind(item.kind);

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
        showToast(`Moved to ${KIND_META[nextKind].label}.`),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Update failed");
      },
    });
    endSync();
  }

  /** Swap with the visible neighbour; only within the same open/done group since done items always sort last. */
  async function onMove(item: TodoItem, direction: -1 | 1) {
    const current = stateRef.current;
    if (!current) return;

    const index = items.findIndex((row) => row.id === item.id);
    const neighbor = items[index + direction];
    if (index < 0 || !neighbor || neighbor.completed !== item.completed) return;

    const indexed = current.items.map((row, i) => ({ ...row, position: i }));
    const ownPos = indexed.find((row) => row.id === item.id)?.position;
    const neighborPos = indexed.find((row) => row.id === neighbor.id)?.position;
    if (ownPos == null || neighborPos == null) return;

    const previous = current;
    const next = withTodoItems(
      current,
      indexed.map((row) => {
        if (row.id === item.id) return { ...row, position: neighborPos };
        if (row.id === neighbor.id) return { ...row, position: ownPos };
        return row;
      })
    );

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () =>
        reorderTodos(next.items.filter((row) => row.id > 0).map((row) => row.id)),
      onError: (err) => {
        showError(err instanceof Error ? err.message : "Reorder failed");
      },
    });
    endSync();
  }

  function startEdit(item: TodoItem) {
    savingRef.current = false;
    setEditingId(item.id);
    setEditDraft(item.title);
    setEditKind(normalizeTodoKind(item.kind));
    setEditPriority(normalizeTodoPriority(item.priority));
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

    const kind = editKind;
    const priority = editPriority;
    const existing = current.items.find((item) => item.id === id);
    const changes: { title?: string; kind?: TodoKind; priority?: TodoPriority } = {};
    if (!existing || existing.title !== title) changes.title = title;
    if (!existing || normalizeTodoKind(existing.kind) !== kind) changes.kind = kind;
    if (!existing || normalizeTodoPriority(existing.priority) !== priority) {
      changes.priority = priority;
    }
    if (Object.keys(changes).length === 0) {
      setEditingId(null);
      setEditDraft("");
      return;
    }

    savingRef.current = true;
    const previous = current;
    const next = withTodoItems(
      current,
      current.items.map((item) =>
        item.id === id ? { ...item, title, kind, priority } : item
      )
    );

    setEditingId(null);
    setEditDraft("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => updateTodo(id, changes),
      onSuccess: () =>
        showToast(
          changes.kind && kindFilter !== "all" && changes.kind !== kindFilter
            ? `Moved to ${KIND_META[kind].label}.`
            : "Todo updated."
        ),
      onError: (err) => {
        setEditingId(id);
        setEditDraft(title);
        setEditKind(kind);
        setEditPriority(priority);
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

  function renderEditor(item: TodoItem, index: number) {
    const meta = KIND_META[editKind];
    const above = items[index - 1];
    const below = items[index + 1];
    const canMoveUp = Boolean(above && above.completed === item.completed);
    const canMoveDown = Boolean(below && below.completed === item.completed);
    const chipIdle = dark ? colors.stone800 : colors.sand100;

    return (
      <View
        style={[
          styles.editCard,
          { backgroundColor: p.card, borderColor: meta.accent },
        ]}
      >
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

        <Text style={[styles.editLabel, { color: p.textSoft }]}>List</Text>
        <View style={styles.editChips}>
          {TODO_KIND_ORDER.map((key) => {
            const kindMeta = KIND_META[key];
            const active = editKind === key;
            return (
              <Pressable
                key={key}
                onPress={() => setEditKind(key)}
                style={[
                  styles.editChip,
                  { backgroundColor: active ? kindMeta.accent : chipIdle },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <Ionicons
                  name={kindMeta.icon}
                  size={12}
                  color={active ? colors.white : kindMeta.accent}
                />
                <Text
                  style={[
                    styles.editChipText,
                    { color: active ? colors.white : p.textMuted },
                  ]}
                >
                  {kindMeta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.editLabel, { color: p.textSoft }]}>Priority</Text>
        <View style={styles.editChips}>
          {TODO_PRIORITY_ORDER.map((key) => {
            const priorityMeta = PRIORITY_META[key];
            const active = editPriority === key;
            return (
              <Pressable
                key={key}
                onPress={() => setEditPriority(key)}
                style={[
                  styles.editChip,
                  { backgroundColor: active ? priorityMeta.color : chipIdle },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <Ionicons
                  name={key === "none" ? "flag-outline" : "flag"}
                  size={12}
                  color={active ? colors.white : priorityMeta.color}
                />
                <Text
                  style={[
                    styles.editChipText,
                    { color: active ? colors.white : p.textMuted },
                  ]}
                >
                  {priorityMeta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.editFooter}>
          <View style={styles.actions}>
            <Pressable
              onPress={() => onMove(item, -1)}
              disabled={!canMoveUp}
              hitSlop={8}
              style={[styles.moveBtn, { borderColor: p.border, opacity: canMoveUp ? 1 : 0.35 }]}
              accessibilityLabel="Move up"
            >
              <Ionicons name="arrow-up" size={16} color={p.text} />
            </Pressable>
            <Pressable
              onPress={() => onMove(item, 1)}
              disabled={!canMoveDown}
              hitSlop={8}
              style={[styles.moveBtn, { borderColor: p.border, opacity: canMoveDown ? 1 : 0.35 }]}
              accessibilityLabel="Move down"
            >
              <Ionicons name="arrow-down" size={16} color={p.text} />
            </Pressable>
          </View>
          <View style={styles.actions}>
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
              <Ionicons name="checkmark-circle" size={22} color={meta.accent} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  function renderItem({ item, index }: { item: TodoItem; index: number }) {
    if (editingId === item.id) return renderEditor(item, index);

    const itemKind = normalizeTodoKind(item.kind);
    const meta = KIND_META[itemKind];
    const priority = normalizeTodoPriority(item.priority);
    const priorityMeta = PRIORITY_META[priority];

    return (
      <View
        style={[
          styles.row,
          {
            backgroundColor: p.card,
            borderColor: p.border,
            opacity: item.completed ? 0.72 : 1,
          },
        ]}
      >
        <Pressable
          onPress={() => onToggle(item.id)}
          hitSlop={8}
          style={styles.checkHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.completed }}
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
          <View style={styles.captionRow}>
            <Text style={[styles.kindCaption, { color: meta.accent }]}>
              {meta.label}
            </Text>
            {priority !== "none" ? (
              <View style={styles.priorityTag}>
                <Ionicons name="flag" size={10} color={priorityMeta.color} />
                <Text style={[styles.kindCaption, { color: priorityMeta.color }]}>
                  {priorityMeta.label}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        <View style={styles.actions}>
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

  const listHeader = (
    <View>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={[styles.eyebrow, { color: colors.serenity600 }]}>
            Tasks
          </Text>
          <SyncBadge visible={syncing} accent={colors.serenity500} />
        </View>
        <Text style={[styles.title, { color: p.text }]}>Todo List</Text>
        <Text style={[styles.subtitle, { color: p.textMuted }]}>
          One list — pick Daily, Task, or Wishlist when you add.
        </Text>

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
              color={kindAccent(kindFilter)}
              trackColor={track}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.composerBlock}>
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={`Add to ${createMeta.label.toLowerCase()}…`}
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
          <View style={styles.createKindChips}>
            {(["daily", "task", "wishlist"] as TodoKind[]).map((key) => {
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
                  accessibilityLabel={`Add to ${meta.label}`}
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons
                    name={meta.icon}
                    size={13}
                    color={active ? colors.white : meta.accent}
                  />
                </Pressable>
              );
            })}
          </View>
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

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        style={styles.filtersScroll}
      >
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
            {
              key: "wishlist" as const,
              label: "Wish",
              count: wishlistActive,
              icon: KIND_META.wishlist.icon,
            },
          ] as const
        ).map((chip) => {
          const active = kindFilter === chip.key;
          const accent = kindAccent(chip.key);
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

        <View
          style={[
            styles.filterDivider,
            { backgroundColor: dark ? colors.stone500 : colors.sand200 },
          ]}
        />

        {(["all", "active", "done"] as StatusFilter[]).map((key) => {
          const active = statusFilter === key;
          const label =
            key === "all" ? "Any" : key === "active" ? "Open" : "Done";
          return (
            <Pressable
              key={`status-${key}`}
              onPress={() => setStatusFilter(key)}
              style={[
                styles.statusChip,
                {
                  borderColor: active ? colors.serenity500 : p.border,
                  backgroundColor: active
                    ? dark
                      ? "#0c4a6e55"
                      : colors.serenity50
                    : dark
                      ? colors.stone800
                      : colors.sand100,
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
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={8}
      >
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="checkbox-outline" size={36} color={p.textSoft} />
              <Text style={[styles.emptyTitle, { color: p.text }]}>
                Nothing here
              </Text>
              <Text style={[styles.emptyBody, { color: p.textMuted }]}>
                Pick a list chip beside the input, then add something.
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
    marginTop: 4,
    gap: 10,
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 10,
    fontSize: 16,
  },
  createKindChips: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  createKindChip: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  filtersScroll: {
    marginTop: 14,
    marginBottom: 4,
  },
  filters: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingRight: 28,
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
  filterDivider: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
    borderRadius: 1,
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
    marginHorizontal: 24,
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
  captionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  priorityTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  editCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginHorizontal: 24,
    marginBottom: 10,
    gap: 8,
  },
  editLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 4,
  },
  editChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  editChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  editChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  editFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  moveBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 6,
  },
  editInput: {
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
    paddingHorizontal: 24,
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
