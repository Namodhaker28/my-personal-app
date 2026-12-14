import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  addExercise,
  fetchTodayWorkout,
  removeExercise,
  resetTodayWorkout,
  toggleExercise,
} from "../api/workoutPlan";
import { SectionLoader, SyncBadge } from "../components/SectionLoader";
import { useSyncing } from "../hooks/useSyncing";
import { optimisticUpdate } from "../lib/optimistic";
import { buildWorkoutProgress } from "../lib/progress";
import { colors, palette, type ThemeMode } from "../theme";
import type {
  DayPlan,
  WorkoutExercise,
  WorkoutPlanState,
  WorkoutSession,
} from "../types/workoutPlan";

const SESSION_META: Record<WorkoutSession, { emoji: string; label: string }> = {
  Morning: { emoji: "🌅", label: "Morning · run + ground workout" },
  Evening: { emoji: "🌙", label: "Evening · pull-up bar + calorie burn" },
};

function defaultSession(): WorkoutSession {
  return new Date().getHours() >= 15 ? "Evening" : "Morning";
}

function weekStartingToday(
  week: WorkoutPlanState["week"],
  todayIndex: number
) {
  if (!week?.length) return [];
  const start = week.findIndex((day) => day.dayIndex === todayIndex);
  if (start <= 0) return week;
  return [...week.slice(start), ...week.slice(0, start)];
}

function muscleTint(group: string, dark: boolean) {
  switch (group) {
    case "Chest":
    case "Shoulders":
    case "Triceps":
      return {
        bg: dark ? "#451a0399" : colors.amber100,
        text: dark ? "#FCD34D" : colors.amber700,
      };
    case "Back":
    case "Arms":
    case "Biceps":
    case "Grip":
      return {
        bg: dark ? "#0c4a6e99" : colors.serenity100,
        text: dark ? "#7DD3FC" : colors.serenity600,
      };
    case "Legs":
    case "Core":
    case "Abs":
      return {
        bg: dark ? "#052e1a99" : colors.sage100,
        text: dark ? "#6EE7B7" : colors.sage600,
      };
    case "Cardio":
      return {
        bg: dark ? "#4c051999" : "#FFE4E6",
        text: dark ? "#FDA4AF" : "#BE123C",
      };
    default:
      return {
        bg: dark ? colors.stone800 : colors.sand100,
        text: dark ? colors.stone400 : colors.slate500,
      };
  }
}

