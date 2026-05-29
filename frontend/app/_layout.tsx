import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Font from "expo-font";
import { AuthProvider } from "@/src/auth/AuthContext";

const IONICONS_TTF_URL =
  "https://cdn.jsdelivr.net/npm/@expo/vector-icons@15.0.3/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf";

function injectWebFont() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  if (document.getElementById("ionicons-font-face")) return;
  const style = document.createElement("style");
  style.id = "ionicons-font-face";
  style.textContent = `@font-face {
    font-family: 'Ionicons';
    src: url('${IONICONS_TTF_URL}') format('truetype');
    font-weight: normal;
    font-style: normal;
  }`;
  document.head.appendChild(style);
}

export default function RootLayout() {
  const [fontsLoaded, setFontsLoaded] = useState(Platform.OS === "web");

  useEffect(() => {
    if (Platform.OS === "web") {
      injectWebFont();
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await Font.loadAsync(Ionicons.font);
      } catch (e) {
        console.warn("Font load failed", e);
      } finally {
        if (!cancelled) setFontsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="(main)" />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
