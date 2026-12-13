import React, { useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator, Modal, Image, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';
import { registerForiraPush } from './src/lib/push';
import type { Session } from '@supabase/supabase-js';

const NAVY = '#10264B';
const ORANGE = '#22C7B8';
const MAP_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;width:100%;margin:0;background:#14283d}.leaflet-container{font:15px sans-serif;background:#14283d}.leaflet-control-zoom a{width:42px!important;height:42px!important;line-height:42px!important;font-size:24px!important;background:#fff!important;color:#18324b!important;border:0!important}.hint{position:absolute;z-index:1000;top:10px;left:10px;right:10px;background:rgba(15,34,53,.84);color:#fff;padding:11px 14px;border-radius:16px;text-align:center;font-size:13px;font-weight:800;pointer-events:none}</style></head><body><div id="map"></div><div class="hint">حدد نقطة الاستلام والتسليم على الخريطة</div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>const map=L.map('map',{zoomControl:true,scrollWheelZoom:false}).setView([31.2001,29.9187],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,subdomains:'abc',attribution:'© OpenStreetMap contributors'}).addTo(map);let pickup=null,dropoff=null,routeLine=null,routeShadow=null,routeRequest=0;function sendPoint(p){window.ReactNativeWebView.postMessage(JSON.stringify({type:'mapTap',lat:+p.lat.toFixed(6),lng:+p.lng.toFixed(6)}))}function pin(p,color,label){const marker=L.circleMarker([p.lat,p.lng],{radius:10,color:'#fff',weight:4,fillColor:color,fillOpacity:1}).bindTooltip(label,{permanent:true,direction:'top',offset:[0,-12]});return marker}async function drawRoute(a,b){const req=++routeRequest;[routeLine,routeShadow].forEach(x=>{if(x)map.removeLayer(x)});routeLine=routeShadow=null;if(!a||!b)return;try{const url='https://router.project-osrm.org/route/v1/driving/'+a.lng+','+a.lat+';'+b.lng+','+b.lat+'?overview=full&geometries=geojson';const response=await fetch(url);const data=await response.json();if(req!==routeRequest||!data.routes||!data.routes.length)return;const coords=data.routes[0].geometry.coordinates.map(p=>[p[1],p[0]]);routeShadow=L.polyline(coords,{color:'#061321',weight:12,opacity:.85,lineCap:'round',lineJoin:'round'}).addTo(map);routeLine=L.polyline(coords,{color:'#22D6C2',weight:7,opacity:1,lineCap:'round',lineJoin:'round'}).addTo(map);map.fitBounds(routeLine.getBounds().pad(.22))}catch(e){console.log('Route lookup failed',e)}}map.on('click',e=>sendPoint({lat:e.latlng.lat,lng:e.latlng.lng}));window.setPins=(a,b)=>{if(pickup)map.removeLayer(pickup);if(dropoff)map.removeLayer(dropoff);pickup=a?pin(a,'#F4B928','الاستلام').addTo(map):null;dropoff=b?pin(b,'#FF7A35','التسليم').addTo(map):null;if(a&&b)drawRoute(a,b);else{routeRequest++;[routeLine,routeShadow].forEach(x=>{if(x)map.removeLayer(x)});routeLine=routeShadow=null;if(a||b)map.setView([(a||b).lat,(a||b).lng],16)}};window.centerOn=(lat,lng)=>map.setView([lat,lng],17);</script></body></html>`;

function LiveDriverMap({ tracking }: { tracking: any }) {
  const webRef = useRef<WebView>(null);
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;width:100%;margin:0;background:#eaf0f4}.leaflet-control-attribution{font-size:9px!important}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>
const map=L.map('map',{zoomControl:true}).setView([31.2001,29.9187],13);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map);
const pickup=[${Number(tracking.pickup_lat)},${Number(tracking.pickup_lng)}],dropoff=[${Number(tracking.dropoff_lat)},${Number(tracking.dropoff_lng)}];
L.circleMarker(pickup,{radius:8,color:'#fff',weight:3,fillColor:'#16a34a',fillOpacity:1}).addTo(map).bindTooltip('الاستلام',{permanent:true,direction:'top'});
L.circleMarker(dropoff,{radius:8,color:'#fff',weight:3,fillColor:'#f97316',fillOpacity:1}).addTo(map).bindTooltip('التسليم',{permanent:true,direction:'top'});
const route=L.polyline([pickup,dropoff],{color:'#0d9488',weight:5,dashArray:'8 7'}).addTo(map);
let driver=null;
window.setDriverPosition=(lat,lng)=>{if(!Number.isFinite(lat)||!Number.isFinite(lng))return;if(driver)map.removeLayer(driver);driver=L.circleMarker([lat,lng],{radius:12,color:'#fff',weight:4,fillColor:'#2563eb',fillOpacity:1}).addTo(map).bindTooltip('الكابتن الآن',{permanent:true,direction:'top'});const bounds=L.latLngBounds([pickup,dropoff,[lat,lng]]);map.fitBounds(bounds.pad(.18));};
map.fitBounds(L.latLngBounds([pickup,dropoff]).pad(.18));
</script></body></html>`;
  useEffect(() => {
    const lat = Number(tracking.latitude), lng = Number(tracking.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      webRef.current?.injectJavaScript(`window.setDriverPosition(${lat},${lng}); true;`);
    }
  }, [tracking.latitude, tracking.longitude, tracking.location_updated_at]);
  return <View style={{height:250,borderRadius:16,overflow:'hidden',marginTop:12,borderWidth:1,borderColor:'#DCE6EB'}}>
    <WebView ref={webRef} originWhitelist={['*']} source={{html}} javaScriptEnabled domStorageEnabled onLoadEnd={() => {
      const lat=Number(tracking.latitude),lng=Number(tracking.longitude);
      if(Number.isFinite(lat)&&Number.isFinite(lng)) webRef.current?.injectJavaScript(`window.setDriverPosition(${lat},${lng}); true;`);
    }} style={{flex:1}} />
  </View>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [authMethod, setAuthMethod] = useState<'email'|'phone'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpPending, setPhoneOtpPending] = useState(false);
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [pickupPoint, setPickupPoint] = useState<{lat:number;lng:number}|null>(null);
  const [dropoffPoint, setDropoffPoint] = useState<{lat:number;lng:number}|null>(null);
  const [pickupSuggestions, setPickupSuggestions] = useState<any[]>([]);
  const [dropoffSuggestions, setDropoffSuggestions] = useState<any[]>([]);
  const [suggestionBusy, setSuggestionBusy] = useState<'pickup'|'dropoff'|null>(null);
  const [activeAddressField, setActiveAddressField] = useState<'pickup'|'dropoff'|null>(null);
  const [showMap, setShowMap] = useState(true);
  const [mapTarget, setMapTarget] = useState<'pickup'|'dropoff'>('pickup');
  const [locationBusy, setLocationBusy] = useState(false);
  const mapRef = React.useRef<WebView>(null);
  const previewMapRef = React.useRef<WebView>(null);
  const syncMapPins = () => `window.setPins(${pickupPoint?JSON.stringify(pickupPoint):'null'},${dropoffPoint?JSON.stringify(dropoffPoint):'null'}); true;`;
  const [details, setDetails] = useState('');
  const [parcelPhotoBase64, setParcelPhotoBase64] = useState<string|null>(null);
  const [parcelPhotoBusy, setParcelPhotoBusy] = useState(false);
  const [orderType, setOrderType] = useState<'package'|'passenger'>('package');
  const [orderBusy, setOrderBusy] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quote, setQuote] = useState<{id:string;route_distance_km:number;total_fare_egp:number;expires_at:string;order_type:string}|null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [adminDrivers, setAdminDrivers] = useState<any[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const previousOrderStatus = useRef<string | null>(null);
  const customerAlertBusy = useRef(false);

  async function playCustomerStatusAlert() {
    if (customerAlertBusy.current) return;
    customerAlertBusy.current = true;
    try {
      const { sound } = await Audio.Sound.createAsync(require('./driver-app/assets/new-order.wav'), { shouldPlay: true, volume: 1 });
      sound.setOnPlaybackStatusUpdate(status => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync().catch(() => {});
          customerAlertBusy.current = false;
        }
      });
    } catch { customerAlertBusy.current = false; }
  }
  const [captainContact, setCaptainContact] = useState<any>(null);
  const [driverTracking, setDriverTracking] = useState<any>(null);
  const [customerAvatar, setCustomerAvatar] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePhoneDraft, setProfilePhoneDraft] = useState('');
  const [profileSaveBusy, setProfileSaveBusy] = useState(false);
  const [driverRating, setDriverRating] = useState(5);
  const [ratingSent, setRatingSent] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash'|'instapay'>('cash');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [instapayDetails, setInstapayDetails] = useState<any>(null);
  const [paymentStatus, setPaymentStatus] = useState<string>('unpaid');
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [voiceRecording, setVoiceRecording] = useState<Audio.Recording|null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string|null>(null);



  useEffect(() => {
    let alive = true;
    if (!supabase || !session) { setCustomerAvatar(null); return; }
    const client = supabase;
    client.from('profiles').select('avatar_path,phone').eq('id', session.user.id).maybeSingle()
      .then(async ({ data, error }) => {
        if (!alive) return;
        if (error) console.warn('Customer profile photo load failed:', error.message);
        setProfilePhone(data?.phone || session.user.phone || ''); setProfilePhoneDraft(data?.phone || session.user.phone || '');
        if (data?.avatar_path) { const { data: signed } = await client.storage.from('forira-avatars').createSignedUrl(data.avatar_path, 3600); setCustomerAvatar(signed?.signedUrl || null); } else setCustomerAvatar(null);
      });
    return () => { alive = false; };
  }, [session]);

  async function changeCustomerPhoto() {
    if (!supabase || !session || avatarBusy) return;
    setAvatarBusy(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { Alert.alert('إذن الصور مطلوب', 'اسمح لتطبيق FORIRA بالوصول إلى الصور لاختيار صورتك.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5, base64: true });
      const base64 = result.assets?.[0]?.base64;
      if (result.canceled || !base64) return;
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (bytes.length > 5 * 1024 * 1024) throw new Error('حجم الصورة أكبر من 5 ميجابايت.');
      const path = session.user.id + '/customer-' + Date.now() + '.jpg';
      const { error: uploadError } = await supabase.storage.from('forira-avatars').upload(path, bytes.buffer, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw uploadError;
      const { error: saveError } = await supabase.from('profiles').update({ avatar_path: path, updated_at: new Date().toISOString() }).eq('id', session.user.id);
      if (saveError) throw saveError;
      const { data } = await supabase.storage.from('forira-avatars').createSignedUrl(path, 3600);
      if (saveError) throw saveError;
      setCustomerAvatar(data?.signedUrl || null);
      Alert.alert('تم تحديث الصورة', 'صورتك ستظهر للكابتن في الطلبات النشطة.');
    } catch (error) { Alert.alert('تعذر تحديث الصورة', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setAvatarBusy(false); }
  }
  async function saveCustomerPhone() {
    if (!supabase || !session || profileSaveBusy) return;
    const normalized = normalizedEgyptianPhone(profilePhoneDraft);
    if (!normalized) { Alert.alert('رقم غير صحيح', 'اكتب رقم موبايل مصري صحيحًا مثل 01012345678.'); return; }
    setProfileSaveBusy(true);
    try {
      const { error } = await supabase.from('profiles').update({ phone: normalized }).eq('id', session.user.id);
      if (error) throw error;
      setProfilePhone(normalized); setProfilePhoneDraft(normalized);
      Alert.alert('تم الحفظ', 'تم تحديث رقم الموبايل في ملفك الشخصي.');
    } catch (error) { Alert.alert('تعذر حفظ الرقم', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setProfileSaveBusy(false); }
  }

  useEffect(() => {
    if (!supabase || !session) return;
    registerForiraPush(supabase, session.user.id, 'customer').catch(error => console.warn('FORIRA push registration failed:', error));
  }, [session]);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    if (!session || !supabase) {
      setUserRole(null);
      setAdminDrivers([]);
      return;
    }
    supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          Alert.alert('تعذر التحقق من الصلاحية', error.message);
          setUserRole(null);
          return;
        }
        setUserRole(data?.role || 'customer');
      });
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (!session || userRole !== 'customer' || pickupPoint || locationBusy) return;
    // Determine pickup automatically after the customer enters the ordering screen.
    useCurrentLocation();
  }, [session, userRole]);

  useEffect(() => {
    if (pickupPoint || pickup.trim().length < 3) { setPickupSuggestions([]); return; }
    const query = pickup.trim();
    const timer = setTimeout(async () => {
      setSuggestionBusy('pickup');
      try {
        let suggestions: any[] = [];
        try {
          const response = await fetch('https://photon.komoot.io/api/?q=' + encodeURIComponent(query + ', Alexandria, Egypt') + '&lat=31.2001&lon=29.9187&limit=7');
          if (response.ok) {
            const result = await response.json();
            suggestions = (result.features || []).map((feature: any) => {
              const p = feature.properties || {};
              const label = [p.name, p.street, p.housenumber, p.district, p.city || p.county, p.state].filter(Boolean).filter((v: string, i: number, a: string[]) => a.indexOf(v) === i).join(', ');
              return { label: label || query, lat: feature.geometry?.coordinates?.[1], lng: feature.geometry?.coordinates?.[0] };
            }).filter((item: any) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
          }
        } catch {}
        if (!suggestions.length) {
          const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=7&countrycodes=eg&viewbox=29.65,31.42,30.25,30.95&bounded=1&q=' + encodeURIComponent(query + ', Alexandria, Egypt');
          const response = await fetch(url, { headers: { Accept: 'application/json' } });
          if (response.ok) {
            const result = await response.json();
            suggestions = (result || []).map((item: any) => ({ label: item.display_name, lat: Number(item.lat), lng: Number(item.lon) })).filter((item: any) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
          }
        }
        setPickupSuggestions(suggestions);
      } catch { setPickupSuggestions([]); }
      finally { setSuggestionBusy(old => old === 'pickup' ? null : old); }
    }, 500);
    return () => clearTimeout(timer);
  }, [pickup, pickupPoint]);

  useEffect(() => {
    if (dropoffPoint || dropoff.trim().length < 3) { setDropoffSuggestions([]); return; }
    const query = dropoff.trim();
    const timer = setTimeout(async () => {
      setSuggestionBusy('dropoff');
      try {
        let suggestions: any[] = [];
        try {
          const response = await fetch('https://photon.komoot.io/api/?q=' + encodeURIComponent(query + ', Alexandria, Egypt') + '&lat=31.2001&lon=29.9187&limit=7');
          if (response.ok) {
            const result = await response.json();
            suggestions = (result.features || []).map((feature: any) => {
              const p = feature.properties || {};
              const label = [p.name, p.street, p.housenumber, p.district, p.city || p.county, p.state].filter(Boolean).filter((v: string, i: number, a: string[]) => a.indexOf(v) === i).join(', ');
              return { label: label || query, lat: feature.geometry?.coordinates?.[1], lng: feature.geometry?.coordinates?.[0] };
            }).filter((item: any) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
          }
        } catch {}
        if (!suggestions.length) {
          const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=7&countrycodes=eg&viewbox=29.65,31.42,30.25,30.95&bounded=1&q=' + encodeURIComponent(query + ', Alexandria, Egypt');
          const response = await fetch(url, { headers: { Accept: 'application/json' } });
          if (response.ok) {
            const result = await response.json();
            suggestions = (result || []).map((item: any) => ({ label: item.display_name, lat: Number(item.lat), lng: Number(item.lon) })).filter((item: any) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
          }
        }
        setDropoffSuggestions(suggestions);
      } catch { setDropoffSuggestions([]); }
      finally { setSuggestionBusy(old => old === 'dropoff' ? null : old); }
    }, 500);
    return () => clearTimeout(timer);
  }, [dropoff, dropoffPoint]);

  function chooseAddress(kind:'pickup'|'dropoff', item:any) {
    const point = { lat:Number(item.lat), lng:Number(item.lng) };
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return;
    if (kind === 'pickup') { setPickup(item.label); setPickupPoint(point); setPickupSuggestions([]); }
    else { setDropoff(item.label); setDropoffPoint(point); setDropoffSuggestions([]); }
    setActiveAddressField(null);
    setMapTarget(kind);
    setQuote(null);
    const js = `window.centerOn(${point.lat},${point.lng}); true;`;
    mapRef.current?.injectJavaScript(js);
    previewMapRef.current?.injectJavaScript(js);
  }

  async function loadAdminDrivers() {
    if (!supabase || userRole !== 'admin') return;
    setAdminLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-list-captain-applications', { body: { status: 'pending', limit: 50 } });
      if (error) throw error;
      setAdminDrivers(data?.applications || []);
    } catch (error) {
      Alert.alert('تعذر تحميل طلبات الكباتن', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally {
      setAdminLoading(false);
    }
  }

  useEffect(() => {
    mapRef.current?.injectJavaScript(syncMapPins());
    previewMapRef.current?.injectJavaScript(syncMapPins());
  }, [pickupPoint,dropoffPoint,mapExpanded]);

  useEffect(() => {
    if (!session || !supabase || !activeOrder?.id) { setCaptainContact(null); return; }
    const client = supabase;
    let alive = true;
    const refreshContact = async () => {
      const { data, error } = await client.functions.invoke('get-customer-orders', { body: { order_id: activeOrder.id } });
      if (!alive || error || !data?.orders?.[0]) return;
      const order = data.orders[0];
      setActiveOrder((old: any) => old ? { ...old, ...order } : old);
      if (order.captain) {
        const captain = order.captain;
        let photoUrl = null;
        if (captain.avatar_path) { const { data: signed } = await client.storage.from('forira-avatars').createSignedUrl(captain.avatar_path, 3600); photoUrl = signed?.signedUrl || null; }
        if (alive) setCaptainContact({ name: captain.full_name, phone: captain.phone, photo_url: photoUrl, average_rating: captain.rating, rating_count: captain.trips_count });
      } else if (alive) setCaptainContact(null);
    };
    refreshContact();
    const timer = setInterval(refreshContact, 10000);
    const channel = client.channel('customer-order-' + activeOrder.id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'delivery_orders', filter: 'id=eq.' + activeOrder.id }, payload => {
        if (alive && payload.new?.status) setActiveOrder((old: any) => old ? { ...old, status: payload.new.status, cancellation_reason: payload.new.cancellation_reason } : old);
      }).subscribe();
    return () => { alive = false; clearInterval(timer); void client.removeChannel(channel); };
  }, [session, activeOrder?.id]);

  useEffect(() => {
    if (!session || !supabase || !activeOrder?.id || !['accepted','at_pickup','picked_up','in_progress'].includes(activeOrder.status)) {
      setDriverTracking(null);
      return;
    }
    const client = supabase;
    let alive = true;
    const refreshDriverLocation = async () => {
      try {
        const { data, error } = await client.functions.invoke('get-order-captain-location', { body: { order_id: activeOrder.id } });
        if (error) throw error;
        if (alive) { const loc = data?.location; setDriverTracking(loc ? { ...loc, latitude: loc.latitude, longitude: loc.longitude, pickup_lat: activeOrder.pickup_lat, pickup_lng: activeOrder.pickup_lng, dropoff_lat: activeOrder.dropoff_lat, dropoff_lng: activeOrder.dropoff_lng } : null); if (data?.captain) { let photo = null; if (data.captain.avatar_path) { const signed = await client.storage.from('forira-avatars').createSignedUrl(data.captain.avatar_path, 3600); photo = signed.data?.signedUrl || null; } setCaptainContact({ name: data.captain.full_name, phone: data.captain.phone, average_rating: data.captain.rating, photo_url: photo }); } }
      } catch (error) {
        console.warn('FORIRA live driver location unavailable:', error instanceof Error ? error.message : error);
      }
    };
    void refreshDriverLocation();
    const timer = setInterval(refreshDriverLocation, 5000);
    return () => { alive = false; clearInterval(timer); };
  }, [session, activeOrder?.id, activeOrder?.status]);

  useEffect(() => {
    const status = activeOrder?.status;
    const previous = previousOrderStatus.current;
    if (status && previous && status !== previous && status === 'expired') { Alert.alert('تم إلغاء الطلب تلقائيًا', 'لم يقبل أي كابتن الطلب خلال 10 دقائق، لذلك تم إلغاؤه. يمكنك إنشاء طلب جديد.'); }
    if (status && previous && status !== previous && ['accepted','at_pickup','in_progress'].includes(status)) {
      void playCustomerStatusAlert();
      const message = status === 'accepted' ? 'الكابتن قبل طلبك وهو في طريقه إليك.' : status === 'at_pickup' ? 'الكابتن وصل إلى نقطة الاستلام.' : 'الكابتن بدأ الرحلة إلى وجهتك.';
      Alert.alert('تحديث من الكابتن', message);
    }
    if (status) previousOrderStatus.current = status;
  }, [activeOrder?.status]);

  useEffect(() => {
    if (userRole === 'admin') loadAdminDrivers();
    else setAdminDrivers([]);
  }, [userRole]);

  async function reviewDriver(userId: string, decision: 'approved' | 'rejected') {
    if (!supabase || userRole !== 'admin') return;
    setReviewBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-review-captain', { body: { user_id: userId, decision: decision === 'approved' ? 'approve' : 'reject' } });
      if (error) throw error;
      if (!data?.application?.user_id) throw new Error(data?.error || 'الطلب لم يعد قيد المراجعة. حدّث القائمة.');
      Alert.alert(decision === 'approved' ? 'تم اعتماد الكابتن' : 'تم رفض طلب الكابتن',
        decision === 'approved' ? 'تم اعتماد الحساب. الكابتن يحتاج لتفعيل حالة متاح من تطبيقه قبل استقبال الطلبات.' : 'تم رفض الطلب، ولن يستطيع الكابتن استقبال طلبات.');
      await loadAdminDrivers();
    } catch (error) {
      Alert.alert('تعذر تحديث حالة الكابتن', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally {
      setReviewBusy(false);
    }
  }

  function normalizedEgyptianPhone(value: string) {
    // Accept Arabic-Indic and Persian digits, spaces, dashes, and common Egyptian formats.
    const ascii = value
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
      .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
    const digits = ascii.replace(/[^0-9]/g, '');
    let national = digits;
    if (digits.startsWith('0020')) national = digits.slice(4);
    else if (digits.startsWith('20')) national = digits.slice(2);
    else if (digits.startsWith('0')) national = digits.slice(1);
    return /^1[0125][0-9]{8}$/.test(national) ? '+20' + national : '';
  }

  async function handleAuth() {
    if (!supabase) {
      Alert.alert('قاعدة البيانات غير مربوطة', 'يلزم إعداد رابط Supabase والمفتاح العام داخل بيئة التطبيق أولاً.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = normalizedEgyptianPhone(phone);
    if ((authMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) ||
        (authMethod === 'phone' && !/^\+201[0125][0-9]{8}$/.test(cleanPhone)) || password.length < 6) {
      Alert.alert('راجع البيانات', authMethod === 'email'
        ? 'اكتب بريدًا إلكترونيًا صحيحًا وكلمة مرور لا تقل عن 6 أحرف.'
        : 'اكتب رقم موبايل مصري صحيحًا مثل 01012345678 أو +201012345678 وكلمة مرور لا تقل عن 6 أحرف.');
      return;
    }
    setAuthBusy(true);
    try {
      if (isSignUp) {
        const credentials = authMethod === 'email'
          ? { email: cleanEmail, password }
          : { phone: cleanPhone, password };
        const { data, error } = await supabase.auth.signUp(credentials);
        if (error) throw error;
        if (data.session) {
          Alert.alert('تم إنشاء الحساب', 'حسابك جاهز للاستخدام.');
        } else {
          if (authMethod === 'phone') {
            setPhoneOtpPending(true);
            Alert.alert('تأكيد رقم الموبايل', 'أدخل كود التأكيد المكوّن من 6 أرقام الذي سيصلك برسالة SMS.');
          } else {
            Alert.alert('تأكيد البريد الإلكتروني', 'تم إنشاء الحساب. افتح رسالة التأكيد ثم ارجع وسجّل الدخول.');
            setIsSignUp(false);
          }
        }
      } else {
        const credentials = authMethod === 'email'
          ? { email: cleanEmail, password }
          : { phone: cleanPhone, password };
        const { error } = await supabase.auth.signInWithPassword(credentials);
        if (error) throw error;
      }
    } catch (error) {
      Alert.alert('تعذر إكمال العملية', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally { setAuthBusy(false); }
  }

  async function verifyPhoneSignupOtp() {
    if (!supabase || !phoneOtpPending) return;
    const cleanPhone = normalizedEgyptianPhone(phone);
    if (!/^\+201[0125][0-9]{8}$/.test(cleanPhone) || !/^\d{6}$/.test(phoneOtp.trim())) {
      Alert.alert('راجع كود التأكيد', 'اكتب كود SMS المكوّن من 6 أرقام.');
      return;
    }
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({ phone: cleanPhone, token: phoneOtp.trim(), type: 'sms' });
      if (error) throw error;
      setPhoneOtpPending(false);
      setPhoneOtp('');
      setIsSignUp(false);
      Alert.alert('تم تأكيد رقمك', 'حسابك جاهز للاستخدام.');
    } catch (error) {
      Alert.alert('تعذر تأكيد الرقم', error instanceof Error ? error.message : 'تأكد من الكود وحاول مرة أخرى.');
    } finally { setAuthBusy(false); }
  }

  async function forgotPassword() {
    if (!supabase) return Alert.alert('قاعدة البيانات غير مربوطة', 'تعذر الاتصال بقاعدة البيانات.');
    if (authMethod !== 'email') return Alert.alert('استعادة كلمة المرور', 'لاستعادة حساب الموبايل، استخدم دعم التطبيق أو فعّل استعادة كلمة المرور عبر SMS من إعدادات المصادقة.');
    if (!email.trim()) return Alert.alert('اكتب البريد الإلكتروني', 'اكتب البريد المسجل في حسابك أولاً.');
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      Alert.alert('تم إرسال رابط الاستعادة', 'راجع بريدك الإلكتروني واتبع رابط إعادة تعيين كلمة المرور.');
    } catch (error) { Alert.alert('تعذر إرسال الرابط', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setAuthBusy(false); }
  }

  function handleMapMessage(event: any) {
    try { const m=JSON.parse(event.nativeEvent.data); if(m.type!=='mapTap') return;
      const p={lat:Number(m.lat),lng:Number(m.lng)};
      if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng)) return;
      setQuote(null);
      if(mapTarget==='pickup') setPickupPoint(p); else setDropoffPoint(p);
    } catch {}
  }
  async function useCurrentLocation() {
    setLocationBusy(true);
    try {
      const permission=await Location.requestForegroundPermissionsAsync();
      if(!permission.granted){Alert.alert('إذن الموقع مطلوب','اسمح للتطبيق باستخدام موقعك أو حدد المكان يدوياً.');return;}
      const pos=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
      const p={lat:pos.coords.latitude,lng:pos.coords.longitude};
      if(p.lat<30.9||p.lat>31.4||p.lng<29.7||p.lng>30.2){Alert.alert('خارج نطاق الخدمة','الموقع الحالي خارج نطاق التوصيل داخل الإسكندرية.');return;}
      setMapTarget('dropoff');setPickupPoint(p);
      const places = await Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng });
      const place = places?.[0];
      const address = place ? [place.name, place.street, place.subregion, place.city].filter(Boolean).join('، ') : '';
      setPickup(address || `موقعي الحالي (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})`);
      setQuote(null);
      mapRef.current?.injectJavaScript(`window.centerOn(${p.lat},${p.lng}); true;`);
    } catch {Alert.alert('تعذر تحديد موقعك','تأكد من تشغيل خدمة الموقع وحاول مرة أخرى.');}
    finally {setLocationBusy(false);}
  }

  useEffect(() => { if (session && !pickupPoint && !locationBusy) void useCurrentLocation(); }, [session]);

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('تعذر تسجيل الخروج', error.message);
  }

  async function cancelPendingOrder() {
    if (!supabase || !activeOrder?.id || !['pending','accepted'].includes(activeOrder.status) || cancelBusy) return;
    const client = supabase;
    Alert.alert('إلغاء الرحلة', 'هل أنت متأكد من إلغاء الطلب؟', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'إلغاء الرحلة', style: 'destructive', onPress: async () => {
        setCancelBusy(true);
        try {
          const { data, error } = await client.functions.invoke('captain-order-action', { body: { order_id: activeOrder.id, action: 'cancel' } });
          if (error) throw error;
          if (!data?.ok) throw new Error(data?.error || 'تعذر إلغاء الطلب.');
          setActiveOrder((old: any) => old ? { ...old, status: 'cancelled' } : old);
          setCaptainContact(null);
          Alert.alert('تم إلغاء الرحلة', 'تم إلغاء الطلب بنجاح قبل قبول الكابتن.');
        } catch (error) {
          Alert.alert('تعذر إلغاء الرحلة', error instanceof Error ? error.message : 'حاول مرة أخرى.');
        } finally {
          setCancelBusy(false);
        }
      }}
    ]);
  }



  async function loadChatMessages() {
    if (!supabase || !activeOrder?.id) return;
    const { data, error } = await supabase.functions.invoke('get-order-chat-messages', { body: { order_id: activeOrder.id, limit: 50 } });
    if (error) { console.warn('Chat load failed:', error.message); return; }
    setChatMessages(data?.messages || []);
  }

  async function sendChatText() {
    if (!supabase || !activeOrder?.id || !chatText.trim() || chatBusy) return;
    setChatBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-order-chat-message', { body: { order_id: activeOrder.id, media_kind: 'text', body: chatText.trim() } });
      if (error) throw error;
      if (!data?.ok || !data?.message) throw new Error(data?.error || 'تعذر إرسال الرسالة.');
      setChatMessages(old => [...old, data.message]);
      setChatText('');
    } catch (error) { Alert.alert('تعذر إرسال الرسالة', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setChatBusy(false); }
  }


  async function sendParcelPhoto() {
    if (!supabase || !session || !activeOrder?.id || chatBusy || voiceBusy) return;
    setChatBusy(true);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) throw new Error('اسمح باستخدام الكاميرا لتصوير الطرد.');
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.65, base64: true });
      if (result.canceled) return;
      const base64 = result.assets?.[0]?.base64;
      if (!base64) throw new Error('لم نتمكن من قراءة الصورة.');
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (bytes.length > 5 * 1024 * 1024) throw new Error('حجم الصورة أكبر من 5 ميجابايت.');
      const path = activeOrder.id + '/' + session.user.id + '/' + Date.now() + '.jpg';
      const { error: uploadError } = await supabase.storage.from('forira-chat').upload(path, bytes.buffer, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.functions.invoke('send-order-chat-message', { body: { order_id: activeOrder.id, media_kind: 'image', image_path: path } });
      if (error) throw error;
      if (!data?.ok || !data?.message) throw new Error(data?.error || 'تعذر إرسال صورة الطرد.');
      await loadChatMessages();
    } catch (error) {
      Alert.alert('تعذر إرسال صورة الطرد', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally { setChatBusy(false); }
  }

  async function startVoiceRecording() {
    if (!activeOrder?.id || !supabase || voiceRecording || voiceBusy) return;
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) throw new Error('اسمح باستخدام الميكروفون لتسجيل الرسالة الصوتية.');
      await Audio.setAudioModeAsync({ allowsRecordingIOS:true, playsInSilentModeIOS:true });
      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await recording.startAsync();
      setVoiceRecording(recording);
    } catch (error) { Alert.alert('تعذر بدء التسجيل', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
  }

  async function cancelVoiceRecording() {
    if (!voiceRecording) return;
    try { await voiceRecording.stopAndUnloadAsync(); } catch {}
    setVoiceRecording(null);
  }

  async function sendVoiceRecording() {
    if (!supabase || !session || !activeOrder?.id || !voiceRecording || voiceBusy) return;
    setVoiceBusy(true);
    try {
      const status = await voiceRecording.getStatusAsync();
      await voiceRecording.stopAndUnloadAsync();
      const uri = voiceRecording.getURI();
      setVoiceRecording(null);
      if (!uri) throw new Error('ملف التسجيل غير متاح.');
      const rawDuration = Math.round((status.durationMillis || 0)/1000);
      if (rawDuration < 1 || rawDuration > 180) throw new Error('مدة الرسالة الصوتية لازم تكون من ثانية إلى 3 دقائق.');
      const duration = rawDuration;
      const response = await fetch(uri);
      const buffer = await response.arrayBuffer();
      const path = activeOrder.id + '/' + session.user.id + '/' + Date.now() + '.m4a';
      const { error: uploadError } = await supabase.storage.from('forira-chat').upload(path, buffer, { contentType:'audio/mp4', upsert:false });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.functions.invoke('send-order-chat-message', { body: { order_id:activeOrder.id, media_kind:'voice', voice_path:path, voice_duration_seconds:duration } });
      if (error) throw error;
      if (!data?.ok || !data?.message) throw new Error(data?.error || 'تعذر إرسال التسجيل.');
      await loadChatMessages();
    } catch (error) { Alert.alert('تعذر إرسال الرسالة الصوتية', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setVoiceRecording(null); setVoiceBusy(false); }
  }

  async function playVoiceMessage(message:any) {
    if (!message?.voice_url || playingVoiceId) return;
    try {
      setPlayingVoiceId(message.id);
      const { sound } = await Audio.Sound.createAsync({ uri:message.voice_url }, { shouldPlay:true });
      sound.setOnPlaybackStatusUpdate(status => { if (status.isLoaded && status.didJustFinish) { setPlayingVoiceId(null); void sound.unloadAsync(); } });
    } catch (error) { setPlayingVoiceId(null); Alert.alert('تعذر تشغيل التسجيل', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
  }

  async function loadInstaPayDetails() {
    if (!supabase || !activeOrder?.id || activeOrder.payment_method !== 'instapay') return;
    try {
      const { data, error } = await supabase.functions.invoke('get-captain-payment-details', { body: { order_id: activeOrder.id } });
      if (error) throw error;
      setInstapayDetails(data);
    } catch (error) {
      setInstapayDetails(null);
      console.warn('InstaPay details unavailable:', error instanceof Error ? error.message : error);
    }
  }

  async function uploadPaymentReceipt() {
    if (!supabase || !session || !activeOrder?.id || receiptBusy) return;
    setReceiptBusy(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('اسمح بالوصول للصور لاختيار إيصال التحويل.');
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.7, base64: true });
      if (picked.canceled || !picked.assets?.[0]?.base64) return;
      const binary = atob(picked.assets[0].base64);
      const bytes = new Uint8Array(binary.length);
      for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
      const path = activeOrder.id + '/' + session.user.id + '/' + Date.now() + '.jpg';
      const { error: uploadError } = await supabase.storage.from('forira-payment-receipts').upload(path, bytes, { contentType:'image/jpeg', upsert:false });
      if (uploadError) throw uploadError;
      const { data, error } = await supabase.functions.invoke('order-payment-action', { body: { order_id: activeOrder.id, action: 'submit_receipt', receipt_path: path } });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'تعذر تسجيل الإيصال.');
      setPaymentStatus('receipt_uploaded');
      setActiveOrder((old:any)=>old?{...old,payment_status:'receipt_uploaded'}:old);
      Alert.alert('تم رفع الإيصال', 'تم إرسال إيصال التحويل للكابتن لمراجعته.');
    } catch (error) { Alert.alert('تعذر رفع الإيصال', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setReceiptBusy(false); }
  }

  useEffect(() => {
    if (!activeOrder?.id || !session) { setChatMessages([]); setChatOpen(false); setInstapayDetails(null); return; }
    if (['accepted','at_pickup','picked_up','in_progress'].includes(activeOrder.status)) {
      void loadChatMessages();
      const timer = setInterval(loadChatMessages, 5000);
      return () => clearInterval(timer);
    }
  }, [activeOrder?.id, activeOrder?.status, session]);

  useEffect(() => {
    if (activeOrder?.payment_method === 'instapay' && ['accepted','at_pickup','picked_up','in_progress'].includes(activeOrder.status)) void loadInstaPayDetails();
    setPaymentStatus(activeOrder?.payment_status || 'unpaid');
  }, [activeOrder?.id, activeOrder?.status, activeOrder?.payment_method, activeOrder?.payment_status]);

  useEffect(() => {
    if (!supabase || !session || !activeOrder?.id || activeOrder.status!=='accepted' || !parcelPhotoBase64) return;
    let cancelled=false;
    (async()=>{try{const binary=atob(parcelPhotoBase64);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);const path=activeOrder.id+'/'+session.user.id+'/parcel-'+Date.now()+'.jpg';const {error:uploadError}=await supabase.storage.from('forira-chat').upload(path,bytes,{contentType:'image/jpeg',upsert:false});if(uploadError)throw uploadError;const {data,error}=await supabase.functions.invoke('send-order-chat-message',{body:{order_id:activeOrder.id,media_kind:'image',image_path:path}});if(error||!data?.ok)throw error||new Error(data?.error||'تعذر إرسال الصورة');if(!cancelled){setParcelPhotoBase64(null);Alert.alert('تم إرسال صورة الطرد','وصلت الصورة للكابتن في المحادثة.');}}catch(e){if(!cancelled)Alert.alert('تعذر إرسال صورة الطرد',e instanceof Error?e.message:'حاول مرة أخرى.');}})();
    return ()=>{cancelled=true;};
  },[activeOrder?.id,activeOrder?.status,session,parcelPhotoBase64]);
  async function submitDriverRating() {
    if (!supabase || !activeOrder?.id || ratingBusy || ratingSent) return;
    setRatingBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('submit-order-rating', { body: { order_id: activeOrder.id, stars: driverRating } });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'تعذر تسجيل التقييم.');
      setRatingSent(true);
      Alert.alert('شكرًا لتقييمك', 'تم تسجيل تقييم الكابتن بنجاح.');
    } catch (error) { Alert.alert('تعذر إرسال التقييم', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setRatingBusy(false); }
  }

  async function calculateQuote() {
    if (!supabase || !session) { Alert.alert('سجّل الدخول أولاً', 'لازم تكون مسجل دخولك لحساب السعر.'); return; }
    if (!pickupPoint || !dropoffPoint || !pickup.trim() || !dropoff.trim()) { Alert.alert('اختار العنوانين', 'اكتب العنوانين واختار كل عنوان من الاقتراحات أو حدده من الخريطة.'); return; }
    setQuoteBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-fare-quote', { body: {
        pickup_address: pickup.trim(), dropoff_address: dropoff.trim(),
        pickup_lat: pickupPoint.lat, pickup_lng: pickupPoint.lng,
        dropoff_lat: dropoffPoint.lat, dropoff_lng: dropoffPoint.lng,
      }});
      if (error) throw error;
      const q = data?.quote;
      if (!q?.id || !Number.isFinite(Number(q.route_distance_km)) || !Number.isFinite(Number(q.total_fare_egp)) || !q.expires_at) throw new Error(data?.error || 'تعذر حساب السعر.');
      setQuote({ ...q, order_type: orderType });
    } catch (error) { setQuote(null); Alert.alert('تعذر حساب السعر', error instanceof Error ? error.message : 'راجع العنوانين وحاول مرة أخرى.'); }
    finally { setQuoteBusy(false); }
  }

  async function submit() {
    if (!supabase || !session) {
      Alert.alert('سجّل الدخول أولاً', 'لازم تكون مسجل دخولك عشان تبعت طلب.');
      return;
    }
    if (!pickupPoint || !dropoffPoint) { Alert.alert('اختار العنوانين', 'لازم تحدد مكان الاستلام والتسليم من الاقتراحات أو الخريطة.'); return; }
    if (!pickup.trim() || !dropoff.trim()) {
      Alert.alert('بيانات ناقصة', 'اكتب عنوان الاستلام وعنوان التسليم بالتفصيل.');
      return;
    }
    if (orderType === 'package' && !details.trim()) { Alert.alert('وصف الطرد مطلوب', 'اكتب وصفًا مختصرًا للطرد قبل تأكيد الطلب.'); return; }
    if (!quote || quote.order_type !== orderType || new Date(quote.expires_at).getTime() <= Date.now()) { Alert.alert('احسب السعر أولاً', 'انتهت صلاحية عرض السعر أو تغير نوع الطلب. احسب السعر من جديد قبل التأكيد.'); return; }
    setOrderBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-order', {
        body: {
          quote_id: quote.id,
          order_type: orderType === 'package' ? 'parcel' : 'person',
          payment_method: paymentMethod,
          package_description: orderType === 'package' ? details.trim() : undefined,
        },
      });
      if (error) throw error;
      if (!data?.order?.id || data.order.fare_egp == null || data.fare_matches_quote !== true) throw new Error(data?.error || 'لم يتم تأكيد تطابق السعر مع عرض السعر.');

      previousOrderStatus.current = data.order.status || 'pending';
      setActiveOrder({ ...data.order, id: data.order.id, status: data.order.status || 'pending', order_type: orderType, payment_method: paymentMethod });
      setDriverTracking(null);
      const distance = Number(data.order.route_distance_km).toFixed(2);
      const fee = Number(data.order.fare_egp).toFixed(0);
      Alert.alert('تم إرسال طلبك بنجاح', `المسافة: ${distance} كم\nسعر التوصيل: ${fee} جنيه\nطريقة الدفع: ${paymentMethod === 'cash' ? 'نقدًا' : 'InstaPay'}.`);
      setPickup(''); setDropoff(''); setPickupPoint(null); setDropoffPoint(null); setPickupSuggestions([]); setDropoffSuggestions([]); setMapTarget('pickup'); setQuote(null); setShowMap(false);
      mapRef.current?.injectJavaScript('window.setPins(null,null); true;');
      setDetails(''); setParcelPhotoBase64(null); setOrderType('package'); setPaymentMethod('cash');
    } catch (error) {
      Alert.alert('تعذر إرسال الطلب', error instanceof Error ? error.message : 'راجع العناوين وحاول مرة أخرى.');
    } finally {
      setOrderBusy(false);
    }
  }
  if (!authReady) return <SafeAreaView style={styles.safe}><ActivityIndicator size="large" color={ORANGE}/></SafeAreaView>;
  if (!session) return (
    <SafeAreaView style={styles.authScreen}>
      <StatusBar style="light"/>
      <View style={styles.authBrandArea}><View style={styles.authLogo}><Text style={styles.authLogoText}>F</Text></View><Text style={styles.authBrand}>FORIRA</Text><Text style={styles.authLead}>مشوارك وطلباتك.. في مكان واحد</Text></View>
      <ScrollView contentContainerStyle={styles.authPanel} keyboardShouldPersistTaps="handled">
        <Text style={styles.authEyebrow}>{isSignUp?'انضم إلى فوريرا':'أهلاً بيك من جديد'}</Text><Text style={styles.authHeading}>{isSignUp?'أنشئ حسابك':'سجّل دخولك'}</Text><Text style={styles.authDescription}>استخدم رقم موبايلك أو بريدك الإلكتروني للمتابعة.</Text>
        <View style={styles.authMethods}>
          <Pressable onPress={()=>setAuthMethod('phone')} style={[styles.authMethod,authMethod==='phone'&&styles.authMethodActive]}><Text style={[styles.authMethodText,authMethod==='phone'&&styles.authMethodTextActive]}>رقم الموبايل</Text></Pressable>
          <Pressable onPress={()=>setAuthMethod('email')} style={[styles.authMethod,authMethod==='email'&&styles.authMethodActive]}><Text style={[styles.authMethodText,authMethod==='email'&&styles.authMethodTextActive]}>البريد الإلكتروني</Text></Pressable>
        </View>
        {authMethod==='email'?<><Text style={styles.label}>البريد الإلكتروني</Text><TextInput value={email} onChangeText={setEmail} placeholder="name@example.com" placeholderTextColor="#94A3B8" style={styles.input} autoCapitalize="none" keyboardType="email-address" textAlign="left"/></>:<><Text style={styles.label}>رقم الموبايل</Text><TextInput value={phone} onChangeText={setPhone} placeholder="01012345678" placeholderTextColor="#94A3B8" style={styles.input} keyboardType="phone-pad" textAlign="left"/></>}
        {phoneOtpPending&&authMethod==='phone'&&<><Text style={styles.label}>كود التأكيد</Text><TextInput value={phoneOtp} onChangeText={setPhoneOtp} placeholder="••••••" placeholderTextColor="#94A3B8" style={styles.input} keyboardType="number-pad" maxLength={6} textAlign="center"/><Pressable disabled={authBusy||phoneOtp.trim().length!==6} onPress={verifyPhoneSignupOtp} style={[styles.primaryButton,(authBusy||phoneOtp.trim().length!==6)&&styles.disabled]}><Text style={styles.primaryButtonText}>تأكيد رقم الموبايل</Text></Pressable></>}
        <Text style={styles.label}>كلمة المرور</Text><TextInput value={password} onChangeText={setPassword} placeholder="6 أحرف على الأقل" placeholderTextColor="#94A3B8" style={styles.input} secureTextEntry textAlign="right"/>
        <Pressable disabled={authBusy||!isSupabaseConfigured} onPress={handleAuth} style={[styles.primaryButton,(authBusy||!isSupabaseConfigured)&&styles.disabled]}><Text style={styles.primaryButtonText}>{authBusy?'جاري التنفيذ...':isSignUp?'إنشاء حساب جديد':'دخول إلى حسابي'}</Text></Pressable>
        {!isSignUp&&authMethod==='email'&&<Pressable onPress={forgotPassword} style={styles.textAction}><Text style={styles.textActionText}>نسيت كلمة المرور؟</Text></Pressable>}
        <Pressable onPress={()=>{setIsSignUp(!isSignUp);setPhoneOtpPending(false);}} style={styles.authSwitch}><Text style={styles.authSwitchText}>{isSignUp?'عندي حساب بالفعل — تسجيل الدخول':'مستخدم جديد؟ أنشئ حسابك'}</Text></Pressable>
        {!isSupabaseConfigured&&<Text style={styles.note}>التسجيل غير متاح قبل إعداد اتصال قاعدة البيانات.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
  return <SafeAreaView style={styles.homeRoot}><StatusBar style="light"/>
    {userRole==='admin'?<ScrollView contentContainerStyle={styles.adminScreen}><View style={styles.adminTop}><Text style={styles.adminBrand}>FORIRA</Text><Text style={styles.adminSub}>لوحة إدارة الكباتن</Text></View><View style={styles.adminCard}><Text style={styles.title}>طلبات انضمام الكباتن</Text><View style={styles.adminSummary}><Text style={styles.adminSummaryText}>طلبات معلقة: {adminDrivers.filter(d=>d.status==='pending').length}</Text><Text style={styles.adminSummaryText}>معتمدون: {adminDrivers.filter(d=>d.status==='approved').length}</Text></View><Pressable onPress={loadAdminDrivers} disabled={adminLoading} style={styles.adminRefresh}><Text style={styles.adminRefreshText}>{adminLoading?'جاري التحديث...':'تحديث القائمة ↻'}</Text></Pressable>{adminLoading&&adminDrivers.length===0?<ActivityIndicator color={ORANGE}/>:adminDrivers.map(driver=><View key={driver.user_id} style={styles.driverReviewItem}><Text style={styles.driverReviewName}>{driver.applicant?.full_name||'كابتن بدون اسم'}</Text><Text style={styles.driverReviewMeta}>الهاتف: {driver.applicant?.phone||'غير مسجل'}</Text><Text style={styles.driverReviewMeta}>المركبة: {driver.vehicle?.type||'غير محدد'} • {driver.vehicle?.make||''} {driver.vehicle?.model||''} • اللوحة: {driver.vehicle?.plate_number||'غير مسجلة'}</Text><Text style={styles.driverReviewStatus}>الحالة: {driver.status}</Text>{driver.verification_status==='pending'&&<View style={styles.adminActions}><Pressable disabled={reviewBusy} onPress={()=>reviewDriver(driver.user_id,'approved')} style={styles.approveButton}><Text style={styles.adminActionText}>موافقة</Text></Pressable><Pressable disabled={reviewBusy} onPress={()=>reviewDriver(driver.user_id,'rejected')} style={styles.rejectButton}><Text style={styles.adminActionText}>رفض</Text></Pressable></View>}</View>)}</View><Pressable onPress={handleSignOut} style={styles.signOutWide}><Text style={styles.signOut}>تسجيل الخروج</Text></Pressable></ScrollView>:
    <View style={styles.homeRoot}>
      <WebView ref={mapRef} originWhitelist={['*']} source={{html:MAP_HTML}} onMessage={handleMapMessage} onLoadEnd={()=>mapRef.current?.injectJavaScript(syncMapPins())} javaScriptEnabled domStorageEnabled style={styles.mapFull}/>
      <View style={styles.homeTopBar}><View style={styles.topBrandGroup}><View style={styles.brandMark}><Text style={styles.brandMarkText}>F</Text></View><View><Text style={styles.topBrand}>FORIRA</Text><Text style={styles.topBrandSub}>الإسكندرية • توصيل ومشاوير</Text></View></View><View style={styles.topActions}><Pressable onPress={()=>setSettingsVisible(true)} style={styles.settingsTopButton}><Text style={styles.settingsTopText}>⚙</Text></Pressable><Pressable onPress={()=>setSettingsVisible(true)} style={styles.profileButton}>{customerAvatar?<Image source={{uri:customerAvatar}} style={styles.profileImage}/>:<Text style={styles.profileInitial}>👤</Text>}</Pressable></View></View>
      <View style={styles.mapHintPill}><View style={styles.liveDot}/><Text style={styles.mapHintText}>{mapTarget==='pickup'?'اضغط لتحديد الاستلام':'اضغط لتحديد التسليم'}</Text></View>
      <View style={styles.bottomSheet}><View style={styles.sheetHandle}/><ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
        <View style={styles.sheetHeadingRow}><View style={{flex:1}}><Text style={styles.sheetTitle}>رايح فين النهارده؟</Text><Text style={styles.sheetSubtitle}>حدد مشوارك وهنوصلك بسهولة</Text></View><Pressable onPress={handleSignOut} style={styles.logoutMini}><Text style={styles.logoutMiniText}>خروج</Text></Pressable></View>
        {activeOrder&&!['completed','cancelled','expired'].includes(activeOrder.status)&&<View style={styles.tripStatusCard}><View style={styles.tripStatusHeader}><Text style={styles.tripStatusTitle}>رحلتك الحالية</Text><View style={styles.statusLive}><View style={styles.liveDot}/><Text style={styles.statusLiveText}>مباشر</Text></View></View><Text style={styles.tripStatusText}>{activeOrder.status==='pending'?'بنبحث لك عن كابتن':activeOrder.status==='accepted'?'الكابتن قبل الرحلة وفي طريقه إليك':activeOrder.status==='at_pickup'?'الكابتن وصل لمكان الاستلام':activeOrder.status==='picked_up'?'تم الاستلام — في الطريق إليك':activeOrder.status==='in_progress'?'الكابتن في طريقه إليك':'جارٍ تحديث حالة الطلب'}</Text>
          {['accepted','at_pickup','picked_up','in_progress'].includes(activeOrder.status)&&(driverTracking?<LiveDriverMap tracking={driverTracking}/>:<View style={styles.trackingLoading}><ActivityIndicator color={ORANGE}/><Text style={styles.fieldHint}>جاري تحميل موقع الكابتن...</Text></View>)}
          {!!captainContact?.photo_url&&<View style={styles.captainRow}><Image source={{uri:captainContact.photo_url}} style={styles.captainPhoto}/><View style={{flex:1}}><Text style={styles.captainName}>{captainContact.name||'كابتن فوريرا'}</Text><Text style={styles.fieldHint}>⭐ {Number(captainContact.average_rating||0).toFixed(1)} • {captainContact.rating_count||0} تقييم</Text></View></View>}
          {!!captainContact?.phone&&<><Text style={styles.fieldHint}>هاتف الكابتن: {captainContact.phone}</Text><Pressable onPress={()=>Linking.openURL('tel:'+captainContact.phone).catch(()=>Alert.alert('تعذر الاتصال','تحقق من رقم الكابتن وحاول مرة أخرى.'))} style={styles.callCaptainButton}><Text style={styles.callCaptainText}>اتصل بالكابتن الآن</Text></Pressable></>}

          {['accepted','at_pickup','picked_up','in_progress'].includes(activeOrder.status)&&<View style={styles.tripStatusCard}>
            <Pressable onPress={()=>setChatOpen(v=>!v)} style={styles.callCaptainButton}><Text style={styles.callCaptainText}>{chatOpen?'إخفاء المحادثة':'محادثة الكابتن'}</Text></Pressable>
            {chatOpen&&<View style={{marginTop:10}}>
              <ScrollView style={{maxHeight:190}} nestedScrollEnabled>{chatMessages.map((m:any)=><View key={m.id} style={{alignSelf:m.sender_id===session?.user.id?'flex-end':'flex-start',backgroundColor:m.sender_id===session?.user.id?'#DDF7F2':'#EEF2F6',padding:10,borderRadius:12,marginVertical:4,maxWidth:'88%'}}>{m.media_kind==='voice'?<Pressable onPress={()=>playVoiceMessage(m)}><Text style={{color:'#18324B',textAlign:'right'}}>{playingVoiceId===m.id?'▶ جاري التشغيل...':'▶ رسالة صوتية • '+(m.voice_duration_seconds||0)+' ثانية'}</Text></Pressable>:m.media_kind==='image'?<>{!!m.image_url&&<Image source={{uri:m.image_url}} style={{width:180,height:140,borderRadius:8}}/>}<Text style={{color:'#18324B',textAlign:'right'}}>صورة الطرد</Text></>:<Text style={{color:'#18324B',textAlign:'right'}}>{m.body}</Text>}</View>)}</ScrollView>
              <TextInput value={chatText} onChangeText={setChatText} placeholder="اكتب رسالة للكابتن..." placeholderTextColor="#94A3B8" style={styles.input}/>
              <Pressable disabled={chatBusy||!chatText.trim()} onPress={sendChatText} style={[styles.primaryButton,(chatBusy||!chatText.trim())&&styles.disabled]}><Text style={styles.primaryButtonText}>{chatBusy?'جاري الإرسال...':'إرسال الرسالة'}</Text></Pressable>
              <Pressable disabled={chatBusy||voiceBusy} onPress={sendParcelPhoto} style={[styles.callCaptainButton,(chatBusy||voiceBusy)&&styles.disabled]}><Text style={styles.callCaptainText}>{chatBusy?'جاري إرسال الصورة...':'📷 تصوير الطرد وإرساله للكابتن'}</Text></Pressable>
              {voiceRecording?<View style={{flexDirection:'row',gap:8}}><Pressable onPress={cancelVoiceRecording} style={styles.cancelAction}><Text style={styles.cancelActionText}>إلغاء التسجيل</Text></Pressable><Pressable disabled={voiceBusy} onPress={sendVoiceRecording} style={styles.primaryButton}><Text style={styles.primaryButtonText}>{voiceBusy?'جاري الإرسال...':'إرسال التسجيل'}</Text></Pressable></View>:<Pressable disabled={voiceBusy} onPress={startVoiceRecording} style={styles.callCaptainButton}><Text style={styles.callCaptainText}>{voiceBusy?'جاري تجهيز الصوت...':'🎙 تسجيل رسالة صوتية'}</Text></Pressable>}
            </View>}
          </View>}
          {activeOrder.payment_method==='instapay'&&<View style={styles.tripStatusCard}>
            <Text style={styles.tripStatusTitle}>الدفع عبر InstaPay</Text>
            {instapayDetails?.instapay_handle&&<><Text style={styles.fieldHint}>حساب الكابتن: {instapayDetails.instapay_handle}</Text><Pressable onPress={()=>Linking.openURL('https://ipn.eg/S/').catch(()=>{})} style={styles.callCaptainButton}><Text style={styles.callCaptainText}>فتح InstaPay</Text></Pressable></>}
            <Text style={styles.fieldHint}>حالة الدفع: {paymentStatus==='confirmed'?'تم تأكيد الدفع':paymentStatus==='receipt_uploaded'?'الإيصال قيد المراجعة':paymentStatus==='rejected'?'الإيصال مرفوض — أعد رفعه':'بانتظار التحويل'}</Text>
            {paymentStatus!=='confirmed'&&<Pressable disabled={receiptBusy||paymentStatus==='receipt_uploaded'} onPress={uploadPaymentReceipt} style={[styles.primaryButton,(receiptBusy||paymentStatus==='receipt_uploaded')&&styles.disabled]}><Text style={styles.primaryButtonText}>{receiptBusy?'جاري رفع الإيصال...':paymentStatus==='receipt_uploaded'?'الإيصال قيد المراجعة':'رفع صورة إيصال التحويل'}</Text></Pressable>}
          </View>}
          {['pending','accepted'].includes(activeOrder.status)&&<Pressable disabled={cancelBusy} onPress={cancelPendingOrder} style={styles.cancelAction}><Text style={styles.cancelActionText}>{cancelBusy?'جاري الإلغاء...':'إلغاء الرحلة'}</Text></Pressable>}
        </View>}
        {activeOrder?.status==='completed'&&<View style={styles.tripStatusCard}><Text style={styles.tripStatusTitle}>قيّم الكابتن</Text><View style={styles.ratingStars}>{[1,2,3,4,5].map(n=><Pressable key={n} disabled={ratingSent} onPress={()=>setDriverRating(n)}><Text style={[styles.ratingStar,{color:n<=driverRating?'#F4B928':'#CBD5E1'}]}>★</Text></Pressable>)}</View>{ratingSent?<Text style={styles.fieldHint}>تم تسجيل تقييمك، شكرًا لك.</Text>:<Pressable disabled={ratingBusy} onPress={submitDriverRating} style={styles.primaryButton}><Text style={styles.primaryButtonText}>إرسال التقييم</Text></Pressable>}</View>}
        <Text style={styles.sectionLabel}>اختار الخدمة</Text><View style={styles.serviceRow}>
          <Pressable onPress={()=>{setOrderType('package');setQuote(null);}} style={[styles.serviceOption,orderType==='package'&&styles.serviceOptionActive]}><Text style={styles.serviceEmoji}>📦</Text><Text style={[styles.serviceTitle,orderType==='package'&&styles.serviceTitleActive]}>توصيل طلبات</Text><Text style={styles.serviceCaption}>استلام وتسليم</Text></Pressable>
          <Pressable onPress={()=>{setOrderType('passenger');setQuote(null);}} style={[styles.serviceOption,orderType==='passenger'&&styles.serviceOptionActive]}><Text style={styles.serviceEmoji}>🛵</Text><Text style={[styles.serviceTitle,orderType==='passenger'&&styles.serviceTitleActive]}>مشوار أفراد</Text><Text style={styles.serviceCaption}>مشوار مع كابتن</Text></Pressable>
        </View>
        <Text style={styles.sectionLabel}>تفاصيل المشوار</Text><View style={styles.routeFields}><View style={styles.routeRail}><View style={styles.pickupDot}/><View style={styles.routeDash}/><View style={styles.dropoffDot}/></View><View style={styles.routeInputs}>
          <View style={styles.addressPanel}><View style={styles.addressPanelTop}><Text style={styles.addressLabel}>مكان الاستلام</Text><Text style={styles.autoBadge}>تحديد تلقائي أو بحث</Text></View><TextInput value={pickup} onFocus={()=>{setActiveAddressField('pickup');setMapTarget('pickup');}} onChangeText={v=>{setPickup(v);setPickupPoint(null);setQuote(null);}} placeholder="اكتب منطقة أو شارع الاستلام..." placeholderTextColor="#94A3B8" style={styles.destinationInput} textAlign="right"/>{activeAddressField==='pickup'&&pickup.length>=3&&pickupSuggestions.length>0&&<View style={styles.suggestionList}>{pickupSuggestions.map((item,i)=><Pressable key={'p'+i} onPress={()=>chooseAddress('pickup',item)} style={styles.suggestionItem}><Text style={styles.suggestionPin}>●</Text><Text style={styles.suggestionText}>{item.label}</Text></Pressable>)}</View>}{suggestionBusy==='pickup'&&<Text style={styles.fieldHint}>جاري البحث عن العنوان...</Text>}{!!pickupPoint&&<Text style={styles.selectedAddress}>✓ تم تحديد مكان الاستلام</Text>}<Pressable onPress={useCurrentLocation} disabled={locationBusy} style={styles.locationLink}><Text style={styles.locationLinkText}>{locationBusy?'جاري تحديد موقعك...':'◎ استخدم موقعي الحالي'}</Text></Pressable></View>
          <View style={styles.addressPanel}><Text style={styles.addressLabel}>مكان التسليم</Text><TextInput value={dropoff} onFocus={()=>{setActiveAddressField('dropoff');setMapTarget('dropoff');}} onChangeText={v=>{setDropoff(v);setDropoffPoint(null);setQuote(null);}} placeholder="اسم المكان أو المنطقة..." placeholderTextColor="#94A3B8" style={styles.destinationInput} textAlign="right"/>{activeAddressField==='dropoff'&&dropoff.length>=3&&dropoffSuggestions.length>0&&<View style={styles.suggestionList}>{dropoffSuggestions.map((item,i)=><Pressable key={'d'+i} onPress={()=>chooseAddress('dropoff',item)} style={styles.suggestionItem}><Text style={styles.suggestionPin}>●</Text><Text style={styles.suggestionText}>{item.label}</Text></Pressable>)}</View>}{suggestionBusy==='dropoff'&&<Text style={styles.fieldHint}>جاري البحث عن العنوان...</Text>}{!!dropoffPoint&&<Text style={styles.selectedAddress}>✓ تم تحديد مكان التسليم</Text>}</View>
        </View></View>
        <View style={styles.inlineMapCard}><Text style={styles.inlineMapTitle}>الخريطة — اختار مكان الاستلام والتسليم</Text><WebView ref={previewMapRef} originWhitelist={['*']} source={{html:MAP_HTML}} onMessage={handleMapMessage} onLoadEnd={()=>previewMapRef.current?.injectJavaScript(syncMapPins())} javaScriptEnabled domStorageEnabled style={styles.inlineMap}/><Text style={styles.inlineMapHint}>اختار الاستلام أو التسليم ثم اضغط على الخريطة</Text></View>
      <View style={styles.mapSelectRow}><Pressable onPress={()=>{setMapTarget('pickup');setActiveAddressField(null);}} style={[styles.mapSelectButton,mapTarget==='pickup'&&styles.mapSelectActive]}><Text style={[styles.mapSelectText,mapTarget==='pickup'&&styles.mapSelectTextActive]}>📍 تعديل الاستلام على الخريطة</Text></Pressable><Pressable onPress={()=>{setMapTarget('dropoff');setActiveAddressField(null);}} style={[styles.mapSelectButton,mapTarget==='dropoff'&&styles.mapSelectActive]}><Text style={[styles.mapSelectText,mapTarget==='dropoff'&&styles.mapSelectTextActive]}>🏁 تحديد التسليم</Text></Pressable></View>
        {orderType==='package'&&<><Text style={styles.sectionLabel}>وصف الطرد <Text style={styles.optionalText}>(مطلوب)</Text></Text><TextInput value={details} onChangeText={setDetails} placeholder="اكتب محتويات الطرد أو وصفه باختصار" placeholderTextColor="#94A3B8" style={[styles.destinationInput,styles.detailsInput]} multiline textAlign="right"/><Pressable disabled={parcelPhotoBusy} onPress={async()=>{if(parcelPhotoBusy)return;setParcelPhotoBusy(true);try{const permission=await ImagePicker.requestCameraPermissionsAsync();if(!permission.granted)throw new Error('اسمح باستخدام الكاميرا لتصوير الطرد.');const shot=await ImagePicker.launchCameraAsync({mediaTypes:['images'],allowsEditing:true,quality:0.6,base64:true});if(!shot.canceled){const b64=shot.assets?.[0]?.base64;if(!b64)throw new Error('تعذر قراءة الصورة.');if(b64.length>6*1024*1024)throw new Error('الصورة كبيرة جدًا، حاول تصويرها بجودة أقل.');setParcelPhotoBase64(b64);}}catch(e){Alert.alert('تعذر تصوير الطرد',e instanceof Error?e.message:'حاول مرة أخرى.');}finally{setParcelPhotoBusy(false);}}} style={styles.parcelPhotoButton}><Text style={styles.parcelPhotoButtonText}>{parcelPhotoBusy?'جاري فتح الكاميرا...':parcelPhotoBase64?'📷 تغيير صورة الطرد':'📷 أضف صورة للطرد'}</Text></Pressable>{!!parcelPhotoBase64&&<View style={styles.parcelPhotoPreview}><Image source={{uri:'data:image/jpeg;base64,'+parcelPhotoBase64}} style={styles.parcelPhotoImage}/><Pressable onPress={()=>setParcelPhotoBase64(null)}><Text style={styles.removeParcelPhoto}>إزالة الصورة ✕</Text></Pressable></View>}</>}
        <View style={styles.fareInfoCard}><Text style={styles.fareInfoTitle}>طريقة الدفع</Text><View style={styles.serviceRow}><Pressable onPress={()=>setPaymentMethod('cash')} style={[styles.serviceOption,paymentMethod==='cash'&&styles.serviceOptionActive]}><Text style={[styles.serviceTitle,paymentMethod==='cash'&&styles.serviceTitleActive]}>نقدًا للكابتن</Text></Pressable><Pressable onPress={()=>setPaymentMethod('instapay')} style={[styles.serviceOption,paymentMethod==='instapay'&&styles.serviceOptionActive]}><Text style={[styles.serviceTitle,paymentMethod==='instapay'&&styles.serviceTitleActive]}>InstaPay</Text></Pressable></View></View>
        {<View style={styles.fareInfoCard}><Text style={styles.fareInfoTitle}>تعريفة فوريرا الموحدة — توصيل ومشاوير</Text><View style={styles.fareInfoRow}><Text style={styles.fareInfoValue}>15 جنيه</Text><Text style={styles.fareInfoLabel}>فتح العداد</Text></View><View style={styles.fareInfoRow}><Text style={styles.fareInfoValue}>5 جنيه</Text><Text style={styles.fareInfoLabel}>سعر الكيلومتر</Text></View></View>}
        <View style={styles.fareSummary}><View><Text style={styles.fareSummaryCaption}>السعر التقديري حسب الطريق</Text><Text style={styles.fareSummaryPrice}>{quote&&quote.order_type===orderType?Number(quote.total_fare_egp).toFixed(0)+' جنيه':'احسب السعر أولاً'}</Text>{quote&&quote.order_type===orderType&&<Text style={styles.fieldHint}>المسافة: {Number(quote.route_distance_km).toFixed(2)} كم</Text>}</View><Text style={styles.fareSummaryIcon}>ج.م</Text></View>
        <Pressable disabled={quoteBusy||orderBusy} onPress={calculateQuote} style={[styles.secondaryButton,(quoteBusy||orderBusy)&&styles.disabled]}><Text style={styles.secondaryButtonText}>{quoteBusy?'جاري حساب المسافة والسعر...':'احسب السعر والمسافة'}</Text></Pressable>
        <Pressable disabled={orderBusy||!quote||quote.order_type!==orderType||(orderType==='package'&&!details.trim())} onPress={submit} style={[styles.primaryButton,(orderBusy||!quote||quote.order_type!==orderType)&&styles.disabled]}><Text style={styles.primaryButtonText}>{orderBusy?'جاري تأكيد الطلب...':orderType==='passenger'?'أكد واطلب مشوارك':'أكد واطلب التوصيل'}</Text></Pressable>
        <Text style={styles.sheetFootnote}>الدفع {paymentMethod==='cash'?'نقدًا':'InstaPay'} • السعر والمسافة حسب مسار الطريق</Text>
      </ScrollView></View>
    </View>}
      <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={()=>setSettingsVisible(false)}>
        <View style={styles.settingsBackdrop}><View style={styles.settingsPanel}>
          <View style={styles.settingsHeader}><Text style={styles.settingsTitle}>إعدادات حسابك</Text><Pressable onPress={()=>setSettingsVisible(false)} style={styles.settingsClose}><Text style={styles.settingsCloseText}>✕</Text></Pressable></View>
          <View style={styles.settingsProfile}><Pressable onPress={changeCustomerPhoto} disabled={avatarBusy} style={styles.settingsAvatar}>{customerAvatar?<Image source={{uri:customerAvatar}} style={styles.settingsAvatarImage}/>:<Text style={styles.settingsAvatarEmoji}>👤</Text>}</Pressable><View style={{flex:1}}><Text style={styles.settingsName}>الملف الشخصي</Text><Text style={styles.settingsHint}>{avatarBusy?'جاري تحديث الصورة...':'اضغط على الصورة لتغييرها'}</Text></View></View>
          <Text style={styles.settingsLabel}>رقم الموبايل</Text><TextInput value={profilePhoneDraft} onChangeText={setProfilePhoneDraft} keyboardType="phone-pad" placeholder="01012345678" placeholderTextColor="#94A3B8" style={styles.settingsInput} textAlign="right"/>
          <Pressable disabled={profileSaveBusy} onPress={saveCustomerPhone} style={[styles.primaryButton,profileSaveBusy&&styles.disabled]}><Text style={styles.primaryButtonText}>{profileSaveBusy?'جاري الحفظ...':'حفظ رقم الموبايل'}</Text></Pressable>
          <Pressable onPress={()=>{setSettingsVisible(false);void handleSignOut();}} style={styles.settingsLogout}><Text style={styles.settingsLogoutText}>تسجيل الخروج</Text></Pressable>
        </View></View>
      </Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F3F7FA'},
  container:{flexGrow:1,padding:14,paddingBottom:28,backgroundColor:'#F3F7FA'},
  hero:{backgroundColor:'#18324B',borderRadius:26,padding:20,marginBottom:18,overflow:'hidden'},
  topLine:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  brand:{color:'#FFFFFF',fontSize:29,fontWeight:'900',letterSpacing:2},
  tagline:{color:'#BFECE7',fontSize:14,fontWeight:'700',marginTop:2},
  logoMark:{width:54,height:54,borderRadius:18,backgroundColor:'#00A896',alignItems:'center',justifyContent:'center'},
  logoEmoji:{fontSize:29},
  heroBottom:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:18},
  heroCopy:{flex:1,paddingRight:8},
  heroTitle:{color:'#FFFFFF',fontSize:25,fontWeight:'900',textAlign:'right'},
  heroSub:{color:'#D5E2E8',fontSize:12,lineHeight:20,textAlign:'right',marginTop:5},
  scooter:{fontSize:68,marginLeft:6},
  routePill:{alignSelf:'flex-end',backgroundColor:'#28516A',paddingHorizontal:13,paddingVertical:8,borderRadius:20,marginTop:10},
  routeText:{color:'#FFFFFF',fontSize:12,fontWeight:'700'},
  card:{backgroundColor:'#FFFFFF',borderRadius:24,padding:18,borderWidth:1,borderColor:'#E5EDF2',elevation:2,shadowColor:'#19384A',shadowOpacity:0.045,shadowRadius:10,shadowOffset:{width:0,height:3}},
  eyebrow:{color:ORANGE,fontSize:12,fontWeight:'900',textAlign:'right',marginBottom:5},
  title:{fontSize:22,fontWeight:'900',color:'#18324B',textAlign:'right',marginBottom:14},
  authMethods:{flexDirection:'row',gap:9,marginBottom:8},authMethod:{flex:1,padding:13,borderRadius:13,backgroundColor:'#F1F6F8',alignItems:'center',borderWidth:1,borderColor:'#DDE8ED'},authMethodActive:{backgroundColor:'#18324B',borderColor:'#18324B'},authMethodText:{fontSize:13,fontWeight:'900',color:'#29465C'},authMethodTextActive:{color:'#FFFFFF'},authHint:{fontSize:11,color:'#647782',textAlign:'right',marginTop:6},
  label:{fontSize:13,fontWeight:'800',color:'#29465C',textAlign:'right',marginBottom:7,marginTop:12},
  input:{borderWidth:1,borderColor:'#DCE6EC',borderRadius:15,padding:14,fontSize:14,color:'#18324B',backgroundColor:'#F9FBFC'},
  multiline:{minHeight:76,textAlignVertical:'top'},
  mapIntro:{fontSize:14,fontWeight:'900',color:'#18324B',textAlign:'right',marginBottom:10},mapActions:{flexDirection:'row',gap:9,marginBottom:10},mapChoice:{flex:1,padding:16,borderRadius:16,backgroundColor:'#F1F6F8',alignItems:'center',borderWidth:1,borderColor:'#DDE8ED',minHeight:64,justifyContent:'center'},mapChoiceActive:{backgroundColor:'#00A896',borderColor:'#00A896'},mapChoiceText:{fontSize:14,fontWeight:'900',color:'#29465C'},mapChoiceTextActive:{color:'#10264B'},mapHero:{height:430,marginHorizontal:-14,marginTop:-14,marginBottom:-72,position:'relative',overflow:'hidden',backgroundColor:'#14283D'},mapHeroWeb:{flex:1},mapHeroShade:{position:'absolute',top:18,left:20,right:20,alignItems:'flex-end'},mapHeroTitle:{color:'#FFFFFF',fontSize:27,fontWeight:'900',letterSpacing:2,textShadowColor:'#071521',textShadowRadius:8},mapHeroSubtitle:{color:'#D8F5F0',fontSize:13,fontWeight:'800',textShadowColor:'#071521',textShadowRadius:8},mainCardOverlap:{marginTop:0,zIndex:2,elevation:8},expandMapButton:{backgroundColor:'#E8F7F5',borderRadius:13,padding:13,alignItems:'center',marginTop:9,borderWidth:1,borderColor:'#DCE6EB'},expandMapText:{color:'#18324B',fontWeight:'900',fontSize:14},fullMapScreen:{flex:1,backgroundColor:'#F3F7FA'},fullMapHeader:{height:58,backgroundColor:NAVY,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14},fullMapTitle:{color:'#fff',fontSize:16,fontWeight:'900'},closeMapButton:{backgroundColor:ORANGE,paddingHorizontal:13,paddingVertical:9,borderRadius:10},closeMapText:{color:'#fff',fontWeight:'900'},fullMapActions:{flexDirection:'row',gap:9,padding:10,backgroundColor:'#fff'},fullMapWeb:{flex:1},fullMapLocation:{margin:10,padding:13,backgroundColor:'#EAF5EF',borderRadius:12,alignItems:'center'},fullMapHint:{textAlign:'center',fontSize:11,color:'#647782',paddingBottom:8},pickupAuto:{backgroundColor:'#EAF8F5',borderRadius:14,padding:14,marginTop:10,borderWidth:1,borderColor:'#DCEFE3'},pickupAutoTitle:{fontSize:13,fontWeight:'900',color:'#167348',textAlign:'right'},pickupAutoText:{fontSize:12,color:'#355B48',textAlign:'right',marginTop:5},locationButton:{alignSelf:'stretch',padding:12,backgroundColor:'#DDF7F1',borderRadius:12,marginTop:9,alignItems:'center'},locationButtonText:{color:'#087F73',fontWeight:'900',fontSize:13},
  button:{backgroundColor:ORANGE,borderRadius:16,padding:17,alignItems:'center',marginTop:18,elevation:2,shadowColor:ORANGE,shadowOpacity:0.18,shadowRadius:8,shadowOffset:{width:0,height:4}},
  cancelOrderButton:{backgroundColor:'#FFF0F0',borderWidth:1,borderColor:'#E7A4A4',borderRadius:13,padding:13,alignItems:'center',marginTop:12},cancelOrderText:{color:'#B42318',fontSize:14,fontWeight:'900'},
  disabled:{opacity:0.45},
  buttonText:{color:'#10264B',fontSize:16,fontWeight:'900'},
  switchButton:{padding:14,alignItems:'center'},
  switchText:{color:NAVY,fontWeight:'800',fontSize:13},
  note:{fontSize:11,color:'#7A8991',textAlign:'center',marginTop:12,lineHeight:18},
  accountRow:{backgroundColor:'#FFFFFF',padding:12,borderRadius:17,marginBottom:14,flexDirection:'row',alignItems:'center'},
  adminCard:{backgroundColor:'#FFFFFF',borderRadius:23,padding:19,marginBottom:14,elevation:3,shadowColor:'#19384A',shadowOpacity:0.07,shadowRadius:12,shadowOffset:{width:0,height:5}},
  adminSummary:{backgroundColor:'#E7F8F5',borderRadius:14,padding:12,marginBottom:12},
  adminSummaryText:{fontSize:13,fontWeight:'900',color:NAVY,textAlign:'right',marginVertical:3},
  adminRefresh:{alignSelf:'flex-start',backgroundColor:'#EAF4F5',paddingHorizontal:13,paddingVertical:9,borderRadius:12,marginBottom:8},
  adminRefreshText:{fontSize:12,fontWeight:'900',color:NAVY},
  driverReviewItem:{borderTopWidth:1,borderTopColor:'#E5EDF1',paddingTop:13,marginTop:12},
  driverReviewName:{fontSize:17,fontWeight:'900',color:NAVY,textAlign:'right',marginBottom:5},
  driverReviewMeta:{fontSize:12,color:'#526873',textAlign:'right',lineHeight:21},
  driverReviewStatus:{fontSize:13,fontWeight:'900',color:ORANGE,textAlign:'right',marginTop:7},
  adminActions:{flexDirection:'row',gap:9,marginTop:10},
  approveButton:{flex:1,backgroundColor:'#198754',borderRadius:12,padding:13,alignItems:'center'},
  rejectButton:{flex:1,backgroundColor:'#B83A3A',borderRadius:12,padding:13,alignItems:'center'},
  adminActionText:{color:'#FFFFFF',fontSize:14,fontWeight:'900'},
  avatar:{width:42,height:42,borderRadius:14,backgroundColor:'#DDF7F1',alignItems:'center',justifyContent:'center'},
  avatarText:{fontSize:21},
  accountInfo:{flex:1,marginHorizontal:10},
  welcome:{fontSize:14,fontWeight:'900',color:'#18324B',textAlign:'right'},
  accountText:{color:'#718592',fontSize:11,textAlign:'right',marginTop:3},
  signOut:{color:'#B34A36',fontWeight:'900',padding:8},
  addressBlock:{flexDirection:'row',alignItems:'stretch'},
  pinColumn:{width:22,alignItems:'center',paddingTop:19},
  greenDot:{width:11,height:11,borderRadius:6,backgroundColor:'#26A269'},
  pinLine:{width:2,height:63,backgroundColor:'#D6E0E5'},
  orangeDot:{width:11,height:11,borderRadius:6,backgroundColor:ORANGE},
  addressFields:{flex:1},
  fareInfoCard:{backgroundColor:'#EAF8F5',borderRadius:16,padding:14,marginTop:14,borderWidth:1,borderColor:'#BDEAE4'},fareInfoTitle:{fontSize:14,fontWeight:'900',color:'#10264B',textAlign:'right',marginBottom:8},fareInfoRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:5},fareInfoLabel:{fontSize:13,fontWeight:'800',color:'#526273'},fareInfoValue:{fontSize:14,fontWeight:'900',color:'#10264B'},fareInfoHint:{fontSize:11,color:'#6B6250',textAlign:'right',lineHeight:18,marginTop:6},
  priceCard:{backgroundColor:'#EAF5F3',borderRadius:16,padding:14,marginTop:18,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  orderStatusCard:{backgroundColor:'#F1FAF8',borderRadius:16,padding:16,marginTop:18,marginBottom:18,flexDirection:'column',alignItems:'stretch',width:'100%',borderWidth:1,borderColor:'#FFD2C4'},
  priceCaption:{fontSize:11,color:'#58727E',fontWeight:'700'},
  routeCaption:{fontSize:13,color:'#647985',fontWeight:'700',textAlign:'right',marginBottom:8},
  addressFieldBlock:{marginBottom:9},
  suggestionList:{backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#DCE6EB',borderRadius:13,marginTop:5,overflow:'hidden'},
  suggestionItem:{flexDirection:'row',alignItems:'center',padding:13,borderBottomWidth:1,borderBottomColor:'#EEF2F4',gap:9},
  suggestionPin:{color:ORANGE,fontSize:12},
  suggestionText:{flex:1,color:'#18324B',fontSize:13,fontWeight:'700',textAlign:'right'},
  suggestionHint:{color:'#71838D',fontSize:11,textAlign:'right',marginTop:5},
  selectedAddress:{color:'#168451',fontSize:11,fontWeight:'800',textAlign:'right',marginTop:6},
  quoteDistance:{fontSize:12,color:'#526873',fontWeight:'800',marginTop:5},
  quoteButton:{backgroundColor:'#E8F7F5',borderRadius:14,padding:15,alignItems:'center',marginTop:12,borderWidth:1,borderColor:'#DCE6EB'},
  quoteButtonText:{color:'#18324B',fontSize:14,fontWeight:'900'},
  price:{fontSize:22,fontWeight:'900',color:'#18324B',marginTop:3},
  priceIcon:{fontSize:27},
  features:{flexDirection:'row',justifyContent:'space-between',marginTop:17},
  feature:{flex:1,backgroundColor:'#FFFFFF',borderRadius:15,paddingVertical:13,alignItems:'center',marginHorizontal:4},
  featureIcon:{fontSize:21},
  featureText:{fontSize:10,color:'#29465C',fontWeight:'800',marginTop:5},
  footer:{alignItems:'center',padding:18},
  footerBrand:{fontWeight:'900',color:'#18324B'},
  status:{fontSize:10,color:'#89969D',marginTop:5,textAlign:'center'},
  homeRoot:{flex:1,backgroundColor:'#102435'},mapFull:{...StyleSheet.absoluteFillObject},
  authScreen:{flex:1,backgroundColor:'#102435',paddingHorizontal:18},authBrandArea:{alignItems:'center',paddingTop:35,paddingBottom:25},authLogo:{width:64,height:64,borderRadius:22,backgroundColor:'#22C7B8',alignItems:'center',justifyContent:'center',marginBottom:12},authLogoText:{fontSize:38,fontWeight:'900',color:'#082B35'},authBrand:{fontSize:29,fontWeight:'900',letterSpacing:3,color:'#FFFFFF'},authLead:{fontSize:13,color:'#B9D5D9',marginTop:7},authPanel:{backgroundColor:'#FFFFFF',borderRadius:27,padding:21,paddingBottom:30},authEyebrow:{color:'#159E95',fontSize:12,fontWeight:'900',textAlign:'right'},authHeading:{fontSize:27,fontWeight:'900',color:'#102A40',textAlign:'right',marginTop:6},authDescription:{fontSize:13,color:'#647789',textAlign:'right',marginTop:7,marginBottom:16},primaryButton:{backgroundColor:'#19B8AC',borderRadius:16,padding:17,alignItems:'center',justifyContent:'center',marginTop:13},primaryButtonText:{fontSize:15,fontWeight:'900',color:'#062F38'},secondaryButton:{backgroundColor:'#E8F7F5',borderWidth:1,borderColor:'#BDEAE4',borderRadius:15,padding:15,alignItems:'center',marginTop:13},secondaryButtonText:{fontSize:14,fontWeight:'900',color:'#087E78'},textAction:{alignItems:'center',padding:12},textActionText:{fontSize:13,fontWeight:'800',color:'#118C84'},authSwitch:{alignItems:'center',padding:15,marginTop:4},authSwitchText:{fontSize:13,fontWeight:'900',color:'#102A40'},
  homeTopBar:{position:'absolute',top:8,left:15,right:15,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},topBrandGroup:{flexDirection:'row',alignItems:'center',gap:10},brandMark:{width:43,height:43,borderRadius:15,backgroundColor:'#22C7B8',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#FFFFFF'},brandMarkText:{fontSize:25,fontWeight:'900',color:'#082B35'},topBrand:{fontSize:19,fontWeight:'900',color:'#FFFFFF',letterSpacing:2,textShadowColor:'#102435',textShadowRadius:8},topBrandSub:{fontSize:10,fontWeight:'700',color:'#E0F4F2',textShadowColor:'#102435',textShadowRadius:8,marginTop:1},profileButton:{width:44,height:44,borderRadius:16,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#22C7B8'},profileImage:{width:40,height:40,borderRadius:14},profileInitial:{fontSize:21},mapHintPill:{position:'absolute',top:64,alignSelf:'center',flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'rgba(8,29,43,0.88)',paddingHorizontal:15,paddingVertical:9,borderRadius:22,borderWidth:1,borderColor:'rgba(255,255,255,0.2)'},liveDot:{width:7,height:7,borderRadius:4,backgroundColor:'#29D6B9'},mapHintText:{fontSize:11,fontWeight:'800',color:'#FFFFFF'},
  topActions:{flexDirection:'row',alignItems:'center',gap:8},settingsTopButton:{width:42,height:42,borderRadius:15,backgroundColor:'rgba(8,29,43,0.88)',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.35)'},settingsTopText:{fontSize:22,color:'#FFFFFF',fontWeight:'900'},settingsBackdrop:{flex:1,backgroundColor:'rgba(3,18,29,0.58)',justifyContent:'flex-end'},settingsPanel:{backgroundColor:'#FFFFFF',borderTopLeftRadius:26,borderTopRightRadius:26,padding:20,paddingBottom:30},settingsHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:18},settingsTitle:{fontSize:20,fontWeight:'900',color:'#102A40'},settingsClose:{width:34,height:34,borderRadius:12,backgroundColor:'#EDF5F5',alignItems:'center',justifyContent:'center'},settingsCloseText:{fontSize:17,fontWeight:'900',color:'#29465C'},settingsProfile:{flexDirection:'row',alignItems:'center',gap:13,backgroundColor:'#F3FAF9',borderRadius:17,padding:13,marginBottom:14},settingsAvatar:{width:62,height:62,borderRadius:22,backgroundColor:'#DDF7F1',alignItems:'center',justifyContent:'center',overflow:'hidden'},settingsAvatarImage:{width:62,height:62,borderRadius:22},settingsAvatarEmoji:{fontSize:28},settingsName:{fontSize:15,fontWeight:'900',color:'#18384A',textAlign:'right'},settingsHint:{fontSize:11,color:'#71838D',textAlign:'right',marginTop:4},settingsLabel:{fontSize:13,fontWeight:'900',color:'#29465C',textAlign:'right',marginBottom:7},settingsInput:{borderWidth:1,borderColor:'#DCE6EC',borderRadius:14,padding:14,fontSize:15,color:'#18324B',backgroundColor:'#F9FBFC'},settingsLogout:{alignItems:'center',padding:13,marginTop:9},settingsLogoutText:{color:'#B83D35',fontWeight:'900',fontSize:13},
  bottomSheet:{position:'absolute',left:0,right:0,bottom:0,maxHeight:'60%',backgroundColor:'#FFFFFF',borderTopLeftRadius:27,borderTopRightRadius:27,paddingTop:9,shadowColor:'#001522',shadowOpacity:0.22,shadowRadius:18,shadowOffset:{width:0,height:-5},elevation:18},sheetHandle:{width:43,height:5,borderRadius:3,backgroundColor:'#D5E1E5',alignSelf:'center',marginBottom:9},sheetContent:{paddingHorizontal:18,paddingBottom:26},sheetHeadingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:15},sheetTitle:{fontSize:22,fontWeight:'900',color:'#102A40',textAlign:'right'},sheetSubtitle:{fontSize:12,color:'#70818C',textAlign:'right',marginTop:4},logoutMini:{paddingHorizontal:13,paddingVertical:8,borderRadius:12,backgroundColor:'#F0F5F6'},logoutMiniText:{fontSize:11,fontWeight:'900',color:'#60727D'},sectionLabel:{fontSize:14,fontWeight:'900',color:'#18384A',textAlign:'right',marginTop:15,marginBottom:9},
  serviceRow:{flexDirection:'row',gap:10},serviceOption:{flex:1,borderWidth:1.5,borderColor:'#E1EAED',borderRadius:17,padding:13,alignItems:'center',backgroundColor:'#F8FAFB'},serviceOptionActive:{backgroundColor:'#E7F8F5',borderColor:'#19B8AC'},serviceEmoji:{fontSize:25,marginBottom:5},serviceTitle:{fontSize:13,fontWeight:'900',color:'#243F4E'},serviceTitleActive:{color:'#087F78'},serviceCaption:{fontSize:10,color:'#82929B',marginTop:3},
  routeFields:{flexDirection:'row',alignItems:'stretch'},routeRail:{width:24,alignItems:'center',paddingTop:17},pickupDot:{width:12,height:12,borderRadius:6,backgroundColor:'#1CB89F',borderWidth:2,borderColor:'#D9F5EF'},routeDash:{height:45,width:2,borderStyle:'dashed',borderWidth:1,borderColor:'#B8C9CF',marginVertical:4},dropoffDot:{width:12,height:12,borderRadius:3,backgroundColor:'#22C7B8',transform:[{rotate:'45deg'}]},routeInputs:{flex:1,gap:9},addressPanel:{borderWidth:1,borderColor:'#E4ECEF',backgroundColor:'#F9FBFC',borderRadius:15,padding:12},addressPanelTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},addressLabel:{fontSize:11,fontWeight:'900',color:'#667A85',textAlign:'right'},autoBadge:{fontSize:9,fontWeight:'900',color:'#07877D',backgroundColor:'#DDF7F1',paddingHorizontal:8,paddingVertical:4,borderRadius:9},addressValue:{fontSize:13,fontWeight:'800',color:'#18384A',textAlign:'right',marginTop:7},locationLink:{alignSelf:'flex-end',marginTop:7,paddingVertical:3},locationLinkText:{fontSize:11,fontWeight:'900',color:'#0B9B91'},destinationInput:{fontSize:13,color:'#18384A',textAlign:'right',paddingVertical:9,paddingHorizontal:0},detailsInput:{borderWidth:1,borderColor:'#E1EAED',borderRadius:14,padding:13,minHeight:75,textAlignVertical:'top',backgroundColor:'#FAFCFC'},fieldHint:{fontSize:11,color:'#72858F',textAlign:'right',marginTop:5},inlineMapCard:{marginTop:14,backgroundColor:'#FFFFFF',borderRadius:17,padding:10,borderWidth:1,borderColor:'#DCE7EB'},inlineMapTitle:{fontSize:13,fontWeight:'900',color:'#18384A',textAlign:'right',marginBottom:8},inlineMap:{height:230,borderRadius:12,overflow:'hidden'},inlineMapHint:{fontSize:10,color:'#71838D',textAlign:'center',marginTop:7},parcelPhotoButton:{marginTop:9,padding:13,backgroundColor:'#E7F8F5',borderWidth:1,borderColor:'#A7E4DA',borderRadius:13,alignItems:'center'},parcelPhotoButtonText:{fontSize:13,fontWeight:'900',color:'#087F78'},parcelPhotoPreview:{marginTop:9,alignItems:'center',gap:6},parcelPhotoImage:{width:150,height:110,borderRadius:12},removeParcelPhoto:{fontSize:12,fontWeight:'800',color:'#B83D35'},mapSelectRow:{flexDirection:'row',gap:8,marginTop:10},mapSelectButton:{flex:1,borderRadius:12,paddingVertical:10,paddingHorizontal:7,alignItems:'center',backgroundColor:'#F1F5F6',borderWidth:1,borderColor:'#E2EAED'},mapSelectActive:{backgroundColor:'#E4F8F4',borderColor:'#A7E4DA'},mapSelectText:{fontSize:10,fontWeight:'800',color:'#617680'},mapSelectTextActive:{color:'#087F78'},optionalText:{fontSize:10,color:'#95A3AA',fontWeight:'500'},
  fareSummary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:'#EAF8F5',borderWidth:1,borderColor:'#C9EEE7',borderRadius:17,padding:15,marginTop:17},fareSummaryCaption:{fontSize:11,color:'#557B78',fontWeight:'700'},fareSummaryPrice:{fontSize:23,fontWeight:'900',color:'#0A615D',marginTop:4},fareSummaryIcon:{fontSize:14,fontWeight:'900',color:'#0A8178',backgroundColor:'#D2F2EB',padding:12,borderRadius:13},sheetFootnote:{fontSize:10,color:'#91A0A7',textAlign:'center',marginTop:12},
  tripStatusCard:{backgroundColor:'#F1FAF8',borderWidth:1,borderColor:'#CBEDE6',borderRadius:17,padding:14,marginBottom:13},tripStatusHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},tripStatusTitle:{fontSize:14,fontWeight:'900',color:'#123E43',textAlign:'right'},statusLive:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#DDF7EF',paddingHorizontal:9,paddingVertical:5,borderRadius:12},statusLiveText:{fontSize:10,fontWeight:'900',color:'#087F64'},tripStatusText:{fontSize:12,fontWeight:'800',color:'#345A5C',textAlign:'right',marginTop:8},trackingLoading:{height:90,alignItems:'center',justifyContent:'center',gap:8},captainRow:{flexDirection:'row',alignItems:'center',gap:10,marginTop:12},captainPhoto:{width:45,height:45,borderRadius:23},captainName:{fontSize:13,fontWeight:'900',color:'#173D43',textAlign:'right'},callCaptainButton:{backgroundColor:'#E7F8F0',borderWidth:1,borderColor:'#B7E6CD',borderRadius:12,padding:12,alignItems:'center',marginTop:9},callCaptainText:{fontSize:13,fontWeight:'900',color:'#147A4A'},cancelAction:{backgroundColor:'#FFF0EF',borderWidth:1,borderColor:'#F3C4C0',borderRadius:12,padding:12,alignItems:'center',marginTop:10},cancelActionText:{fontSize:13,fontWeight:'900',color:'#B83D35'},ratingStars:{flexDirection:'row',justifyContent:'center',gap:10,marginVertical:10},ratingStar:{fontSize:32},adminScreen:{flexGrow:1,backgroundColor:'#F1F6F7',padding:16,paddingTop:24},adminTop:{backgroundColor:'#102A40',borderRadius:20,padding:20,marginBottom:14},adminBrand:{fontSize:22,fontWeight:'900',letterSpacing:2,color:'#FFFFFF',textAlign:'right'},adminSub:{fontSize:13,color:'#BCE9E4',textAlign:'right',marginTop:4},signOutWide:{backgroundColor:'#FFFFFF',borderRadius:14,padding:13,alignItems:'center'}

});
