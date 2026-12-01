import { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";

export type SectionKind = "home" | "morning" | "workout" | "todos";

type Props = {
  section: SectionKind;
  message?: string;
  dark?: boolean;
  style?: ViewStyle;
  compact?: boolean;
};

const SECTION = {
  home: {
    icon: "sunny" as const,
    accent: colors.amber500,
    soft: colors.amber100,
    softDark: "#451a0399",
    label: "Gathering today…",
  },
  morning: {
    icon: "cafe" as const,
    accent: colors.amber500,
    soft: colors.amber100,
    softDark: "#451a0399",
    label: "Brewing morning flow…",
  },
  workout: {
    icon: "barbell" as const,
    accent: colors.sage500,
    soft: colors.sage100,
    softDark: "#052e1a99",
    label: "Warming up your plan…",
  },
  todos: {
    icon: "checkbox" as const,
    accent: colors.serenity500,
    soft: colors.serenity100,
    softDark: "#0c4a6e99",
    label: "Lining up your tasks…",
  },
};

export function SectionLoader({
  section,
  message,
  dark = false,
  style,
  compact = false,
}: Props) {
  const theme = SECTION[section];
  const pulse = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const orbitLoop = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: 2200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    orbitLoop.start();
    floatLoop.start();

    return () => {
      pulseLoop.stop();
      orbitLoop.stop();
      floatLoop.stop();
    };
  }, [pulse, orbit, float]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.18],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0.12],
  });
  const iconTranslate = float.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });
  const spin = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const soft = dark ? theme.softDark : theme.soft;
  const size = compact ? 64 : 88;
  const iconSize = compact ? 22 : 28;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, style]}>
      <View style={[styles.stage, { width: size, height: size }]}>
        <Animated.View
          style={[
            styles.ring,
            {
              borderColor: theme.accent,
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.orbit,
            {
              borderColor: theme.accent,
              transform: [{ rotate: spin }],
            },
          ]}
        >
          <View style={[styles.orbitDot, { backgroundColor: theme.accent }]} />
        </Animated.View>
        <Animated.View
          style={[
            styles.iconBlob,
            {
              backgroundColor: soft,
              transform: [{ translateY: iconTranslate }],
            },
          ]}
        >
          <Ionicons name={theme.icon} size={iconSize} color={theme.accent} />
        </Animated.View>
      </View>
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          { color: dark ? colors.stone400 : colors.slate500 },
        ]}
      >
        {message ?? theme.label}
      </Text>
      <View style={styles.bars}>
        {[0, 1, 2].map((i) => (
          <ShimmerBar
            key={i}
            delay={i * 160}
            accent={theme.accent}
            dark={dark}
            width={compact ? 36 + i * 10 : 48 + i * 14}
          />
        ))}
      </View>
    </View>
  );
}

function ShimmerBar({
  delay,
  accent,
  dark,
  width,
}: {
  delay: number;
  accent: string;
  dark: boolean;
  width: number;
}) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, shimmer]);

  const opacity = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 0.85],
  });

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          width,
          backgroundColor: dark ? `${accent}66` : accent,
          opacity,
        },
      ]}
    />
  );
}

export function SyncBadge({
  visible,
  accent,
  label = "Syncing",
}: {
  visible: boolean;
  accent: string;
  label?: string;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, pulse]);

  if (!visible) return null;

  const opacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 1],
  });
  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1],
  });

  return (
    <Animated.View
      style={[
        styles.syncBadge,
        {
          backgroundColor: `${accent}18`,
          borderColor: `${accent}44`,
          opacity,
          transform: [{ scale }],
        },
      ]}
    >
      <View style={[styles.syncDot, { backgroundColor: accent }]} />
      <Text style={[styles.syncText, { color: accent }]}>{label}</Text>
    </Animated.View>
  );
}

export function CardSkeleton({
  accent,
  dark,
}: {
  accent: string;
  dark: boolean;
}) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  const opacity = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.8],
  });

  return (
    <Animated.View style={{ opacity, gap: 8, marginTop: 16 }}>
      <View
        style={[
          styles.skelLine,
          {
            width: "42%",
            backgroundColor: dark ? colors.stone800 : `${accent}33`,
          },
        ]}
      />
      <View
        style={[
          styles.skelLine,
          {
            width: "100%",
            height: 6,
            borderRadius: 999,
            backgroundColor: dark ? colors.stone800 : `${accent}22`,
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 14,
  },
  wrapCompact: {
    gap: 10,
    paddingHorizontal: 12,
  },
  stage: {
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    borderWidth: 2,
  },
  orbit: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    borderWidth: 1.5,
    borderStyle: "dashed",
    opacity: 0.45,
  },
  orbitDot: {
    position: "absolute",
    top: -3,
    alignSelf: "center",
    left: "50%",
    marginLeft: -3,
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  iconBlob: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  labelCompact: {
    fontSize: 12,
  },
  bars: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  bar: {
    height: 4,
    borderRadius: 999,
  },
  syncBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  syncText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  skelLine: {
    height: 10,
    borderRadius: 8,
  },
});
