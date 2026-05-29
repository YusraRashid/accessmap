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

interface PlaceResult {
  place_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  site_id: string | null;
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
  const [placeResults, setPlaceResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [importingPlace, setImportingPlace] = useState<string | null>(null);
  const [poiImporting, setPoiImporting] = useState(false);
  const [zoom, setZoom] = useState(13);
  const searchTimer = useRef<any>(null);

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

  const localMatches = useMemo(() => {
    if (!query.trim()) return [] as SiteItem[];
    const q = query.toLowerCase();
    return sites
      .filter((s) => s.name.toLowerCase().includes(q) || s.address.toLowerCase().includes(q))
      .slice(0, 5);
  }, [query, sites]);

  // Debounced Google Places search
  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!query.trim() || query.trim().length < 3) {
      setPlaceResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(async () => {
      try {
        const data = await api.searchPlaces(query.trim(), center.lat, center.lng);
        setPlaceResults(data);
      } catch (e) {
        setPlaceResults([]);
      } finally {
        setSearching(false);
      }
    }, 450);
    return () => searchTimer.current && clearTimeout(searchTimer.current);
  }, [query, center.lat, center.lng]);

  const handleMarkerPress = (id: string) => {
    router.push(`/(main)/site/${id}`);
  };

  const handleSelectLocal = (s: SiteItem) => {
    setQuery("");
    setShowResults(false);
    setCenter({ lat: s.lat, lng: s.lng });
    setZoom(17);
    setTimeout(() => router.push(`/(main)/site/${s.site_id}`), 200);
  };

  const handleSelectPlace = async (p: PlaceResult) => {
    setShowResults(false);
    setCenter({ lat: p.lat, lng: p.lng });
    setZoom(17);
    // If already in DB, just open
    if (p.site_id) {
      setQuery("");
      router.push(`/(main)/site/${p.site_id}`);
      return;
    }
    // Else import it now
    setImportingPlace(p.place_id);
    try {
      const site = await api.createSite({
        name: p.name,
        address: p.address,
        lat: p.lat,
        lng: p.lng,
        google_place_id: p.place_id,
      });
      setQuery("");
      await loadSites();
      router.push(`/(main)/site/${site.site_id}`);
    } catch (e) {
      console.warn("import failed", e);
    } finally {
      setImportingPlace(null);
    }
  };

  const handlePoiPress = async (placeId: string, lat: number, lng: number) => {
    setCenter({ lat, lng });
    setZoom(17);
    setPoiImporting(true);
    try {
      const site = await api.importPlace(placeId);
      await loadSites();
      router.push(`/(main)/site/${site.site_id}`);
    } catch (e) {
      console.warn("POI import failed", e);
    } finally {
      setPoiImporting(false);
    }
  };

  // Filter out place results that overlap with local sites (by google_place_id)
  const newPlaceResults = useMemo(
    () => placeResults.filter((p) => !p.site_id),
    [placeResults]
  );

  return (
    <View style={styles.root} testID="map-screen">
      <MapWebView
        apiKey={GMAPS_KEY}
        markers={markers}
        center={center}
        zoom={zoom}
        onMarkerPress={handleMarkerPress}
        onPoiPress={handlePoiPress}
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
              placeholder="Search places, landmarks, addresses..."
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              testID="search-input"
              accessibilityLabel="Search places"
              onFocus={() => setShowResults(true)}
            />
            {searching ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : query.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setQuery("");
                  setShowResults(false);
                  setPlaceResults([]);
                }}
                style={styles.clearBtn}
                testID="search-clear"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={styles.menuBtn}
            onPress={() => setShowMenu((v) => !v)}
            testID="menu-button"
            accessibilityLabel="Account menu"
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {((user?.name || user?.email || "?")[0] || "?").toUpperCase()}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {showResults && (localMatches.length > 0 || newPlaceResults.length > 0) && (
          <View style={styles.resultsCard} testID="search-results">
            <FlatList
              data={[...localMatches.map((s) => ({ kind: "local", item: s })), ...newPlaceResults.map((p) => ({ kind: "place", item: p }))]}
              keyExtractor={(it, idx) => (it.kind === "local" ? (it.item as SiteItem).site_id : (it.item as PlaceResult).place_id) + "_" + idx}
              keyboardShouldPersistTaps="handled"
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item }) => {
                if (item.kind === "local") {
                  const s = item.item as SiteItem;
                  return (
                    <TouchableOpacity
                      style={styles.resultItem}
                      onPress={() => handleSelectLocal(s)}
                      testID={`search-result-${s.site_id}`}
                    >
                      <Ionicons name="location" size={20} color={colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resultName}>{s.name}</Text>
                        <Text style={styles.resultAddr} numberOfLines={1}>{s.address}</Text>
                      </View>
                      {s.avg_overall ? (
                        <View style={styles.ratingPill}>
                          <Ionicons name="star" size={12} color={colors.star} />
                          <Text style={styles.ratingPillText}>{s.avg_overall.toFixed(1)}</Text>
                        </View>
                      ) : (
                        <Text style={styles.noRatingText}>Open</Text>
                      )}
                    </TouchableOpacity>
                  );
                }
                const p = item.item as PlaceResult;
                const isImporting = importingPlace === p.place_id;
                return (
                  <TouchableOpacity
                    style={styles.resultItem}
                    onPress={() => handleSelectPlace(p)}
                    disabled={isImporting}
                    testID={`place-result-${p.place_id}`}
                  >
                    <View style={styles.googleIconWrap}>
                      <Ionicons name="search" size={18} color={colors.textSecondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName}>{p.name}</Text>
                      <Text style={styles.resultAddr} numberOfLines={1}>{p.address}</Text>
                    </View>
                    {isImporting ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
                    )}
                  </TouchableOpacity>
                );
              }}
              ListHeaderComponent={
                localMatches.length > 0 ? (
                  <Text style={styles.listSectionLabel}>YOUR ACCESSMAP</Text>
                ) : null
              }
              ListEmptyComponent={null}
            />
            {localMatches.length > 0 && newPlaceResults.length > 0 && (
              <View style={styles.listSubHeader}>
                <Text style={styles.listSectionLabel}>FROM GOOGLE MAPS</Text>
              </View>
            )}
          </View>
        )}

        {showResults && query.trim().length >= 3 && !searching && localMatches.length === 0 && newPlaceResults.length === 0 && (
          <View style={styles.resultsCard}>
            <View style={styles.emptySearch}>
              <Ionicons name="search-outline" size={22} color={colors.textMuted} />
              <Text style={styles.emptySearchText}>No matches found</Text>
            </View>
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
              onPress={() => {
                setShowMenu(false);
                router.push("/(main)/add-site");
              }}
              testID="menu-add-place"
            >
              <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
              <Text style={[styles.menuItemText, { color: colors.primary }]}>
                Add Place manually
              </Text>
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setShowMenu(false);
                logout();
              }}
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
      </SafeAreaView>

      {poiImporting && (
        <View style={styles.poiOverlay} pointerEvents="auto" testID="poi-importing">
          <View style={styles.poiToast}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.poiToastText}>Loading place...</Text>
          </View>
        </View>
      )}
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
  searchInput: { flex: 1, fontSize: 16, color: colors.textPrimary, paddingVertical: 0, height: 48, outlineStyle: "none" as any },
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
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  resultsCard: {
    marginHorizontal: 12,
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: 460,
    overflow: "hidden",
    ...shadow.floating,
  },
  resultItem: {
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  resultName: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  resultAddr: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  googleIconWrap: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.border,
  },
  ratingPill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999,
  },
  ratingPillText: { fontSize: 12, fontWeight: "700", color: "#92400E" },
  noRatingText: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  sep: { height: 1, backgroundColor: colors.border, marginLeft: 14 },
  listSectionLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 1.2, color: colors.textMuted, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  listSubHeader: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 4 },
  emptySearch: { padding: 18, alignItems: "center", gap: 8, flexDirection: "row", justifyContent: "center" },
  emptySearchText: { fontSize: 14, color: colors.textSecondary, fontWeight: "600" },
  menuCard: {
    position: "absolute",
    top: 72,
    right: 12,
    width: 280,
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
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  bottomOverlay: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "flex-start" },
  statsCard: {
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
  poiOverlay: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(17,24,39,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  poiToast: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "#fff", paddingHorizontal: 20, paddingVertical: 14,
    borderRadius: 14, ...shadow.floating,
  },
  poiToastText: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
});
