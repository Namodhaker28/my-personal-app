import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  fetchToday,
  resetToday,
  savePriorities,
  toggleTask,
  updateTheme,
} from "../api/morningFlow";
import { SectionLoader, SyncBadge } from "../components/SectionLoader";
import { useSyncing } from "../hooks/useSyncing";
import { optimisticUpdate } from "../lib/optimistic";
import { buildMorningProgress } from "../lib/progress";
import { colors, palette, type ThemeMode } from "../theme";
import type { Category, MorningFlowState, RoutineItem } from "../types/morningFlow";

type Filter = "All" | Category;

type TimerState = {
  taskId: number;
  taskTitle: string;
  totalSeconds: number;
  remainingSeconds: number;
  isPaused: boolean;
};

function formatTimer(seconds: number) {
  const mins = Math.floor(Math.max(0, seconds) / 60);
  const secs = Math.max(0, seconds) % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function categoryBadge(category: Category, dark: boolean) {
  switch (category) {
    case "Fitness":
      return {
        bg: dark ? "#052e1a99" : colors.sage100,
        text: dark ? "#6EE7B7" : colors.sage600,
      };
    case "Productivity":
      return {
        bg: dark ? "#451a0399" : colors.amber100,
        text: dark ? "#FCD34D" : colors.amber700,
      };
    case "Peace of Mind":
      return {
        bg: dark ? "#0c4a6e99" : colors.serenity100,
        text: dark ? "#7DD3FC" : colors.serenity600,
      };
  }
}

export function MorningFlowScreen() {
  const systemScheme = useColorScheme();
  const [state, setState] = useState<MorningFlowState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    systemScheme === "dark" ? "dark" : "light"
  );
  const [resetVisible, setResetVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [prioritySaveLabel, setPrioritySaveLabel] = useState("Auto-saved");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const priorityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPrioritiesRef = useRef<string[] | null>(null);
  const stateRef = useRef<MorningFlowState | null>(null);
  const { syncing, beginSync, endSync } = useSyncing();

  const p = palette(themeMode);
  const dark = themeMode === "dark";

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const flushPriorities = useCallback(async () => {
    const priorities = pendingPrioritiesRef.current;
    const current = stateRef.current;
    if (!priorities || !current) return;

    pendingPrioritiesRef.current = null;
    if (priorityDebounceRef.current) {
      clearTimeout(priorityDebounceRef.current);
      priorityDebounceRef.current = null;
    }

    setPrioritySaveLabel("Saving…");
    beginSync();
    try {
      const data = await savePriorities(priorities);
      // Keep any newer local draft the user typed while the request was in flight.
      if (pendingPrioritiesRef.current) {
        setState({
          ...data,
          priorities: pendingPrioritiesRef.current as MorningFlowState["priorities"],
        });
      } else {
        setState(data);
        setPrioritySaveLabel("Auto-saved");
      }
    } catch {
      // Keep local draft; next edit / flush retries.
      setPrioritySaveLabel("Save failed — retrying");
      pendingPrioritiesRef.current = priorities;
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
      const data = await fetchToday();
      setState(data);
      setPrioritySaveLabel("Auto-saved");
      if (data.theme === "light" || data.theme === "dark") {
        setThemeMode(data.theme);
      } else {
        setThemeMode(systemScheme === "dark" ? "dark" : "light");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [systemScheme]);

  useEffect(() => {
    load();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (priorityDebounceRef.current) clearTimeout(priorityDebounceRef.current);
      // Best-effort flush of pending priorities on leave.
      const pending = pendingPrioritiesRef.current;
      if (pending) {
        pendingPrioritiesRef.current = null;
        void savePriorities(pending).catch(() => {});
      }
    };
  }, [load]);

  useEffect(() => {
    if (!timer || timer.isPaused) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    intervalRef.current = setInterval(() => {
      setTimer((prev) => {
        if (!prev || prev.isPaused) return prev;
        const next = prev.remainingSeconds - 1;
        if (next <= 0) {
          showToast(`⏰ ${prev.taskTitle} timer complete!`);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return null;
        }
        return { ...prev, remainingSeconds: next };
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [timer?.taskId, timer?.isPaused, showToast]);

  const filteredItems = useMemo(() => {
    if (!state) return [];
    if (filter === "All") return state.routineItems;
    return state.routineItems.filter((item) => item.category === filter);
  }, [state, filter]);

  async function onToggle(id: number) {
    if (!state) return;
    const previous = state;
    const wasChecked = state.completedIds.includes(id);
    const nextCompletedIds = wasChecked
      ? state.completedIds.filter((cid) => cid !== id)
      : [...state.completedIds, id];
    const nextProgress = buildMorningProgress(
      state.routineItems,
      nextCompletedIds
    );
    const next: MorningFlowState = {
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
      request: () => toggleTask(id),
      onSuccess: (data) => {
        if (data.events?.allComplete || becomingComplete) {
          showToast("✨ All 9 morning steps complete!");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (data.events?.streakUpdated) {
          showToast(
            `🔥 Morning streak: ${data.streakCount} day${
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

  function onPriorityChange(index: number, value: string) {
    if (!state) return;

    const priorities = [...state.priorities] as string[];
    priorities[index] = value;
    pendingPrioritiesRef.current = priorities;
    setState({ ...state, priorities });
    setPrioritySaveLabel("Waiting 5s…");

    if (priorityDebounceRef.current) clearTimeout(priorityDebounceRef.current);
    priorityDebounceRef.current = setTimeout(() => {
      void flushPriorities();
    }, 5000);
  }

  async function onReset() {
    if (!state) return;
    const previous = state;
    const next: MorningFlowState = {
      ...state,
      completedIds: [],
      progress: buildMorningProgress(state.routineItems, []),
    };
    setTimer(null);
    setResetVisible(false);
    showToast("Checklist reset for today.");
    beginSync();
    await optimisticUpdate({
      previous,
      next,
      setState,
      request: () => resetToday(),
      onError: (err) => {
        Alert.alert(
          "Error",
          err instanceof Error ? err.message : "Reset failed"
        );
      },
    });
    endSync();
  }

  async function onToggleTheme() {
    const previous = themeMode;
    const next: ThemeMode = themeMode === "dark" ? "light" : "dark";
    setThemeMode(next);
    if (state) setState({ ...state, theme: next });
    beginSync();
    try {
      await updateTheme(next);
    } catch {
      setThemeMode(previous);
      if (state) setState({ ...state, theme: previous });
    } finally {
      endSync();
    }
  }

  function startTimer(item: RoutineItem, minutes: number) {
    setTimer({
      taskId: item.id,
      taskTitle: item.title,
      totalSeconds: minutes * 60,
      remainingSeconds: minutes * 60,
      isPaused: false,
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  if (loading) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]}>
        <View style={styles.center}>
          <SectionLoader section="morning" dark={dark} />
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
          <Pressable style={styles.retryBtn} onPress={() => { setLoading(true); load(); }}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const fitness = state.progress.categories.find((c) => c.name === "Fitness");
  const productivity = state.progress.categories.find((c) => c.name === "Productivity");
  const peace = state.progress.categories.find((c) => c.name === "Peace of Mind");

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.headerTop}>
              <Text style={[styles.eyebrow, { color: colors.amber600 }]}>
                {state.displayDate}
              </Text>
              <SyncBadge visible={syncing} accent={colors.amber500} />
            </View>
            <Text style={[styles.title, { color: p.text }]}>6:00 AM Morning Flow</Text>
            <Text style={[styles.subtitle, { color: p.textMuted }]}>
              Productivity, fitness & peace of mind—one intentional step at a time.
            </Text>
          </View>
        </View>

        <View style={styles.controls}>
          <View style={[styles.streak, dark && styles.streakDark]}>
            <Text style={styles.streakText}>🔥 {state.streakCount} Day Streak</Text>
          </View>
          <Pressable
            style={[styles.iconBtn, { backgroundColor: p.card, borderColor: p.border }]}
            onPress={() => setResetVisible(true)}
          >
            <Text style={{ color: p.text }}>↺</Text>
          </Pressable>
          <Pressable
            style={[styles.iconBtn, { backgroundColor: p.card, borderColor: p.border }]}
            onPress={onToggleTheme}
          >
            <Text style={{ color: p.text }}>{dark ? "☀︎" : "☾"}</Text>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
          <View style={styles.progressHeader}>
            <View>
              <Text style={[styles.sectionLabel, { color: p.textSoft }]}>Morning Progress</Text>
              <Text style={[styles.progressCount, { color: p.text }]}>
                {state.progress.completed} / {state.progress.total} Completed
              </Text>
              <Text style={[styles.progressMsg, { color: colors.sage600 }]}>
                {state.progress.message}
              </Text>
            </View>
            <Text style={styles.pct}>{state.progress.percentage}%</Text>
          </View>
          <View style={[styles.barTrack, { backgroundColor: dark ? colors.stone800 : colors.sand100 }]}>
            <View style={[styles.barFill, { width: `${state.progress.percentage}%` }]} />
          </View>

          <View style={styles.catGrid}>
            <CatMini
              label="Fitness"
              stat={`${fitness?.done ?? 0}/${fitness?.total ?? 4}`}
              pct={fitness?.percentage ?? 0}
              tint={colors.sage500}
              bg={dark ? "#052e1a33" : colors.sage50}
              textColor={dark ? "#6EE7B7" : colors.sage600}
            />
            <CatMini
              label="Productivity"
              stat={`${productivity?.done ?? 0}/${productivity?.total ?? 4}`}
              pct={productivity?.percentage ?? 0}
              tint={colors.amber500}
              bg={dark ? "#451a0333" : colors.amber50}
              textColor={dark ? "#FCD34D" : colors.amber700}
            />
            <CatMini
              label="Peace of Mind"
              stat={`${peace?.done ?? 0}/${peace?.total ?? 1}`}
              pct={peace?.percentage ?? 0}
              tint={colors.serenity500}
              bg={dark ? "#0c4a6e33" : colors.serenity50}
              textColor={dark ? "#7DD3FC" : colors.serenity600}
            />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
          <View style={styles.priorityHeader}>
            <View style={styles.priorityTitleRow}>
              <View style={styles.priorityBadge}>
                <Text style={styles.priorityBadgeText}>3</Text>
              </View>
              <Text style={[styles.cardHeading, { color: p.text }]}>Today's Top 3 Priorities</Text>
            </View>
            <Text
              style={[
                styles.tiny,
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
              <Text style={[styles.priorityNum, { color: p.textSoft }]}>{idx + 1}.</Text>
              <TextInput
                value={state.priorities[idx] || ""}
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

        {timer ? (
          <View style={[styles.timerBanner, { backgroundColor: p.timerBg }]}>
            <View>
              <Text style={styles.timerEyebrow}>Active Focus Timer</Text>
              <Text style={styles.timerTitle}>
                {timer.taskTitle} ({Math.round(timer.totalSeconds / 60)} min)
              </Text>
            </View>
            <View style={styles.timerControls}>
              <Text style={styles.timerClock}>{formatTimer(timer.remainingSeconds)}</Text>
              <Pressable
                style={styles.timerBtn}
                onPress={() => setTimer((t) => (t ? { ...t, isPaused: !t.isPaused } : t))}
              >
                <Text style={styles.timerBtnText}>{timer.isPaused ? "Resume" : "Pause"}</Text>
              </Pressable>
              <Pressable style={[styles.timerBtn, styles.timerStop]} onPress={() => setTimer(null)}>
                <Text style={[styles.timerBtnText, { color: colors.rose300 }]}>Stop</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
          {(
            [
              ["All", "All Steps (9)"],
              ["Fitness", "🌿 Fitness (4)"],
              ["Productivity", "⚡ Productivity (4)"],
              ["Peace of Mind", "🧘 Peace of Mind (1)"],
            ] as const
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[
                  styles.filterPill,
                  active
                    ? styles.filterActive
                    : { backgroundColor: p.card, borderColor: p.border, borderWidth: 1 },
                ]}
              >
                <Text style={[styles.filterText, { color: active ? colors.white : p.textMuted }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ gap: 12, marginTop: 8 }}>
          {filteredItems.map((item) => {
            const checked = state.completedIds.includes(item.id);
            const badge = categoryBadge(item.category, dark);
            return (
              <Pressable
                key={item.id}
                onPress={() => onToggle(item.id)}
                style={[
                  styles.taskCard,
                  {
                    backgroundColor: checked
                      ? dark
                        ? "#1A191680"
                        : "#F4F0E899"
                      : p.card,
                    borderColor: p.border,
                    opacity: checked ? 0.78 : 1,
                  },
                ]}
              >
                <View style={styles.taskRow}>
                  <View
                    style={[
                      styles.check,
                      checked
                        ? { backgroundColor: colors.sage500, borderColor: colors.sage500 }
                        : { borderColor: dark ? colors.stone500 : colors.stone300 },
                    ]}
                  >
                    {checked ? <Text style={styles.checkMark}>✓</Text> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.taskMeta}>
                      <Text style={[styles.taskId, { color: p.textSoft }]}>#{item.id}</Text>
                      <Text
                        style={[
                          styles.taskTitle,
                          {
                            color: checked ? p.textSoft : p.text,
                            textDecorationLine: checked ? "line-through" : "none",
                          },
                        ]}
                      >
                        {item.title}
                      </Text>
                    </View>
                    <View style={styles.badges}>
                      <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.badgeText, { color: badge.text }]}>
                          {item.category}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: dark ? colors.stone800 : colors.sand100 },
                        ]}
                      >
                        <Text style={[styles.badgeText, { color: p.textMuted }]}>
                          {item.timeBlock}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.taskDesc, { color: checked ? p.textSoft : p.textMuted }]}>
                      {item.description}
                    </Text>
                    {!checked && item.timers.length > 0 ? (
                      <View style={styles.timerRow}>
                        {item.timers.map((mins) => {
                          const active =
                            timer?.taskId === item.id &&
                            timer.totalSeconds === mins * 60;
                          return (
                            <Pressable
                              key={mins}
                              onPress={(e) => {
                                e.stopPropagation?.();
                                startTimer(item, mins);
                              }}
                              style={[
                                styles.miniTimer,
                                active
                                  ? { backgroundColor: colors.amber500, borderColor: colors.amber500 }
                                  : {
                                      backgroundColor: dark ? colors.sand950 : colors.sand50,
                                      borderColor: p.border,
                                    },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.miniTimerText,
                                  { color: active ? colors.white : p.textMuted },
                                ]}
                              >
                                ▶ {mins}m
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.footer}>
          <Text style={[styles.tiny, { color: p.textSoft }]}>
            Automatically resets each morning at midnight.
          </Text>
          <Text style={[styles.tiny, { color: p.textSoft }]}>Win the morning, win the day.</Text>
        </View>
      </ScrollView>

      <Modal transparent visible={resetVisible} animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: p.card }]}>
            <Text style={[styles.modalTitle, { color: p.text }]}>Reset Today's Progress?</Text>
            <Text style={[styles.modalBody, { color: p.textMuted }]}>
              This will uncheck all 9 routine steps and stop any active timers for today. Your
              streak history will remain intact.
            </Text>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setResetVisible(false)} style={styles.modalCancel}>
                <Text style={{ color: p.textMuted, fontWeight: "600" }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={onReset} style={styles.modalConfirm}>
                <Text style={{ color: colors.white, fontWeight: "700" }}>Reset Checklist</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function CatMini({
  label,
  stat,
  pct,
  tint,
  bg,
  textColor,
}: {
  label: string;
  stat: string;
  pct: number;
  tint: string;
  bg: string;
  textColor: string;
}) {
  return (
    <View style={[styles.catCard, { backgroundColor: bg }]}>
      <View style={styles.catTop}>
        <Text style={[styles.catLabel, { color: textColor }]}>{label}</Text>
        <Text style={styles.catStat}>{stat}</Text>
      </View>
      <View style={styles.catTrack}>
        <View style={[styles.catFill, { width: `${pct}%`, backgroundColor: tint }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  muted: { fontSize: 14 },
  errorTitle: { fontSize: 18, fontWeight: "700", marginBottom: 8 },
  retryBtn: {
    marginTop: 16,
    backgroundColor: colors.amber600,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: { color: colors.white, fontWeight: "700" },
  headerRow: { marginBottom: 12 },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
    gap: 8,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: { fontSize: 28, fontWeight: "800", letterSpacing: -0.4 },
  subtitle: { marginTop: 6, fontSize: 13, lineHeight: 19 },
  controls: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.amber50,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  streakDark: { backgroundColor: "#451a0366", borderColor: "#92400E88" },
  streakText: { fontSize: 12, fontWeight: "700", color: colors.amber700 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 10,
  },
  progressCount: { fontSize: 22, fontWeight: "800", marginTop: 2 },
  progressMsg: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  pct: { fontSize: 20, fontWeight: "800", color: colors.amber600 },
  barTrack: { height: 10, borderRadius: 999, overflow: "hidden", marginBottom: 14 },
  barFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: colors.sage500,
  },
  catGrid: { gap: 8 },
  catCard: { borderRadius: 12, padding: 10 },
  catTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  catLabel: { fontSize: 12, fontWeight: "700" },
  catStat: { fontSize: 12, color: colors.slate600, fontWeight: "600" },
  catTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: "#00000014",
    overflow: "hidden",
  },
  catFill: { height: "100%", borderRadius: 999 },
  priorityHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  priorityTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  priorityBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.serenity100,
    alignItems: "center",
    justifyContent: "center",
  },
  priorityBadgeText: { fontSize: 11, fontWeight: "800", color: colors.serenity600 },
  cardHeading: { fontSize: 14, fontWeight: "800" },
  tiny: { fontSize: 11 },
  priorityRow: { marginBottom: 8 },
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
  timerBanner: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    gap: 12,
  },
  timerEyebrow: {
    color: "#FBBF24",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  timerTitle: { color: colors.white, fontSize: 14, fontWeight: "700", marginTop: 2 },
  timerControls: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  timerClock: {
    color: "#FCD34D",
    fontSize: 28,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    marginRight: 4,
  },
  timerBtn: {
    backgroundColor: "#ffffff1a",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  timerStop: { backgroundColor: "#f43f5e33" },
  timerBtnText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  filters: { marginBottom: 8 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginRight: 8,
  },
  filterActive: { backgroundColor: colors.slate900 },
  filterText: { fontSize: 12, fontWeight: "700" },
  taskCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  taskRow: { flexDirection: "row", gap: 12 },
  check: {
    width: 28,
    height: 28,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkMark: { color: colors.white, fontWeight: "800", fontSize: 14 },
  taskMeta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  taskId: { fontSize: 12, fontWeight: "700" },
  taskTitle: { fontSize: 16, fontWeight: "800" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  taskDesc: { marginTop: 8, fontSize: 13, lineHeight: 19 },
  timerRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  miniTimer: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniTimerText: { fontSize: 11, fontWeight: "700" },
  footer: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.sand200,
    gap: 4,
    alignItems: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "#00000080",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: { width: "100%", maxWidth: 360, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: "800", marginBottom: 8 },
  modalBody: { fontSize: 14, lineHeight: 20, marginBottom: 20 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  modalCancel: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  modalConfirm: {
    backgroundColor: colors.amber600,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 28,
    backgroundColor: colors.slate900,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  toastText: { color: colors.white, fontSize: 13, fontWeight: "600", textAlign: "center" },
});
