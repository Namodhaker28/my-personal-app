import type { ComponentProps } from "react";
import { Ionicons } from "@expo/vector-icons";

type IconName = ComponentProps<typeof Ionicons>["name"];

type Props = {
  name: IconName;
  color: string;
  focused: boolean;
};

export function TabBarIcon({ name, color, focused }: Props) {
  return (
    <Ionicons
      name={name}
      size={focused ? 22 : 20}
      color={color}
      style={{ marginTop: 1 }}
    />
  );
}
