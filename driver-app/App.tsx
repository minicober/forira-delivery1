import React, { useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator, Modal, Image, Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';
import { registerForiraPush } from './src/lib/push';

const NAVY = '#142B3B';
const ORANGE = '#FF6B4A';
function OrderMap({ order, currentCoords }: { order: any; currentCoords: { latitude: number; longitude: number } | null }) {
  const [expanded, setExpanded] = useState(false);
  const pickupLat = Number(order.pickup_lat);
  const pickupLng = Number(order.pickup_lng);
  const dropoffLat = Number(order.dropoff_lat);
  const dropoffLng = Number(order.dropoff_lng);
  const valid = [pickupLat, pickupLng, dropoffLat, dropoffLng].every(Number.isFinite) && Math.abs(pickupLat) <= 90 && Math.abs(dropoffLat) <= 90 && Math.abs(pickupLng) <= 180 && Math.abs(dropoffLng) <= 180 && (pickupLat !== 0 || pickupLng !== 0) && (dropoffLat !== 0 || dropoffLng !== 0);
  const hasCurrent = !!currentCoords && Number.isFinite(currentCoords.latitude) && Number.isFinite(currentCoords.longitude);
  const goingToPickup = !['picked_up', 'arrived_dropoff'].includes(order.status);
  const destinationLat = goingToPickup ? pickupLat : dropoffLat;
  const destinationLng = goingToPickup ? pickupLng : dropoffLng;
  const destinationName = goingToPickup ? 'نقطة الاستلام' : 'نقطة التسليم';
  async function startNavigation() {
    if (!valid) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${destinationLat},${destinationLng}&travelmode=driving`;
    try { await Linking.openURL(url); }
    catch { Alert.alert('تعذر فتح الملاحة', 'تأكد من تثبيت خرائط Google أو اتصالك بالإنترنت.'); }
  }
  if (!valid) return <View style={s.mapMissing}><Text style={s.mapMissingText}>موقع الاستلام أو التسليم غير متوفر لهذا الطلب</Text></View>;
  const routeStartLat = hasCurrent && order.status !== 'pending' ? currentCoords!.latitude : pickupLat;
  const routeStartLng = hasCurrent && order.status !== 'pending' ? currentCoords!.longitude : pickupLng;
  const html = `<!doctype html><html lang="ar"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;width:100%;margin:0;padding:0;background:#edf3f6}.leaflet-control-attribution{font-size:9px!important}.leaflet-tooltip{font-weight:800;border:0;border-radius:8px;box-shadow:0 2px 8px #0002}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>
const pickup=[${pickupLat},${pickupLng}],dropoff=[${dropoffLat},${dropoffLng}],origin=[${routeStartLat},${routeStartLng}],target=[${destinationLat},${destinationLng}];
const map=L.map("map",{zoomControl:true,scrollWheelZoom:true}).setView(origin,14);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors",subdomains:["a","b","c"]}).addTo(map);
const bounds=L.latLngBounds([]);
L.circleMarker(pickup,{radius:10,color:"#fff",weight:3,fillColor:"#16a34a",fillOpacity:1}).addTo(map).bindTooltip("الاستلام",{permanent:true,direction:"top"});
L.circleMarker(dropoff,{radius:10,color:"#fff",weight:3,fillColor:"#f97316",fillOpacity:1}).addTo(map).bindTooltip("التسليم",{permanent:true,direction:"top"});
bounds.extend(pickup);bounds.extend(dropoff);bounds.extend(origin);map.fitBounds(bounds.pad(.16));setTimeout(()=>map.invalidateSize(),350);
${hasCurrent && order.status !== 'pending' ? `L.circleMarker(origin,{radius:9,color:"#fff",weight:3,fillColor:"#2563eb",fillOpacity:1}).addTo(map).bindTooltip("موقعك الحالي",{permanent:true,direction:"bottom"});bounds.extend(origin);` : ''}
fetch("https://router.project-osrm.org/route/v1/driving/"+origin[1]+","+origin[0]+";"+target[1]+","+target[0]+"?overview=full&geometries=geojson")
.then(r=>{if(!r.ok)throw new Error("route");return r.json()})
.then(data=>{if(!data.routes||!data.routes.length)throw new Error("route");const points=data.routes[0].geometry.coordinates.map(p=>[p[1],p[0]]);L.polyline(points,{color:"#17384b",weight:12,opacity:.25,lineCap:"round",lineJoin:"round"}).addTo(map);L.polyline(points,{color:"#0d9488",weight:6,opacity:.98,lineCap:"round",lineJoin:"round"}).addTo(map);points.forEach(p=>bounds.extend(p));map.fitBounds(bounds.pad(.16));})
.catch(()=>{L.polyline([origin,target],{color:"#0d9488",weight:4,dashArray:"8 8",opacity:.85}).addTo(map);map.fitBounds(bounds.pad(.2));});
</script></body></html>`;
  return <View style={s.mapWrap}>
    <Text style={s.mapHeading}>خريطة الطريق — الوجهة الحالية: {destinationName}</Text>
    <WebView originWhitelist={['*']} source={{ html }} javaScriptEnabled domStorageEnabled scrollEnabled style={s.mapWeb} />
    <Pressable onPress={()=>setExpanded(true)} style={{backgroundColor:NAVY,padding:13,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'900'}}>⛶ فتح الخريطة بحجم الشاشة</Text></Pressable>
    <Pressable onPress={startNavigation} style={{backgroundColor:'#0D9488',padding:14,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'900',fontSize:15}}>ابدأ الملاحة إلى {destinationName} ↗</Text></Pressable>
    <Modal visible={expanded} animationType="slide" presentationStyle="fullScreen" onRequestClose={()=>setExpanded(false)}>
      <SafeAreaView style={{flex:1,backgroundColor:'#fff'}}>
        <View style={{height:58,backgroundColor:NAVY,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16}}>
          <Text style={{color:'#fff',fontSize:17,fontWeight:'900'}}>خريطة الرحلة</Text>
          <Pressable onPress={()=>setExpanded(false)} style={{padding:10}}><Text style={{color:'#fff',fontWeight:'900'}}>رجوع ✕</Text></Pressable>
        </View>
        <WebView originWhitelist={['*']} source={{html}} javaScriptEnabled domStorageEnabled style={{flex:1}} />
        <Pressable onPress={startNavigation} style={{backgroundColor:'#0D9488',padding:17,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'900',fontSize:16}}>ابدأ الملاحة إلى {destinationName} ↗</Text></Pressable>
      </SafeAreaView>
    </Modal>
  </View>;
}
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [plate, setPlate] = useState('');
  const [driverType, setDriverType] = useState('independent');
  const [profile, setProfile] = useState<any>(null);
  const [currentCoords, setCurrentCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [ratingSummary, setRatingSummary] = useState({ average: 0, count: 0 });
  const [orders, setOrders] = useState<any[]>([]);
  const [orderPhotoPreviews, setOrderPhotoPreviews] = useState<Record<string, { url: string; role: 'customer' | 'captain' }[]>>({});
  const [availableOrders, setAvailableOrders] = useState<any[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderContacts, setOrderContacts] = useState<Record<string, any>>({});
  const seenAvailableOrderIds = useRef<Set<string> | null>(null);
  const soundBusy = useRef(false);
  const [instapay, setInstapay] = useState('');
  const [instapaySaved, setInstapaySaved] = useState('');
  const [chatDrafts, setChatDrafts] = useState<Record<string,string>>({});
  const [chatRows, setChatRows] = useState<Record<string,any[]>>({});
  const [chatRecordings, setChatRecordings] = useState<Record<string,any>>({});
  const [chatBusyOrder, setChatBusyOrder] = useState<string|null>(null);
  const [playingChatId, setPlayingChatId] = useState<string|null>(null);

  useEffect(() => {
    if (!supabase || !session) return;
    supabase.from('driver_profiles').select('instapay_address').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => { const v = data?.instapay_address || ''; setInstapay(v); setInstapaySaved(v); });
  }, [session]);

  async function saveInstapay() {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('forira_set_instapay_address', { p_address: instapay });
      if (error) throw error;
      setInstapay(data || ''); setInstapaySaved(data || '');
      Alert.alert('تم الحفظ', data ? 'عنوان إنستا باى اتحفظ، وهيظهر للعميل بعد ما تقبل طلبه.' : 'تم مسح عنوان إنستا باى.');
    } catch (e) { Alert.alert('تعذر الحفظ', e instanceof Error ? e.message : 'حاول مرة أخرى.'); }
    finally { setBusy(false); }
  }

  async function playNewOrderAlert() {
    if (soundBusy.current) return;
    soundBusy.current = true;
    try {
      const { sound } = await Audio.Sound.createAsync(require('./assets/new-order.wav'), { shouldPlay: true, volume: 1.0 });
      sound.setOnPlaybackStatusUpdate(status => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync().catch(() => {});
          soundBusy.current = false;
        }
      });
    } catch { soundBusy.current = false; }
  }

  useEffect(() => {
    if (!supabase || !session) return;
    registerForiraPush(supabase, session.user.id, 'captain').catch(error => console.warn('FORIRA push registration failed:', error));
  }, [session]);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase) { setProfile(null); return; }
    supabase.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url')
      .eq('user_id', session.user.id).maybeSingle().then(({ data }) => setProfile(data));
    supabase.from('driver_ratings').select('rating').eq('driver_id', session.user.id).then(({ data }) => {
      const values = (data || []).map((item: any) => Number(item.rating)).filter((n: number) => n >= 1 && n <= 5);
      setRatingSummary({ average: values.length ? values.reduce((a: number,b: number)=>a+b,0)/values.length : 0, count: values.length });
    });
  }, [session]);

  async function loadAssignedOrders() {
    if (!supabase || !session) return;
    setOrdersLoading(true);
    try {
      const [{ data: assigned, error: assignedError }, { data: available, error: availableError }] = await Promise.all([
        supabase.from('delivery_orders')
          .select('id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng, order_type, package_description, package_photo_path, distance_km, delivery_fee, status, payment_method, payment_status, created_at')
          .eq('driver_id', session.user.id).in('status', ['accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff'])
          .order('created_at', { ascending: false }),
        supabase.from('delivery_orders')
          .select('id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng, order_type, package_description, distance_km, delivery_fee, payment_method, payment_status, status, created_at')
          .eq('status', 'pending').is('driver_id', null)
          .gte('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString())
          .order('created_at', { ascending: true })
      ]);
      if (assignedError) throw assignedError;
      if (availableError) throw availableError;
      const { data: dismissedRows, error: dismissedError } = await supabase
        .from('driver_order_dismissals')
        .select('order_id')
        .eq('driver_id', session.user.id);
      if (dismissedError) throw dismissedError;
      const dismissedIds = new Set((dismissedRows || []).map((row: any) => row.order_id));
      setOrders(assigned || []);
      const photoPreviews: Record<string, { url: string; role: 'customer' | 'captain' }[]> = {};
      for (const order of assigned || []) {
        if (order.package_photo_path) {
          const { data: signed } = await supabase.storage.from('forira-parcel-photos').createSignedUrl(order.package_photo_path, 3600);
          if (signed?.signedUrl) photoPreviews[order.id] = [{ url: signed.signedUrl, role: 'customer' }];
        }
      }
      const assignedIds = (assigned || []).map((order: any) => order.id);
      if (assignedIds.length) {
        const { data: photos, error: photosError } = await supabase.from('delivery_order_photos')
          .select('order_id,uploader_role,storage_path').in('order_id', assignedIds).order('created_at', { ascending: true });
        if (photosError) throw photosError;
        for (const photo of photos || []) {
          const { data: signed } = await supabase.storage.from('forira-parcel-photos').createSignedUrl(photo.storage_path, 3600);
          if (signed?.signedUrl) {
            const list = photoPreviews[photo.order_id] || [];
            list.push({ url: signed.signedUrl, role: photo.uploader_role });
            photoPreviews[photo.order_id] = list;
          }
        }
      }
      setOrderPhotoPreviews(photoPreviews);
      const freshAvailable = (available || []).filter((item: any) => !dismissedIds.has(item.id));
      if (seenAvailableOrderIds.current === null) {
        seenAvailableOrderIds.current = new Set(freshAvailable.map((item: any) => item.id));
      } else {
        const hasNewOrder = freshAvailable.some((item: any) => !seenAvailableOrderIds.current!.has(item.id));
        freshAvailable.forEach((item: any) => seenAvailableOrderIds.current!.add(item.id));
        if (hasNewOrder) playNewOrderAlert();
      }
      setAvailableOrders(freshAvailable);
      const contacts: Record<string, any> = {};
      for (const order of assigned || []) {
        const { data: contact } = await supabase.rpc('forira_get_order_contact', { p_order_id: order.id });
        if (contact) {
          let photoUrl = contact.photo_url || null;
          if (contact.avatar_path) {
            const { data: signedPhoto } = await supabase.storage.from('forira-avatars')
              .createSignedUrl(contact.avatar_path, 60 * 60);
            photoUrl = signedPhoto?.signedUrl ?? null;
          }
          contacts[order.id] = { ...contact, photo_url: photoUrl };
        }
      }
      setOrderContacts(contacts);
    } catch (e) {
      Alert.alert('تعذر تحميل الطلبات', e instanceof Error ? e.message : 'حاول مرة أخرى');
    } finally { setOrdersLoading(false); }
  }

  async function dismissOrder(orderId: string) {
    if (!supabase || !session) return;
    const client = supabase;
    Alert.alert(
      'استبعاد الطلب',
      'هيختفي الطلب من عندك أنت فقط، ومش هيتلغى وهيفضل متاح لباقي الكباتن. متأكد؟',
      [
        { text: 'رجوع', style: 'cancel' },
        {
          text: 'استبعاد',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              const { error } = await client.from('driver_order_dismissals').insert({
                driver_id: session.user.id,
                order_id: orderId
              });
              if (error && error.code !== '23505') throw error;
              setAvailableOrders(current => current.filter(item => item.id !== orderId));
            } catch (e) {
              Alert.alert('تعذر استبعاد الطلب', e instanceof Error ? e.message : 'حاول مرة أخرى');
            } finally {
              setBusy(false);
            }
          }
        }
      ]
    );
  }

  async function claimOrder(orderId: string) {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('forira_claim_order', { p_order_id: orderId });
      if (error) throw error;
      Alert.alert('تم قبول الطلب', 'الطلب أصبح مسندًا إليك.');
      await supabase.functions.invoke('forira-notify', { body: { order_id: orderId, event: 'accepted' } }).catch(() => {});
      await loadAssignedOrders();
      const { data } = await supabase.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url').eq('user_id', session!.user.id).maybeSingle();
      setProfile(data);
    } catch (e) { Alert.alert('تعذر قبول الطلب', e instanceof Error ? e.message : 'قد يكون كابتن آخر قبله. حدّث القائمة.'); }
    finally { setBusy(false); }
  }

  async function confirmInstapayReceived(orderId: string) {
    if (!supabase || busy) return;
    Alert.alert('تأكيد استلام التحويل', 'هل تأكدت من وصول المبلغ إلى حسابك في إنستا باي؟', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'نعم، وصل المبلغ', onPress: async () => {
        setBusy(true);
        try {
          const { error } = await supabase!.rpc('forira_confirm_instapay_received', { p_order_id: orderId });
          if (error) throw error;
          Alert.alert('تم تأكيد الدفع', 'تم تسجيل استلام التحويل بنجاح.');
          await loadAssignedOrders();
        } catch (e) { Alert.alert('تعذر تأكيد الدفع', e instanceof Error ? e.message : 'حاول مرة أخرى.'); }
        finally { setBusy(false); }
      }}
    ]);
  }


  async function loadCaptainChat(orderId:string) {
    if (!supabase) return;
    const {data,error}=await supabase.functions.invoke('get-order-chat-messages',{body:{order_id:orderId,limit:50}});
    if (!error && data?.ok) setChatRows(old=>({...old,[orderId]:data.messages||[]}));
  }
  async function sendCaptainText(orderId:string) {
    const body=(chatDrafts[orderId]||'').trim(); if(!supabase||!body||chatBusyOrder)return;
    setChatBusyOrder(orderId);
    try { const {data,error}=await supabase.functions.invoke('send-order-chat-message',{body:{order_id:orderId,media_kind:'text',body}});
      if(error||!data?.ok)throw error||new Error(data?.error||'تعذر الإرسال');
      setChatDrafts(old=>({...old,[orderId]:''})); await loadCaptainChat(orderId);
    } catch(e){Alert.alert('تعذر إرسال الرسالة',e instanceof Error?e.message:'حاول مرة أخرى');}
    finally{setChatBusyOrder(null);}
  }
  async function startCaptainVoice(orderId:string) {
    if(!supabase||chatRecordings[orderId]||chatBusyOrder)return;
    try {const perm=await Audio.requestPermissionsAsync();if(!perm.granted)throw new Error('اسمح باستخدام الميكروفون');
      await Audio.setAudioModeAsync({allowsRecordingIOS:true,playsInSilentModeIOS:true});
      const rec=new Audio.Recording();await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);await rec.startAsync();
      setChatRecordings(old=>({...old,[orderId]:rec}));
    }catch(e){Alert.alert('تعذر التسجيل',e instanceof Error?e.message:'حاول مرة أخرى');}
  }
  async function sendCaptainVoice(orderId:string) {
    const rec=chatRecordings[orderId];if(!supabase||!session||!rec||chatBusyOrder)return;setChatBusyOrder(orderId);
    try {const st=await rec.getStatusAsync();await rec.stopAndUnloadAsync();const uri=rec.getURI();if(!uri)throw new Error('التسجيل غير متاح');
      const duration=Math.round((st.durationMillis||0)/1000);if(duration<1||duration>180)throw new Error('مدة التسجيل من ثانية إلى 3 دقائق');
      const buf=await (await fetch(uri)).arrayBuffer();const path=orderId+'/'+session.user.id+'/'+Date.now()+'.m4a';
      const {error:up}=await supabase.storage.from('forira-chat').upload(path,buf,{contentType:'audio/mp4',upsert:false});if(up)throw up;
      const {data,error}=await supabase.functions.invoke('send-order-chat-message',{body:{order_id:orderId,media_kind:'voice',voice_path:path,voice_duration_seconds:duration}});
      if(error||!data?.ok)throw error||new Error(data?.error||'تعذر الإرسال');await loadCaptainChat(orderId);
    }catch(e){Alert.alert('تعذر إرسال الصوت',e instanceof Error?e.message:'حاول مرة أخرى');}
    finally{setChatRecordings(old=>({...old,[orderId]:null}));setChatBusyOrder(null);}
  }
  async function captureOrderPackagePhoto(orderId:string) {
    if (!supabase || !session || busy) return;
    setBusy(true);
    let uploadedPath: string | null = null;
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) throw new Error('اسمح لفوريرا باستخدام الكاميرا لتصوير الطرد.');
      const picture = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.75 });
      if (picture.canceled || !picture.assets?.[0]?.uri) return;
      const asset = picture.assets[0];
      const extension = (asset.uri.split('.').pop() || 'jpg').split('?')[0].toLowerCase();
      const safeExtension = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
      const mimeType = asset.mimeType || 'image/jpeg';
      const bytes = await (await fetch(asset.uri)).arrayBuffer();
      uploadedPath = orderId + '/' + session.user.id + '/' + Date.now() + '.' + safeExtension;
      const { error: uploadError } = await supabase.storage.from('forira-parcel-photos').upload(uploadedPath, bytes, {
        contentType: mimeType, cacheControl: '3600', upsert: false
      });
      if (uploadError) throw uploadError;
      const { error: rowError } = await supabase.from('delivery_order_photos').insert({
        order_id: orderId, uploaded_by: session.user.id, uploader_role: 'captain', storage_path: uploadedPath
      });
      if (rowError) {
        await supabase.storage.from('forira-parcel-photos').remove([uploadedPath]);
        throw rowError;
      }
      Alert.alert('تم توثيق الطرد', 'اتحفظت صورة الطرد في تفاصيل الطلب وأصبحت متاحة للعميل.');
      await loadAssignedOrders();
    } catch (error) {
      Alert.alert('تعذر تصوير الطرد', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  }

  async function sendParcelPhoto(orderId:string) {
    if(!supabase||!session||chatBusyOrder)return;
    try {const perm=await ImagePicker.requestCameraPermissionsAsync();if(!perm.granted)throw new Error('اسمح باستخدام الكاميرا');
      const pic=await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:0.75});if(pic.canceled||!pic.assets?.[0]?.uri)return;
      setChatBusyOrder(orderId);const asset=pic.assets[0];const ext=(asset.uri.split('.').pop()||'jpg').split('?')[0].toLowerCase();const safeExt=['jpg','jpeg','png','webp'].includes(ext)?ext:'jpg';
      const buf=await (await fetch(asset.uri)).arrayBuffer();const path=orderId+'/'+session.user.id+'/'+Date.now()+'.'+safeExt;
      const {error:up}=await supabase.storage.from('forira-chat').upload(path,buf,{contentType:asset.mimeType||'image/jpeg',upsert:false});if(up)throw up;
      const {data,error}=await supabase.functions.invoke('send-order-chat-message',{body:{order_id:orderId,media_kind:'image',image_path:path}});
      if(error||!data?.ok)throw error||new Error(data?.error||'تعذر إرسال الصورة');await loadCaptainChat(orderId);
    }catch(e){Alert.alert('تعذر إرسال الصورة',e instanceof Error?e.message:'حاول مرة أخرى');}
    finally{setChatBusyOrder(null);}
  }
  async function playCaptainVoice(m:any) {
    if(!m?.voice_url||playingChatId)return;
    try{setPlayingChatId(m.id);const {sound}=await Audio.Sound.createAsync({uri:m.voice_url},{shouldPlay:true});
      sound.setOnPlaybackStatusUpdate(st=>{if(st.isLoaded&&st.didJustFinish){setPlayingChatId(null);void sound.unloadAsync();}});
    }catch(e){setPlayingChatId(null);Alert.alert('تعذر تشغيل الصوت',e instanceof Error?e.message:'');}
  }

  async function advanceOrder(orderId: string, nextStatus: 'arrived_pickup' | 'picked_up' | 'arrived_dropoff' | 'delivered') {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('forira_update_order_status', { p_order_id: orderId, p_new_status: nextStatus });
      if (error) throw error;
      await supabase.functions.invoke('forira-notify', { body: { order_id: orderId, event: nextStatus } }).catch(() => {});
      Alert.alert('تم تحديث الطلب', nextStatus === 'arrived_pickup' ? 'تم تسجيل وصولك إلى نقطة الاستلام.' : nextStatus === 'picked_up' ? 'تم تأكيد استلام الطلب أو ركوب العميل.' : nextStatus === 'arrived_dropoff' ? 'تم تسجيل وصولك إلى نقطة التسليم.' : 'تم إتمام الرحلة بنجاح.');
      await loadAssignedOrders();
      const { data } = await supabase.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url').eq('user_id', session!.user.id).maybeSingle();
      setProfile(data);
    } catch (e) { console.error('FORIRA advanceOrder failed:', e); const err = e as any; const detail = err?.message || err?.details || err?.hint || err?.code || (typeof e === 'string' ? e : 'خطأ غير معروف من التطبيق'); Alert.alert('تعذر تحديث الطلب', String(detail)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (session && profile?.verification_status === 'approved') loadAssignedOrders();
    else { setOrders([]); setAvailableOrders([]); }
  }, [session, profile?.verification_status]);

  useEffect(() => {
    if (!session || profile?.verification_status !== 'approved' || !profile?.is_available) return;
    const timer = setInterval(() => { loadAssignedOrders(); }, 12000);
    return () => clearInterval(timer);
  }, [session, profile?.verification_status, profile?.is_available, orders.length]);

  useEffect(() => {
    if (!session || profile?.verification_status !== 'approved' || (!profile?.is_available && orders.length === 0) || !supabase) return;
    let active = true;
    let subscription: any = null;
    const start = async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) { if (active) Alert.alert('إذن الموقع مطلوب', 'فعّل إذن الموقع ليظهر موقعك للعميل أثناء الرحلة.'); return; }
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const save = async (coords: any) => {
          if (!active || !supabase) return;
          const lat = coords.latitude, lng = coords.longitude;
          setCurrentCoords({ latitude: lat, longitude: lng });
          if (lat < 30.9 || lat > 31.4 || lng < 29.7 || lng > 30.2) return;
          await supabase.from('driver_profiles').update({ current_lat: lat, current_lng: lng, location_updated_at: new Date().toISOString() }).eq('user_id', session.user.id);
        };
        await save(current.coords);
        subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 40 }, (pos: any) => { void save(pos.coords); });
      } catch { if (active) Alert.alert('تعذر تحديد الموقع', 'تأكد من تشغيل GPS والسماح للتطبيق باستخدام الموقع.'); }
    };
    void start();
    return () => { active = false; if (subscription) subscription.remove(); };
  }, [session, profile?.verification_status, profile?.is_available, orders.length]);

  async function auth() {
    if (!supabase) return Alert.alert('الإعداد ناقص', 'اتصال قاعدة البيانات غير مضبوط في نسخة الكابتن.');
    const identifier = email.trim();
    if (!identifier || password.length < 6) return Alert.alert('راجع البيانات', signup ? 'اكتب البريد الإلكتروني وكلمة مرور 6 أحرف على الأقل.' : 'اكتب البريد الإلكتروني أو رقم الموبايل وكلمة المرور.');
    setBusy(true);
    try {
      if (signup) {
        if (!identifier.includes('@')) throw new Error('إنشاء الحساب لأول مرة يحتاج بريدًا إلكترونيًا صحيحًا. بعد التسجيل يمكنك الدخول برقم الموبايل.');
        const { data, error } = await supabase.auth.signUp({ email: identifier, password });
        if (error) {
          if (error.message.toLowerCase().includes('rate limit')) throw new Error('تم إرسال رسائل كثيرة مؤخرًا. انتظر قليلًا ثم حاول مرة أخرى، أو استخدم حسابك الحالي.');
          throw error;
        }
        if (data.session) setSession(data.session);
        else Alert.alert('تأكيد البريد', 'افتح رسالة التأكيد المرسلة إلى بريدك الإلكتروني، ثم ارجع وسجّل الدخول. يمكنك بعد ذلك استخدام رقم الموبايل وكلمة المرور.');
      } else if (identifier.includes('@')) {
        const { data, error } = await supabase.auth.signInWithPassword({ email: identifier, password });
        if (error) {
          if (error.message === 'Email not confirmed') throw new Error('البريد الإلكتروني غير مؤكد. افتح رسالة التأكيد أولًا.');
          if (error.message.toLowerCase().includes('invalid login credentials')) throw new Error('البريد أو كلمة المرور غير صحيحة. راجع البيانات وحاول مرة أخرى.');
          throw error;
        }
        setSession(data.session);
      } else {
        const { data, error } = await supabase.functions.invoke('captain-phone-login', { body: { phone: identifier, password } });
        if (error) throw new Error('تعذر الاتصال بخدمة تسجيل الدخول. تأكد من الإنترنت وحاول مرة أخرى.');
        if (!data?.access_token || !data?.refresh_token) throw new Error(data?.error || 'رقم الموبايل أو كلمة المرور غير صحيحة.');
        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token
        });
        if (sessionError) throw sessionError;
        setSession(sessionData.session);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'حاول مرة أخرى.';
      Alert.alert(signup ? 'تعذر إنشاء الحساب' : 'تعذر الدخول', message);
    } finally { setBusy(false); }
  }

  async function forgotPassword() {
    if (!supabase) return Alert.alert('الإعداد ناقص', 'اتصال قاعدة البيانات غير مضبوط.');
    if (!email.trim()) return Alert.alert('اكتب البريد الإلكتروني', 'اكتب البريد المسجل في حساب الكابتن أولاً.');
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      Alert.alert('تم إرسال رابط الاستعادة', 'راجع بريدك الإلكتروني واتبع رابط إعادة تعيين كلمة المرور.');
    } catch (e) { Alert.alert('تعذر إرسال الرابط', e instanceof Error ? e.message : 'حاول مرة أخرى.'); }
    finally { setBusy(false); }
  }

  async function saveDriver() {
    if (!supabase || !session) return;
    if (!name.trim() || !phone.trim() || !nationalId.trim()) return Alert.alert('بيانات ناقصة', 'اكتب الاسم ورقم الهاتف والرقم القومي.');
    setBusy(true);
    try {
      const { error } = await supabase.from('driver_profiles').insert({
        user_id: session.user.id, full_name: name.trim(), phone: phone.trim(),
        national_id: nationalId.trim(), vehicle_type: 'motorcycle', vehicle_plate: plate.trim() || null,
        driver_type: driverType, verification_status: 'pending', is_available: false
      });
      if (error) throw error;
      const { data } = await supabase.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url').eq('user_id', session.user.id).maybeSingle();
      setProfile(data);
      Alert.alert('تم إرسال بياناتك', 'حسابك الآن تحت المراجعة، ولن تظهر لك طلبات قبل اعتماد الإدارة.');
    } catch (e) { Alert.alert('لم يتم حفظ البيانات', e instanceof Error ? e.message : 'حاول مرة أخرى'); }
    finally { setBusy(false); }
  }

  async function setAvailability(next: boolean) {
    if (!supabase) return;
    setBusy(true);
    try {
      if (next) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) throw new Error('اسمح للتطبيق باستخدام الموقع لتفعيل استقبال الطلبات.');
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const lat = current.coords.latitude, lng = current.coords.longitude;
        if (lat < 30.9 || lat > 31.4 || lng < 29.7 || lng > 30.2) throw new Error('موقعك خارج نطاق خدمة FORIRA داخل الإسكندرية.');
      }
      const { error } = await supabase.rpc('forira_set_driver_availability', { p_available: next });
      if (error) throw error;
      const { data } = await supabase.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url').eq('user_id', session!.user.id).maybeSingle();
      setProfile(data);
      await loadAssignedOrders();
      Alert.alert('تم تحديث الحالة', next ? 'أنت الآن متاح لاستقبال الطلبات.' : 'تم إيقاف استقبال الطلبات.');
    } catch (e) { Alert.alert('تعذر تغيير الحالة', e instanceof Error ? e.message : 'حاول مرة أخرى'); }
    finally { setBusy(false); }
  }


  async function changeDriverPhoto() {
    if (!supabase || !session || busy) return;
    const client = supabase;
    setBusy(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('اسمح للتطبيق بالوصول إلى الصور من إعدادات الهاتف.');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85,
        exif: false
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const asset = result.assets[0];
      const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
      if (!base64) throw new Error('لم أستطع قراءة الصورة المختارة. جرّب صورة أخرى.');
      const mime = asset.mimeType === 'image/png' ? 'image/png' : asset.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const path = session.user.id + '/avatar-' + Date.now() + '.' + extension;
      const bytes = decode(base64);
      const { error: uploadError } = await client.storage.from('forira-driver-photos').upload(path, bytes, {
        contentType: mime, upsert: false, cacheControl: '3600'
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = client.storage.from('forira-driver-photos').getPublicUrl(path);
      const { data: savedUrl, error: updateError } = await client.rpc('forira_update_driver_avatar', {
        p_avatar_url: publicData.publicUrl
      });
      if (updateError) throw updateError;
      if (!savedUrl) throw new Error('تم رفع الصورة لكن لم يرجع رابط الحفظ. حاول مرة أخرى.');
      setProfile((current: any) => current ? { ...current, avatar_url: savedUrl } : current);
      Alert.alert('تم تحديث الصورة', 'تم حفظ صورتك الجديدة بنجاح.');
    } catch (e) {
      const err = e as any;
      const message = err?.message || err?.details || err?.hint || err?.code || String(e);
      Alert.alert('تعذر تحديث الصورة', String(message) + '\n\nتأكد من الإنترنت وصلاحية الصور، ثم حاول مرة أخرى.');
    } finally { setBusy(false); }
  }

  async function cancelAssignedOrder(orderId: string) {
    const client = supabase;
    if (!client || busy) return;
    Alert.alert('إلغاء الرحلة', 'تقدر تلغي قبل استلام الشحنة أو ركوب الراكب فقط. هل تريد الإلغاء؟', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'تأكيد الإلغاء', style: 'destructive', onPress: async () => {
        setBusy(true);
        try {
          const { error } = await client.rpc('forira_cancel_driver_order', { p_order_id: orderId });
          if (error) throw error;
          await client.functions.invoke('forira-notify', { body: { order_id: orderId, event: 'cancelled' } }).catch(() => {});
          Alert.alert('تم إلغاء الرحلة', 'تم إلغاء إسناد الطلب وإتاحة حسابك لاستقبال طلب آخر.');
          await loadAssignedOrders();
          const { data } = await client.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url').eq('user_id', session!.user.id).maybeSingle();
          setProfile(data);
        } catch (e) { Alert.alert('تعذر إلغاء الرحلة', e instanceof Error ? e.message : 'حاول مرة أخرى.'); }
        finally { setBusy(false); }
      }}
    ]);
  }

  async function logout() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('تعذر الخروج', error.message);
  }

  if (!ready) return <SafeAreaView style={s.safe}><ActivityIndicator size="large" color={ORANGE}/></SafeAreaView>;

  return <SafeAreaView style={s.safe}><StatusBar style="light"/><ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
    <View style={s.hero}>
      <View style={s.brandRow}><View><Text style={s.brand}>FORIRA</Text><Text style={s.tag}>تطبيق الكابتن</Text></View><Text style={s.logo}>🛵</Text></View>
      <Text style={s.heroTitle}>مشوارك يبدأ من هنا</Text>
      <Text style={s.heroSub}>خليك مع فوريرا… ووصّل طلبات الإسكندرية بكل سهولة</Text>
      <View style={s.pill}><Text style={s.pillText}>📍 الإسكندرية • كاش</Text></View>
    </View>

    {!session ? <View style={s.card}>
      <Text style={s.eyebrow}>منصة الكباتن</Text><Text style={s.heading}>{signup ? 'انضم لفريق فوريرا' : 'أهلاً بعودتك يا كابتن'}</Text>
      <Text style={s.label}>{signup ? 'البريد الإلكتروني' : 'البريد الإلكتروني أو رقم الموبايل'}</Text><TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType={signup ? 'email-address' : 'default'} placeholder={signup ? 'name@example.com' : 'name@example.com أو 01xxxxxxxxx'} placeholderTextColor="#98A5AC" style={s.input}/>
      <Text style={s.label}>كلمة المرور</Text><TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="6 أحرف على الأقل" placeholderTextColor="#98A5AC" style={s.input}/>
      <Pressable disabled={busy} onPress={auth} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>{busy?'جاري التنفيذ…':signup?'إنشاء حساب كابتن':'تسجيل الدخول'}</Text></Pressable>
      {!signup && <Pressable disabled={busy} onPress={forgotPassword} style={s.link}><Text style={s.linkText}>نسيت كلمة المرور؟</Text></Pressable>}
      <Pressable onPress={()=>setSignup(!signup)} style={s.link}><Text style={s.linkText}>{signup?'عندي حساب بالفعل — دخول':'كابتن جديد؟ أنشئ حسابك'}</Text></Pressable>
    </View> : !profile ? <View style={s.card}>
      <Text style={s.eyebrow}>خطوة واحدة قبل المراجعة</Text><Text style={s.heading}>بيانات الكابتن والموتوسيكل</Text>
      <Text style={s.label}>الاسم بالكامل</Text><TextInput value={name} onChangeText={setName} placeholder="اسمك كما بالبطاقة" placeholderTextColor="#98A5AC" style={s.input}/>
      <Text style={s.label}>رقم الهاتف</Text><TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="01xxxxxxxxx" placeholderTextColor="#98A5AC" style={s.input}/>
      <Text style={s.label}>الرقم القومي</Text><TextInput value={nationalId} onChangeText={setNationalId} keyboardType="number-pad" placeholder="14 رقم" placeholderTextColor="#98A5AC" style={s.input}/>
      <Text style={s.label}>نوع الكابتن</Text><View style={s.choices}><Pressable onPress={()=>setDriverType('independent')} style={[s.choice,driverType==='independent'&&s.selected]}><Text style={s.choiceText}>مستقل</Text></Pressable><Pressable onPress={()=>setDriverType('company')} style={[s.choice,driverType==='company'&&s.selected]}><Text style={s.choiceText}>تابع للشركة</Text></Pressable></View>
      <Text style={s.label}>نوع المركبة</Text><View style={[s.input,{backgroundColor:'#FFF3EA',borderColor:'#FFD2B5'}]}><Text style={{color:NAVY,fontWeight:'900',textAlign:'right'}}>🛵 موتوسيكل فقط</Text></View>
      <Text style={s.label}>رقم اللوحة (اختياري)</Text><TextInput value={plate} onChangeText={setPlate} placeholder="رقم المركبة" placeholderTextColor="#98A5AC" style={s.input}/>
      <Pressable disabled={busy} onPress={saveDriver} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>{busy?'جاري الحفظ…':'إرسال للمراجعة'}</Text></Pressable>
      <Text style={s.note}>بياناتك للمراجعة فقط. لن تستقبل طلبات قبل اعتماد الإدارة.</Text>
    </View> : <View>
      <View style={s.welcome}>
        <View style={s.welcomeTop}><View style={s.brandMini}><Text style={s.brandMiniText}>FORIRA</Text><Text style={s.brandMiniCaption}>تطبيق الكابتن</Text></View><Text style={s.scooter}>🛵</Text></View>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:12,marginTop:18}}>{profile.avatar_url ? <Image source={{uri:profile.avatar_url}} style={{width:64,height:64,borderRadius:32,borderWidth:2,borderColor:'#fff'}} /> : <View style={{width:64,height:64,borderRadius:32,backgroundColor:'#31566B',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:28}}>👤</Text></View>}<View style={{flex:1}}><Text style={s.welcomeTitle}>أهلاً يا {profile.full_name || 'كابتن فوريرا'} 👋</Text><Pressable onPress={changeDriverPhoto} disabled={busy}><Text style={{color:'#FFD4B8',textAlign:'right',fontWeight:'900',marginTop:6}}>📷 تغيير صورة الكابتن</Text></Pressable></View></View>
        <Text style={s.welcomeSub}>جاهز تبدأ مشوارك مع فوريرا؟</Text>
        <View style={s.cityPill}><Text style={s.cityText}>📍 الإسكندرية</Text></View>
      </View>
      <View style={s.statusBox}><Text style={s.statusTitle}>حالة الحساب</Text><Text style={s.status}>{profile.verification_status==='approved'?'تم اعتماد الحساب ✓':profile.verification_status==='rejected'?'الحساب يحتاج مراجعة الإدارة':'طلبك تحت المراجعة'}</Text><Text style={s.statusHint}>{profile.verification_status==='approved'?'حسابك معتمد. يمكنك استقبال طلب متاح ثم تحديث حالته حتى التسليم.':profile.verification_status==='rejected'?'تواصل مع الإدارة لمعرفة المطلوب.':'هنبلغك بعد مراجعة بياناتك من الإدارة.'}</Text></View>
      {profile.verification_status === 'approved' && <View style={s.nextCard}>
        <Text style={s.nextTitle}>حالة استقبال الطلبات</Text>
        <Text style={s.nextText}>{profile.is_available ? 'أنت متاح حاليًا لاستقبال طلب واحد.' : 'أنت غير متاح لاستقبال طلبات جديدة.'}</Text>
        <Pressable disabled={busy} onPress={()=>setAvailability(!profile.is_available)} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>{profile.is_available?'إيقاف استقبال الطلبات':'أنا متاح — استقبال الطلبات'}</Text></Pressable>
      </View>}
      <View style={s.statsRow}><View style={s.statCard}><Text style={s.statIcon}>🛵</Text><Text style={s.statValue}>—</Text><Text style={s.statLabel}>طلبات اليوم</Text></View><View style={s.statCard}><Text style={s.statIcon}>⭐</Text><Text style={s.statValue}>{ratingSummary.count ? ratingSummary.average.toFixed(1) : "—"}</Text><Text style={s.statLabel}>⭐ التقييم ({ratingSummary.count})</Text></View><View style={s.statCard}><Text style={s.statIcon}>💰</Text><Text style={s.statValue}>—</Text><Text style={s.statLabel}>المحفظة</Text></View></View>
      <View style={s.nextCard}>
        <View style={s.ordersHeader}><Text style={s.nextTitle}>طلبات متاحة للاستلام</Text><Pressable onPress={loadAssignedOrders} disabled={ordersLoading} style={s.refreshButton}><Text style={s.refreshText}>{ordersLoading?'جاري التحديث…':'تحديث ↻'}</Text></Pressable></View>
        {profile.verification_status !== 'approved' ? <Text style={s.nextText}>طلبات التوصيل هتظهر بعد اعتماد حسابك من الإدارة.</Text> : !profile.is_available ? <Text style={s.nextText}>أنت مش متاح حاليًا لاستقبال طلب جديد. سلّم الطلب الحالي أولًا أو اطلب من الإدارة تفعيلك.</Text> : availableOrders.length === 0 ? <Text style={s.nextText}>لا توجد طلبات متاحة حاليًا. اضغط تحديث لاحقًا.</Text> : availableOrders.map(order => <View key={order.id} style={s.orderItem}>
          <Text style={s.orderStatus}>{order.order_type === 'passenger' ? 'مشوار توصيل شخص — راكب واحد' : 'طلب توصيل جديد'}</Text>
          <Text style={s.orderLine}>من: {order.pickup_address}</Text><Text style={s.orderLine}>إلى: {order.dropoff_address}</Text>
          <Text style={s.orderLine}>{order.order_type === 'passenger' ? 'نوع الرحلة: راكب واحد مع الكابتن' : 'المحتويات: ' + (order.package_description || 'طرد')}</Text>
          <OrderMap order={order} currentCoords={currentCoords} />
          <View style={{backgroundColor:'#F2F6F8',borderRadius:12,padding:10,marginVertical:10}}>
            <Text style={s.orderStatus}>محادثة العميل</Text>
            <Pressable onPress={()=>loadCaptainChat(order.id)} style={s.outline}><Text style={{textAlign:'center',fontWeight:'800',color:NAVY}}>تحديث الرسائل</Text></Pressable>
            {(chatRows[order.id]||[]).map((m:any)=><View key={m.id} style={{padding:8,backgroundColor:'#fff',borderRadius:9,marginTop:6}}>
              {m.kind==='voice'?<Pressable onPress={()=>playCaptainVoice(m)}><Text style={s.orderLine}>{playingChatId===m.id?'▶ جاري التشغيل':'▶ رسالة صوتية'}</Text></Pressable>:m.kind==='image'?<>{!!m.image_url&&<Image source={{uri:m.image_url}} style={{width:180,height:140,borderRadius:8}}/>}<Text style={s.orderLine}>صورة من المحادثة</Text></>:<Text style={s.orderLine}>{m.body}</Text>}
            </View>)}
            <TextInput value={chatDrafts[order.id]||''} onChangeText={v=>setChatDrafts(old=>({...old,[order.id]:v}))} placeholder="اكتب رسالة للعميل" style={s.input}/>
            <Pressable disabled={chatBusyOrder===order.id} onPress={()=>sendCaptainText(order.id)} style={s.button}><Text style={s.buttonText}>إرسال رسالة</Text></Pressable>
            {chatRecordings[order.id]?<Pressable disabled={chatBusyOrder===order.id} onPress={()=>sendCaptainVoice(order.id)} style={s.button}><Text style={s.buttonText}>إرسال التسجيل الصوتي</Text></Pressable>:<Pressable onPress={()=>startCaptainVoice(order.id)} style={s.outline}><Text style={{textAlign:'center',fontWeight:'800',color:NAVY}}>🎙 تسجيل رسالة صوتية</Text></Pressable>}
            <Pressable disabled={chatBusyOrder===order.id} onPress={()=>sendParcelPhoto(order.id)} style={s.outline}><Text style={{textAlign:'center',fontWeight:'800',color:NAVY}}>📷 تصوير الطرد وإرساله</Text></Pressable>
          </View>
          <Text style={s.orderMeta}>{Number(order.distance_km).toFixed(1)} كم • {Number(order.delivery_fee).toFixed(0)} جنيه • {order.payment_method === 'instapay' ? 'إنستا باي' : 'كاش'}</Text>
          <Pressable disabled={busy} onPress={()=>claimOrder(order.id)} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>قبول الطلب</Text></Pressable>
          <Pressable disabled={busy} onPress={()=>dismissOrder(order.id)} style={[s.outline,busy&&s.dim,{marginTop:9,borderColor:'#F2C9C2'}]}><Text style={{color:'#B42318',fontWeight:'900'}}>استبعاد الطلب من عندي</Text></Pressable>
        </View>)}
      </View>
      <View style={s.nextCard}>
        <Text style={s.nextTitle}>طلباتك المسندة</Text>
        {orders.length === 0 ? <Text style={s.nextText}>لا توجد طلبات قيد التنفيذ حاليًا.</Text> : orders.map(order => <View key={order.id} style={s.orderItem}>
          <Text style={s.orderStatus}>{order.order_type === 'passenger' ? (order.status === 'picked_up' || order.status === 'arrived_dropoff' ? 'الراكب مع الكابتن الآن' : order.status === 'arrived_pickup' ? 'وصلت إلى الراكب' : 'تم إسناد مشوار راكب إليك') : (order.status === 'picked_up' || order.status === 'arrived_dropoff' ? 'تم استلام الشحنة' : order.status === 'arrived_pickup' ? 'وصلت إلى مكان الاستلام' : 'تم إسناد الطلب إليك')}</Text>
          <Text style={s.orderLine}>من: {order.pickup_address}</Text><Text style={s.orderLine}>إلى: {order.dropoff_address}</Text>
          {!!orderContacts[order.id]?.photo_url && <View style={{flexDirection:'row',alignItems:'center',gap:10,marginVertical:6}}><Image source={{uri:orderContacts[order.id].photo_url}} style={{width:48,height:48,borderRadius:24}} /><Text style={s.orderLine}>{orderContacts[order.id].name || 'العميل'}</Text></View>}{!!orderContacts[order.id]?.phone && <Text style={s.orderLine}>هاتف العميل: {orderContacts[order.id].phone}</Text>}
          <Text style={s.orderMeta}>{Number(order.distance_km).toFixed(1)} كم • {Number(order.delivery_fee).toFixed(0)} جنيه • {order.payment_method === 'instapay' ? 'إنستا باي' : 'كاش'}</Text>
          {order.payment_method === 'instapay' && order.payment_status === 'customer_reported_sent' && <Pressable disabled={busy} onPress={()=>confirmInstapayReceived(order.id)} style={[s.button,busy&&s.dim,{backgroundColor:'#16845B'}]}><Text style={s.buttonText}>العميل أبلغ بالتحويل — تأكيد استلام المبلغ ✓</Text></Pressable>}
          {order.payment_method === 'instapay' && order.payment_status === 'unpaid' && <Text style={{color:'#9A6B20',fontWeight:'800',textAlign:'right',marginVertical:8}}>في انتظار تحويل العميل وإبلاغك</Text>}
          {order.payment_method === 'instapay' && order.payment_status === 'paid' && <Text style={{color:'#16845B',fontWeight:'900',textAlign:'right',marginVertical:8}}>تم تأكيد استلام التحويل ✓</Text>}
          <OrderMap order={order} currentCoords={currentCoords} />
          {!!orderPhotoPreviews[order.id]?.length && <View style={{backgroundColor:'#F2F6F8',borderRadius:12,padding:10,marginTop:10}}>
            <Text style={s.orderStatus}>صور الطرد المرفقة</Text>
            <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>
              {orderPhotoPreviews[order.id].map((photo,index)=><View key={order.id+'-photo-'+index} style={{alignItems:'center'}}>
                <Image source={{uri:photo.url}} style={{width:112,height:84,borderRadius:10}} />
                <Text style={s.orderLine}>{photo.role==='customer'?'صورة العميل':'صورة الكابتن'}</Text>
              </View>)}
            </View>
          </View>}

          {order.order_type !== 'passenger' && (order.status === 'arrived_pickup' || order.status === 'picked_up') && <Pressable disabled={busy} onPress={()=>captureOrderPackagePhoto(order.id)} style={[s.outline,busy&&s.dim]}><Text style={{textAlign:'center',fontWeight:'900',color:NAVY}}>📷 تصوير الطرد وتوثيق الاستلام</Text></Pressable>}
          {(order.status === 'accepted' || order.status === 'arrived_pickup') && <Pressable disabled={busy} onPress={()=>cancelAssignedOrder(order.id)} style={[s.outline,busy&&s.dim]}><Text style={{color:'#B42318',fontWeight:'900'}}>إلغاء الرحلة</Text></Pressable>}{order.status === 'accepted' ? <Pressable disabled={busy} onPress={()=>advanceOrder(order.id,'arrived_pickup')} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>وصلت لنقطة الاستلام</Text></Pressable> : order.status === 'arrived_pickup' ? <Pressable disabled={busy} onPress={()=>advanceOrder(order.id,'picked_up')} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>{order.order_type === 'passenger' ? 'تأكيد ركوب العميل' : 'تأكيد استلام الطلب'}</Text></Pressable> : order.status === 'picked_up' ? <Pressable disabled={busy} onPress={()=>advanceOrder(order.id,'arrived_dropoff')} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>وصلت لنقطة التسليم</Text></Pressable> : <Pressable disabled={busy} onPress={()=>Alert.alert('إنهاء الرحلة', 'هل وصلت وسلمت الطلب أو أنهيت مشوار الراكب بالفعل؟', [{text:'رجوع',style:'cancel'},{text:'نعم، إنهاء الرحلة',style:'destructive',onPress:()=>advanceOrder(order.id,'delivered')}])} style={[s.button,busy&&s.dim,{backgroundColor:'#16845B'}]}><Text style={s.buttonText}>إنهاء الرحلة ✓</Text></Pressable>}
        </View>)}
      </View>
      <View style={s.toolsTitle}><Text style={s.toolsTitleText}>بيانات الكابتن</Text></View>
      <View style={s.infoCard}><Text style={s.infoText}>نوع الحساب: {profile.driver_type==='company'?'تابع للشركة':'كابتن مستقل'}</Text><Text style={s.infoText}>المركبة: موتوسيكل 🛵</Text><Text style={s.infoText}>رقم اللوحة: {profile.vehicle_plate || 'غير مسجل'}</Text></View>
      <View style={s.nextCard}>
        <Text style={s.nextTitle}>عنوان إنستا باى</Text>
        <Text style={s.nextText}>اكتب عنوان إنستا باى بتاعك، وهيظهر للعميل بعد ما تقبل طلبه لو حب يدفع بالتحويل.</Text>
        <TextInput value={instapay} onChangeText={setInstapay} placeholder="مثال: name@instapay" placeholderTextColor="#98A5AC" autoCapitalize="none" style={[s.input,{marginTop:10}]}/>
        <Pressable disabled={busy||instapay.trim()===instapaySaved} onPress={saveInstapay} style={[s.button,(busy||instapay.trim()===instapaySaved)&&s.dim]}><Text style={s.buttonText}>حفظ العنوان</Text></Pressable>
      </View>
      <Pressable onPress={logout} style={s.outline}><Text style={s.outlineText}>تسجيل الخروج</Text></Pressable>
    </View>}
    <View style={s.footer}><Text style={s.footerBrand}>FORIRA • CAPTAIN</Text><Text style={s.footerText}>اطلب وإحنا نوصل</Text></View>
  </ScrollView></SafeAreaView>;
}

const s=StyleSheet.create({
 welcome:{backgroundColor:NAVY,borderRadius:25,padding:21,marginBottom:14,overflow:'hidden'},
 welcomeTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 brandMini:{alignItems:'flex-start'},brandMiniText:{fontSize:27,fontWeight:'900',fontStyle:'italic',color:'#fff',letterSpacing:1.5},brandMiniCaption:{fontSize:12,color:'#FFD4B8',fontWeight:'800'},
 scooter:{fontSize:48,color:ORANGE},welcomeTitle:{fontSize:23,fontWeight:'900',color:'#fff',textAlign:'right',marginTop:20},welcomeSub:{fontSize:13,color:'#DCE8ED',textAlign:'right',marginTop:5},
 cityPill:{alignSelf:'flex-end',backgroundColor:'#21475D',borderRadius:18,paddingHorizontal:12,paddingVertical:7,marginTop:13},cityText:{color:'#fff',fontSize:12,fontWeight:'800'},
 statusHint:{color:'#795A47',fontSize:12,textAlign:'right',marginTop:6,lineHeight:19},
 statsRow:{flexDirection:'row',gap:8,marginBottom:14},statCard:{flex:1,backgroundColor:'#fff',borderRadius:17,paddingVertical:15,paddingHorizontal:5,alignItems:'center',borderWidth:1,borderColor:'#E5EDF1'},statIcon:{fontSize:24},statValue:{fontSize:23,fontWeight:'900',color:NAVY,marginTop:6},statLabel:{fontSize:11,fontWeight:'800',color:'#506471',marginTop:3},
 ordersHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 refreshButton:{backgroundColor:'#FFF3EA',paddingHorizontal:11,paddingVertical:7,borderRadius:12},refreshText:{fontSize:12,color:ORANGE,fontWeight:'900'},
 orderItem:{borderTopWidth:1,borderTopColor:'#E8EEF1',paddingTop:12,marginTop:12},
 mapWrap:{marginTop:12,borderRadius:14,overflow:'hidden',borderWidth:1,borderColor:'#DCE5E9',backgroundColor:'#fff'},mapHeading:{fontSize:13,fontWeight:'900',color:NAVY,textAlign:'right',padding:10},mapWeb:{height:410,width:'100%'},mapMissing:{marginTop:10,padding:12,backgroundColor:'#FFF3EA',borderRadius:12},mapMissingText:{fontSize:12,color:'#91664C',textAlign:'right',fontWeight:'800'},
 orderStatus:{fontSize:14,fontWeight:'900',color:ORANGE,textAlign:'right',marginBottom:6},
 orderLine:{fontSize:13,color:'#354D5B',textAlign:'right',lineHeight:21},
 orderMeta:{fontSize:12,color:'#687B85',textAlign:'right',marginTop:5,fontWeight:'800'},
 nextCard:{backgroundColor:'#fff',borderRadius:20,padding:17,borderWidth:1,borderColor:'#E5EDF1',marginBottom:14},nextTitle:{fontSize:18,fontWeight:'900',color:NAVY,textAlign:'right'},nextText:{fontSize:12,color:'#667780',textAlign:'right',lineHeight:20,marginTop:7},buttonDisabled:{opacity:.58,marginTop:14},
 toolsTitle:{borderRightWidth:4,borderRightColor:ORANGE,paddingRight:10,marginBottom:9},toolsTitleText:{fontSize:17,fontWeight:'900',color:NAVY,textAlign:'right'},
 infoCard:{backgroundColor:'#fff',borderRadius:17,padding:15,borderWidth:1,borderColor:'#E5EDF1'},infoText:{fontSize:13,color:'#354D5B',textAlign:'right',marginVertical:5},
 safe:{flex:1,backgroundColor:'#F3F6F8'},page:{flexGrow:1,padding:16,paddingBottom:28},
 hero:{backgroundColor:NAVY,borderRadius:26,padding:21,marginBottom:18},
 brandRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},brand:{fontSize:29,fontWeight:'900',letterSpacing:2,color:'#fff'},tag:{fontSize:14,color:'#FFD4B8',fontWeight:'800'},logo:{fontSize:57,backgroundColor:ORANGE,overflow:'hidden',borderRadius:20,padding:7},
 heroTitle:{fontSize:24,fontWeight:'900',color:'#fff',textAlign:'right',marginTop:17},heroSub:{fontSize:13,color:'#D5E2E8',textAlign:'right',lineHeight:21,marginTop:6},
 pill:{alignSelf:'flex-end',backgroundColor:'#21475D',paddingHorizontal:13,paddingVertical:8,borderRadius:18,marginTop:13},pillText:{color:'#fff',fontWeight:'800',fontSize:12},
 card:{backgroundColor:'#fff',borderRadius:23,padding:19,elevation:3,shadowColor:'#19384A',shadowOpacity:.07,shadowRadius:12,shadowOffset:{width:0,height:5}},
 eyebrow:{color:ORANGE,fontSize:12,fontWeight:'900',textAlign:'right'},heading:{fontSize:22,fontWeight:'900',color:NAVY,textAlign:'right',marginTop:5,marginBottom:12},
 label:{fontSize:13,fontWeight:'800',color:'#354D5B',textAlign:'right',marginTop:12,marginBottom:7},
 input:{borderWidth:1,borderColor:'#E0E8EC',borderRadius:14,padding:13,fontSize:14,color:'#18313D',backgroundColor:'#FAFCFD',textAlign:'right'},
 button:{backgroundColor:ORANGE,borderRadius:15,padding:16,alignItems:'center',marginTop:18},dim:{opacity:.5},buttonText:{color:'#fff',fontSize:16,fontWeight:'900'},
 link:{padding:14,alignItems:'center'},linkText:{color:NAVY,fontWeight:'800'},choices:{flexDirection:'row',gap:8,marginTop:2},choice:{flex:1,borderWidth:1,borderColor:'#DCE5E9',borderRadius:12,padding:12,alignItems:'center'},selected:{borderColor:ORANGE,backgroundColor:'#FFF3EA'},choiceText:{color:NAVY,fontWeight:'800',fontSize:12},
 note:{fontSize:11,color:'#7A8991',textAlign:'center',marginTop:12,lineHeight:18},statusBox:{backgroundColor:'#FFF3EA',borderRadius:16,padding:15,marginVertical:12},statusTitle:{color:'#91664C',fontWeight:'800',textAlign:'right'},status:{color:NAVY,fontSize:19,fontWeight:'900',textAlign:'right',marginTop:5},detail:{fontSize:14,color:'#354D5B',textAlign:'right',marginTop:12},outline:{borderWidth:1,borderColor:'#DCE5E9',borderRadius:13,padding:14,alignItems:'center',marginTop:18},outlineText:{color:NAVY,fontWeight:'900'},footer:{alignItems:'center',padding:20},footerBrand:{fontWeight:'900',color:NAVY},footerText:{color:'#89969D',fontSize:11,marginTop:4}
});
