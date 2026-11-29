import { Platform } from "react-native";

/**
 * Local API host:
 * - iOS Simulator / web: localhost
 * - Android Emulator: 10.0.2.2
 * - Physical device: set EXPO_PUBLIC_API_HOST to your Mac's LAN IP
 */
const host =
  process.env.EXPO_PUBLIC_API_HOST ||
  (Platform.OS === "android" ? "10.0.2.2" : "127.0.0.1");

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || `http://${host}:4000`;

export const USER_ID = process.env.EXPO_PUBLIC_USER_ID || "personal";
