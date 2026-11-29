export const colors = {
  sand50: "#FAF8F5",
  sand100: "#F4F0E8",
  sand200: "#E8E0D2",
  sand900: "#1A1916",
  sand950: "#12110F",
  sage50: "#F2F7F4",
  sage100: "#E1EDE6",
  sage500: "#4A7C59",
  sage600: "#3B6447",
  amber50: "#FFF9ED",
  amber100: "#FEF0D4",
  amber500: "#D97706",
  amber600: "#B45309",
  amber700: "#B45309",
  serenity50: "#F0F5FA",
  serenity100: "#E0EBF5",
  serenity500: "#3B6E8C",
  serenity600: "#2D556D",
  slate400: "#94A3B8",
  slate500: "#64748B",
  slate600: "#475569",
  slate800: "#1E293B",
  slate900: "#0F172A",
  stone300: "#D6D3D1",
  stone400: "#A8A29E",
  stone500: "#78716C",
  stone800: "#292524",
  white: "#FFFFFF",
  rose300: "#FDA4AF",
};

export type ThemeMode = "light" | "dark";

export function palette(mode: ThemeMode) {
  const dark = mode === "dark";
  return {
    bg: dark ? colors.sand950 : colors.sand50,
    card: dark ? colors.sand900 : colors.white,
    border: dark ? colors.stone800 : colors.sand200,
    text: dark ? "#F5F5F4" : colors.slate800,
    textMuted: dark ? colors.stone400 : colors.slate500,
    textSoft: dark ? colors.stone500 : colors.slate400,
    accent: colors.amber500,
    sage: colors.sage500,
    serenity: colors.serenity500,
    timerBg: dark ? colors.stone800 : colors.slate900,
  };
}