export function WorkoutPlanScreen() {
  const systemScheme = useColorScheme();
  const [themeMode] = useState<ThemeMode>(
    systemScheme === "dark" ? "dark" : "light"
  );
  const [state, setState] = useState<WorkoutPlanState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [resetVisible, setResetVisible] = useState(false);
  const [addVisible, setAddVisible] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSets, setNewSets] = useState("3");
  const [newReps, setNewReps] = useState("10");
  const [newSession, setNewSession] = useState<WorkoutSession>(defaultSession);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tempId = useRef(-1);
  const { syncing, beginSync, endSync } = useSyncing();

  const p = palette(themeMode);
  const dark = themeMode === "dark";
  const todayIndex = new Date().getDay();
  const viewingDay = selectedDay ?? todayIndex;
  const isViewingToday = viewingDay === todayIndex;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await fetchTodayWorkout();
      setState(data);
      setSelectedDay((prev) => (prev === null ? new Date().getDay() : prev));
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

  async function onToggle(id: number) {
    if (!state) return;

    const previous = state;
    const wasChecked = state.completedIds.includes(id);
    const nextCompletedIds = wasChecked
      ? state.completedIds.filter((cid) => cid !== id)
      : [...state.completedIds, id];
    const nextProgress = buildWorkoutProgress(state.exercises, nextCompletedIds);
    const next: WorkoutPlanState = {
      ...state,
      completedIds: nextCompletedIds,
      progress: nextProgress,
    };
    const becomingComplete =
      !wasChecked &&
      nextProgress.total > 0 &&
      nextProgress.completed === nextProgress.total;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => toggleExercise(id),
      onSuccess: (data) => {
        if (data.events?.allComplete || becomingComplete) {
          showToast("Workout complete — nice work!");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (data.events?.streakUpdated) {
          showToast(
            `Training streak: ${data.streakCount} day${
              data.streakCount > 1 ? "s" : ""
            }!`
          );
        }
      },
      onError: (err) => {
        Alert.alert(
          "Error",
          err instanceof Error ? err.message : "Toggle failed"
        );
      },
    });
    endSync();
  }

  async function onReset() {
    if (!state) return;
    const previous = state;
    const next: WorkoutPlanState = {
      ...state,
      completedIds: [],
      progress: buildWorkoutProgress(state.exercises, []),
    };
    setResetVisible(false);
    showToast("Today's workout checklist reset.");
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => resetTodayWorkout(),
      onError: (err) => {
        Alert.alert(
          "Error",
          err instanceof Error ? err.message : "Reset failed"
        );
      },
    });
    endSync();
  }

  async function onAdd() {
    if (!state) return;
    const name = newName.trim();
    if (!name) {
      Alert.alert("Name required", "Enter an exercise name.");
      return;
    }

    const sets = newSets.trim() || "3";
    const reps = newReps.trim() || "10";
    const session = newSession;
    const previous = state;
    const exercise: WorkoutExercise = {
      id: tempId.current--,
      name,
      sets,
      reps,
      muscleGroup: "Core",
      session,
    };
    const exercises = [...state.exercises, exercise];
    const next: WorkoutPlanState = {
      ...state,
      exercises,
      isCustomPlan: true,
      progress: buildWorkoutProgress(exercises, state.completedIds),
    };

    setAddVisible(false);
    setNewName("");
    setNewSets("3");
    setNewReps("10");
    showToast("Exercise added to today's plan.");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => addExercise({ name, sets, reps, session }),
      onError: (err) => {
        setAddVisible(true);
        setNewName(name);
        setNewSets(sets);
        setNewReps(reps);
        setNewSession(session);
        Alert.alert("Error", err instanceof Error ? err.message : "Add failed");
      },
    });
    endSync();
  }

  async function onRemove(exercise: WorkoutExercise) {
    if (!state) return;
    Alert.alert("Remove exercise?", `Remove "${exercise.name}" from today?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          const previous = state;
          const exercises = state.exercises.filter((e) => e.id !== exercise.id);
          const completedIds = state.completedIds.filter(
            (cid) => cid !== exercise.id
          );
          const next: WorkoutPlanState = {
            ...state,
            exercises,
            completedIds,
            isCustomPlan: true,
            progress: buildWorkoutProgress(exercises, completedIds),
          };
          showToast("Exercise removed.");
          beginSync();
          await optimisticUpdate({
            previous,
            next,
            setState,
            request: () => removeExercise(exercise.id),
            onError: (err) => {
              Alert.alert(
                "Error",
                err instanceof Error ? err.message : "Remove failed"
              );
            },
          });
          endSync();
        },
      },
    ]);
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]}>
        <View style={styles.center}>
          <SectionLoader section="workout" dark={dark} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !state) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]}>
        <View style={styles.center}>
          <Text style={[styles.errorTitle, { color: p.text }]}>Can't reach API</Text>
          <Text style={[styles.muted, { color: p.textMuted, textAlign: "center" }]}>
            {error || "Unknown error"}. Start MongoDB + the Node server, then retry.
          </Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => {
              setLoading(true);
              load();
            }}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const previewPlan: DayPlan | null =
    state.weekPlan?.[String(viewingDay)] || null;
  const listedExercises: WorkoutExercise[] = isViewingToday
    ? state.exercises
    : previewPlan?.exercises || [];
  const listedFocus = isViewingToday
    ? state.focus
    : previewPlan?.focus || state.focus;
  const listedEmoji = isViewingToday
    ? state.emoji
    : previewPlan?.emoji || state.emoji;
  const listedDuration = isViewingToday
    ? state.durationNote
    : previewPlan?.durationNote || state.durationNote;
  const listedRest = isViewingToday
    ? state.isRestDay
    : previewPlan?.isRestDay ?? state.isRestDay;
  const weekDays = weekStartingToday(state.week, todayIndex);
  const eveningExercises = listedExercises.filter(
    (e) => e.session === "Evening"
  );
  const sessionGroups: { session: WorkoutSession; items: WorkoutExercise[] }[] =
    eveningExercises.length > 0
      ? [
          {
            session: "Morning",
            items: listedExercises.filter((e) => e.session !== "Evening"),
          },
          { session: "Evening", items: eveningExercises },
        ].filter((group) => group.items.length > 0) as {
          session: WorkoutSession;
          items: WorkoutExercise[];
        }[]
      : [];
  const checklistTitle = listedRest
    ? "Recovery checklist"
    : isViewingToday
      ? "Today's checklist"
      : `${previewPlan?.dayName || "Day"} exercises`;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: p.bg }]}
      edges={["top", "left", "right"]}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.headerTop}>
              <Text style={[styles.eyebrow, { color: colors.sage600 }]}>
                {isViewingToday
                  ? state.displayDate
                  : previewPlan?.dayName || state.displayDate}
              </Text>
              <SyncBadge visible={syncing} accent={colors.sage500} />
            </View>
            <Text style={[styles.title, { color: p.text }]}>
              {listedEmoji ? `${listedEmoji} ` : ""}
              {listedFocus}
            </Text>
            <Text style={[styles.subtitle, { color: p.textMuted }]}>
              {listedDuration ||
                (listedRest
                  ? "Complete rest — recover well."
                  : "AM: 3 km run (5 km Sat) + workout · PM: pull-up bar")}
            </Text>
            {state.planSummary ? (
              <Text style={[styles.planSummary, { color: p.textSoft }]}>
                {state.planSummary}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.controls}>
          <View style={[styles.streak, dark && styles.streakDark]}>
            <Text style={styles.streakText}>
              {state.streakCount} Day Training Streak
            </Text>
          </View>
          <Pressable
            style={[styles.iconBtn, { backgroundColor: p.card, borderColor: p.border }]}
            onPress={() => setResetVisible(true)}
            disabled={!isViewingToday}
          >
            <Text style={{ color: p.text, opacity: isViewingToday ? 1 : 0.4 }}>↺</Text>
          </Pressable>
          <Pressable
            style={[styles.iconBtn, { backgroundColor: p.card, borderColor: p.border }]}
            onPress={() => setAddVisible(true)}
            disabled={!isViewingToday}
          >
            <Text
              style={{
                color: p.text,
                fontWeight: "700",
                opacity: isViewingToday ? 1 : 0.4,
              }}
            >
              +
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.weekRow}
        >
          {weekDays.map((day) => {
            const active = day.dayIndex === viewingDay;
            return (
              <Pressable
                key={day.dayIndex}
                onPress={() => setSelectedDay(day.dayIndex)}
                style={[
                  styles.weekChip,
                  {
                    backgroundColor: active ? colors.sage500 : p.card,
                    borderColor: active ? colors.sage500 : p.border,
                  },
                ]}
              >
                <Text style={styles.weekEmoji}>{day.emoji || ""}</Text>
                <Text
                  style={[
                    styles.weekShort,
                    { color: active ? colors.white : p.textMuted },
                  ]}
                >
                  {day.shortName}
                </Text>
                <Text
                  style={[
                    styles.weekFocus,
                    { color: active ? colors.white : p.text },
                  ]}
                  numberOfLines={2}
                >
                  {day.focus}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {isViewingToday ? (
          <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
            <View style={styles.progressHeader}>
              <View>
                <Text style={[styles.sectionLabel, { color: p.textSoft }]}>
                  Today's Progress
                </Text>
                <Text style={[styles.progressCount, { color: p.text }]}>
                  {state.progress.completed} / {state.progress.total} Exercises
                </Text>
                <Text style={[styles.progressMsg, { color: colors.sage600 }]}>
                  {state.progress.message}
                </Text>
              </View>
              <Text style={styles.pct}>{state.progress.percentage}%</Text>
            </View>
            <View
              style={[
                styles.barTrack,
                { backgroundColor: dark ? colors.stone800 : colors.sand100 },
              ]}
            >
              <View
                style={[
                  styles.barFill,
                  { width: `${state.progress.percentage}%` },
                ]}
              />
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.previewBanner,
              {
                backgroundColor: dark ? colors.stone800 : colors.sage50,
                borderColor: p.border,
              },
            ]}
          >
            <Text style={[styles.previewText, { color: colors.sage600 }]}>
              Previewing {previewPlan?.dayName} — checklist unlocks on that day
            </Text>
          </View>
        )}

        {(sessionGroups.length > 0
          ? sessionGroups
          : [{ session: null, items: listedExercises }]
        ).map((group, groupIndex) => {
          const sessionDone = isViewingToday
            ? group.items.filter((e) => state.completedIds.includes(e.id)).length
            : 0;
          return (
            <View
              key={group.session ?? "all"}
              style={[
                styles.sectionCard,
                { backgroundColor: p.card, borderColor: p.border },
                groupIndex > 0 && { marginTop: 12 },
              ]}
            >
              <View style={styles.listHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.listTitle, { color: p.text }]}>
                    {group.session
                      ? `${SESSION_META[group.session].emoji} ${group.session}`
                      : checklistTitle}
                  </Text>
                  {group.session ? (
                    <Text style={[styles.sessionSub, { color: p.textMuted }]}>
                      {SESSION_META[group.session].label}
                      {isViewingToday
                        ? ` · ${sessionDone}/${group.items.length} done`
                        : ""}
                    </Text>
                  ) : null}
                </View>
                {isViewingToday && state.isCustomPlan && groupIndex === 0 ? (
                  <Text style={[styles.customTag, { color: colors.amber600 }]}>
                    Customized
                  </Text>
                ) : null}
              </View>

              {group.items.map((item, index) => {
                const checked =
                  isViewingToday && state.completedIds.includes(item.id);
                const tint = muscleTint(item.muscleGroup, dark);
                const setsReps =
                  item.muscleGroup === "Cardio" || item.reps.includes("min")
                    ? item.reps
                    : `${item.sets} × ${item.reps}`;
                const isLast = index === group.items.length - 1;
                return (
                  <Pressable
                    key={`${viewingDay}-${item.id}`}
                    onPress={() => {
                      if (isViewingToday) onToggle(item.id);
                      else showToast("Switch to today to check off exercises.");
                    }}
                    onLongPress={() => {
                      if (isViewingToday) onRemove(item);
                    }}
                    style={[
                      styles.taskRowWrap,
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: p.border,
                      },
                      checked && { opacity: 0.78 },
                    ]}
                  >
                    <View style={styles.taskRow}>
                      <View
                        style={[
                          styles.check,
                          checked
                            ? {
                                backgroundColor: colors.sage500,
                                borderColor: colors.sage500,
                              }
                            : {
                                borderColor: dark
                                  ? colors.stone500
                                  : colors.stone300,
                              },
                        ]}
                      >
                        {checked ? <Text style={styles.checkMark}>✓</Text> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.taskTitle,
                            {
                              color: checked ? p.textSoft : p.text,
                              textDecorationLine: checked ? "line-through" : "none",
                            },
                          ]}
                        >
                          {item.name}
                        </Text>
                        <View style={styles.badges}>
                          <View style={[styles.badge, { backgroundColor: tint.bg }]}>
                            <Text style={[styles.badgeText, { color: tint.text }]}>
                              {item.muscleGroup}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor: dark
                                  ? colors.stone800
                                  : colors.sand100,
                              },
                            ]}
                          >
                            <Text style={[styles.badgeText, { color: p.textMuted }]}>
                              {setsReps}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        {isViewingToday ? (
          <Pressable
            style={[styles.addRow, { borderColor: p.border }]}
            onPress={() => setAddVisible(true)}
          >
            <Text style={{ color: colors.sage600, fontWeight: "700" }}>
              + Add exercise for today
            </Text>
          </Pressable>
        ) : null}

        {state.rules && state.rules.length > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: p.card, borderColor: p.border, marginTop: 20 },
            ]}
          >
            <Text style={[styles.sectionLabel, { color: p.textSoft }]}>
              Daily workout rules
            </Text>
            {state.rules.map((rule, index) => (
              <Text
                key={rule}
                style={[styles.ruleLine, { color: p.textMuted }]}
              >
                {index + 1}. {rule}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.footer}>
          <Text style={[styles.tiny, { color: p.textSoft }]}>
            Long-press an exercise to remove it from today.
          </Text>
          <Text style={[styles.tiny, { color: p.textSoft }]}>
            Try one pull-up every Friday — log it and keep progressing.
          </Text>
        </View>
      </ScrollView>

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <Modal transparent visible={resetVisible} animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: p.card }]}>
            <Text style={[styles.modalTitle, { color: p.text }]}>
              Reset Today's Workout?
            </Text>
            <Text style={[styles.modalBody, { color: p.textMuted }]}>
              This unchecks all exercises for today. Your training streak history
              stays intact.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setResetVisible(false)}
                style={styles.modalCancel}
              >
                <Text style={{ color: p.textMuted, fontWeight: "600" }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable onPress={onReset} style={styles.modalConfirm}>
                <Text style={{ color: colors.white, fontWeight: "700" }}>
                  Reset Checklist
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal transparent visible={addVisible} animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: p.card }]}>
            <Text style={[styles.modalTitle, { color: p.text }]}>
              Add Exercise
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Exercise name"
              placeholderTextColor={p.textSoft}
              style={[
                styles.input,
                {
                  color: p.text,
                  borderColor: p.border,
                  backgroundColor: dark ? colors.sand950 : colors.sand50,
                },
              ]}
            />
            <View style={styles.inputRow}>
              <TextInput
                value={newSets}
                onChangeText={setNewSets}
                placeholder="Sets"
                placeholderTextColor={p.textSoft}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  styles.inputHalf,
                  {
                    color: p.text,
                    borderColor: p.border,
                    backgroundColor: dark ? colors.sand950 : colors.sand50,
                  },
                ]}
              />
              <TextInput
                value={newReps}
                onChangeText={setNewReps}
                placeholder="Reps"
                placeholderTextColor={p.textSoft}
                style={[
                  styles.input,
                  styles.inputHalf,
                  {
                    color: p.text,
                    borderColor: p.border,
                    backgroundColor: dark ? colors.sand950 : colors.sand50,
                  },
                ]}
              />
            </View>
            <View style={styles.inputRow}>
              {(["Morning", "Evening"] as WorkoutSession[]).map((session) => {
                const active = newSession === session;
                return (
                  <Pressable
                    key={session}
                    onPress={() => setNewSession(session)}
                    style={[
                      styles.sessionChip,
                      {
                        backgroundColor: active ? colors.sage500 : "transparent",
                        borderColor: active ? colors.sage500 : p.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.white : p.text,
                        fontWeight: "700",
                      }}
                    >
                      {SESSION_META[session].emoji} {session}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setAddVisible(false)}
                style={styles.modalCancel}
              >
                <Text style={{ color: p.textMuted, fontWeight: "600" }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={onAdd}
                style={[styles.modalConfirm, { backgroundColor: colors.sage500 }]}
              >
                <Text style={{ color: colors.white, fontWeight: "700" }}>
                  Add
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 48, paddingTop: 8 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  muted: { fontSize: 14, lineHeight: 20 },
  errorTitle: { fontSize: 20, fontWeight: "800", marginBottom: 8 },
  retryBtn: {
    marginTop: 18,
    backgroundColor: colors.sage500,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: { color: colors.white, fontWeight: "700" },
  headerRow: { marginBottom: 16 },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
    gap: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  subtitle: { marginTop: 8, fontSize: 15, lineHeight: 22 },
  planSummary: { marginTop: 6, fontSize: 12, fontWeight: "600" },
  cardHeading: {
    fontSize: 16,
    fontWeight: "700",
    marginTop: 4,
    marginBottom: 10,
  },
  jogRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
  jogDuration: { width: 56, fontSize: 13, fontWeight: "800" },
  jogActivity: { flex: 1, fontSize: 14, lineHeight: 20 },
  ruleLine: { fontSize: 13, lineHeight: 20, marginTop: 8 },
  weekEmoji: { fontSize: 16, marginBottom: 4 },
  previewBanner: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  previewText: { fontSize: 13, fontWeight: "600", lineHeight: 18 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  streak: {
    flex: 1,
    backgroundColor: colors.sage100,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  streakDark: { backgroundColor: "#052e1a99" },
  streakText: { color: colors.sage600, fontWeight: "700", fontSize: 13 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  weekRow: { gap: 8, paddingBottom: 4, marginBottom: 16 },
  weekChip: {
    width: 88,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    minHeight: 72,
  },
  weekShort: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  weekFocus: { fontSize: 12, fontWeight: "600", lineHeight: 16 },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  progressCount: { fontSize: 18, fontWeight: "800" },
  progressMsg: { marginTop: 4, fontSize: 13, fontWeight: "600" },
  pct: { fontSize: 28, fontWeight: "800", color: colors.sage500 },
  barTrack: { height: 8, borderRadius: 999, overflow: "hidden" },
  barFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: colors.sage500,
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
    marginBottom: 8,
  },
  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
    paddingBottom: 10,
  },
  listTitle: { fontSize: 18, fontWeight: "800" },
  customTag: { fontSize: 12, fontWeight: "700" },
  sessionSub: { marginTop: 4, fontSize: 13, fontWeight: "600" },
  sessionChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
    marginBottom: 14,
  },
  taskRowWrap: {
    paddingVertical: 14,
  },
  taskRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  check: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkMark: { color: colors.white, fontWeight: "800", fontSize: 13 },
  taskTitle: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },
  addRow: {
    marginTop: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  footer: { marginTop: 24, gap: 4, alignItems: "center" },
  tiny: { fontSize: 12 },
  toast: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 28,
    backgroundColor: colors.sand900,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  toastText: { color: colors.white, fontWeight: "600", textAlign: "center" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "#00000066",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: { borderRadius: 18, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: "800", marginBottom: 8 },
  modalBody: { fontSize: 14, lineHeight: 20, marginBottom: 18 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  modalCancel: { paddingHorizontal: 14, paddingVertical: 10 },
  modalConfirm: {
    backgroundColor: colors.amber600,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 10,
  },
  inputRow: { flexDirection: "row", gap: 10 },
  inputHalf: { flex: 1 },
});
