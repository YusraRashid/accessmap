import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Font from "expo-font";
import { AuthProvider } from "@/src/auth/AuthContext";

const IONICONS_TTF_URL =
  "https://cdn.jsdelivr.net/npm/@expo/vector-icons@15.0.3/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf";

// Conditional KeyboardProvider: only mount on native (it requires native modules).
// On web, the browser handles input/keyboard natively, so a passthrough is fine.
const Keyboard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (Platform.OS === "web") return <>{children}</>;
  const { KeyboardProvider } = require("react-native-keyboard-controller");
  if (!KeyboardProvider) return <>{children}</>;
  return <KeyboardProvider>{children}</KeyboardProvider>;
};

export default function RootLayout() {
  const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await Font.loadAsync({ Ionicons: IONICONS_TTF_URL });
      } catch (e) {
        console.warn("Ionicons font load failed", e);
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
    <Keyboard>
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
    </Keyboard>
  );
}
