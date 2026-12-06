import { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { fetchToday } from "../api/morningFlow";
import { fetchTodos } from "../api/todos";
import { fetchTodayWorkout } from "../api/workoutPlan";
import { ProgressBar } from "../components/ProgressBar";
import { CardSkeleton, SyncBadge } from "../components/SectionLoader";
import type { RootTabParamList } from "../navigation";
import { colors, palette, type ThemeMode } from "../theme";

type Props = BottomTabScreenProps<RootTabParamList, "Home">;

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function HomeScreen({ navigation }: Props) {
  const systemScheme = useColorScheme();
  const themeMode: ThemeMode = systemScheme === "dark" ? "dark" : "light";
  const p = palette(themeMode);
  const dark = themeMode === "dark";

  const now = new Date();
  const weekday = now.toLocaleDateString(undefined, { weekday: "long" });
  const dateLabel = now.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
  });

  const [loading, setLoading] = useState(true);
  const [morningDone, setMorningDone] = useState<number | null>(null);
  const [morningTotal, setMorningTotal] = useState<number | null>(null);
  const [workoutDone, setWorkoutDone] = useState<number | null>(null);
  const [workoutTotal, setWorkoutTotal] = useState<number | null>(null);
  const [workoutFocus, setWorkoutFocus] = useState<string | null>(null);
  const [workoutRest, setWorkoutRest] = useState(false);
  const [todoDone, setTodoDone] = useState<number | null>(null);
  const [todoTotal, setTodoTotal] = useState<number | null>(null);
  const [todoActive, setTodoActive] = useState<number | null>(null);
  const [todoDailyActive, setTodoDailyActive] = useState<number | null>(null);
  const [todoTaskActive, setTodoTaskActive] = useState<number | null>(null);
  const [todoWishlistActive, setTodoWishlistActive] = useState<number | null>(
    null
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);

      (async () => {
        try {
          const [morning, workout, todos] = await Promise.all([
            fetchToday().catch(() => null),
            fetchTodayWorkout().catch(() => null),
            fetchTodos().catch(() => null),
          ]);
          if (!active) return;

          if (morning) {
            setMorningTotal(morning.progress?.total ?? morning.routineItems.length);
            setMorningDone(
              morning.progress?.completed ?? morning.completedIds.length
            );
          }

          if (workout) {
            setWorkoutTotal(workout.progress?.total ?? workout.exercises.length);
            setWorkoutDone(
              workout.progress?.completed ?? workout.completedIds.length
            );
            setWorkoutFocus(workout.focus ?? workout.dayName ?? null);
            setWorkoutRest(Boolean(workout.isRestDay));
          }

          if (todos) {
            setTodoTotal(todos.progress?.total ?? todos.items.length);
            setTodoDone(todos.progress?.completed ?? 0);
            setTodoActive(todos.progress?.active ?? 0);
            setTodoDailyActive(todos.byKind?.daily?.active ?? null);
            setTodoTaskActive(todos.byKind?.task?.active ?? null);
            setTodoWishlistActive(todos.byKind?.wishlist?.active ?? null);
          }
        } catch {
          // Home still works offline — cards just omit live progress.
        } finally {
          if (active) setLoading(false);
        }
      })();

      return () => {
        active = false;
      };
    }, [])
  );

  const morningReady = morningTotal != null && morningDone != null;
  const workoutReady = workoutTotal != null && workoutDone != null;
  const todoReady = todoTotal != null && todoDone != null;
  const track = dark ? colors.stone800 : colors.sand100;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerTop}>
          <Text style={[styles.eyebrow, { color: colors.amber600 }]}>Today</Text>
          <SyncBadge
            visible={loading}
            accent={colors.amber500}
            label="Refreshing"
          />
        </View>
        <Text style={[styles.greeting, { color: p.textMuted }]}>
          {greetingForHour(now.getHours())}
        </Text>
        <Text style={[styles.title, { color: p.text }]}>{weekday}</Text>
        <Text style={[styles.subtitle, { color: p.textMuted }]}>{dateLabel}</Text>

        <Pressable
          style={({ pressed }) => [
            styles.card,
            styles.cardFirst,
            {
              backgroundColor: p.card,
              borderColor: p.border,
            },
            pressed && styles.cardPressed,
          ]}
          onPress={() => navigation.navigate("MorningFlow")}
        >
          <View style={styles.cardIconWrap}>
            <View style={[styles.iconBlob, { backgroundColor: colors.amber100 }]}>
              <Ionicons name="cafe" size={20} color={colors.amber600} />
            </View>
            <Text style={[styles.cardEyebrow, { color: colors.amber600 }]}>
              6:00 AM
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: p.text }]}>Morning Flow</Text>
          <Text style={[styles.cardBody, { color: p.textMuted }]}>
            Checklist, timers, and today’s top 3.
          </Text>
          {loading && !morningReady ? (
            <CardSkeleton accent={colors.amber500} dark={dark} />
          ) : morningReady ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={[styles.cardMeta, { color: p.textSoft }]}>
                  {morningDone}/{morningTotal} steps
                </Text>
                <Text style={[styles.cardMeta, { color: colors.amber600 }]}>
                  {Math.round(((morningDone ?? 0) / (morningTotal || 1)) * 100)}%
                </Text>
              </View>
              <ProgressBar
                value={morningDone ?? 0}
                max={morningTotal ?? 1}
                color={colors.amber500}
                trackColor={track}
              />
            </View>
          ) : (
            <Text style={[styles.cardCta, { color: colors.amber600 }]}>
              Open Morning
            </Text>
          )}
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: p.card,
              borderColor: p.border,
            },
            pressed && styles.cardPressed,
          ]}
          onPress={() => navigation.navigate("WorkoutPlan")}
        >
          <View style={styles.cardIconWrap}>
            <View style={[styles.iconBlob, { backgroundColor: colors.sage100 }]}>
              <Ionicons name="barbell" size={20} color={colors.sage600} />
            </View>
            <Text style={[styles.cardEyebrow, { color: colors.sage600 }]}>
              {workoutRest ? "Rest day" : "Training"}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: p.text }]}>
            {workoutFocus ?? "Workout Plan"}
          </Text>
          <Text style={[styles.cardBody, { color: p.textMuted }]}>
            {workoutRest
              ? "Recovery day — optional stretch and rest well."
              : "30 min jog + 30 min bands and bodyweight."}
          </Text>
          {loading && !workoutReady ? (
            <CardSkeleton accent={colors.sage500} dark={dark} />
          ) : workoutReady ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={[styles.cardMeta, { color: p.textSoft }]}>
                  {workoutDone}/{workoutTotal}{" "}
                  {workoutRest ? "recovery" : "exercises"}
                </Text>
                <Text style={[styles.cardMeta, { color: colors.sage600 }]}>
                  {Math.round(((workoutDone ?? 0) / (workoutTotal || 1)) * 100)}%
                </Text>
              </View>
              <ProgressBar
                value={workoutDone ?? 0}
                max={workoutTotal ?? 1}
                color={colors.sage500}
                trackColor={track}
              />
            </View>
          ) : (
            <Text style={[styles.cardCta, { color: colors.sage600 }]}>
              Open Workout
            </Text>
          )}
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: p.card,
              borderColor: p.border,
            },
            pressed && styles.cardPressed,
          ]}
          onPress={() => navigation.navigate("TodoList")}
        >
          <View style={styles.cardIconWrap}>
            <View
              style={[styles.iconBlob, { backgroundColor: colors.serenity100 }]}
            >
              <Ionicons name="checkbox" size={20} color={colors.serenity600} />
            </View>
            <Text style={[styles.cardEyebrow, { color: colors.serenity600 }]}>
              {todoReady && todoActive != null && todoActive > 0
                ? `${todoActive} open`
                : "One list"}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: p.text }]}>Todo List</Text>
          <Text style={[styles.cardBody, { color: p.textMuted }]}>
            {todoReady
              ? `☀ ${todoDailyActive ?? 0} daily · ⚑ ${todoTaskActive ?? 0} tasks · ✦ ${todoWishlistActive ?? 0} wish`
              : "Tag items Daily or Task, then filter the list."}
          </Text>
          {loading && !todoReady ? (
            <CardSkeleton accent={colors.serenity500} dark={dark} />
          ) : todoReady && (todoTotal ?? 0) > 0 ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressMeta}>
                <Text style={[styles.cardMeta, { color: p.textSoft }]}>
                  {todoDone}/{todoTotal} done
                </Text>
                <Text style={[styles.cardMeta, { color: colors.serenity600 }]}>
                  {Math.round(((todoDone ?? 0) / (todoTotal || 1)) * 100)}%
                </Text>
              </View>
              <ProgressBar
                value={todoDone ?? 0}
                max={todoTotal ?? 1}
                color={colors.serenity500}
                trackColor={track}
              />
            </View>
          ) : (
            <Text style={[styles.cardCta, { color: colors.serenity600 }]}>
              Open Todos
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 32,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  greeting: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 4,
  },
  title: {
    fontSize: 36,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 16,
    lineHeight: 22,
  },
  card: {
    marginTop: 16,
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
  },
  cardFirst: {
    marginTop: 28,
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  cardIconWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  iconBlob: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardEyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: "600",
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardCta: {
    marginTop: 16,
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
});
