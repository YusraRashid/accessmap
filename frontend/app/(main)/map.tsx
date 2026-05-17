import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { MapWebView, MapMarker } from "@/src/components/MapWebView";
import { api } from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, shadow } from "@/src/theme";

const GMAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;
const LONDON = { lat: 51.5074, lng: -0.1278 };

interface SiteItem {
  site_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  category: string;
  review_count: number;
  avg_overall: number | null;
}

export default function MapScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [center, setCenter] = useState(LONDON);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [showResults, setShowResults] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const loadSites = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listSites();
      setSites(data);
    } catch (e) {
      console.warn("Failed to load sites", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSites();
  }, [loadSites]);

  useFocusEffect(
    useCallback(() => {
      loadSites();
    }, [loadSites])
  );

  // Try geolocation on web
  useEffect(() => {
    if (Platform.OS !== "web") return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { timeout: 5000 }
    );
  }, []);

  const markers: MapMarker[] = useMemo(
    () =>
      sites.map((s) => ({
        id: s.site_id,
        lat: s.lat,
        lng: s.lng,
        title: s.name,
        rating: s.avg_overall,
      })),
    [sites]
  );

  const filteredSites = useMemo(() => {
    if (!query.trim()) return [] as SiteItem[];
    const q = query.toLowerCase();
    return sites
      .filter((s) => s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, sites]);

  const handleMarkerPress = (id: string) => {
    router.push(`/(main)/site/${id}`);
  };

  const handleSelectResult = (s: SiteItem) => {
    setQuery("");
    setShowResults(false);
    setCenter({ lat: s.lat, lng: s.lng });
    setTimeout(() => router.push(`/(main)/site/${s.site_id}`), 250);
  };

  return (
    <View style={styles.root} testID="map-screen">
      <MapWebView
        apiKey={GMAPS_KEY}
        markers={markers}
        center={center}
        zoom={13}
        onMarkerPress={handleMarkerPress}
      />

      <SafeAreaView style={styles.overlay} pointerEvents="box-none" edges={["top"]}>
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                setShowResults(true);
              }}
              placeholder="Search places, addresses..."
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              testID="search-input"
              accessibilityLabel="Search places"
              onFocus={() => setShowResults(true)}
            />
            {query.length > 0 && (
              <TouchableOpacity
                onPress={() => { setQuery(""); setShowResults(false); }}
                style={styles.clearBtn}
                testID="search-clear"
              >
                <Ionicons name="close-circle" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={styles.menuBtn}
            onPress={() => setShowMenu((v) => !v)}
            testID="menu-button"
            accessibilityLabel="Account menu"
          >
            {user?.picture ? (
              // @ts-ignore - web img fallback
              Platform.OS === "web" ? (
                <img src={user.picture} alt="" style={{ width: 36, height: 36, borderRadius: 18 }} />
              ) : (
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{(user.name || user.email)[0].toUpperCase()}</Text>
                </View>
              )
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {((user?.name || user?.email || "?")[0] || "?").toUpperCase()}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {showResults && filteredSites.length > 0 && (
          <View style={styles.resultsCard} testID="search-results">
            <FlatList
              data={filteredSites}
              keyExtractor={(i) => i.site_id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.resultItem}
                  onPress={() => handleSelectResult(item)}
                  testID={`search-result-${item.site_id}`}
                >
                  <Ionicons name="location" size={20} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultName}>{item.name}</Text>
                    <Text style={styles.resultAddr} numberOfLines={1}>{item.address}</Text>
                  </View>
                  {item.avg_overall ? (
                    <View style={styles.ratingPill}>
                      <Ionicons name="star" size={12} color={colors.star} />
                      <Text style={styles.ratingPillText}>{item.avg_overall.toFixed(1)}</Text>
                    </View>
                  ) : (
                    <Text style={styles.noRatingText}>New</Text>
                  )}
                </TouchableOpacity>
              )}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
            />
          </View>
        )}

        {showMenu && (
          <View style={styles.menuCard} testID="account-menu">
            <View style={styles.menuHeader}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {((user?.name || user?.email || "?")[0] || "?").toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuName}>{user?.name || "User"}</Text>
                <Text style={styles.menuEmail} numberOfLines={1}>{user?.email}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => { setShowMenu(false); logout(); }}
              testID="menu-logout"
            >
              <Ionicons name="log-out-outline" size={20} color={colors.error} />
              <Text style={[styles.menuItemText, { color: colors.error }]}>Sign out</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>

      <SafeAreaView style={styles.bottomOverlay} edges={["bottom"]} pointerEvents="box-none">
        <View style={styles.statsCard} pointerEvents="box-none">
          <View style={styles.statsRow}>
            <Ionicons name="map" size={18} color={colors.primary} />
            <Text style={styles.statsText}>
              {loading ? "Loading..." : `${sites.length} place${sites.length === 1 ? "" : "s"} mapped`}
            </Text>
            {loading && <ActivityIndicator size="small" color={colors.primary} />}
          </View>
        </View>
        <TouchableOpacity
          style={styles.fab}
          onPress={() => router.push("/(main)/add-site")}
          testID="add-site-fab"
          accessibilityLabel="Add a new site"
        >
          <Ionicons name="add" size={28} color="#fff" />
          <Text style={styles.fabText}>Add Place</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  overlay: { position: "absolute", top: 0, left: 0, right: 0 },
  searchRow: { flexDirection: "row", padding: 12, gap: 10, alignItems: "center" },
  searchBar: {
    flex: 1,
    minHeight: 52,
    backgroundColor: "#fff",
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.floating,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.textPrimary, paddingVertical: 0, height: 48 },
  clearBtn: { padding: 4 },
  menuBtn: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.floating,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  resultsCard: {
    marginHorizontal: 12,
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: 360,
    ...shadow.floating,
  },
  resultItem: {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  resultName: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  resultAddr: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ratingPillText: { fontSize: 12, fontWeight: "700", color: "#92400E" },
  noRatingText: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  sep: { height: 1, backgroundColor: colors.border, marginLeft: 14 },
  menuCard: {
    position: "absolute",
    top: 72,
    right: 12,
    width: 260,
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    ...shadow.floating,
  },
  menuHeader: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 8 },
  menuName: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  menuEmail: { fontSize: 13, color: colors.textSecondary },
  menuItem: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, borderRadius: 8 },
  menuItemText: { fontSize: 15, fontWeight: "600", color: colors.textPrimary },
  bottomOverlay: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "flex-end" },
  statsCard: {
    alignSelf: "flex-start",
    margin: 12,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  statsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statsText: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  fab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 999,
    margin: 16,
    minHeight: 52,
    ...shadow.floating,
  },
  fabText: { color: "#fff", fontWeight: "800", fontSize: 15, paddingRight: 4 },
});
