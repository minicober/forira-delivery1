import React, { useEffect, useRef, useState } from 'react';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator, Modal, Image, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import NativeMap from './src/components/NativeMap';
import * as Location from 'expo-location';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';
import { registerForiraPush } from './src/lib/push';
import type { Session } from '@supabase/supabase-js';

const NAVY = '#10264B';
const ORANGE = '#FF8A24';
function LiveDriverMap({ tracking }: { tracking: any }) {
  const pickup = Number.isFinite(Number(tracking.pickup_lat)) && Number.isFinite(Number(tracking.pickup_lng))
    ? { lat: Number(tracking.pickup_lat), lng: Number(tracking.pickup_lng) } : null;
  const dropoff = Number.isFinite(Number(tracking.dropoff_lat)) && Number.isFinite(Number(tracking.dropoff_lng))
    ? { lat: Number(tracking.dropoff_lat), lng: Number(tracking.dropoff_lng) } : null;
  const current = Number.isFinite(Number(tracking.latitude)) && Number.isFinite(Number(tracking.longitude))
    ? { latitude: Number(tracking.latitude), longitude: Number(tracking.longitude) } : null;
  return <View style={{height:250,borderRadius:16,overflow:'hidden',marginTop:12,borderWidth:1,borderColor:'#DCE6EB'}}>
    <NativeMap pickup={pickup} dropoff={dropoff} current={current} style={{flex:1}} />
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
  const [details, setDetails] = useState('');
  const [orderType, setOrderType] = useState<'package'|'passenger'>('package');
  const [orderBusy, setOrderBusy] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quote, setQuote] = useState<{distance_km:number;delivery_fee:number;order_type:string;base_fare?:number;price_per_km?:number}|null>(null);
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
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [driverRating, setDriverRating] = useState(5);
  const [ratingSent, setRatingSent] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [tripHistory, setTripHistory] = useState<any[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!supabase || !session) { setCustomerAvatar(null); return; }
    supabase.from('profiles').select('avatar_url').eq('id', session.user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) console.warn('Customer profile photo load failed:', error.message);
        setCustomerAvatar(data?.avatar_url || null);
      });
    return () => { alive = false; };
  }, [session]);

  async function changeCustomerPhoto() {
    if (!supabase || !session || avatarBusy) return;
    setAvatarBusy(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { Alert.alert('إذن الصور مطلوب', 'اسمح لتطبيق FORIRA بالوصول إلى الصور لاختيار صورتك.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.82 });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const response = await fetch(result.assets[0].uri);
      const blob = await response.blob();
      if (blob.size > 5 * 1024 * 1024) throw new Error('حجم الصورة أكبر من 5 ميجابايت.');
      const path = session.user.id + '/customer-' + Date.now() + '.jpg';
      const { error: uploadError } = await supabase.storage.from('forira-driver-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('forira-driver-photos').getPublicUrl(path);
      const { error: saveError } = await supabase.rpc('forira_set_customer_avatar', { p_avatar_url: data.publicUrl });
      if (saveError) throw saveError;
      setCustomerAvatar(data.publicUrl);
      Alert.alert('تم تحديث الصورة', 'صورتك ستظهر للكابتن في الطلبات النشطة.');
    } catch (error) { Alert.alert('تعذر تحديث الصورة', error instanceof Error ? error.message : 'حاول مرة أخرى.'); }
    finally { setAvatarBusy(false); }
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
    if (!supabase || !session || pickupPoint || pickup.trim().length < 3) { setPickupSuggestions([]); return; }
    const client = supabase;
    const query = pickup.trim();
    const timer = setTimeout(async () => {
      setSuggestionBusy('pickup');
      try {
        const { data, error } = await client.functions.invoke('address-suggest', { body: { query } });
        if (!error) setPickupSuggestions(data?.suggestions || []);
      } catch { setPickupSuggestions([]); }
      finally { setSuggestionBusy(old => old === 'pickup' ? null : old); }
    }, 450);
    return () => clearTimeout(timer);
  }, [pickup, pickupPoint, session]);

  useEffect(() => {
    if (!supabase || !session || dropoffPoint || dropoff.trim().length < 3) { setDropoffSuggestions([]); return; }
    const client = supabase;
    const query = dropoff.trim();
    const timer = setTimeout(async () => {
      setSuggestionBusy('dropoff');
      try {
        const { data, error } = await client.functions.invoke('address-suggest', { body: { query } });
        if (!error) setDropoffSuggestions(data?.suggestions || []);
      } catch { setDropoffSuggestions([]); }
      finally { setSuggestionBusy(old => old === 'dropoff' ? null : old); }
    }, 450);
    return () => clearTimeout(timer);
  }, [dropoff, dropoffPoint, session]);

  function chooseAddress(kind:'pickup'|'dropoff', item:any) {
    const point = { lat:Number(item.lat), lng:Number(item.lng) };
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return;
    if (kind === 'pickup') { setPickup(item.label); setPickupPoint(point); setPickupSuggestions([]); }
    else { setDropoff(item.label); setDropoffPoint(point); setDropoffSuggestions([]); }
    setActiveAddressField(null);
    setQuote(null);
  }

  async function loadAdminDrivers() {
    if (!supabase || userRole !== 'admin') return;
    setAdminLoading(true);
    try {
      const { data, error } = await supabase.from('driver_profiles')
        .select('user_id, full_name, phone, national_id, vehicle_type, vehicle_plate, driver_type, verification_status, is_available')
        .order('full_name', { ascending: true });
      if (error) throw error;
      setAdminDrivers(data || []);
    } catch (error) {
      Alert.alert('تعذر تحميل طلبات الكباتن', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally {
      setAdminLoading(false);
    }
  }

  useEffect(() => {
    if (!session || !supabase || !activeOrder?.id) { setCaptainContact(null); return; }
    const client = supabase;
    let alive = true;
    const refreshContact = async () => {
      const { data: order } = await client.from('delivery_orders').select('status, cancellation_reason, created_at').eq('id', activeOrder.id).maybeSingle();
      if (!alive || !order) return;
      setActiveOrder((old: any) => old ? { ...old, status: order.status, cancellation_reason: order.cancellation_reason, created_at: order.created_at } : old);
      if (order.status === 'accepted' || order.status === 'arrived_pickup' || order.status === 'picked_up' || order.status === 'arrived_dropoff') {
        const { data } = await client.rpc('forira_get_order_contact', { p_order_id: activeOrder.id });
        if (alive) setCaptainContact(data || null);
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
    if (!session || !supabase || !activeOrder?.id || !['accepted','arrived_pickup','picked_up','arrived_dropoff'].includes(activeOrder.status)) {
      setDriverTracking(null);
      return;
    }
    const client = supabase;
    let alive = true;
    const refreshDriverLocation = async () => {
      try {
        const { data, error } = await client.rpc('forira_get_order_driver_location', { p_order_id: activeOrder.id });
        if (error) throw error;
        if (alive) setDriverTracking(data || null);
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
    if (status && previous && status !== previous && status === 'cancelled' && activeOrder?.cancellation_reason === 'no_captain_timeout') {
      Alert.alert('تم إلغاء الطلب تلقائيًا', 'لم يقبل أي كابتن الطلب خلال 10 دقائق، لذلك تم إلغاؤه. يمكنك إنشاء طلب جديد.');
    }
    if (status && previous && status !== previous) {
      const messages: Record<string, string> = {
        accepted: 'الكابتن قبل طلبك وهو في طريقه إليك.',
        arrived_pickup: 'الكابتن وصل إلى نقطة الاستلام.',
        picked_up: 'تم استلام الطلب. الكابتن في الطريق إليك.',
        arrived_dropoff: 'الكابتن وصل إلى نقطة التسليم.',
        delivered: 'تم تسليم الطلب بنجاح. شكرًا لاستخدام فوريرا.'
      };
      const message = messages[status];
      if (message) {
        void playCustomerStatusAlert();
        const coords = driverTracking && Number.isFinite(Number(driverTracking.latitude)) && Number.isFinite(Number(driverTracking.longitude))
          ? ` إحداثيات الكابتن: خط العرض ${Number(driverTracking.latitude).toFixed(5)}، خط الطول ${Number(driverTracking.longitude).toFixed(5)}.`
          : '';
        Speech.stop();
        Speech.speak(message + coords, { language: 'ar-EG', rate: 0.92, pitch: 1.0 });
        Alert.alert('تحديث من الكابتن', message);
      }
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
      const { data, error } = await supabase.from('driver_profiles')
        .update({ verification_status: decision, is_available: false })
        .eq('user_id', userId)
        .eq('verification_status', 'pending')
        .select('user_id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('الطلب لم يعد قيد المراجعة. حدّث القائمة.');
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

  async function resendPhoneSignupOtp() {
    if (!supabase || !phoneOtpPending) return;
    const cleanPhone = normalizedEgyptianPhone(phone);
    if (!cleanPhone) return Alert.alert('راجع رقم الموبايل', 'اكتب رقم موبايل مصري صحيحًا.');
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resend({ type: 'sms', phone: cleanPhone });
      if (error) throw error;
      Alert.alert('تم إرسال الكود', 'راجع رسائل SMS وحاول إدخال أحدث كود وصلك.');
    } catch (error) {
      Alert.alert('تعذر إعادة إرسال الكود', error instanceof Error ? error.message : 'حاول مرة أخرى بعد قليل.');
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

  function handleMapSelect(p: {lat:number;lng:number}) {
    setQuote(null);
    if(mapTarget==='pickup') setPickupPoint(p); else setDropoffPoint(p);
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
    } catch {Alert.alert('تعذر تحديد موقعك','تأكد من تشغيل خدمة الموقع وحاول مرة أخرى.');}
    finally {setLocationBusy(false);}
  }


  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('تعذر تسجيل الخروج', error.message);
  }

  async function cancelPendingOrder() {
    if (!supabase || !activeOrder?.id || activeOrder.status !== 'pending' || cancelBusy) return;
    const client = supabase;
    Alert.alert('إلغاء الرحلة', 'هل أنت متأكد من إلغاء الطلب؟', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'إلغاء الرحلة', style: 'destructive', onPress: async () => {
        setCancelBusy(true);
        try {
          const { data, error } = await client.rpc('forira_cancel_pending_order', { p_order_id: activeOrder.id });
          if (error) throw error;
          if (data !== true) {
            Alert.alert('لم يتم الإلغاء', 'قد يكون كابتن قبل الطلب بالفعل. حدّث الحالة وحاول مرة أخرى.');
            return;
          }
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


  async function loadTripHistory() {
    if (!supabase || !session) return;
    setHistoryBusy(true);
    try {
      const { data, error } = await supabase.from('delivery_orders')
        .select('id, pickup_address, dropoff_address, delivery_fee, distance_km, status, created_at')
        .eq('customer_id', session.user.id).in('status', ['delivered','cancelled'])
        .order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      setTripHistory(data || []);
    } catch (e) {
      Alert.alert('تعذر تحميل سجل الرحلات', e instanceof Error ? e.message : 'حاول مرة أخرى');
    } finally { setHistoryBusy(false); }
  }

  async function loadChatMessages() {
    if (!supabase || !session || !activeOrder?.id) return;
    const { data, error } = await supabase.from('order_chat_messages')
      .select('id, order_id, sender_id, message, created_at')
      .eq('order_id', activeOrder.id).order('created_at', { ascending: true }).limit(100);
    if (error) { Alert.alert('تعذر تحميل المحادثة', error.message); return; }
    setChatMessages(data || []);
  }

  useEffect(() => {
    if (!chatOpen || !session || !supabase || !activeOrder?.id) return;
    void loadChatMessages();
    const channel = supabase.channel('customer-chat-' + activeOrder.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_chat_messages', filter: 'order_id=eq.' + activeOrder.id },
        payload => setChatMessages(old => old.some(m => m.id === payload.new.id) ? old : [...old, payload.new]))
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [chatOpen, activeOrder?.id, session]);

  async function sendChatMessage() {
    const message = chatText.trim();
    if (!supabase || !session || !activeOrder?.id || !message || chatBusy || message.length > 1000) return;
    setChatBusy(true);
    try {
      const { error } = await supabase.from('order_chat_messages').insert({
        order_id: activeOrder.id, sender_id: session.user.id, message,
      });
      if (error) throw error;
      setChatText('');
      await loadChatMessages();
    } catch (error) {
      Alert.alert('تعذر إرسال الرسالة', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally { setChatBusy(false); }
  }

  async function submitDriverRating() {
    if (!supabase || !activeOrder?.id || ratingBusy || ratingSent) return;
    setRatingBusy(true);
    try {
      const { error } = await supabase.rpc('forira_rate_driver', { p_order_id: activeOrder.id, p_rating: driverRating, p_comment: null });
      if (error) throw error;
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
      const { data, error } = await supabase.functions.invoke('create-order', { body: {
        pickup_address: pickup.trim(), dropoff_address: dropoff.trim(), order_type: orderType,
        package_description: orderType === 'passenger' ? 'توصيل شخص واحد' : details.trim(),
        pickup_lat: pickupPoint.lat, pickup_lng: pickupPoint.lng,
        dropoff_lat: dropoffPoint.lat, dropoff_lng: dropoffPoint.lng, quote_only: true,
      }});
      if (error) throw error;
      if (!data?.quote || !Number.isFinite(Number(data.quote.distance_km)) || !Number.isFinite(Number(data.quote.delivery_fee))) throw new Error(data?.error || 'تعذر حساب السعر.');
      setQuote(data.quote);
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
    if (!quote || quote.order_type !== orderType) { Alert.alert('احسب السعر أولاً', 'اضغط على زر حساب السعر والمسافة قبل تأكيد الطلب.'); return; }
    setOrderBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-order', {
        body: {
          pickup_address: pickup.trim(),
          dropoff_address: dropoff.trim(),
          order_type: orderType,
          package_description: orderType === 'passenger' ? 'توصيل شخص واحد' : details.trim(),
          pickup_lat: pickupPoint.lat, pickup_lng: pickupPoint.lng,
          dropoff_lat: dropoffPoint.lat, dropoff_lng: dropoffPoint.lng,
          quoted_delivery_fee: quote.delivery_fee, quoted_distance_km: quote.distance_km,
        },
      });
      if (error) throw error;
      if (data?.quote_changed === true && data?.quote) {
        setQuote(data.quote);
        Alert.alert(
          'تم تحديث السعر قبل التأكيد',
          `المسافة الفعلية: ${Number(data.quote.distance_km).toFixed(2)} كم\nالسعر الجديد: ${Number(data.quote.delivery_fee).toFixed(0)} جنيه\nلم يتم إنشاء الطلب أو تسجيل أي مبلغ. راجع السعر واضغط التأكيد مرة أخرى إذا كنت موافقًا.`
        );
        return;
      }
      if (!data?.order?.id) throw new Error(data?.error || 'لم يتم تأكيد إنشاء الطلب.');
      await supabase.functions.invoke('forira-notify', { body: { order_id: data.order.id, event: 'new_order' } }).catch(() => {});
      previousOrderStatus.current = data.order.status || 'pending';
      setActiveOrder({ id: data.order.id, status: data.order.status || 'pending', order_type: orderType });
      setDriverTracking(null);
      const distance = Number(data.order.distance_km).toFixed(2);
      const fee = Number(data.order.delivery_fee).toFixed(0);
      Alert.alert('تم إرسال طلبك بنجاح', `المسافة: ${distance} كم\nسعر التوصيل: ${fee} جنيه\nالدفع عند الاستلام نقدًا.`);
      setPickup(''); setDropoff(''); setPickupPoint(null); setDropoffPoint(null); setPickupSuggestions([]); setDropoffSuggestions([]); setMapTarget('pickup'); setQuote(null); setShowMap(false);
      setDetails(''); setOrderType('package');
    } catch (error) {
      Alert.alert('تعذر إرسال الطلب', error instanceof Error ? error.message : 'راجع العناوين وحاول مرة أخرى.');
    } finally {
      setOrderBusy(false);
    }
  }
  useEffect(() => {
    if (session) loadTripHistory();
    else setTripHistory([]);
  }, [session]);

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
        {phoneOtpPending&&authMethod==='phone'&&<><Text style={styles.label}>كود التأكيد</Text><TextInput value={phoneOtp} onChangeText={setPhoneOtp} placeholder="••••••" placeholderTextColor="#94A3B8" style={styles.input} keyboardType="number-pad" maxLength={6} textAlign="center"/><Pressable disabled={authBusy||phoneOtp.trim().length!==6} onPress={verifyPhoneSignupOtp} style={[styles.primaryButton,(authBusy||phoneOtp.trim().length!==6)&&styles.disabled]}><Text style={styles.primaryButtonText}>تأكيد رقم الموبايل</Text></Pressable><Pressable disabled={authBusy} onPress={resendPhoneSignupOtp} style={styles.textAction}><Text style={styles.textActionText}>إعادة إرسال كود SMS</Text></Pressable></>}
        <Text style={styles.label}>كلمة المرور</Text><TextInput value={password} onChangeText={setPassword} placeholder="6 أحرف على الأقل" placeholderTextColor="#94A3B8" style={styles.input} secureTextEntry textAlign="right"/>
        <Pressable disabled={authBusy||!isSupabaseConfigured} onPress={handleAuth} style={[styles.primaryButton,(authBusy||!isSupabaseConfigured)&&styles.disabled]}><Text style={styles.primaryButtonText}>{authBusy?'جاري التنفيذ...':isSignUp?'إنشاء حساب جديد':'دخول إلى حسابي'}</Text></Pressable>
        {!isSignUp&&authMethod==='email'&&<Pressable onPress={forgotPassword} style={styles.textAction}><Text style={styles.textActionText}>نسيت كلمة المرور؟</Text></Pressable>}
        <Pressable onPress={()=>{setIsSignUp(!isSignUp);setPhoneOtpPending(false);}} style={styles.authSwitch}><Text style={styles.authSwitchText}>{isSignUp?'عندي حساب بالفعل — تسجيل الدخول':'مستخدم جديد؟ أنشئ حسابك'}</Text></Pressable>
        {!isSupabaseConfigured&&<Text style={styles.note}>التسجيل غير متاح قبل إعداد اتصال قاعدة البيانات.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
  return <SafeAreaView style={styles.homeRoot}><StatusBar style="light"/>
    {chatOpen&&<View style={{position:'absolute',top:0,left:0,right:0,bottom:0,zIndex:40,backgroundColor:'#F5F8F9',paddingTop:25}}>
      <View style={{padding:16,flexDirection:'row',justifyContent:'space-between',alignItems:'center',backgroundColor:'#102A40'}}>
        <Text style={{fontSize:19,fontWeight:'900',color:'#FFFFFF'}}>محادثة الكابتن</Text>
        <Pressable onPress={()=>setChatOpen(false)}><Text style={{color:'#FFFFFF',fontWeight:'900'}}>إغلاق ✕</Text></Pressable>
      </View>
      <ScrollView style={{flex:1}} contentContainerStyle={{padding:14,gap:9}}>
        {chatMessages.length===0?<Text style={styles.fieldHint}>ابدأ المحادثة مع الكابتن.</Text>:chatMessages.map(m=><View key={m.id} style={{alignSelf:m.sender_id===session?.user.id?'flex-end':'flex-start',maxWidth:'85%',backgroundColor:m.sender_id===session?.user.id?'#DDF7F1':'#FFFFFF',padding:12,borderRadius:14}}>
          <Text style={{color:'#18384A',textAlign:'right'}}>{m.message}</Text><Text style={{fontSize:9,color:'#75858C',marginTop:4}}>{new Date(m.created_at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})}</Text>
        </View>)}
      </ScrollView>
      <View style={{padding:12,flexDirection:'row',gap:8,backgroundColor:'#FFFFFF'}}>
        <TextInput value={chatText} onChangeText={setChatText} placeholder="اكتب رسالتك..." maxLength={1000} style={[styles.input,{flex:1,marginBottom:0,textAlign:'right'}]}/>
        <Pressable disabled={chatBusy||!chatText.trim()} onPress={sendChatMessage} style={[styles.primaryButton,{marginTop:0,justifyContent:'center'}]}><Text style={styles.primaryButtonText}>{chatBusy?'...':'إرسال'}</Text></Pressable>
      </View>
    </View>}
    {showHistory&&<View style={{position:'absolute',top:0,left:0,right:0,bottom:0,zIndex:30,backgroundColor:'#F5F8F9',paddingTop:25}}><View style={{padding:16,flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={styles.sheetTitle}>سجل الرحلات</Text><Pressable onPress={()=>setShowHistory(false)}><Text style={styles.textActionText}>رجوع ✕</Text></Pressable></View><ScrollView contentContainerStyle={{padding:16}}>{historyBusy?<ActivityIndicator color={ORANGE}/>:tripHistory.length===0?<Text style={styles.fieldHint}>لا توجد رحلات سابقة.</Text>:tripHistory.map(item=><View key={item.id} style={styles.tripStatusCard}><Text style={styles.fieldHint}>من: {item.pickup_address}</Text><Text style={styles.fieldHint}>إلى: {item.dropoff_address}</Text><Text style={styles.tripStatusText}>{item.status==='delivered'?'مكتملة':'ملغاة'} • {Number(item.delivery_fee||0).toFixed(0)} جنيه • {new Date(item.created_at).toLocaleDateString('ar-EG')}</Text></View>)}</ScrollView></View>}\n    {userRole==='admin'?<ScrollView contentContainerStyle={styles.adminScreen}><View style={styles.adminTop}><Text style={styles.adminBrand}>FORIRA</Text><Text style={styles.adminSub}>لوحة إدارة الكباتن</Text></View><View style={styles.adminCard}><Text style={styles.title}>طلبات انضمام الكباتن</Text><View style={styles.adminSummary}><Text style={styles.adminSummaryText}>طلبات معلقة: {adminDrivers.filter(d=>d.verification_status==='pending').length}</Text><Text style={styles.adminSummaryText}>معتمدون: {adminDrivers.filter(d=>d.verification_status==='approved').length}</Text></View><Pressable onPress={loadAdminDrivers} disabled={adminLoading} style={styles.adminRefresh}><Text style={styles.adminRefreshText}>{adminLoading?'جاري التحديث...':'تحديث القائمة ↻'}</Text></Pressable>{adminLoading&&adminDrivers.length===0?<ActivityIndicator color={ORANGE}/>:adminDrivers.map(driver=><View key={driver.user_id} style={styles.driverReviewItem}><Text style={styles.driverReviewName}>{driver.full_name||'كابتن بدون اسم'}</Text><Text style={styles.driverReviewMeta}>الهاتف: {driver.phone||'غير مسجل'}</Text><Text style={styles.driverReviewMeta}>المركبة: {driver.vehicle_type||'غير محدد'} • اللوحة: {driver.vehicle_plate||'غير مسجلة'}</Text><Text style={styles.driverReviewStatus}>الحالة: {driver.verification_status}</Text>{driver.verification_status==='pending'&&<View style={styles.adminActions}><Pressable disabled={reviewBusy} onPress={()=>reviewDriver(driver.user_id,'approved')} style={styles.approveButton}><Text style={styles.adminActionText}>موافقة</Text></Pressable><Pressable disabled={reviewBusy} onPress={()=>reviewDriver(driver.user_id,'rejected')} style={styles.rejectButton}><Text style={styles.adminActionText}>رفض</Text></Pressable></View>}</View>)}</View><Pressable onPress={handleSignOut} style={styles.signOutWide}><Text style={styles.signOut}>تسجيل الخروج</Text></Pressable></ScrollView>:
    <View style={styles.homeRoot}>
      <NativeMap pickup={pickupPoint} dropoff={dropoffPoint} onSelect={handleMapSelect} style={styles.mapFull}/>
      <View style={styles.homeTopBar}><View style={styles.topBrandGroup}><View style={styles.brandMark}><Text style={styles.brandMarkText}>F</Text></View><View><Text style={styles.topBrand}>FORIRA</Text><Text style={styles.topBrandSub}>الإسكندرية • توصيل ومشاوير</Text></View></View><Pressable onPress={changeCustomerPhoto} disabled={avatarBusy} style={styles.profileButton}>{customerAvatar?<Image source={{uri:customerAvatar}} style={styles.profileImage}/>:<Text style={styles.profileInitial}>👤</Text>}</Pressable></View>
      <View style={styles.mapHintPill}><View style={styles.liveDot}/><Text style={styles.mapHintText}>{mapTarget==='pickup'?'اضغط لتحديد الاستلام':'اضغط لتحديد التسليم'}</Text></View>
      <View style={[styles.bottomSheet,{height:sheetExpanded?'88%':'76%',maxHeight:'92%'}]}><Pressable onPress={()=>setSheetExpanded(v=>!v)} style={styles.sheetHandleTouch}><View style={styles.sheetHandle}/><Text style={styles.sheetHandleHint}>{sheetExpanded?'اضغط لعرض الخريطة':'اسحب لأسفل داخل القائمة أو اضغط لتوسيعها'}</Text></Pressable><ScrollView style={{flex:1,minHeight:0}} showsVerticalScrollIndicator={true} nestedScrollEnabled keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.sheetContent}>
        <View style={styles.sheetHeadingRow}><View style={{flex:1}}><Text style={styles.sheetTitle}>رايح فين النهارده؟</Text><Text style={styles.sheetSubtitle}>حدد مشوارك وهنوصلك بسهولة</Text></View><Pressable onPress={handleSignOut} style={styles.logoutMini}><Text style={styles.logoutMiniText}>خروج</Text></Pressable></View>
        {activeOrder&&activeOrder.status!=='delivered'&&activeOrder.status!=='cancelled'&&<View style={styles.tripStatusCard}><View style={styles.tripStatusHeader}><Text style={styles.tripStatusTitle}>رحلتك الحالية</Text><View style={styles.statusLive}><View style={styles.liveDot}/><Text style={styles.statusLiveText}>مباشر</Text></View></View><Text style={styles.tripStatusText}>{activeOrder.status==='pending'?'بنبحث لك عن كابتن':activeOrder.status==='accepted'?'الكابتن قبل الرحلة وفي طريقه إليك':activeOrder.status==='arrived_pickup'?'الكابتن وصل لمكان الاستلام':activeOrder.status==='picked_up'?'تم الاستلام — في الطريق إليك':'الكابتن في طريقه للتسليم'}</Text>
          {['accepted','arrived_pickup','picked_up','arrived_dropoff'].includes(activeOrder.status)&&(driverTracking?<LiveDriverMap tracking={driverTracking}/>:<View style={styles.trackingLoading}><ActivityIndicator color={ORANGE}/><Text style={styles.fieldHint}>جاري تحميل موقع الكابتن...</Text></View>)}
          {!!captainContact?.photo_url&&<View style={styles.captainRow}><Image source={{uri:captainContact.photo_url}} style={styles.captainPhoto}/><View style={{flex:1}}><Text style={styles.captainName}>{captainContact.name||'كابتن فوريرا'}</Text><Text style={styles.fieldHint}>⭐ {Number(captainContact.average_rating||0).toFixed(1)} • {captainContact.rating_count||0} تقييم</Text></View></View>}
          {!!captainContact&&<View style={{flexDirection:'row',gap:8,marginTop:10}}><Pressable disabled={!captainContact.phone} onPress={()=>{const p=String(captainContact.phone||'').replace(/[\\s()-]/g,''); if(!p) return Alert.alert('رقم غير متاح','رقم الكابتن غير مسجل حاليًا. استخدم المحادثة.'); Linking.openURL('tel:'+p).catch(()=>Alert.alert('تعذر الاتصال','تأكد من صلاحية إجراء المكالمات على الهاتف.'));}} style={[styles.secondaryButton,{flex:1,marginTop:0,opacity:captainContact.phone?1:0.5}]}><Text style={styles.secondaryButtonText}>{captainContact.phone?'اتصال بالكابتن ☎':'الرقم غير متاح'}</Text></Pressable><Pressable onPress={()=>setChatOpen(true)} style={[styles.primaryButton,{flex:1,marginTop:0}]}><Text style={styles.primaryButtonText}>محادثة 💬</Text></Pressable></View>}
          {activeOrder.status==='pending'&&<Pressable disabled={cancelBusy} onPress={cancelPendingOrder} style={styles.cancelAction}><Text style={styles.cancelActionText}>{cancelBusy?'جاري الإلغاء...':'إلغاء الرحلة'}</Text></Pressable>}
        </View>}
        {activeOrder?.status==='delivered'&&<View style={styles.tripStatusCard}><Text style={styles.tripStatusTitle}>قيّم الكابتن</Text><View style={styles.ratingStars}>{[1,2,3,4,5].map(n=><Pressable key={n} disabled={ratingSent} onPress={()=>setDriverRating(n)}><Text style={[styles.ratingStar,{color:n<=driverRating?'#F4B928':'#CBD5E1'}]}>★</Text></Pressable>)}</View>{ratingSent?<Text style={styles.fieldHint}>تم تسجيل تقييمك، شكرًا لك.</Text>:<Pressable disabled={ratingBusy} onPress={submitDriverRating} style={styles.primaryButton}><Text style={styles.primaryButtonText}>إرسال التقييم</Text></Pressable>}</View>}
        <Pressable onPress={()=>setShowHistory(true)} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>📋 سجل الرحلات السابقة</Text></Pressable>
        <Text style={styles.sectionLabel}>اختار الخدمة</Text><View style={styles.serviceRow}>
          <Pressable onPress={()=>{setOrderType('package');setQuote(null);}} style={[styles.serviceOption,orderType==='package'&&styles.serviceOptionActive]}><Text style={styles.serviceEmoji}>📦</Text><Text style={[styles.serviceTitle,orderType==='package'&&styles.serviceTitleActive]}>توصيل طلبات</Text><Text style={styles.serviceCaption}>استلام وتسليم</Text></Pressable>
          <Pressable onPress={()=>{setOrderType('passenger');setQuote(null);}} style={[styles.serviceOption,orderType==='passenger'&&styles.serviceOptionActive]}><Text style={styles.serviceEmoji}>🛵</Text><Text style={[styles.serviceTitle,orderType==='passenger'&&styles.serviceTitleActive]}>مشوار أفراد</Text><Text style={styles.serviceCaption}>مشوار مع كابتن</Text></Pressable>
        </View>
        <Text style={styles.sectionLabel}>تفاصيل المشوار</Text><View style={styles.routeFields}><View style={styles.routeRail}><View style={styles.pickupDot}/><View style={styles.routeDash}/><View style={styles.dropoffDot}/></View><View style={styles.routeInputs}>
          <View style={styles.addressPanel}><View style={styles.addressPanelTop}><Text style={styles.addressLabel}>مكان الاستلام</Text><Text style={styles.autoBadge}>تحديد تلقائي</Text></View><Text style={styles.addressValue}>{pickup||'جاري تحديد موقعك...'}</Text><Pressable onPress={useCurrentLocation} disabled={locationBusy} style={styles.locationLink}><Text style={styles.locationLinkText}>{locationBusy?'جاري تحديد موقعك...':'◎ تحديث موقعي الحالي'}</Text></Pressable></View>
          <View style={styles.addressPanel}><Text style={styles.addressLabel}>مكان التسليم</Text><TextInput value={dropoff} onFocus={()=>{setActiveAddressField('dropoff');setMapTarget('dropoff');}} onChangeText={v=>{setDropoff(v);setDropoffPoint(null);setQuote(null);}} placeholder="اكتب العنوان أو حدده من الخريطة" placeholderTextColor="#94A3B8" style={styles.destinationInput} textAlign="right"/>{activeAddressField==='dropoff'&&dropoff.length>=3&&dropoffSuggestions.length>0&&<View style={styles.suggestionList}>{dropoffSuggestions.map((item,i)=><Pressable key={'d'+i} onPress={()=>chooseAddress('dropoff',item)} style={styles.suggestionItem}><Text style={styles.suggestionPin}>●</Text><Text style={styles.suggestionText}>{item.label}</Text></Pressable>)}</View>}{suggestionBusy==='dropoff'&&<Text style={styles.fieldHint}>جاري البحث عن العنوان...</Text>}{!!dropoffPoint&&<Text style={styles.selectedAddress}>✓ تم تحديد مكان التسليم</Text>}</View>
        </View></View>
        <View style={styles.mapSelectRow}><Pressable onPress={()=>{setMapTarget('pickup');setActiveAddressField(null);}} style={[styles.mapSelectButton,mapTarget==='pickup'&&styles.mapSelectActive]}><Text style={[styles.mapSelectText,mapTarget==='pickup'&&styles.mapSelectTextActive]}>📍 تعديل الاستلام على الخريطة</Text></Pressable><Pressable onPress={()=>{setMapTarget('dropoff');setActiveAddressField(null);}} style={[styles.mapSelectButton,mapTarget==='dropoff'&&styles.mapSelectActive]}><Text style={[styles.mapSelectText,mapTarget==='dropoff'&&styles.mapSelectTextActive]}>🏁 تحديد التسليم</Text></Pressable></View>
        {orderType==='package'&&<><Text style={styles.sectionLabel}>تفاصيل الطلب <Text style={styles.optionalText}>(اختياري)</Text></Text><TextInput value={details} onChangeText={setDetails} placeholder="أي تعليمات للكابتن" placeholderTextColor="#94A3B8" style={[styles.destinationInput,styles.detailsInput]} multiline textAlign="right"/></>}
        <View style={styles.fareInfoCard}><Text style={styles.fareInfoTitle}>تعريفة فوريرا</Text><View style={styles.fareInfoRow}><Text style={styles.fareInfoValue}>15 جنيه</Text><Text style={styles.fareInfoLabel}>فتح الرحلة</Text></View><View style={styles.fareInfoRow}><Text style={styles.fareInfoValue}>5 جنيه</Text><Text style={styles.fareInfoLabel}>كل كيلومتر</Text></View><Text style={styles.fareInfoHint}>يتم حساب السعر حسب مسافة الطريق الفعلية، مع تقريب الناتج لأقرب جنيه أعلى.</Text></View>
        <View style={styles.fareSummary}><View><Text style={styles.fareSummaryCaption}>السعر التقديري حسب الطريق</Text><Text style={styles.fareSummaryPrice}>{quote&&quote.order_type===orderType?Number(quote.delivery_fee).toFixed(0)+' جنيه':'احسب السعر أولاً'}</Text>{quote&&quote.order_type===orderType&&<Text style={styles.fieldHint}>المسافة: {Number(quote.distance_km).toFixed(2)} كم</Text>}</View><Text style={styles.fareSummaryIcon}>ج.م</Text></View>
        <Pressable disabled={quoteBusy||orderBusy} onPress={calculateQuote} style={[styles.secondaryButton,(quoteBusy||orderBusy)&&styles.disabled]}><Text style={styles.secondaryButtonText}>{quoteBusy?'جاري حساب المسافة والسعر...':'احسب السعر والمسافة'}</Text></Pressable>
        <Pressable disabled={orderBusy||!quote||quote.order_type!==orderType} onPress={submit} style={[styles.primaryButton,(orderBusy||!quote||quote.order_type!==orderType)&&styles.disabled]}><Text style={styles.primaryButtonText}>{orderBusy?'جاري تأكيد الطلب...':orderType==='passenger'?'أكد واطلب مشوارك':'أكد واطلب التوصيل'}</Text></Pressable>
        <Text style={styles.sheetFootnote}>الدفع نقدًا • السعر والمسافة حسب مسار الطريق</Text>
      </ScrollView></View>
    </View>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F3F7FA'},
  container:{flexGrow:1,padding:14,paddingBottom:28,backgroundColor:'#F3F7FA'},
  hero:{backgroundColor:'#18324B',borderRadius:26,padding:20,marginBottom:18,overflow:'hidden'},
  topLine:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  brand:{color:'#FFFFFF',fontSize:29,fontWeight:'900',letterSpacing:2},
  tagline:{color:'#BFECE7',fontSize:14,fontWeight:'700',marginTop:2},
  logoMark:{width:54,height:54,borderRadius:18,backgroundColor:'#FF8A24',alignItems:'center',justifyContent:'center'},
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
  authMethods:{flexDirection:'row',gap:9,marginBottom:8},authMethod:{flex:1,padding:13,borderRadius:13,backgroundColor:'#F1F6F8',alignItems:'center',borderWidth:1,borderColor:'#DDE8ED'},authMethodActive:{backgroundColor:'#FF8A24',borderColor:'#FF8A24'},authMethodText:{fontSize:13,fontWeight:'900',color:'#29465C'},authMethodTextActive:{color:'#FFFFFF'},authHint:{fontSize:11,color:'#647782',textAlign:'right',marginTop:6},
  label:{fontSize:13,fontWeight:'800',color:'#29465C',textAlign:'right',marginBottom:7,marginTop:12},
  input:{borderWidth:1,borderColor:'#DCE6EC',borderRadius:15,padding:14,fontSize:14,color:'#18324B',backgroundColor:'#F9FBFC'},
  multiline:{minHeight:76,textAlignVertical:'top'},
  mapIntro:{fontSize:14,fontWeight:'900',color:'#18324B',textAlign:'right',marginBottom:10},mapActions:{flexDirection:'row',gap:9,marginBottom:10},mapChoice:{flex:1,padding:16,borderRadius:16,backgroundColor:'#F1F6F8',alignItems:'center',borderWidth:1,borderColor:'#DDE8ED',minHeight:64,justifyContent:'center'},mapChoiceActive:{backgroundColor:'#FF8A24',borderColor:'#FF8A24'},mapChoiceText:{fontSize:14,fontWeight:'900',color:'#29465C'},mapChoiceTextActive:{color:'#10264B'},mapHero:{height:430,marginHorizontal:-14,marginTop:-14,marginBottom:-72,position:'relative',overflow:'hidden',backgroundColor:'#14283D'},mapHeroWeb:{flex:1},mapHeroShade:{position:'absolute',top:18,left:20,right:20,alignItems:'flex-end'},mapHeroTitle:{color:'#FFFFFF',fontSize:27,fontWeight:'900',letterSpacing:2,textShadowColor:'#071521',textShadowRadius:8},mapHeroSubtitle:{color:'#D8F5F0',fontSize:13,fontWeight:'800',textShadowColor:'#071521',textShadowRadius:8},mainCardOverlap:{marginTop:0,zIndex:2,elevation:8},expandMapButton:{backgroundColor:'#EAF3F5',borderRadius:13,padding:13,alignItems:'center',marginTop:9,borderWidth:1,borderColor:'#DCE6EB'},expandMapText:{color:'#18324B',fontWeight:'900',fontSize:14},fullMapScreen:{flex:1,backgroundColor:'#F3F7FA'},fullMapHeader:{height:58,backgroundColor:NAVY,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14},fullMapTitle:{color:'#fff',fontSize:16,fontWeight:'900'},closeMapButton:{backgroundColor:ORANGE,paddingHorizontal:13,paddingVertical:9,borderRadius:10},closeMapText:{color:'#fff',fontWeight:'900'},fullMapActions:{flexDirection:'row',gap:9,padding:10,backgroundColor:'#fff'},fullMapWeb:{flex:1},fullMapLocation:{margin:10,padding:13,backgroundColor:'#EAF5EF',borderRadius:12,alignItems:'center'},fullMapHint:{textAlign:'center',fontSize:11,color:'#647782',paddingBottom:8},pickupAuto:{backgroundColor:'#F0F8F3',borderRadius:14,padding:14,marginTop:10,borderWidth:1,borderColor:'#DCEFE3'},pickupAutoTitle:{fontSize:13,fontWeight:'900',color:'#167348',textAlign:'right'},pickupAutoText:{fontSize:12,color:'#355B48',textAlign:'right',marginTop:5},locationButton:{alignSelf:'stretch',padding:12,backgroundColor:'#FFF1E4',borderRadius:12,marginTop:9,alignItems:'center'},locationButtonText:{color:'#C76612',fontWeight:'900',fontSize:13},
  button:{backgroundColor:ORANGE,borderRadius:16,padding:17,alignItems:'center',marginTop:18,elevation:2,shadowColor:ORANGE,shadowOpacity:0.18,shadowRadius:8,shadowOffset:{width:0,height:4}},
  cancelOrderButton:{backgroundColor:'#FFF0F0',borderWidth:1,borderColor:'#E7A4A4',borderRadius:13,padding:13,alignItems:'center',marginTop:12},cancelOrderText:{color:'#B42318',fontSize:14,fontWeight:'900'},
  disabled:{opacity:0.45},
  buttonText:{color:'#10264B',fontSize:16,fontWeight:'900'},
  switchButton:{padding:14,alignItems:'center'},
  switchText:{color:NAVY,fontWeight:'800',fontSize:13},
  note:{fontSize:11,color:'#7A8991',textAlign:'center',marginTop:12,lineHeight:18},
  accountRow:{backgroundColor:'#FFFFFF',padding:12,borderRadius:17,marginBottom:14,flexDirection:'row',alignItems:'center'},
  adminCard:{backgroundColor:'#FFFFFF',borderRadius:23,padding:19,marginBottom:14,elevation:3,shadowColor:'#19384A',shadowOpacity:0.07,shadowRadius:12,shadowOffset:{width:0,height:5}},
  adminSummary:{backgroundColor:'#FFF1EC',borderRadius:14,padding:12,marginBottom:12},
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
  avatar:{width:42,height:42,borderRadius:14,backgroundColor:'#FFE9E2',alignItems:'center',justifyContent:'center'},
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
  fareInfoCard:{backgroundColor:'#FFF8E5',borderRadius:16,padding:14,marginTop:14,borderWidth:1,borderColor:'#F1D98A'},fareInfoTitle:{fontSize:14,fontWeight:'900',color:'#10264B',textAlign:'right',marginBottom:8},fareInfoRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:5},fareInfoLabel:{fontSize:13,fontWeight:'800',color:'#526273'},fareInfoValue:{fontSize:14,fontWeight:'900',color:'#10264B'},fareInfoHint:{fontSize:11,color:'#6B6250',textAlign:'right',lineHeight:18,marginTop:6},
  priceCard:{backgroundColor:'#EAF5F3',borderRadius:16,padding:14,marginTop:18,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  orderStatusCard:{backgroundColor:'#F0F7F8',borderRadius:16,padding:16,marginTop:18,marginBottom:18,flexDirection:'column',alignItems:'stretch',width:'100%',borderWidth:1,borderColor:'#FFD2C4'},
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
  quoteButton:{backgroundColor:'#E6F3F4',borderRadius:14,padding:15,alignItems:'center',marginTop:12,borderWidth:1,borderColor:'#DCE6EB'},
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
  authScreen:{flex:1,backgroundColor:'#102435',paddingHorizontal:18},authBrandArea:{alignItems:'center',paddingTop:35,paddingBottom:25},authLogo:{width:64,height:64,borderRadius:22,backgroundColor:'#FF8A24',alignItems:'center',justifyContent:'center',marginBottom:12},authLogoText:{fontSize:38,fontWeight:'900',color:'#082B35'},authBrand:{fontSize:29,fontWeight:'900',letterSpacing:3,color:'#FFFFFF'},authLead:{fontSize:13,color:'#B9D5D9',marginTop:7},authPanel:{backgroundColor:'#FFFFFF',borderRadius:27,padding:21,paddingBottom:30},authEyebrow:{color:'#118F83',fontSize:12,fontWeight:'900',textAlign:'right'},authHeading:{fontSize:27,fontWeight:'900',color:'#102A40',textAlign:'right',marginTop:6},authDescription:{fontSize:13,color:'#647789',textAlign:'right',marginTop:7,marginBottom:16},primaryButton:{backgroundColor:'#FF8A24',borderRadius:16,padding:17,alignItems:'center',justifyContent:'center',marginTop:13},primaryButtonText:{fontSize:15,fontWeight:'900',color:'#10264B'},secondaryButton:{backgroundColor:'#FFF1E4',borderWidth:1,borderColor:'#FFD8B8',borderRadius:15,padding:15,alignItems:'center',marginTop:13},secondaryButtonText:{fontSize:14,fontWeight:'900',color:'#C76612'},textAction:{alignItems:'center',padding:12},textActionText:{fontSize:13,fontWeight:'800',color:'#C76612'},authSwitch:{alignItems:'center',padding:15,marginTop:4},authSwitchText:{fontSize:13,fontWeight:'900',color:'#102A40'},
  homeTopBar:{position:'absolute',top:8,left:15,right:15,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},topBrandGroup:{flexDirection:'row',alignItems:'center',gap:10},brandMark:{width:43,height:43,borderRadius:15,backgroundColor:'#FF8A24',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#FFFFFF'},brandMarkText:{fontSize:25,fontWeight:'900',color:'#082B35'},topBrand:{fontSize:19,fontWeight:'900',color:'#FFFFFF',letterSpacing:2,textShadowColor:'#102435',textShadowRadius:8},topBrandSub:{fontSize:10,fontWeight:'700',color:'#E0F4F2',textShadowColor:'#102435',textShadowRadius:8,marginTop:1},profileButton:{width:44,height:44,borderRadius:16,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#FF8A24'},profileImage:{width:40,height:40,borderRadius:14},profileInitial:{fontSize:21},mapHintPill:{position:'absolute',top:64,alignSelf:'center',flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'rgba(8,29,43,0.88)',paddingHorizontal:15,paddingVertical:9,borderRadius:22,borderWidth:1,borderColor:'rgba(255,255,255,0.2)'},liveDot:{width:7,height:7,borderRadius:4,backgroundColor:'#29D6B9'},mapHintText:{fontSize:11,fontWeight:'800',color:'#FFFFFF'},
  bottomSheet:{position:'absolute',left:0,right:0,bottom:0,backgroundColor:'#FFFFFF',borderTopLeftRadius:27,borderTopRightRadius:27,paddingTop:9,shadowColor:'#001522',shadowOpacity:0.22,shadowRadius:18,shadowOffset:{width:0,height:-5},elevation:18},sheetHandleTouch:{alignItems:'center',paddingBottom:5},sheetHandle:{width:43,height:5,borderRadius:3,backgroundColor:'#D5E1E5',alignSelf:'center',marginBottom:5},sheetHandleHint:{fontSize:10,color:'#82929A',fontWeight:'700',marginBottom:4},sheetContent:{paddingHorizontal:18,paddingBottom:26},sheetHeadingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:15},sheetTitle:{fontSize:22,fontWeight:'900',color:'#102A40',textAlign:'right'},sheetSubtitle:{fontSize:12,color:'#70818C',textAlign:'right',marginTop:4},logoutMini:{paddingHorizontal:13,paddingVertical:8,borderRadius:12,backgroundColor:'#F0F5F6'},logoutMiniText:{fontSize:11,fontWeight:'900',color:'#60727D'},sectionLabel:{fontSize:14,fontWeight:'900',color:'#18384A',textAlign:'right',marginTop:15,marginBottom:9},
  serviceRow:{flexDirection:'row',gap:10},serviceOption:{flex:1,borderWidth:1.5,borderColor:'#E1EAED',borderRadius:17,padding:13,alignItems:'center',backgroundColor:'#F8FAFB'},serviceOptionActive:{backgroundColor:'#FFF1E4',borderColor:'#FF8A24'},serviceEmoji:{fontSize:25,marginBottom:5},serviceTitle:{fontSize:13,fontWeight:'900',color:'#243F4E'},serviceTitleActive:{color:'#C76612'},serviceCaption:{fontSize:10,color:'#82929B',marginTop:3},
  routeFields:{flexDirection:'row',alignItems:'stretch'},routeRail:{width:24,alignItems:'center',paddingTop:17},pickupDot:{width:12,height:12,borderRadius:6,backgroundColor:'#1CB89F',borderWidth:2,borderColor:'#D9F5EF'},routeDash:{height:45,width:2,borderStyle:'dashed',borderWidth:1,borderColor:'#B8C9CF',marginVertical:4},dropoffDot:{width:12,height:12,borderRadius:3,backgroundColor:'#F28B50',transform:[{rotate:'45deg'}]},routeInputs:{flex:1,gap:9},addressPanel:{borderWidth:1,borderColor:'#E4ECEF',backgroundColor:'#F9FBFC',borderRadius:15,padding:12},addressPanelTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},addressLabel:{fontSize:11,fontWeight:'900',color:'#667A85',textAlign:'right'},autoBadge:{fontSize:9,fontWeight:'900',color:'#07877D',backgroundColor:'#DDF7F1',paddingHorizontal:8,paddingVertical:4,borderRadius:9},addressValue:{fontSize:13,fontWeight:'800',color:'#18384A',textAlign:'right',marginTop:7},locationLink:{alignSelf:'flex-end',marginTop:7,paddingVertical:3},locationLinkText:{fontSize:11,fontWeight:'900',color:'#118F83'},destinationInput:{fontSize:13,color:'#18384A',textAlign:'right',paddingVertical:9,paddingHorizontal:0},detailsInput:{borderWidth:1,borderColor:'#E1EAED',borderRadius:14,padding:13,minHeight:75,textAlignVertical:'top',backgroundColor:'#FAFCFC'},fieldHint:{fontSize:11,color:'#72858F',textAlign:'right',marginTop:5},mapSelectRow:{flexDirection:'row',gap:8,marginTop:10},mapSelectButton:{flex:1,borderRadius:12,paddingVertical:10,paddingHorizontal:7,alignItems:'center',backgroundColor:'#F1F5F6',borderWidth:1,borderColor:'#E2EAED'},mapSelectActive:{backgroundColor:'#FFF1E4',borderColor:'#FFD8B8'},mapSelectText:{fontSize:10,fontWeight:'800',color:'#617680'},mapSelectTextActive:{color:'#C76612'},optionalText:{fontSize:10,color:'#95A3AA',fontWeight:'500'},
  fareSummary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:'#FFF3E6',borderWidth:1,borderColor:'#FFD9B8',borderRadius:17,padding:15,marginTop:17},fareSummaryCaption:{fontSize:11,color:'#557B78',fontWeight:'700'},fareSummaryPrice:{fontSize:23,fontWeight:'900',color:'#A94D08',marginTop:4},fareSummaryIcon:{fontSize:14,fontWeight:'900',color:'#C76612',backgroundColor:'#FFE3C7',padding:12,borderRadius:13},sheetFootnote:{fontSize:10,color:'#91A0A7',textAlign:'center',marginTop:12},
  tripStatusCard:{backgroundColor:'#F1FAF8',borderWidth:1,borderColor:'#CBEDE6',borderRadius:17,padding:14,marginBottom:13},tripStatusHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},tripStatusTitle:{fontSize:14,fontWeight:'900',color:'#123E43',textAlign:'right'},statusLive:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:'#DDF7EF',paddingHorizontal:9,paddingVertical:5,borderRadius:12},statusLiveText:{fontSize:10,fontWeight:'900',color:'#087F64'},tripStatusText:{fontSize:12,fontWeight:'800',color:'#345A5C',textAlign:'right',marginTop:8},trackingLoading:{height:90,alignItems:'center',justifyContent:'center',gap:8},captainRow:{flexDirection:'row',alignItems:'center',gap:10,marginTop:12},captainPhoto:{width:45,height:45,borderRadius:23},captainName:{fontSize:13,fontWeight:'900',color:'#173D43',textAlign:'right'},cancelAction:{backgroundColor:'#FFF0EF',borderWidth:1,borderColor:'#F3C4C0',borderRadius:12,padding:12,alignItems:'center',marginTop:10},cancelActionText:{fontSize:13,fontWeight:'900',color:'#B83D35'},ratingStars:{flexDirection:'row',justifyContent:'center',gap:10,marginVertical:10},ratingStar:{fontSize:32},adminScreen:{flexGrow:1,backgroundColor:'#F1F6F7',padding:16,paddingTop:24},adminTop:{backgroundColor:'#102A40',borderRadius:20,padding:20,marginBottom:14},adminBrand:{fontSize:22,fontWeight:'900',letterSpacing:2,color:'#FFFFFF',textAlign:'right'},adminSub:{fontSize:13,color:'#BCE9E4',textAlign:'right',marginTop:4},signOutWide:{backgroundColor:'#FFFFFF',borderRadius:14,padding:13,alignItems:'center'}

});
