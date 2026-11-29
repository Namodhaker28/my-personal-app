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
import { fetchToday } from "../api/morningFlow";
import { fetchTodayWorkout } from "../api/workoutPlan";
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
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  const [morningDone, setMorningDone] = useState<number | null>(null);
  const [morningTotal, setMorningTotal] = useState<number | null>(null);
  const [workoutDone, setWorkoutDone] = useState<number | null>(null);
  const [workoutTotal, setWorkoutTotal] = useState<number | null>(null);
  const [workoutFocus, setWorkoutFocus] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      (async () => {
        try {
          const [morning, workout] = await Promise.all([
            fetchToday().catch(() => null),
            fetchTodayWorkout().catch(() => null),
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
          }
        } catch {
          // Home still works offline — cards just omit live progress.
        }
      })();

      return () => {
        active = false;
      };
    }, [])
  );

  const morningProgress =
    morningTotal != null && morningDone != null
      ? `${morningDone}/${morningTotal} done`
      : "Checklist · timers · priorities";

  const workoutProgress =
    workoutTotal != null && workoutDone != null
      ? `${workoutDone}/${workoutTotal} done${
          workoutFocus ? ` · ${workoutFocus}` : ""
        }`
      : "6-day jog + bands plan";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: p.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.eyebrow, { color: colors.amber600 }]}>Personal</Text>
        <Text style={[styles.greeting, { color: p.textMuted }]}>
          {greetingForHour(now.getHours())}
        </Text>
        <Text style={[styles.title, { color: p.text }]}>My Daily Tools</Text>
        <Text style={[styles.subtitle, { color: p.textMuted }]}>
          {dateLabel} — jump into today's routines from here.
        </Text>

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
          <View style={styles.cardTop}>
            <Text style={[styles.cardEyebrow, { color: colors.amber600 }]}>
              6:00 AM
            </Text>
            <Text style={[styles.cardMeta, { color: p.textSoft }]}>
              {morningProgress}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: p.text }]}>Morning Flow</Text>
          <Text style={[styles.cardBody, { color: p.textMuted }]}>
            9-step checklist with timers, Top 3 priorities, streaks, and daily
            reset.
          </Text>
          <Text style={[styles.cardCta, { color: colors.amber600 }]}>
            Open Morning →
          </Text>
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
          <View style={styles.cardTop}>
            <Text style={[styles.cardEyebrow, { color: colors.sage600 }]}>
              Training
            </Text>
            <Text style={[styles.cardMeta, { color: p.textSoft }]}>
              {workoutProgress}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: p.text }]}>Workout Plan</Text>
          <Text style={[styles.cardBody, { color: p.textMuted }]}>
            6-day plan: 30 min jog + 30 min bands/bodyweight. Mon–Sat checklist,
            Sunday rest.
          </Text>
          <Text style={[styles.cardCta, { color: colors.sage600 }]}>
            Open Workout →
          </Text>
        </Pressable>

        <View
          style={[
            styles.note,
            {
              backgroundColor: dark ? colors.stone800 : colors.sand100,
            },
          ]}
        >
          <Text style={[styles.noteText, { color: p.textMuted }]}>
            Use the tabs below anytime — Home is your overview; Morning and
            Workout keep the full checklists.
          </Text>
        </View>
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
    paddingTop: 20,
    paddingBottom: 32,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  greeting: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 4,
  },
  title: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    maxWidth: 340,
  },
  card: {
    marginTop: 16,
    borderRadius: 20,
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
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 6,
  },
  cardEyebrow: {
    fontSize: 12,
    fontWeight: "700",
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
    textAlign: "right",
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 8,
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  cardCta: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: "700",
  },
  note: {
    marginTop: 24,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  noteText: {
    fontSize: 13,
    lineHeight: 19,
  },
});
