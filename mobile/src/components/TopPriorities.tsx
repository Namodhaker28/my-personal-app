import { useCallback, useEffect, useRef, useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { savePriorities } from "../api/morningFlow";
import { colors, palette } from "../theme";

const PLACEHOLDERS = [
  "Main deep work goal...",
  "Second key outcome...",
  "Personal / health win...",
];

function toThree(values?: string[] | null) {
  const next = [...(values || [])].slice(0, 3);
  while (next.length < 3) next.push("");
  return next;
}

type Props = {
  initial?: string[] | null;
  p: ReturnType<typeof palette>;
  dark: boolean;
  onSyncStart?: () => void;
  onSyncEnd?: () => void;
};

export function TopPriorities({ initial, p, dark, onSyncStart, onSyncEnd }: Props) {
  const [priorities, setPriorities] = useState<string[]>(() => toThree(initial));
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"saved" | "pending" | "saving" | "failed">(
    "saved"
  );
  const pendingRef = useRef<string[] | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    const next = pendingRef.current;
    if (!next) return;
    pendingRef.current = null;
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    setStatus("saving");
    onSyncStart?.();
    try {
      const data = await savePriorities(next);
      if (pendingRef.current) {
        // A newer draft was typed while the request was in flight — keep it.
        setPriorities([...pendingRef.current]);
      } else {
        setPriorities(toThree(data.priorities));
        setStatus("saved");
      }
    } catch {
      setStatus("failed");
      pendingRef.current = next;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => void flush(), 5000);
    } finally {
      onSyncEnd?.();
    }
  }, [onSyncStart, onSyncEnd]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      const pending = pendingRef.current;
      if (pending) {
        pendingRef.current = null;
        void savePriorities(pending).catch(() => {});
      }
    };
  }, []);

  function onChange(index: number, value: string) {
    const next = [...priorities];
    next[index] = value;
    pendingRef.current = next;
    setPriorities(next);
    setStatus("pending");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => void flush(), 1500);
  }

  function toggleOpen() {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (open && pendingRef.current) void flush();
    setOpen((v) => !v);
  }

  const filled = priorities.filter((v) => v.trim()).length;
  const preview = priorities.find((v) => v.trim()) || "Tap to set today's focus";
  const statusText =
    status === "saving"
      ? "Saving…"
      : status === "pending"
        ? "Editing…"
        : status === "failed"
          ? "Retrying…"
          : null;

  return (
    <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
      <Pressable
        onPress={toggleOpen}
        style={styles.header}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Today's top 3 priorities"
      >
        <View style={[styles.badge, dark && { backgroundColor: "#0c4a6e66" }]}>
          <Text style={styles.badgeText}>{filled}/3</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: p.text }]}>Top 3 priorities</Text>
          {!open ? (
            <Text
              style={[styles.preview, { color: filled ? p.textMuted : p.textSoft }]}
              numberOfLines={1}
            >
              {preview}
            </Text>
          ) : null}
        </View>
        {statusText ? (
          <Text
            style={[
              styles.status,
              { color: status === "failed" ? colors.rose300 : colors.amber600 },
            ]}
          >
            {statusText}
          </Text>
        ) : null}
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={16}
          color={p.textSoft}
        />
      </Pressable>

      {open ? (
        <View style={styles.body}>
          {priorities.map((value, idx) => (
            <View
              key={idx}
              style={[
                styles.inputRow,
                {
                  backgroundColor: dark ? colors.sand950 : colors.sand50,
                  borderColor: p.border,
                },
              ]}
            >
              <Text style={[styles.num, { color: p.textSoft }]}>{idx + 1}</Text>
              <TextInput
                value={value}
                onChangeText={(v) => onChange(idx, v)}
                onBlur={() => {
                  if (pendingRef.current) void flush();
                }}
                placeholder={PLACEHOLDERS[idx]}
                placeholderTextColor={p.textSoft}
                style={[styles.input, { color: p.text }]}
                returnKeyType="done"
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  badge: {
    minWidth: 30,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 7,
    backgroundColor: colors.serenity100,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.serenity600,
  },
  headerText: { flex: 1, minWidth: 0 },
  title: { fontSize: 13, fontWeight: "800" },
  preview: { fontSize: 12, marginTop: 1 },
  status: { fontSize: 11, fontWeight: "600" },
  body: { marginTop: 10, gap: 6 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    gap: 8,
  },
  num: { fontSize: 11, fontWeight: "800", width: 10 },
  input: {
    flex: 1,
    paddingVertical: 7,
    fontSize: 13,
  },
});
