import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { api } from "@/src/api/client";
import { Stars } from "@/src/components/Stars";
import { CATEGORIES, CategoryKey } from "@/src/categories";
import { colors, shadow } from "@/src/theme";

interface SectionState {
  checkboxes: Record<string, boolean>;
  rating: number;
  comment: string;
}

const emptySection = (): SectionState => ({ checkboxes: {}, rating: 0, comment: "" });

export default function AddReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [sections, setSections] = useState<Record<CategoryKey, SectionState>>({
    facilities: emptySection(),
    access: emptySection(),
    food: emptySection(),
    parking: emptySection(),
  });
  const [expanded, setExpanded] = useState<CategoryKey | null>("facilities");
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateSection = (key: CategoryKey, patch: Partial<SectionState>) => {
    setSections((s) => ({ ...s, [key]: { ...s[key], ...patch } }));
  };

  const toggleCheckbox = (key: CategoryKey, cbKey: string) => {
    setSections((s) => ({
      ...s,
      [key]: {
        ...s[key],
        checkboxes: { ...s[key].checkboxes, [cbKey]: !s[key].checkboxes[cbKey] },
      },
    }));
  };

  const addPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted" && perm.canAskAgain !== false) {
        if (!perm.granted) {
          Alert.alert("Permission needed", "Allow photo library access to attach photos.");
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.6,
        base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const a = result.assets[0];
        const b64 = a.base64
          ? `data:image/jpeg;base64,${a.base64}`
          : a.uri;
        setPhotos((p) => [...p, b64].slice(0, 6));
      }
    } catch (e) {
      console.warn(e);
    }
  };

  const removePhoto = (i: number) => {
    setPhotos((p) => p.filter((_, idx) => idx !== i));
  };

  const ratedCount = (Object.values(sections) as SectionState[]).filter((s) => s.rating > 0).length;

  const submit = async () => {
    if (ratedCount === 0) {
      setError("Please rate at least one category before submitting.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await api.addReview(id!, {
        facilities: sections.facilities,
        access: sections.access,
        food: sections.food,
        parking: sections.parking,
        photos,
      });
      router.back();
    } catch (e: any) {
      setError(e?.message || "Submit failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backCircle} testID="review-back-button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Write a review</Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.helper}>
            Rate each category that applies. Skip any that don't apply.
          </Text>

          {CATEGORIES.map((cat) => {
            const sec = sections[cat.key];
            const isOpen = expanded === cat.key;
            const checked = Object.values(sec.checkboxes).filter(Boolean).length;
            return (
              <View key={cat.key} style={styles.accordion} testID={`section-${cat.key}`}>
                <TouchableOpacity
                  style={styles.accordionHeader}
                  onPress={() => setExpanded(isOpen ? null : cat.key)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  testID={`section-header-${cat.key}`}
                >
                  <View style={[styles.catIcon, { backgroundColor: cat.color + "18" }]}>
                    <Ionicons name={cat.iconName as any} size={22} color={cat.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.catName}>{cat.title}</Text>
                    <Text style={styles.catSummary}>
                      {sec.rating > 0 ? `${sec.rating}★` : "Not rated"}
                      {checked > 0 ? ` • ${checked} option${checked > 1 ? "s" : ""}` : ""}
                    </Text>
                  </View>
                  <Ionicons
                    name={isOpen ? "chevron-up" : "chevron-down"}
                    size={22}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>

                {isOpen && (
                  <View style={styles.accordionBody}>
                    <Text style={styles.miniLabel}>Features</Text>
                    {cat.checkboxes.map((cb) => {
                      const isChecked = !!sec.checkboxes[cb.key];
                      return (
                        <TouchableOpacity
                          key={cb.key}
                          style={styles.checkRow}
                          onPress={() => toggleCheckbox(cat.key, cb.key)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isChecked }}
                          accessibilityLabel={cb.label}
                          testID={`checkbox-${cat.key}-${cb.key}`}
                        >
                          <View style={[styles.checkbox, isChecked && styles.checkboxOn]}>
                            {isChecked && <Ionicons name="checkmark" size={18} color="#fff" />}
                          </View>
                          <Text style={styles.checkLabel}>{cb.label}</Text>
                        </TouchableOpacity>
                      );
                    })}

                    <Text style={styles.miniLabel}>{cat.ratingLabel}</Text>
                    <Stars
                      value={sec.rating}
                      onChange={(n) => updateSection(cat.key, { rating: n })}
                      testIDPrefix={`star-${cat.key}`}
                      size={36}
                    />

                    <Text style={styles.miniLabel}>Comments (optional)</Text>
                    <TextInput
                      style={styles.textarea}
                      multiline
                      placeholder={`Share details about ${cat.title.toLowerCase()}...`}
                      placeholderTextColor={colors.textMuted}
                      value={sec.comment}
                      onChangeText={(t) => updateSection(cat.key, { comment: t })}
                      testID={`comment-${cat.key}`}
                    />
                  </View>
                )}
              </View>
            );
          })}

          <View style={styles.photosBlock}>
            <Text style={styles.miniLabel}>Photos (optional)</Text>
            <View style={styles.photoRow}>
              {photos.map((p, i) => (
                <View key={i} style={styles.photoWrap}>
                  <Image source={{ uri: p }} style={styles.photo} />
                  <TouchableOpacity
                    style={styles.photoRemove}
                    onPress={() => removePhoto(i)}
                    testID={`remove-photo-${i}`}
                  >
                    <Ionicons name="close" size={14} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
              {photos.length < 6 && (
                <TouchableOpacity style={styles.addPhoto} onPress={addPhoto} testID="add-photo-button">
                  <Ionicons name="camera" size={26} color={colors.primary} />
                  <Text style={styles.addPhotoText}>Add</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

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
            testID="submit-review-button"
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitText}>Submit review</Text>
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
  scroll: { padding: 16, paddingBottom: 40, gap: 12 },
  helper: { color: colors.textSecondary, fontSize: 14, marginBottom: 4 },
  accordion: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  accordionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    minHeight: 64,
  },
  catIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  catName: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  catSummary: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  accordionBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  miniLabel: { fontSize: 11, fontWeight: "800", color: colors.textPrimary, letterSpacing: 1.2, marginTop: 12 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkLabel: { flex: 1, fontSize: 15, color: colors.textPrimary },
  textarea: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    textAlignVertical: "top",
  },
  photosBlock: { gap: 8 },
  photoRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photoWrap: { position: "relative" },
  photo: { width: 84, height: 84, borderRadius: 10, backgroundColor: colors.surface },
  photoRemove: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
  addPhoto: {
    width: 84,
    height: 84,
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.primary,
    backgroundColor: colors.primary + "10",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoText: { color: colors.primary, fontSize: 12, fontWeight: "700", marginTop: 4 },
  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "#FEE4E2", borderColor: "#FECDCA", borderWidth: 1,
    padding: 12, borderRadius: 12,
  },
  errorText: { color: colors.error, fontSize: 14, flex: 1, fontWeight: "600" },
  submitBtn: {
    minHeight: 56,
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    ...shadow.floating,
  },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "800" },
});
