import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, StyleSheet, Platform } from "react-native";
import { WebView } from "react-native-webview";
import { colors } from "@/src/theme";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  rating?: number | null;
}

interface MapWebViewProps {
  apiKey: string;
  markers: MapMarker[];
  center: { lat: number; lng: number };
  zoom?: number;
  onMarkerPress?: (id: string) => void;
  onMapPress?: (lat: number, lng: number) => void;
  pickMode?: boolean;
  pickedLocation?: { lat: number; lng: number } | null;
}

function buildHtml(apiKey: string) {
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #F9FAFB; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  .gm-style .marker-pin {
    background: #0055CC; color: white; padding: 6px 10px; border-radius: 18px;
    font-weight: 700; font-size: 13px; box-shadow: 0 2px 6px rgba(0,0,0,0.25);
    border: 2px solid white; min-width: 32px; text-align: center;
  }
  .marker-pin.unrated { background: #4B5563; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  let map;
  let markersById = {};
  let pickMarker = null;
  let pickMode = false;
  let infoWindow;

  function postMsg(data) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(data));
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(JSON.stringify(data), '*');
      }
    } catch(e){ console.error(e); }
  }

  function initMap() {
    map = new google.maps.Map(document.getElementById('map'), {
      center: { lat: 51.5074, lng: -0.1278 },
      zoom: 13,
      disableDefaultUI: false,
      zoomControl: true,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      gestureHandling: 'greedy',
      styles: [
        { featureType: "poi.business", stylers: [{ visibility: "off" }] }
      ]
    });
    infoWindow = new google.maps.InfoWindow();
    map.addListener('click', (e) => {
      const lat = e.latLng.lat();
      const lng = e.latLng.lng();
      if (e.placeId) {
        // POI click: stop default info window
        if (e.stop) e.stop();
        postMsg({ type: 'poiPress', placeId: e.placeId, lat, lng });
        return;
      }
      if (pickMode) {
        setPickMarker(lat, lng);
      }
      postMsg({ type: 'mapPress', lat, lng });
    });
    postMsg({ type: 'ready' });
  }

  function clearMarkers() {
    Object.values(markersById).forEach(m => m.setMap(null));
    markersById = {};
  }

  function setMarkers(items) {
    clearMarkers();
    items.forEach(item => {
      const ratingTxt = item.rating ? item.rating.toFixed(1) + '★' : '?';
      const marker = new google.maps.Marker({
        position: { lat: item.lat, lng: item.lng },
        map: map,
        title: item.title,
        label: { text: ratingTxt, color: 'white', fontWeight: '700', fontSize: '12px' },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 18,
          fillColor: item.rating ? '#0055CC' : '#4B5563',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 3,
        }
      });
      marker.addListener('click', () => {
        postMsg({ type: 'markerPress', id: item.id });
      });
      markersById[item.id] = marker;
    });
  }

  function setCenter(lat, lng, zoom) {
    if (!map) return;
    map.setCenter({ lat, lng });
    if (zoom) map.setZoom(zoom);
  }

  function setPickMode(enabled) {
    pickMode = enabled;
    if (!enabled && pickMarker) { pickMarker.setMap(null); pickMarker = null; }
  }

  function setPickMarker(lat, lng) {
    if (!map) return;
    if (pickMarker) pickMarker.setMap(null);
    pickMarker = new google.maps.Marker({
      position: { lat, lng },
      map: map,
      draggable: true,
      icon: {
        path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
        scale: 8,
        fillColor: '#D92D20',
        fillOpacity: 1,
        strokeColor: '#FFFFFF',
        strokeWeight: 2,
      }
    });
    pickMarker.addListener('dragend', (e) => {
      postMsg({ type: 'pickLocation', lat: e.latLng.lat(), lng: e.latLng.lng() });
    });
    postMsg({ type: 'pickLocation', lat, lng });
  }

  window.handleMsg = function(payload) {
    try {
      const msg = typeof payload === 'string' ? JSON.parse(payload) : payload;
      if (msg.type === 'setMarkers') setMarkers(msg.markers || []);
      else if (msg.type === 'setCenter') setCenter(msg.lat, msg.lng, msg.zoom);
      else if (msg.type === 'setPickMode') setPickMode(!!msg.enabled);
      else if (msg.type === 'setPickMarker') setPickMarker(msg.lat, msg.lng);
    } catch(e) { console.error(e); }
  };

  // Listen for postMessage from parent (web iframe)
  window.addEventListener('message', (e) => {
    if (typeof e.data === 'string') window.handleMsg(e.data);
  });

  function loadScript() {
    const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initMap&loading=async';
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }
  loadScript();
</script>
</body>
</html>`;
}

export function MapWebView({
  apiKey,
  markers,
  center,
  zoom = 13,
  onMarkerPress,
  onMapPress,
  onPoiPress,
  pickMode = false,
  pickedLocation,
}: MapWebViewProps) {
  const webRef = useRef<WebView>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const html = useMemo(() => buildHtml(apiKey), [apiKey]);

  const send = (msg: any) => {
    const str = JSON.stringify(msg);
    if (Platform.OS === "web") {
      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(str, "*");
      }
    } else {
      webRef.current?.injectJavaScript(`window.handleMsg(${JSON.stringify(str)}); true;`);
    }
  };

  // Push markers when ready or markers change
  useEffect(() => {
    if (!ready) return;
    send({ type: "setMarkers", markers });
  }, [markers, ready]);

  useEffect(() => {
    if (!ready) return;
    send({ type: "setCenter", lat: center.lat, lng: center.lng, zoom });
  }, [center.lat, center.lng, zoom, ready]);

  useEffect(() => {
    if (!ready) return;
    send({ type: "setPickMode", enabled: pickMode });
  }, [pickMode, ready]);

  useEffect(() => {
    if (!ready || !pickedLocation) return;
    send({ type: "setPickMarker", lat: pickedLocation.lat, lng: pickedLocation.lng });
  }, [pickedLocation?.lat, pickedLocation?.lng, ready]);

  const handleMessage = (raw: string) => {
    try {
      const data = JSON.parse(raw);
      if (data.type === "ready") {
        setReady(true);
      } else if (data.type === "markerPress") {
        onMarkerPress?.(data.id);
      } else if (data.type === "poiPress") {
        onPoiPress?.(data.placeId, data.lat, data.lng);
      } else if (data.type === "mapPress") {
        onMapPress?.(data.lat, data.lng);
      } else if (data.type === "pickLocation") {
        onMapPress?.(data.lat, data.lng);
      }
    } catch {}
  };

  // Listen for messages from iframe on web
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const listener = (e: MessageEvent) => {
      if (typeof e.data === "string") handleMessage(e.data);
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onMarkerPress, onMapPress, onPoiPress]);

  if (Platform.OS === "web") {
    return (
      <View style={styles.container} testID="map-webview">
        {/* @ts-ignore - iframe on web */}
        <iframe
          ref={iframeRef as any}
          srcDoc={html}
          style={{ width: "100%", height: "100%", border: "none" }}
          title="AccessMap"
          allow="geolocation"
        />
      </View>
    );
  }

  return (
    <View style={styles.container} testID="map-webview">
      <WebView
        ref={webRef}
        originWhitelist={["*"]}
        source={{ html }}
        onMessage={(e) => handleMessage(e.nativeEvent.data)}
        javaScriptEnabled
        domStorageEnabled
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  web: { flex: 1 },
});
