import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Link, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth/AuthContext";
import { colors } from "@/src/theme";

export default function RegisterScreen() {
  const { register, loginWithGoogle } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"none" | "email" | "google">("none");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    if (!email || !password) {
      setError("Please enter email and password.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setBusy("email");
    try {
      await register(email.trim(), password, name.trim() || undefined);
      router.replace("/(main)/map");
    } catch (e: any) {
      setError(e?.message || "Registration failed");
    } finally {
      setBusy("none");
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setBusy("google");
    try {
      await loginWithGoogle();
    } catch (e: any) {
      setError(e?.message || "Google sign-in failed");
      setBusy("none");
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.topBar}>
          <Link href="/login" replace asChild>
            <TouchableOpacity style={styles.backCircle} testID="register-back-button" accessibilityLabel="Back to sign in">
              <Ionicons name="chevron-back" size={22} color="#111827" />
            </TouchableOpacity>
          </Link>
        </View>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <View style={styles.logoCircle}>
              <Text style={styles.logoText}>A</Text>
            </View>
            <View>
              <Text style={styles.brand}>AccessMap</Text>
              <Text style={styles.tag}>Join the community</Text>
            </View>
          </View>

          <Text style={styles.h1}>Create your account</Text>
          <Text style={styles.sub}>Help others find truly accessible places.</Text>

          {error ? (
            <View style={styles.errorBox} testID="register-error">
              <Ionicons name="alert-circle" size={18} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>NAME (OPTIONAL)</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Alex Doe"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            testID="register-name-input"
          />
          <Text style={styles.label}>EMAIL</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            style={styles.input}
            testID="register-email-input"
          />
          <Text style={styles.label}>PASSWORD</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            style={styles.input}
            testID="register-password-input"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, busy !== "none" && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={busy !== "none"}
            testID="register-submit-button"
          >
            {busy === "email" ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Create account</Text>
            )}
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.line} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.line} />
          </View>

          <TouchableOpacity
            style={styles.googleBtn}
            onPress={handleGoogle}
            disabled={busy !== "none"}
            testID="register-google-button"
          >
            {busy === "google" ? (
              <ActivityIndicator color={colors.textPrimary} />
            ) : (
              <>
                <Ionicons name="logo-google" size={20} color={colors.textPrimary} />
                <Text style={styles.googleBtnText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/login" replace asChild>
              <TouchableOpacity testID="link-login">
                <Text style={styles.footerLink}>Sign in</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: { paddingHorizontal: 20, paddingTop: 12 },
  backBtn: {
    width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center",
  },
  backCircle: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "#F3F4F6",
    borderWidth: 1, borderColor: "#E5E7EB",
  },
  container: { padding: 24 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  logoCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
  logoText: { color: "#fff", fontSize: 22, fontWeight: "800" },
  brand: { fontSize: 20, fontWeight: "800", color: colors.textPrimary },
  tag: { fontSize: 12, color: colors.textSecondary },
  h1: { fontSize: 28, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.5 },
  sub: { fontSize: 15, color: colors.textSecondary, marginTop: 4, marginBottom: 8 },
  label: { fontSize: 12, fontWeight: "700", color: colors.textPrimary, letterSpacing: 1.2, marginTop: 16, marginBottom: 6 },
  input: {
    minHeight: 52, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12,
    paddingHorizontal: 16, fontSize: 16, color: colors.textPrimary, backgroundColor: colors.surface,
  },
  primaryBtn: {
    minHeight: 52, backgroundColor: colors.primary, borderRadius: 12,
    alignItems: "center", justifyContent: "center", marginTop: 24,
  },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: 20 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { paddingHorizontal: 12, color: colors.textMuted, fontWeight: "700", fontSize: 12 },
  googleBtn: {
    minHeight: 52, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12,
    alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10,
    backgroundColor: colors.surfaceElevated,
  },
  googleBtnText: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", marginTop: 28, gap: 6 },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  footerLink: { color: colors.primary, fontSize: 14, fontWeight: "700" },
  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "#FEE4E2", borderColor: "#FECDCA", borderWidth: 1,
    padding: 12, borderRadius: 12, marginTop: 8,
  },
  errorText: { color: colors.error, fontSize: 14, flex: 1, fontWeight: "600" },
});
