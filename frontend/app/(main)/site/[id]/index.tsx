import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api/client";
import { Stars } from "@/src/components/Stars";
import { CATEGORIES } from "@/src/categories";
import { colors, shadow } from "@/src/theme";

export default function SiteDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [site, setSite] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [s, rs] = await Promise.all([api.getSite(id), api.listReviews(id)]);
      setSite(s);
      setReviews(rs);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }
  if (!site) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text>Site not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const categoryRatings = [
    { key: "facilities", value: site.avg_facilities },
    { key: "access", value: site.avg_access },
    { key: "food", value: site.avg_food },
    { key: "parking", value: site.avg_parking },
  ] as const;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backCircle}
          onPress={() => router.back()}
          testID="back-button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Place Details</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        <Text style={styles.name} testID="site-name">{site.name}</Text>
        <View style={styles.addrRow}>
          <Ionicons name="location-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.address}>{site.address}</Text>
        </View>

        <View style={styles.overallCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.overallLabel}>OVERALL ACCESSIBILITY</Text>
            {site.avg_overall ? (
              <View style={styles.overallRow}>
                <Text style={styles.overallScore}>{site.avg_overall.toFixed(1)}</Text>
                <Stars value={Math.round(site.avg_overall)} readOnly size={20} />
              </View>
            ) : (
              <Text style={styles.noRatings}>No ratings yet — be the first!</Text>
            )}
            <Text style={styles.reviewCount}>
              {site.review_count} review{site.review_count === 1 ? "" : "s"}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionH}>Category Ratings</Text>
        <View style={styles.categoryGrid}>
          {categoryRatings.map(({ key, value }) => {
            const cat = CATEGORIES.find((c) => c.key === key)!;
            return (
              <View key={key} style={styles.catCard} testID={`cat-rating-${key}`}>
                <View style={[styles.catIconWrap, { backgroundColor: cat.color + "15" }]}>
                  <Ionicons name={cat.iconName as any} size={20} color={cat.color} />
                </View>
                <Text style={styles.catTitle}>{cat.title}</Text>
                {value ? (
                  <View style={styles.catRatingRow}>
                    <Ionicons name="star" size={14} color={colors.star} />
                    <Text style={styles.catRatingText}>{value.toFixed(1)}</Text>
                  </View>
                ) : (
                  <Text style={styles.catNoRating}>—</Text>
                )}
              </View>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.reviewBtn}
          onPress={() => router.push(`/(main)/site/${site.site_id}/review`)}
          testID="add-review-button"
          accessibilityRole="button"
        >
          <Ionicons name="create-outline" size={20} color="#fff" />
          <Text style={styles.reviewBtnText}>Write a review</Text>
        </TouchableOpacity>

        <Text style={styles.sectionH}>Reviews ({reviews.length})</Text>
        {reviews.length === 0 && (
          <View style={styles.emptyCard}>
            <Ionicons name="chatbubble-outline" size={28} color={colors.textMuted} />
            <Text style={styles.emptyText}>No reviews yet. Share your experience!</Text>
          </View>
        )}
        {reviews.map((r) => (
          <View key={r.review_id} style={styles.reviewCard} testID={`review-${r.review_id}`}>
            <View style={styles.reviewHeader}>
              <View style={styles.reviewAvatar}>
                <Text style={styles.reviewAvatarText}>{(r.user_name || "?")[0].toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.reviewName}>{r.user_name}</Text>
                <Text style={styles.reviewDate}>{new Date(r.created_at).toLocaleDateString()}</Text>
              </View>
            </View>
            <View style={styles.reviewSections}>
              {CATEGORIES.map((cat) => {
                const sec = r[cat.key];
                if (!sec) return null;
                const checkedItems = cat.checkboxes
                  .filter((cb) => sec.checkboxes && sec.checkboxes[cb.key])
                  .map((cb) => cb.label);
                return (
                  <View key={cat.key} style={styles.reviewSec}>
                    <View style={styles.reviewSecHeader}>
                      <Ionicons name={cat.iconName as any} size={16} color={cat.color} />
                      <Text style={styles.reviewSecTitle}>{cat.title}</Text>
                      {sec.rating > 0 && (
                        <View style={styles.reviewSecRating}>
                          <Ionicons name="star" size={12} color={colors.star} />
                          <Text style={styles.reviewSecRatingText}>{sec.rating}</Text>
                        </View>
                      )}
                    </View>
                    {checkedItems.length > 0 && (
                      <View style={styles.chipsRow}>
                        {checkedItems.map((label) => (
                          <View key={label} style={styles.chip}>
                            <Text style={styles.chipText}>{label}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                    {sec.comment ? <Text style={styles.reviewComment}>{sec.comment}</Text> : null}
                  </View>
                );
              })}
            </View>
            {r.photos?.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photosRow}>
                {r.photos.map((p: string, idx: number) => (
                  <Image
                    key={idx}
                    source={{ uri: p.startsWith("data:") ? p : `data:image/jpeg;base64,${p}` }}
                    style={styles.photo}
                  />
                ))}
              </ScrollView>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  backCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginLeft: 4,
  },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  scroll: { padding: 20, paddingBottom: 40 },
  name: { fontSize: 26, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.5 },
  addrRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, marginBottom: 16 },
  address: { fontSize: 14, color: colors.textSecondary, flex: 1 },
  overallCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  overallLabel: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, letterSpacing: 1.2 },
  overallRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  overallScore: { fontSize: 36, fontWeight: "800", color: colors.textPrimary, letterSpacing: -1 },
  reviewCount: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  noRatings: { fontSize: 15, color: colors.textSecondary, marginTop: 8, fontWeight: "600" },
  sectionH: { fontSize: 13, fontWeight: "800", color: colors.textPrimary, letterSpacing: 1.2, marginTop: 24, marginBottom: 12 },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  catCard: {
    width: "47%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 6,
  },
  catIconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  catTitle: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  catRatingRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  catRatingText: { fontSize: 16, fontWeight: "800", color: colors.textPrimary },
  catNoRating: { fontSize: 16, fontWeight: "700", color: colors.textMuted },
  reviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 52,
    backgroundColor: colors.primary,
    borderRadius: 12,
    marginTop: 20,
  },
  reviewBtnText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  emptyCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyText: { color: colors.textSecondary, fontSize: 14, textAlign: "center" },
  reviewCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    ...shadow.card,
  },
  reviewHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  reviewAvatar: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
  reviewAvatarText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  reviewName: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  reviewDate: { fontSize: 12, color: colors.textSecondary },
  reviewSections: { gap: 14 },
  reviewSec: { gap: 6 },
  reviewSecHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  reviewSecTitle: { fontSize: 14, fontWeight: "700", color: colors.textPrimary, flex: 1 },
  reviewSecRating: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  reviewSecRatingText: { fontSize: 12, fontWeight: "800", color: "#92400E" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  chipText: { fontSize: 12, color: colors.textPrimary, fontWeight: "600" },
  reviewComment: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, fontStyle: "italic" },
  photosRow: { marginTop: 10 },
  photo: { width: 100, height: 100, borderRadius: 10, marginRight: 8, backgroundColor: colors.surface },
});
