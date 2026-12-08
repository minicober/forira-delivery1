import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';

export type MapPoint = { lat: number; lng: number };
type Props = {
  pickup?: MapPoint | null;
  dropoff?: MapPoint | null;
  current?: { latitude: number; longitude: number } | null;
  target?: 'pickup' | 'dropoff';
  onSelect?: (point: MapPoint) => void;
  style?: StyleProp<ViewStyle>;
};

const ALEXANDRIA = { latitude: 31.2001, longitude: 29.9187 };

const MAP_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#map{height:100%;width:100%;margin:0;padding:0;background:#eef3f5}
.leaflet-control-attribution{font-size:9px}
.pickup,.dropoff,.captain{width:18px;height:18px;border:3px solid white;border-radius:50%;box-shadow:0 1px 6px #333}
.pickup{background:#16A36A}.dropoff{background:#F0783C}.captain{background:#2459D3}
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map=L.map('map',{zoomControl:true}).setView([31.2001,29.9187],12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
  maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);
let pickupMarker=null,dropoffMarker=null,currentMarker=null;
const icon=(kind)=>L.divIcon({className:'',html:'<div class="'+kind+'"></div>',iconSize:[24,24],iconAnchor:[12,12]});
map.on('click',e=>{
  if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({type:'select',lat:e.latlng.lat,lng:e.latlng.lng}));
});
window.updateMap=(data)=>{
  const points=[];
  const setMarker=(old,point,title,kind)=>{
    if(old) map.removeLayer(old);
    if(!point) return null;
    const lat=point.lat!==undefined?point.lat:point.latitude;
    const lng=point.lng!==undefined?point.lng:point.longitude;
    if(!Number.isFinite(lat)||!Number.isFinite(lng)) return null;
    points.push([lat,lng]);
    return L.marker([lat,lng],{icon:icon(kind)}).addTo(map).bindPopup(title);
  };
  pickupMarker=setMarker(pickupMarker,data.pickup,'نقطة الاستلام','pickup');
  dropoffMarker=setMarker(dropoffMarker,data.dropoff,'نقطة التسليم','dropoff');
  currentMarker=setMarker(currentMarker,data.current,'موقع الكابتن','captain');
  if(points.length>1) map.fitBounds(points,{padding:[36,36],maxZoom:15});
  else if(points.length===1) map.setView(points[0],15);
  setTimeout(()=>map.invalidateSize(),100);
};
</script>
</body>
</html>`;

export default function NativeMap({ pickup, dropoff, current, onSelect, style }: Props) {
  const webView = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef({ pickup, dropoff, current });

  useEffect(() => {
    latest.current = { pickup, dropoff, current };
    if (ready) {
      const payload = JSON.stringify(latest.current);
      webView.current?.injectJavaScript(`window.updateMap && window.updateMap(${payload}); true;`);
    }
  }, [pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng, current?.latitude, current?.longitude, ready]);

  const handleMessage = useCallback((event: any) => {
    if (!onSelect) return;
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === 'select' && Number.isFinite(message.lat) && Number.isFinite(message.lng)) {
        onSelect({ lat: message.lat, lng: message.lng });
      }
    } catch {
      // Ignore malformed messages from the map page.
    }
  }, [onSelect]);

  return (
    <WebView
      ref={webView}
      source={{ html: MAP_HTML }}
      style={style}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      onMessage={handleMessage}
      onLoadEnd={() => {
        setReady(true);
        const payload = JSON.stringify(latest.current);
        webView.current?.injectJavaScript(`window.updateMap && window.updateMap(${payload}); true;`);
      }}
      setSupportMultipleWindows={false}
      allowFileAccess
    />
  );
}
