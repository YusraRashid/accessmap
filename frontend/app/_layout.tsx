import React, { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Font from "expo-font";
import { AuthProvider } from "@/src/auth/AuthContext";

const IONICONS_TTF_URL =
  "https://cdn.jsdelivr.net/npm/@expo/vector-icons@15.0.3/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf";

export default function RootLayout() {
  const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Use explicit URL so it works on web AND native, bypassing the
        // broken local "Ionicons.font" reference on Expo SDK 54 web.
        await Font.loadAsync({ Ionicons: IONICONS_TTF_URL });
      } catch (e) {
        // Even on failure, proceed so the app isn't blocked.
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
