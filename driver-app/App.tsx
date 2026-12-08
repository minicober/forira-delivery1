import React, { useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator, Modal, Image, Linking } from 'react-native';
import NativeMap from './src/components/NativeMap';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';
import { registerForiraPush } from './src/lib/push';

const NAVY = '#142B3B';
const ORANGE = '#FF6B4A';
function OrderMap({ order, currentCoords }: { order: any; currentCoords: { latitude: number; longitude: number } | null }) {
  const [expanded, setExpanded] = useState(false);
  const pickup = { lat: Number(order.pickup_lat), lng: Number(order.pickup_lng) };
  const dropoff = { lat: Number(order.dropoff_lat), lng: Number(order.dropoff_lng) };
  const valid = [pickup.lat,pickup.lng,dropoff.lat,dropoff.lng].every(Number.isFinite)
    && Math.abs(pickup.lat)<=90 && Math.abs(dropoff.lat)<=90
    && Math.abs(pickup.lng)<=180 && Math.abs(dropoff.lng)<=180
    && (pickup.lat!==0 || pickup.lng!==0) && (dropoff.lat!==0 || dropoff.lng!==0);
  const goingToPickup = !['picked_up','arrived_dropoff'].includes(order.status);
  const destination = goingToPickup ? pickup : dropoff;
  const destinationName = goingToPickup ? 'نقطة الاستلام' : 'نقطة التسليم';
  async function startNavigation() {
    if (!valid) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=driving`;
    try { await Linking.openURL(url); }
    catch { Alert.alert('تعذر فتح الملاحة', 'تأكد من تثبيت خرائط Google أو اتصالك بالإنترنت.'); }
  }
  if (!valid) return <View style={s.mapMissing}><Text style={s.mapMissingText}>موقع الاستلام أو التسليم غير متوفر لهذا الطلب</Text></View>;
  return <View style={s.mapWrap}>
    <Text style={s.mapHeading}>خريطة الطريق — الوجهة الحالية: {destinationName}</Text>
    <View style={s.mapWeb}>{!expanded && <NativeMap pickup={pickup} dropoff={dropoff} current={currentCoords} style={{flex:1}} />}</View>
    <Pressable onPress={()=>setExpanded(true)} style={{backgroundColor:NAVY,padding:13,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'900'}}>⛶ فتح الخريطة بحجم الشاشة</Text></Pressable>
    <Pressable onPress={startNavigation} style={{backgroundColor:'#0D9488',padding:14,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'900',fontSize:15}}>ابدأ الملاحة إلى {destinationName} ↗</Text></Pressable>
    <Modal visible={expanded} animationType="slide" presentationStyle="fullScreen" onRequestClose={()=>setExpanded(false)}>
      <SafeAreaView style={{flex:1,backgroundColor:'#fff'}}>
        <View style={{height:58,backgroundColor:NAVY,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16}}>
          <Text style={{color:'#fff',fontSize:17,fontWeight:'900'}}>خريطة الرحلة</Text>
          <Pressable onPress={()=>setExpanded(false)} style={{padding:10}}><Text style={{color:'#fff',fontWeight:'900'}}>رجوع ✕</Text></Pressable>
        </View>
        <View style={{flex:1}}><NativeMap pickup={pickup} dropoff={dropoff} current={currentCoords} style={{flex:1}} /></View>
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
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneOtpPending, setPhoneOtpPending] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [plate, setPlate] = useState('');
  const [driverType, setDriverType] = useState('independent');
  const [profile, setProfile] = useState<any>(null);
  const [currentCoords, setCurrentCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [ratingSummary, setRatingSummary] = useState({ average: 0, count: 0 });
  const [orders, setOrders] = useState<any[]>([]);
  const [availableOrders, setAvailableOrders] = useState<any[]>([]);
  const [completedOrders, setCompletedOrders] = useState<any[]>([]);
  const [completedFareTotal, setCompletedFareTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [customerRatings, setCustomerRatings] = useState<Record<string, number>>({});
  const [savedCustomerRatings, setSavedCustomerRatings] = useState<Record<string, number>>({});
  const [ratingOrderBusy, setRatingOrderBusy] = useState<string | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderContacts, setOrderContacts] = useState<Record<string, any>>({});
  const [chatOrderId, setChatOrderId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const seenAvailableOrderIds = useRef<Set<string> | null>(null);
  const soundBusy = useRef(false);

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

  async function loadDriverChat(orderId: string) {
    if (!supabase || !session) return;
    const { data, error } = await supabase.from('order_chat_messages')
      .select('id, order_id, sender_id, message, created_at')
      .eq('order_id', orderId).order('created_at', { ascending: true }).limit(100);
    if (error) { Alert.alert('تعذر تحميل المحادثة', error.message); return; }
    setChatMessages(data || []);
  }

  useEffect(() => {
    if (!chatOrderId || !session || !supabase) return;
    void loadDriverChat(chatOrderId);
    const channel = supabase.channel('captain-chat-' + chatOrderId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_chat_messages', filter: 'order_id=eq.' + chatOrderId },
        payload => setChatMessages(old => old.some(m => m.id === payload.new.id) ? old : [...old, payload.new]))
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [chatOrderId, session]);

  async function sendDriverChatMessage() {
    const message = chatText.trim();
    if (!supabase || !session || !chatOrderId || !message || chatBusy || message.length > 1000) return;
    setChatBusy(true);
    try {
      const { error } = await supabase.from('order_chat_messages').insert({
        order_id: chatOrderId, sender_id: session.user.id, message,
      });
      if (error) throw error;
      setChatText('');
      await loadDriverChat(chatOrderId);
    } catch (error) {
      Alert.alert('تعذر إرسال الرسالة', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally { setChatBusy(false); }
  }

  async function submitCustomerRating(orderId: string) {
    if (!supabase || !customerRatings[orderId] || ratingOrderBusy || savedCustomerRatings[orderId]) return;
    setRatingOrderBusy(orderId);
    try {
      const { error } = await supabase.rpc('forira_rate_customer', { p_order_id: orderId, p_rating: customerRatings[orderId], p_comment: null });
      if (error) throw error;
      setSavedCustomerRatings(old => ({ ...old, [orderId]: customerRatings[orderId] }));
      Alert.alert('تم التقييم', 'شكرًا لك، تم تسجيل تقييم العميل.');
    } catch (e) { Alert.alert('تعذر إرسال التقييم', e instanceof Error ? e.message : 'حاول مرة أخرى'); }
    finally { setRatingOrderBusy(null); }
  }

  async function loadCompletedHistory() {
    if (!supabase || !session) return;
    setHistoryLoading(true);
    try {
      const { data, error } = await supabase.from('delivery_orders')
        .select('id, pickup_address, dropoff_address, delivery_fee, distance_km, created_at')
        .eq('driver_id', session.user.id).eq('status', 'delivered')
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const rows = data || [];
      setCompletedOrders(rows);
      setCompletedFareTotal(rows.reduce((sum: number, row: any) => sum + Number(row.delivery_fee || 0), 0));
      const { data: ratedRows, error: ratingError } = await supabase.from('customer_ratings').select('order_id,rating').eq('driver_id', session.user.id);
      if (ratingError) throw ratingError;
      const saved: Record<string, number> = {};
      (ratedRows || []).forEach((item: any) => { saved[item.order_id] = Number(item.rating); });
      setSavedCustomerRatings(saved);
    } catch (e) {
      Alert.alert('تعذر تحميل سجل الرحلات', e instanceof Error ? e.message : 'حاول مرة أخرى');
    } finally { setHistoryLoading(false); }
  }

  async function loadAssignedOrders() {
    if (!supabase || !session) return;
    setOrdersLoading(true);
    try {
      const [{ data: assigned, error: assignedError }, { data: available, error: availableError }] = await Promise.all([
        supabase.from('delivery_orders')
          .select('id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng, order_type, package_description, distance_km, delivery_fee, status, created_at')
          .eq('driver_id', session.user.id).in('status', ['accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff'])
          .order('created_at', { ascending: false }),
        supabase.from('delivery_orders')
          .select('id, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng, order_type, package_description, distance_km, delivery_fee, status, created_at')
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
        if (contact) contacts[order.id] = contact;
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

  async function advanceOrder(orderId: string, nextStatus: 'arrived_pickup' | 'picked_up' | 'arrived_dropoff' | 'delivered') {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('forira_update_order_status', { p_order_id: orderId, p_new_status: nextStatus });
      if (error) throw error;
      await supabase.functions.invoke('forira-notify', { body: { order_id: orderId, event: nextStatus } }).catch(() => {});
      const spokenStatus = nextStatus === 'arrived_pickup' ? 'تم تسجيل وصولك إلى نقطة الاستلام.'
        : nextStatus === 'picked_up' ? 'تم تأكيد استلام الطلب أو ركوب العميل.'
        : nextStatus === 'arrived_dropoff' ? 'تم تسجيل وصولك إلى نقطة التسليم.'
        : 'تم إتمام الرحلة بنجاح.';
      Speech.stop();
      Speech.speak(spokenStatus, { language: 'ar-EG', rate: 0.92, pitch: 1 });
      Alert.alert('تم تحديث الطلب', spokenStatus);
      await loadAssignedOrders();
      const { data } = await supabase.from('driver_profiles').select('full_name, phone, vehicle_type, vehicle_plate, verification_status, is_available, driver_type, avatar_url').eq('user_id', session!.user.id).maybeSingle();
      setProfile(data);
    } catch (e) { console.error('FORIRA advanceOrder failed:', e); const err = e as any; const detail = err?.message || err?.details || err?.hint || err?.code || (typeof e === 'string' ? e : 'خطأ غير معروف من التطبيق'); Alert.alert('تعذر تحديث الطلب', String(detail)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (session && profile?.verification_status === 'approved') {
      loadAssignedOrders();
      loadCompletedHistory();
    } else { setOrders([]); setAvailableOrders([]); setCompletedOrders([]); setCompletedFareTotal(0); }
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
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
          const { error } = await supabase.from('driver_profiles').update({ current_lat: lat, current_lng: lng, location_updated_at: new Date().toISOString() }).eq('user_id', session.user.id);
          if (error) console.warn('FORIRA captain GPS update failed:', error.message);
        };
        await save(current.coords);
        subscription = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 40 }, (pos: any) => { void save(pos.coords); });
      } catch { if (active) Alert.alert('تعذر تحديد الموقع', 'تأكد من تشغيل GPS والسماح للتطبيق باستخدام الموقع.'); }
    };
    void start();
    return () => { active = false; if (subscription) subscription.remove(); };
  }, [session, profile?.verification_status, profile?.is_available, orders.length]);

  function normalizedEgyptianPhone(value: string) {
    const ascii = value.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    const digits = ascii.replace(/[^0-9]/g, '');
    let national = digits;
    if (digits.startsWith('0020')) national = digits.slice(4);
    else if (digits.startsWith('20')) national = digits.slice(2);
    else if (digits.startsWith('0')) national = digits.slice(1);
    return /^1[0125][0-9]{8}$/.test(national) ? '+20' + national : '';
  }

  async function verifyCaptainPhoneOtp() {
    if (!supabase || !phoneOtpPending) return;
    const cleanPhone = normalizedEgyptianPhone(email);
    if (!cleanPhone || !/^\\d{6}$/.test(phoneOtp.trim())) return Alert.alert('راجع كود التأكيد', 'اكتب كود SMS المكوّن من 6 أرقام.');
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ phone: cleanPhone, token: phoneOtp.trim(), type: 'sms' });
      if (error) throw error;
      if (data.session) setSession(data.session);
      setPhoneOtpPending(false); setPhoneOtp('');
      Alert.alert('تم تأكيد رقمك', 'حساب الكابتن اتفعل بنجاح. أكمل بياناتك.');
    } catch (e) { Alert.alert('تعذر تأكيد الرقم', e instanceof Error ? e.message : 'تأكد من الكود وحاول مرة أخرى.'); }
    finally { setBusy(false); }
  }

  async function auth() {
    if (!supabase) return Alert.alert('الإعداد ناقص', 'اتصال قاعدة البيانات غير مضبوط في نسخة الكابتن.');
    const identifier = email.trim();
    const isEmail = identifier.includes('@');
    const cleanEmail = identifier.toLowerCase();
    const cleanPhone = normalizedEgyptianPhone(identifier);
    if ((isEmail ? !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(cleanEmail) : !cleanPhone) || password.length < 6) {
      return Alert.alert('راجع البيانات', 'اكتب بريدًا صحيحًا أو رقم موبايل مصري مثل 01012345678، وكلمة مرور لا تقل عن 6 أحرف.');
    }
    setBusy(true);
    try {
      if (signup) {
        const credentials = isEmail ? { email: cleanEmail, password } : { phone: cleanPhone, password };
        const { data, error } = await supabase.auth.signUp(credentials);
        if (error) {
          if (error.message.toLowerCase().includes('rate limit')) throw new Error('تم إرسال رسائل كثيرة مؤخرًا. انتظر قليلًا ثم حاول مرة أخرى.');
          throw error;
        }
        if (data.session) setSession(data.session);
        else if (!isEmail) {
          setPhoneOtpPending(true);
          Alert.alert('تأكيد رقم الكابتن', 'أدخل كود التأكيد المكوّن من 6 أرقام الذي سيصلك برسالة SMS.');
        } else {
          Alert.alert('تأكيد البريد', 'افتح رسالة التأكيد المرسلة إلى بريدك الإلكتروني، ثم ارجع وسجّل الدخول.');
          setSignup(false);
        }
      } else {
        const credentials = isEmail ? { email: cleanEmail, password } : { phone: cleanPhone, password };
        const { data, error } = await supabase.auth.signInWithPassword(credentials);
        if (error) {
          if (error.message === 'Email not confirmed') throw new Error('البريد الإلكتروني غير مؤكد. افتح رسالة التأكيد أولًا.');
          if (error.message.toLowerCase().includes('invalid login credentials')) throw new Error('البريد أو رقم الموبايل أو كلمة المرور غير صحيحة.');
          throw error;
        }
        setSession(data.session);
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
      const imageResponse = await fetch(asset.uri);
      const imageBlob = await imageResponse.blob();
      if (!imageBlob.size) throw new Error('لم أستطع قراءة الصورة المختارة. جرّب صورة أخرى.');
      const mime = asset.mimeType === 'image/png' ? 'image/png' : asset.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const path = session.user.id + '/avatar-' + Date.now() + '.' + extension;
      const { error: uploadError } = await client.storage.from('forira-driver-photos').upload(path, imageBlob, {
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
      <Text style={s.label}>{signup ? 'البريد الإلكتروني أو رقم الموبايل' : 'البريد الإلكتروني أو رقم الموبايل'}</Text><TextInput value={email} onChangeText={v=>{setEmail(v);setPhoneOtpPending(false);}} autoCapitalize="none" keyboardType="default" placeholder="name@example.com أو 01012345678" placeholderTextColor="#98A5AC" style={s.input}/>
      <Text style={s.label}>كلمة المرور</Text><TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="6 أحرف على الأقل" placeholderTextColor="#98A5AC" style={s.input}/>
      {phoneOtpPending&&<><Text style={s.label}>كود تأكيد SMS</Text><TextInput value={phoneOtp} onChangeText={setPhoneOtp} keyboardType="number-pad" maxLength={6} placeholder="••••••" placeholderTextColor="#98A5AC" style={s.input}/><Pressable disabled={busy||phoneOtp.trim().length!==6} onPress={verifyCaptainPhoneOtp} style={[s.button,(busy||phoneOtp.trim().length!==6)&&s.dim]}><Text style={s.buttonText}>تأكيد رقم الموبايل</Text></Pressable></>}
      {!phoneOtpPending&&<Pressable disabled={busy} onPress={auth} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>{busy?'جاري التنفيذ…':signup?'إنشاء حساب كابتن':'تسجيل الدخول'}</Text></Pressable>}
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
      <View style={s.statsRow}><View style={s.statCard}><Text style={s.statIcon}>🛵</Text><Text style={s.statValue}>{completedOrders.length}</Text><Text style={s.statLabel}>رحلات مكتملة</Text></View><View style={s.statCard}><Text style={s.statIcon}>⭐</Text><Text style={s.statValue}>{ratingSummary.count ? ratingSummary.average.toFixed(1) : "—"}</Text><Text style={s.statLabel}>التقييم ({ratingSummary.count})</Text></View><View style={s.statCard}><Text style={s.statIcon}>💰</Text><Text style={s.statValue}>{completedFareTotal.toFixed(0)} ج</Text><Text style={s.statLabel}>أجرة المكتمل</Text></View></View>
      <View style={s.nextCard}>
        <View style={s.ordersHeader}><Text style={s.nextTitle}>طلبات متاحة للاستلام</Text><Pressable onPress={loadAssignedOrders} disabled={ordersLoading} style={s.refreshButton}><Text style={s.refreshText}>{ordersLoading?'جاري التحديث…':'تحديث ↻'}</Text></Pressable></View>
        {profile.verification_status !== 'approved' ? <Text style={s.nextText}>طلبات التوصيل هتظهر بعد اعتماد حسابك من الإدارة.</Text> : !profile.is_available ? <Text style={s.nextText}>أنت مش متاح حاليًا لاستقبال طلب جديد. سلّم الطلب الحالي أولًا أو اطلب من الإدارة تفعيلك.</Text> : availableOrders.length === 0 ? <Text style={s.nextText}>لا توجد طلبات متاحة حاليًا. اضغط تحديث لاحقًا.</Text> : availableOrders.map(order => <View key={order.id} style={s.orderItem}>
          <Text style={s.orderStatus}>{order.order_type === 'passenger' ? 'مشوار توصيل شخص — راكب واحد' : 'طلب توصيل جديد'}</Text>
          <Text style={s.orderLine}>من: {order.pickup_address}</Text><Text style={s.orderLine}>إلى: {order.dropoff_address}</Text>
          <Text style={s.orderLine}>{order.order_type === 'passenger' ? 'نوع الرحلة: راكب واحد مع الكابتن' : 'المحتويات: ' + (order.package_description || 'طرد')}</Text>
          <OrderMap order={order} currentCoords={currentCoords} />
          <Text style={s.orderMeta}>{Number(order.distance_km).toFixed(1)} كم • {Number(order.delivery_fee).toFixed(0)} جنيه • كاش</Text>
          <Pressable disabled={busy} onPress={()=>claimOrder(order.id)} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>قبول الطلب</Text></Pressable>
          <Pressable disabled={busy} onPress={()=>dismissOrder(order.id)} style={[s.outline,busy&&s.dim,{marginTop:9,borderColor:'#F2C9C2'}]}><Text style={{color:'#B42318',fontWeight:'900'}}>استبعاد الطلب من عندي</Text></Pressable>
        </View>)}
      </View>
      <View style={s.nextCard}>
        <Text style={s.nextTitle}>طلباتك المسندة</Text>
        {orders.length === 0 ? <Text style={s.nextText}>لا توجد طلبات قيد التنفيذ حاليًا.</Text> : orders.map(order => <View key={order.id} style={s.orderItem}>
          <Text style={s.orderStatus}>{order.order_type === 'passenger' ? (order.status === 'picked_up' || order.status === 'arrived_dropoff' ? 'الراكب مع الكابتن الآن' : order.status === 'arrived_pickup' ? 'وصلت إلى الراكب' : 'تم إسناد مشوار راكب إليك') : (order.status === 'picked_up' || order.status === 'arrived_dropoff' ? 'تم استلام الشحنة' : order.status === 'arrived_pickup' ? 'وصلت إلى مكان الاستلام' : 'تم إسناد الطلب إليك')}</Text>
          <Text style={s.orderLine}>من: {order.pickup_address}</Text><Text style={s.orderLine}>إلى: {order.dropoff_address}</Text>
          {!!orderContacts[order.id]?.photo_url && <View style={{flexDirection:'row',alignItems:'center',gap:10,marginVertical:6}}><Image source={{uri:orderContacts[order.id].photo_url}} style={{width:48,height:48,borderRadius:24}} /><Text style={s.orderLine}>{orderContacts[order.id].name || 'العميل'}</Text></View>}<View style={{flexDirection:'row',gap:8,marginVertical:8}}><Pressable onPress={()=>setChatOrderId(order.id)} style={[s.button,{flex:1,marginTop:0}]}><Text style={s.buttonText}>محادثة العميل 💬</Text></Pressable><Pressable disabled={!orderContacts[order.id]?.phone} onPress={()=>{const p=String(orderContacts[order.id]?.phone||'').replace(/[\\s()-]/g,''); if(p) Linking.openURL('tel:'+p).catch(()=>Alert.alert('تعذر الاتصال','راجع صلاحية الاتصال.'));}} style={[s.outline,{flex:1,marginTop:0,opacity:orderContacts[order.id]?.phone?1:0.5}]}><Text style={s.outlineText}>{orderContacts[order.id]?.phone?'اتصال بالعميل ☎':'رقم غير متاح'}</Text></Pressable></View>
          <Text style={s.orderMeta}>{Number(order.distance_km).toFixed(1)} كم • {Number(order.delivery_fee).toFixed(0)} جنيه • كاش</Text>
          <OrderMap order={order} currentCoords={currentCoords} />
          {(order.status === 'accepted' || order.status === 'arrived_pickup') && <Pressable disabled={busy} onPress={()=>cancelAssignedOrder(order.id)} style={[s.outline,busy&&s.dim]}><Text style={{color:'#B42318',fontWeight:'900'}}>إلغاء الرحلة</Text></Pressable>}{order.status === 'accepted' ? <Pressable disabled={busy} onPress={()=>advanceOrder(order.id,'arrived_pickup')} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>وصلت لنقطة الاستلام</Text></Pressable> : order.status === 'arrived_pickup' ? <Pressable disabled={busy} onPress={()=>advanceOrder(order.id,'picked_up')} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>{order.order_type === 'passenger' ? 'تأكيد ركوب العميل' : 'تأكيد استلام الطلب'}</Text></Pressable> : order.status === 'picked_up' ? <Pressable disabled={busy} onPress={()=>advanceOrder(order.id,'arrived_dropoff')} style={[s.button,busy&&s.dim]}><Text style={s.buttonText}>وصلت لنقطة التسليم</Text></Pressable> : <Pressable disabled={busy} onPress={()=>Alert.alert('إنهاء الرحلة', 'هل وصلت وسلمت الطلب أو أنهيت مشوار الراكب بالفعل؟', [{text:'رجوع',style:'cancel'},{text:'نعم، إنهاء الرحلة',style:'destructive',onPress:()=>advanceOrder(order.id,'delivered')}])} style={[s.button,busy&&s.dim,{backgroundColor:'#16845B'}]}><Text style={s.buttonText}>إنهاء الرحلة ✓</Text></Pressable>}
        </View>)}
      </View>
      <View style={s.nextCard}>
        <View style={s.ordersHeader}><Text style={s.nextTitle}>سجل الرحلات المكتملة</Text><Pressable onPress={loadCompletedHistory} disabled={historyLoading} style={s.refreshButton}><Text style={s.refreshText}>{historyLoading?'جاري التحميل…':'تحديث ↻'}</Text></Pressable></View>
        <Text style={s.nextText}>إجمالي أجرة الرحلات المكتملة فقط: {completedFareTotal.toFixed(0)} جنيه. لا يشمل الطلبات الملغاة أو غير المكتملة، ولا يمثل صافي أرباح بعد أي عمولات.</Text>
        {completedOrders.length===0 ? <Text style={s.nextText}>لا توجد رحلات مكتملة حتى الآن.</Text> : completedOrders.map(item=><View key={item.id} style={s.orderItem}><Text style={s.orderLine}>من: {item.pickup_address}</Text><Text style={s.orderLine}>إلى: {item.dropoff_address}</Text><Text style={s.orderMeta}>{Number(item.distance_km||0).toFixed(1)} كم • {Number(item.delivery_fee||0).toFixed(0)} جنيه</Text><Text style={s.nextText}>{new Date(item.created_at).toLocaleDateString('ar-EG')}</Text><Text style={s.nextText}>تقييم العميل</Text><View style={{flexDirection:'row',justifyContent:'flex-end',gap:12,marginTop:7}}>{[1,2,3,4,5].map(n=><Pressable key={n} disabled={!!savedCustomerRatings[item.id]} onPress={()=>setCustomerRatings(old=>({...old,[item.id]:n}))}><Text style={{fontSize:28,color:n<=(savedCustomerRatings[item.id]||customerRatings[item.id]||0)?'#F4B928':'#CBD5E1'}}>★</Text></Pressable>)}</View>{savedCustomerRatings[item.id] ? <Text style={s.nextText}>تم إرسال تقييمك: {savedCustomerRatings[item.id]} من 5</Text> : <Pressable disabled={ratingOrderBusy===item.id || !customerRatings[item.id]} onPress={()=>submitCustomerRating(item.id)} style={[s.button,(!customerRatings[item.id]||ratingOrderBusy===item.id)&&s.dim]}><Text style={s.buttonText}>{ratingOrderBusy===item.id?'جاري الإرسال…':'إرسال تقييم العميل'}</Text></Pressable>}</View>)}
      </View>
      <View style={s.toolsTitle}><Text style={s.toolsTitleText}>بيانات الكابتن</Text></View>
      <View style={s.infoCard}><Text style={s.infoText}>نوع الحساب: {profile.driver_type==='company'?'تابع للشركة':'كابتن مستقل'}</Text><Text style={s.infoText}>المركبة: موتوسيكل 🛵</Text><Text style={s.infoText}>رقم اللوحة: {profile.vehicle_plate || 'غير مسجل'}</Text></View>
      <Pressable onPress={logout} style={s.outline}><Text style={s.outlineText}>تسجيل الخروج</Text></Pressable>
    </View>}
    <View style={s.footer}><Text style={s.footerBrand}>FORIRA • CAPTAIN</Text><Text style={s.footerText}>اطلب وإحنا نوصل</Text></View>
  </ScrollView>
    <Modal visible={!!chatOrderId} animationType="slide" onRequestClose={()=>setChatOrderId(null)}>
      <SafeAreaView style={{flex:1,backgroundColor:'#F5F8F9'}}>
        <View style={{padding:16,backgroundColor:NAVY,flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
          <Text style={{color:'#fff',fontSize:19,fontWeight:'900'}}>محادثة العميل</Text>
          <Pressable onPress={()=>setChatOrderId(null)}><Text style={{color:'#fff',fontWeight:'900'}}>إغلاق ✕</Text></Pressable>
        </View>
        <ScrollView style={{flex:1}} contentContainerStyle={{padding:14,gap:9}}>
          {chatMessages.length===0?<Text style={s.nextText}>ابدأ المحادثة مع العميل.</Text>:chatMessages.map(m=><View key={m.id} style={{alignSelf:m.sender_id===session?.user.id?'flex-end':'flex-start',maxWidth:'85%',backgroundColor:m.sender_id===session?.user.id?'#DDF7F1':'#FFFFFF',padding:12,borderRadius:14}}>
            <Text style={{color:NAVY,textAlign:'right'}}>{m.message}</Text><Text style={{fontSize:10,color:'#75858C',marginTop:4}}>{new Date(m.created_at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})}</Text>
          </View>)}
        </ScrollView>
        <View style={{padding:12,flexDirection:'row',gap:8,backgroundColor:'#fff'}}>
          <TextInput value={chatText} onChangeText={setChatText} placeholder="اكتب رسالتك..." maxLength={1000} style={[s.input,{flex:1,marginBottom:0,textAlign:'right'}]}/>
          <Pressable disabled={chatBusy||!chatText.trim()} onPress={sendDriverChatMessage} style={[s.button,{marginTop:0,justifyContent:'center',opacity:chatBusy||!chatText.trim()?0.5:1}]}><Text style={s.buttonText}>{chatBusy?'...':'إرسال'}</Text></Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  </SafeAreaView>;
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