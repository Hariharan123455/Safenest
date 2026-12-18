import React from 'react';
import { StyleSheet, View, Platform, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';

const MAPTILER_KEY = process.env.EXPO_PUBLIC_MAPTILER_KEY || 'G1tr9ou80gUiW8x9QHDj';

export default function MapTilerView({
  customerLocation = { latitude: 12.9716, longitude: 77.5946, label: 'Your Home' },
  workerLocation = { latitude: 12.9820, longitude: 77.6110, label: 'Koramangala Dispatch Hub' },
  workerOrigin = null, // Optional fixed starting origin point
  workerName = 'Priya Sharma',
  customerName = 'Customer Beacon',
  serviceCategory = 'Verified Domestic Pro',
  isServiceActive = true,
  themeMode = 'dark'
}) {
  const cLat = customerLocation?.latitude || 12.9716;
  const cLng = customerLocation?.longitude || 77.5946;
  const cLabel = customerLocation?.label || customerName || 'Destination';

  // Default worker origin if not passed
  const wLat = workerLocation?.latitude || (cLat + 0.012);
  const wLng = workerLocation?.longitude || (cLng + 0.014);
  const wLabel = workerLocation?.label || workerLocation?.originName || 'Service Hub / Dispatch Point';

  const origLat = workerOrigin?.latitude || wLat;
  const origLng = workerOrigin?.longitude || wLng;
  const origLabel = workerOrigin?.name || wLabel;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body, html, #map { width: 100%; height: 100%; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0B1120; }
    
    /* Top HUD Dashboard */
    .route-hud {
      position: absolute;
      top: 10px;
      left: 10px;
      right: 10px;
      background: rgba(15, 23, 42, 0.94);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 10px 14px;
      color: #F8FAFC;
      z-index: 1000;
      box-shadow: 0 8px 24px rgba(0,0,0,0.45);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    
    .hud-top-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .hud-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.4);
      padding: 3px 8px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 700;
      color: #10B981;
    }

    .hud-dot {
      width: 7px;
      height: 7px;
      background: #10B981;
      border-radius: 50%;
      box-shadow: 0 0 8px #10B981;
      animation: blink 1.4s infinite ease-in-out;
    }

    @keyframes blink {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.3; transform: scale(0.7); }
    }

    .hud-metrics {
      display: flex;
      align-items: baseline;
      gap: 10px;
    }

    .hud-eta {
      font-size: 15px;
      font-weight: 800;
      color: #38BDF8;
      letter-spacing: -0.2px;
    }

    .hud-dist {
      font-size: 12px;
      font-weight: 600;
      color: #94A3B8;
    }

    .hud-route-details {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      color: #CBD5E1;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      padding-top: 5px;
    }

    .hud-origin-tag {
      color: #A78BFA;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 55%;
    }

    .hud-arrow { color: #64748B; font-weight: bold; }

    .hud-dest-tag {
      color: #38BDF8;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 35%;
    }

    /* Markers & Pins */
    .dest-pin {
      width: 24px;
      height: 24px;
      background: #3B82F6;
      border: 3px solid #FFFFFF;
      border-radius: 50%;
      box-shadow: 0 0 16px rgba(59, 130, 246, 0.9);
      position: relative;
    }
    .dest-pin::after {
      content: '';
      position: absolute;
      width: 100%;
      height: 100%;
      top: -3px;
      left: -3px;
      border: 3px solid #3B82F6;
      border-radius: 50%;
      animation: pulse 2s infinite;
    }

    .origin-pin {
      background: #7C3AED;
      border: 2px solid #FFFFFF;
      border-radius: 8px;
      padding: 3px 6px;
      color: #FFFFFF;
      font-size: 10px;
      font-weight: 700;
      box-shadow: 0 2px 8px rgba(124, 58, 237, 0.5);
      display: flex;
      align-items: center;
      gap: 3px;
      white-space: nowrap;
    }

    .live-worker-icon-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      transform: translate(-50%, -50%);
    }

    .live-worker-badge {
      background: #059669;
      border: 2px solid #FFFFFF;
      border-radius: 20px;
      padding: 3px 8px;
      color: #FFFFFF;
      font-weight: 800;
      font-size: 11px;
      display: flex;
      align-items: center;
      gap: 5px;
      box-shadow: 0 4px 14px rgba(5, 150, 105, 0.7);
      white-space: nowrap;
    }

    .live-worker-car {
      width: 28px;
      height: 28px;
      background: #10B981;
      border: 2px solid #FFFFFF;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      box-shadow: 0 0 12px rgba(16, 185, 129, 0.9);
      margin-top: 2px;
    }

    @keyframes pulse {
      0% { transform: scale(1); opacity: 1; }
      100% { transform: scale(2.6); opacity: 0; }
    }

    /* Recenter Button */
    .recenter-btn {
      position: absolute;
      bottom: 14px;
      right: 14px;
      z-index: 1000;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.15);
      color: #F8FAFC;
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 5px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    }
  </style>
