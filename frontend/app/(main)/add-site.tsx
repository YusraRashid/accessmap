import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  ScrollView,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { MapWebView } from "@/src/components/MapWebView";
import { api } from "@/src/api/client";
import { colors, shadow } from "@/src/theme";

const GMAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;
const LONDON = { lat: 51.5074, lng: -0.1278 };

export default function AddSiteScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [center, setCenter] = useState(LONDON);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCenter(loc);
      },
      () => {},
      { timeout: 5000 }
    );
  }, []);

  const submit = async () => {
    setError(null);
    if (!name.trim() || !address.trim()) {
      setError("Please enter a name and address.");
      return;
    }
    if (!picked) {
      setError("Tap the map to pin the location.");
      return;
    }
    setSubmitting(true);
    try {
      const site = await api.createSite({
        name: name.trim(),
        address: address.trim(),
        lat: picked.lat,
        lng: picked.lng,
        description: description.trim() || undefined,
      });
      router.replace(`/(main)/site/${site.site_id}`);
    } catch (e: any) {
      setError(e?.message || "Could not add site");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backCircle} testID="addsite-back-button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add a Place</Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.helper}>Tap the map to drop a pin on the venue location.</Text>

          <View style={styles.mapBox}>
            <MapWebView
              apiKey={GMAPS_KEY}
              markers={[]}
              center={center}
              zoom={14}
              pickMode={true}
              pickedLocation={picked}
              onMapPress={(lat, lng) => setPicked({ lat, lng })}
            />
          </View>

          {picked ? (
            <View style={styles.pickedRow}>
              <Ionicons name="pin" size={16} color={colors.primary} />
              <Text style={styles.pickedText}>
                {picked.lat.toFixed(5)}, {picked.lng.toFixed(5)}
              </Text>
            </View>
          ) : (
            <View style={styles.pickedRow}>
              <Ionicons name="hand-left-outline" size={16} color={colors.textMuted} />
              <Text style={[styles.pickedText, { color: colors.textMuted }]}>Tap map to set location</Text>
            </View>
          )}

          <Text style={styles.label}>PLACE NAME</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. The Sunshine Cafe"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            testID="addsite-name-input"
          />

          <Text style={styles.label}>ADDRESS</Text>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="Street, City, Postcode"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            testID="addsite-address-input"
          />

          <Text style={styles.label}>DESCRIPTION (OPTIONAL)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="A short note about this place"
            placeholderTextColor={colors.textMuted}
            multiline
            style={[styles.input, { minHeight: 90, textAlignVertical: "top", paddingTop: 14 }]}
            testID="addsite-description-input"
          />

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
            onPress={submit}
            disabled={submitting}
            testID="addsite-submit-button"
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitText}>Add place</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  backCircle: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "#F3F4F6",
    borderWidth: 1, borderColor: "#E5E7EB",
    marginLeft: 4,
  },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "700", color: colors.textPrimary },
  scroll: { padding: 16, paddingBottom: 40 },
  helper: { color: colors.textSecondary, fontSize: 14, marginBottom: 10 },
  mapBox: {
    height: 280,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pickedRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  pickedText: { fontSize: 13, color: colors.textPrimary, fontWeight: "600" },
  label: { fontSize: 11, fontWeight: "800", color: colors.textPrimary, letterSpacing: 1.2, marginTop: 18, marginBottom: 6 },
  input: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "#FEE4E2", borderColor: "#FECDCA", borderWidth: 1,
    padding: 12, borderRadius: 12, marginTop: 14,
  },
  errorText: { color: colors.error, fontSize: 14, flex: 1, fontWeight: "600" },
  submitBtn: {
    minHeight: 56, backgroundColor: colors.primary, borderRadius: 14,
    alignItems: "center", justifyContent: "center", marginTop: 24, ...shadow.floating,
  },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "800" },
});