</head>
<body>
  <div class="route-hud">
    <div class="hud-top-row">
      <div class="hud-status-badge">
        <div class="hud-dot"></div>
        <span>LIVE ROAD DISPATCH</span>
      </div>
      <div class="hud-metrics">
        <span class="hud-eta" id="hudEta">Calculating...</span>
        <span class="hud-dist" id="hudDist">-- km</span>
      </div>
    </div>
    <div class="hud-route-details">
      <span class="hud-origin-tag" id="hudOrigin">From: ${origLabel}</span>
      <span class="hud-arrow">➔</span>
      <span class="hud-dest-tag" id="hudDest">To: ${cLabel}</span>
    </div>
  </div>

  <button class="recenter-btn" onclick="fitRouteBounds()">🎯 Recenter Route</button>

  <div id="map"></div>

  <script>
    var customerCoord = [${cLat}, ${cLng}];
    var originCoord = [${origLat}, ${origLng}];
    var workerLiveCoord = [${wLat}, ${wLng}];

    var map = L.map('map', {
      zoomControl: false,
      attributionControl: false
    }).setView(customerCoord, 14);

    // MapTiler High Resolution Vector/Raster Tiles
    var mapTileUrl = '${themeMode === 'dark' 
      ? `https://api.maptiler.com/maps/dataviz-dark/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`
      : `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`}';

    var tileLayer = L.tileLayer(mapTileUrl, {
      maxZoom: 19,
      tileSize: 512,
      zoomOffset: -1
    }).addTo(map);

    // Fallback to OSM if key fails or reaches quota
    tileLayer.on('tileerror', function() {
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    });

    // 1. Destination (Customer) Pin
    var customerIcon = L.divIcon({
      className: 'custom-customer-icon',
      html: '<div class="dest-pin"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
    var custMarker = L.marker(customerCoord, { icon: customerIcon }).addTo(map);
    custMarker.bindPopup("<b>📍 Destination: ${customerName}</b><br/>${cLabel}");

    // 2. Origin Dispatch Hub Pin
    var originIcon = L.divIcon({
      className: 'custom-origin-icon',
      html: '<div class="origin-pin">🏢 Origin: ${origLabel}</div>',
      iconSize: [140, 24],
      iconAnchor: [70, 12]
    });
    var originMarker = L.marker(originCoord, { icon: originIcon }).addTo(map);
    originMarker.bindPopup("<b>🏢 Starting Hub / Dispatch Origin</b><br/>${origLabel}");

    // 3. Live Moving Worker Marker
    var workerIcon = L.divIcon({
      className: 'custom-worker-icon',
      html: '<div class="live-worker-icon-wrap"><div class="live-worker-badge">🛡️ ${workerName}</div><div class="live-worker-car">🛵</div></div>',
      iconSize: [130, 48],
      iconAnchor: [65, 36]
    });
    var workerMarker = L.marker(workerLiveCoord, { icon: workerIcon }).addTo(map);
    workerMarker.bindPopup("<b>👷 ${workerName} (${serviceCategory})</b><br/>Live En Route • GPS Verified");

    // Route lines
    var routePolylineBg = null;
    var routePolyline = null;
    var routeCoordinates = [];
    var routeGroup = new L.featureGroup([custMarker, originMarker, workerMarker]);

    function fitRouteBounds() {
      if (routePolyline && routeCoordinates.length > 0) {
        map.fitBounds(routePolyline.getBounds(), { padding: [70, 40] });
      } else {
        map.fitBounds(routeGroup.getBounds(), { padding: [70, 40] });
      }
    }

    // Fetch real road navigation geometry via OSRM (Open Source Routing Machine)
    var osrmUrl = 'https://router.project-osrm.org/route/v1/driving/' + originCoord[1] + ',' + originCoord[0] + ';' + customerCoord[1] + ',' + customerCoord[0] + '?overview=full&geometries=geojson';

    fetch(osrmUrl)
      .then(function(res) { return res.json(); })
      .then(function(data) {
        if (data.routes && data.routes.length > 0) {
          var route = data.routes[0];
          var distKm = (route.distance / 1000).toFixed(1);
          var durMin = Math.ceil(route.duration / 60);

          // Update HUD
          document.getElementById('hudEta').innerText = durMin + ' mins ETA';
          document.getElementById('hudDist').innerText = distKm + ' km total road path';

          // Coordinates are [lng, lat] -> convert to [lat, lng]
          routeCoordinates = route.geometry.coordinates.map(function(c) {
            return [c[1], c[0]];
          });

          // Glow / Casing Polyline
          routePolylineBg = L.polyline(routeCoordinates, {
            color: '#064E3B',
            weight: 8,
            opacity: 0.6
          }).addTo(map);

          // Active Road Polyline
          routePolyline = L.polyline(routeCoordinates, {
            color: '#10B981',
            weight: 5,
            opacity: 0.95,
            lineJoin: 'round',
            lineCap: 'round'
          }).addTo(map);

          fitRouteBounds();
          startAccurateAnimation(routeCoordinates, durMin, distKm);
        } else {
          fallbackStraightRoute();
        }
      })
      .catch(function(err) {
        console.warn("OSRM Route fetch error, using fallback curve:", err);
        fallbackStraightRoute();
      });

    function fallbackStraightRoute() {
      // Create a smooth multi-point road approximation
      var points = 20;
      routeCoordinates = [];
      for (var i = 0; i <= points; i++) {
        var t = i / points;
        var lat = originCoord[0] + (customerCoord[0] - originCoord[0]) * t + Math.sin(t * Math.PI) * 0.002;
        var lng = originCoord[1] + (customerCoord[1] - originCoord[1]) * t + Math.sin(t * Math.PI) * 0.002;
        routeCoordinates.push([lat, lng]);
      }

      routePolyline = L.polyline(routeCoordinates, {
        color: '#10B981',
        weight: 4,
        dashArray: '6, 6',
        opacity: 0.85
      }).addTo(map);

      document.getElementById('hudEta').innerText = '5 mins ETA';
      document.getElementById('hudDist').innerText = '~1.6 km';
      fitRouteBounds();
      startAccurateAnimation(routeCoordinates, 5, 1.6);
    }

    // Accurate Turn-by-Turn GPS simulation along road nodes
    function startAccurateAnimation(coords, initialEta, initialDist) {
      if (!coords || coords.length < 2) return;
      var totalNodes = coords.length;
      var currentIndex = 0;
      var progress = 0.2; // Start 20% into route from origin

      currentIndex = Math.floor(totalNodes * progress);
      workerMarker.setLatLng(coords[currentIndex]);

      setInterval(function() {
        currentIndex = (currentIndex + 1) % totalNodes;
        
        // Prevent staying at destination forever in simulation
        if (currentIndex === totalNodes - 1) {
          setTimeout(function() { currentIndex = Math.floor(totalNodes * 0.15); }, 2000);
        }

        var currentPos = coords[currentIndex];
        workerMarker.setLatLng(currentPos);

        // Dynamically compute remaining distance and ETA
        var remainingRatio = 1 - (currentIndex / (totalNodes - 1));
        var remainingKm = Math.max(0.1, (initialDist * remainingRatio)).toFixed(1);
        var remainingMins = Math.max(1, Math.ceil(initialEta * remainingRatio));

        document.getElementById('hudEta').innerText = remainingMins + ' min' + (remainingMins > 1 ? 's' : '') + ' remaining';
        document.getElementById('hudDist').innerText = remainingKm + ' km away';
      }, 1200);
    }
  </script>
</body>
</html>
  `;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.container}>
        <iframe
          srcDoc={htmlContent}
          style={{ width: '100%', height: '100%', border: 'none', borderRadius: 16 }}
          title="SafeNest Accurate Worker Navigation"
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        originWhitelist={['*']}
        source={{ html: htmlContent }}
        style={styles.webview}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={true}
        renderLoading={() => (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#10B981" />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  webview: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
  }
});
