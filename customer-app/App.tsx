import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Platform, Pressable,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { WebView } from 'react-native-webview';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';

type Point = { lat: number; lng: number };
type Suggestion = { label: string; lat: number; lng: number };
type Quote = { distance_km: number; delivery_fee: number; base_fare: number; price_per_km: number; minimum_fee: number; order_type: string };
type Order = { id: string; status: string; delivery_fee?: number; distance_km?: number; created_at?: string; cancellation_reason?: string; pickup_address?: string; dropoff_address?: string; order_type?: string };
type Captain = { full_name?: string; phone?: string; avatar_url?: string; rating?: number; vehicle_type?: string } | null;

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true, shouldShowBanner: true, shouldShowList: true }) });

const C = { navy:'#102B3F', navy2:'#183C52', orange:'#FF784F', cream:'#F7F8FA', white:'#FFFFFF', ink:'#152B3A', muted:'#788894', line:'#E5EAEE', green:'#15966C', red:'#D94B4B' };
const MAP_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>*{box-sizing:border-box}html,body,#map{height:100%;width:100%;margin:0;background:#e9eef0} .leaflet-control-attribution{font-size:8px!important}.pin{width:18px;height:18px;border:4px solid white;border-radius:50%;box-shadow:0 2px 8px #16344766}.pickup{background:#15966c}.drop{background:#ff784f}.captain{width:34px;height:34px;border-radius:50%;background:#102b3f;border:3px solid white;display:grid;place-items:center;color:white;font-size:17px;box-shadow:0 3px 10px #102b3f66}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>
const map=L.map('map',{zoomControl:true,preferCanvas:true}).setView([31.2001,29.9187],13);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
let pickup=null,drop=null,driver=null,markers=[],line=null;
const icon=(cls)=>L.divIcon({className:'',html:'<div class="pin '+cls+'"></div>',iconSize:[22,22],iconAnchor:[11,11]});
map.on('click',e=>{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'mapTap',lat:e.latlng.lat,lng:e.latlng.lng}));});
window.foriraCenter=()=>{const q=driver||pickup||drop;if(q)map.setView([q.lat,q.lng],16,{animate:true});else map.setView([31.2001,29.9187],13);};
window.setForiraPins=async(p,d,dr)=>{
 const oldKey=[pickup?.lat,pickup?.lng,drop?.lat,drop?.lng].join(',');
 pickup=p;drop=d;driver=dr;markers.forEach(m=>map.removeLayer(m));markers=[];
 if(line){map.removeLayer(line);line=null;}
 if(pickup)markers.push(L.marker([pickup.lat,pickup.lng],{icon:icon('pickup')}).addTo(map).bindPopup('نقطة الاستلام'));
 if(drop)markers.push(L.marker([drop.lat,drop.lng],{icon:icon('drop')}).addTo(map).bindPopup('نقطة التسليم'));
 if(driver)markers.push(L.marker([driver.lat,driver.lng],{icon:L.divIcon({className:'',html:'<div class="captain">🏍</div>',iconSize:[38,38],iconAnchor:[19,19]})}).addTo(map).bindPopup('موقع الكابتن'));
 if(pickup&&drop){
  try{const stops=driver?[driver.lng+','+driver.lat,pickup.lng+','+pickup.lat,drop.lng+','+drop.lat]:[pickup.lng+','+pickup.lat,drop.lng+','+drop.lat];
   const r=await fetch('https://router.project-osrm.org/route/v1/driving/'+stops.join(';')+'?overview=full&geometries=geojson');const j=await r.json();const coords=j.routes?.[0]?.geometry?.coordinates;
   if(coords?.length)line=L.geoJSON({type:'LineString',coordinates:coords},{style:{color:'#ff784f',weight:6,opacity:.95,lineCap:'round',lineJoin:'round'}}).addTo(map);
  }catch(e){}
 }
 const newKey=[pickup?.lat,pickup?.lng,drop?.lat,drop?.lng].join('');
 if(newKey!==oldKey){const bounds=[...(pickup?[[pickup.lat,pickup.lng]]:[]),...(drop?[[drop.lat,drop.lng]]:[])];
  if(bounds.length>1)map.fitBounds(bounds,{padding:[48,48],maxZoom:15});else if(bounds.length===1)map.setView(bounds[0],16);
 }
};
setTimeout(()=>map.invalidateSize(),350);</script></body></html>`;

function normalizeEgyptianPhone(raw: string) {
  const ascii = raw.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  const digits = ascii.replace(/\D/g,'');
  let national = digits;
  if (digits.startsWith('0020')) national = digits.slice(4);
  else if (digits.startsWith('20')) national = digits.slice(2);
  else if (digits.startsWith('0')) national = digits.slice(1);
  return /^1[0125]\d{8}$/.test(national) ? '+20' + national : '';
}
const money = (n?: number) => Number.isFinite(Number(n)) ? Math.ceil(Number(n)).toLocaleString('en-US') + ' ج.م' : '—';
const statusLabel: Record<string,string> = {pending:'بانتظار كابتن',accepted:'الكابتن قبل الطلب',arrived_pickup:'الكابتن وصل للاستلام',picked_up:'تم استلام الطلب',arrived_dropoff:'وصلنا لوجهة التسليم',delivered:'مكتمل',cancelled:'ملغي'};

function Btn({title,onPress,kind='primary',disabled=false}:any){
 return <Pressable onPress={onPress} disabled={disabled} style={[styles.btn,kind==='secondary'&&styles.btnSecondary,kind==='ghost'&&styles.btnGhost,disabled&&{opacity:.5}]}>
  {disabled?<ActivityIndicator color={kind==='primary'?'white':C.navy}/>:<Text style={[styles.btnText,kind!=='primary'&&{color:C.navy}]}>{title}</Text>}
 </Pressable>;
}
function Field({label,value,onChangeText,placeholder,keyboardType,secureTextEntry,multiline}:any){
 return <View style={styles.fieldWrap}><Text style={styles.fieldLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#9AA7AF" keyboardType={keyboardType||'default'} secureTextEntry={secureTextEntry} multiline={multiline} textAlign="right" style={[styles.input,multiline&&{height:84,textAlignVertical:'top'}]}/></View>;
}

export default function App(){
 const [session,setSession]=useState<Session|null>(null);
 const [ready,setReady]=useState(false);
 const [authMode,setAuthMode]=useState<'login'|'signup'>('login');
 const [method,setMethod]=useState<'phone'|'email'>('phone');
 const [name,setName]=useState('');
 const [phone,setPhone]=useState('');
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [otp,setOtp]=useState('');
 const [otpPending,setOtpPending]=useState(false);
 const [busy,setBusy]=useState(false);
 const [screen,setScreen]=useState<'home'|'trips'|'profile'>('home');
 const [pickup,setPickup]=useState('');
 const [dropoff,setDropoff]=useState('');
 const [pickupPoint,setPickupPoint]=useState<Point|null>(null);
 const [dropoffPoint,setDropoffPoint]=useState<Point|null>(null);
 const [mapTarget,setMapTarget]=useState<'pickup'|'dropoff'>('pickup');
 const [suggestions,setSuggestions]=useState<Suggestion[]>([]);
 const [suggestionTarget,setSuggestionTarget]=useState<'pickup'|'dropoff'|null>(null);
 const [suggestionBusy,setSuggestionBusy]=useState(false);
 const [locationBusy,setLocationBusy]=useState(false);
 const [details,setDetails]=useState('');
 const [orderType,setOrderType]=useState<'package'|'passenger'>('package');
 const [quote,setQuote]=useState<Quote|null>(null);
 const [quoteBusy,setQuoteBusy]=useState(false);
 const [orderBusy,setOrderBusy]=useState(false);
 const [activeOrder,setActiveOrder]=useState<Order|null>(null);
 const [captain,setCaptain]=useState<Captain>(null);
 const [driverPoint,setDriverPoint]=useState<Point|null>(null);
 const [history,setHistory]=useState<Order[]>([]);
 const [avatar,setAvatar]=useState<string|null>(null);
 const [rating,setRating]=useState(5);
 const [ratingSent,setRatingSent]=useState(false);
 const [profileName,setProfileName]=useState('');
 const [chatOpen,setChatOpen]=useState(false);
 const [chatMessages,setChatMessages]=useState<any[]>([]);
 const [chatText,setChatText]=useState('');
 const [chatBusy,setChatBusy]=useState(false);
 const previousStatus=useRef<string|null>(null);
 const previousMessageCount=useRef(0);
 const mapRef=useRef<WebView>(null);
 const searchTimer=useRef<any>(null);

 useEffect(()=>{
  if(!supabase){setReady(true);return;}
  supabase.auth.getSession().then(({data})=>{setSession(data.session);setReady(true);});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));
  return ()=>subscription.unsubscribe();
 },[]);

 useEffect(()=>{
  if(!session||!supabase)return;
  let live=true;
  supabase.from('delivery_orders').select('id,status,delivery_fee,distance_km,created_at,cancellation_reason,pickup_address,dropoff_address,order_type').eq('customer_id',session.user.id).in('status',['pending','accepted','arrived_pickup','picked_up','arrived_dropoff']).order('created_at',{ascending:false}).limit(1).maybeSingle().then(({data})=>{if(live&&data)setActiveOrder(data as Order);});
  return ()=>{live=false;};
 },[session]);

 useEffect(()=>{
  if(!session||!supabase)return;
  let live=true;
  Notifications.requestPermissionsAsync().catch(()=>{});
  supabase.from('profiles').select('full_name,avatar_url').eq('id',session.user.id).maybeSingle().then(({data})=>{
   if(!live)return;setAvatar(data?.avatar_url||null);setProfileName(data?.full_name||session.user.user_metadata?.full_name||'');
  });
  return ()=>{live=false;};
 },[session]);

 const syncMap=useCallback(()=>{
  mapRef.current?.injectJavaScript(`window.setForiraPins(${JSON.stringify(pickupPoint)},${JSON.stringify(dropoffPoint)},${JSON.stringify(driverPoint)});true;`);
 },[pickupPoint,dropoffPoint,driverPoint]);
 useEffect(()=>{syncMap();},[syncMap]);

 const useCurrentLocation=useCallback(async()=>{
  setLocationBusy(true);
  try{
   const perm=await Location.requestForegroundPermissionsAsync();
   if(!perm.granted)throw new Error('اسمح للتطبيق باستخدام الموقع أو حدد مكانك على الخريطة.');
   const pos=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
   const p={lat:pos.coords.latitude,lng:pos.coords.longitude};
   if(p.lat<30.9||p.lat>31.4||p.lng<29.7||p.lng>30.2)throw new Error('موقعك الحالي خارج نطاق الخدمة في الإسكندرية.');
   setPickupPoint(p);setMapTarget('dropoff');
   const rev=await Location.reverseGeocodeAsync({latitude:p.lat,longitude:p.lng});
   const x=rev[0];setPickup([x?.name,x?.street,x?.district,x?.city].filter(Boolean).join('، ')||'موقعي الحالي');
  }catch(e:any){Alert.alert('تعذر تحديد الموقع',e?.message||'حاول مرة أخرى');}
  finally{setLocationBusy(false);}
 },[]);

 useEffect(()=>{if(session&&!pickupPoint)void useCurrentLocation();},[session,pickupPoint,useCurrentLocation]);

 const onAddressChange=(kind:'pickup'|'dropoff',value:string)=>{
  if(kind==='pickup'){setPickup(value);setPickupPoint(null);}else{setDropoff(value);setDropoffPoint(null);}
  setQuote(null);setSuggestionTarget(kind);
  if(searchTimer.current)clearTimeout(searchTimer.current);
  if(value.trim().length<3){setSuggestions([]);return;}
  searchTimer.current=setTimeout(async()=>{
   if(!supabase)return;setSuggestionBusy(true);
   try{const {data,error}=await supabase.functions.invoke('address-suggest',{body:{query:value.trim()}});
    if(error)throw error;setSuggestions((data?.suggestions||[]).slice(0,5));
   }catch(e){setSuggestions([]);}finally{setSuggestionBusy(false);}
  },450);
 };
 const chooseSuggestion=(item:Suggestion)=>{
  if(suggestionTarget==='pickup'){setPickup(item.label);setPickupPoint({lat:item.lat,lng:item.lng});}
  else{setDropoff(item.label);setDropoffPoint({lat:item.lat,lng:item.lng});}
  setSuggestions([]);setSuggestionTarget(null);setQuote(null);
 };

 const auth=async()=>{
  if(!supabase){Alert.alert('إعداد ناقص','تعذر الاتصال بقاعدة البيانات.');return;}
  const cleanPhone=normalizeEgyptianPhone(phone),cleanEmail=email.trim().toLowerCase();
  if(password.length<6){Alert.alert('كلمة المرور','اكتب 6 أحرف على الأقل.');return;}
  if(method==='phone'&&!cleanPhone){Alert.alert('رقم الموبايل','اكتب رقم مصري صحيح مثل 01012345678.');return;}
  if(method==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)){Alert.alert('البريد الإلكتروني','اكتب بريدًا صحيحًا.');return;}
  setBusy(true);
  try{
   if(authMode==='signup'){
    const credentials=method==='phone'?{phone:cleanPhone,password}:{email:cleanEmail,password};
    const {data,error}=await supabase.auth.signUp({...credentials,options:{data:{full_name:name.trim(),role:'customer'}}});
    if(error)throw error;
    if(data.session){Alert.alert('أهلاً بيك في فوريرا','تم إنشاء حسابك.');}
    else if(method==='phone'){setOtpPending(true);Alert.alert('تأكيد رقمك','اكتب كود SMS المرسل إلى موبايلك.');}
    else{Alert.alert('تأكيد البريد','افتح رسالة التأكيد ثم ارجع لتسجيل الدخول.');setAuthMode('login');}
   }else{
    const {error}=await supabase.auth.signInWithPassword(method==='phone'?{phone:cleanPhone,password}:{email:cleanEmail,password});
    if(error)throw error;
   }
  }catch(e:any){Alert.alert('تعذر تسجيل الدخول',e?.message||'راجع البيانات وحاول مرة أخرى.');}
  finally{setBusy(false);}
 };
 const verifyOtp=async()=>{
  if(!supabase)return;const clean=normalizeEgyptianPhone(phone);
  if(!/^\d{6}$/.test(otp.trim())){Alert.alert('كود التأكيد','اكتب 6 أرقام.');return;}
  setBusy(true);try{const {error}=await supabase.auth.verifyOtp({phone:clean,token:otp.trim(),type:'sms'});if(error)throw error;setOtpPending(false);setOtp('');}
  catch(e:any){Alert.alert('تعذر تأكيد الرقم',e?.message||'راجع الكود.');}finally{setBusy(false);}
 };

 const getQuote=async()=>{
  if(!supabase||!session)return Alert.alert('سجّل الدخول أولاً','');
  if(!pickupPoint||!dropoffPoint||!pickup.trim()||!dropoff.trim())return Alert.alert('حدد العنوانين','اكتب كل عنوان واختره من الاقتراحات أو اضغط على الخريطة.');
  setQuoteBusy(true);
  try{
   const {data,error}=await supabase.functions.invoke('create-order',{body:{pickup_address:pickup.trim(),dropoff_address:dropoff.trim(),order_type:orderType,package_description:orderType==='passenger'?'توصيل شخص واحد':details.trim(),pickup_lat:pickupPoint.lat,pickup_lng:pickupPoint.lng,dropoff_lat:dropoffPoint.lat,dropoff_lng:dropoffPoint.lng,quote_only:true}});
   if(error)throw error;if(!data?.quote)throw new Error(data?.error||'تعذر حساب السعر.');
   setQuote(data.quote);
  }catch(e:any){setQuote(null);Alert.alert('حساب السعر',e?.message||'راجع العنوانين.');}
  finally{setQuoteBusy(false);}
 };
 const createOrder=async()=>{
  if(!supabase||!quote||!pickupPoint||!dropoffPoint)return;
  setOrderBusy(true);
  try{
   const {data,error}=await supabase.functions.invoke('create-order',{body:{pickup_address:pickup.trim(),dropoff_address:dropoff.trim(),order_type:orderType,package_description:orderType==='passenger'?'توصيل شخص واحد':details.trim(),pickup_lat:pickupPoint.lat,pickup_lng:pickupPoint.lng,dropoff_lat:dropoffPoint.lat,dropoff_lng:dropoffPoint.lng,expected_delivery_fee:quote.delivery_fee,expected_distance_km:quote.distance_km}});
   if(error)throw error;if(!data?.order?.id)throw new Error(data?.error||'لم يتم إنشاء الطلب.');
   setActiveOrder(data.order);setCaptain(null);setDriverPoint(null);setRatingSent(false);previousStatus.current='pending';previousMessageCount.current=0;
   Alert.alert('تم إرسال طلبك',`السعر النهائي: ${money(data.order.delivery_fee)}`);
  }catch(e:any){Alert.alert('تعذر إنشاء الطلب',e?.message||'حاول مرة أخرى.');}
  finally{setOrderBusy(false);}
 };

 const refreshActive=useCallback(async()=>{
  if(!supabase||!session||!activeOrder?.id)return;
  const {data,error}=await supabase.from('delivery_orders').select('id,status,delivery_fee,distance_km,created_at,cancellation_reason,pickup_address,dropoff_address,order_type').eq('id',activeOrder.id).maybeSingle();
  if(error||!data)return;
  if(previousStatus.current && previousStatus.current!==data.status){
   const labels:Record<string,string>={accepted:'الكابتن قبل طلبك',arrived_pickup:'الكابتن وصل لمكان الاستلام',picked_up:'الكابتن استلم الطلب وبدأ الرحلة',arrived_dropoff:'الكابتن وصل لوجهة التسليم',delivered:'تم توصيل طلبك بنجاح',cancelled:'تم إلغاء الطلب'};
   const title=labels[data.status];
   if(title)void Notifications.scheduleNotificationAsync({content:{title:'فوريرا',body:title,sound:'default'},trigger:null});
  }
  previousStatus.current=data.status;
  setActiveOrder(data as Order);
  if(['accepted','arrived_pickup','picked_up','arrived_dropoff'].includes(data.status)){
   const [contact,loc]=await Promise.all([
    supabase.rpc('forira_get_order_contact',{p_order_id:activeOrder.id}),
    supabase.rpc('forira_get_order_driver_location',{p_order_id:activeOrder.id})
   ]);
   setCaptain(contact.data?({full_name:contact.data.name,phone:contact.data.phone,avatar_url:contact.data.photo_url,rating:contact.data.average_rating} as Captain):null);
   const raw=Array.isArray(loc.data)?loc.data[0]:loc.data;
   const lat=Number(raw?.lat??raw?.latitude),lng=Number(raw?.lng??raw?.longitude);
   if(Number.isFinite(lat)&&Number.isFinite(lng))setDriverPoint({lat,lng});
  }else{setCaptain(null);setDriverPoint(null);}
 },[session,activeOrder?.id]);
 useEffect(()=>{
  if(!activeOrder?.id)return;void refreshActive();
  const timer=setInterval(()=>void refreshActive(),5000);
  return ()=>clearInterval(timer);
 },[activeOrder?.id,refreshActive]);

 const loadChat=useCallback(async()=>{
  if(!supabase||!session||!activeOrder?.id)return;
  const {data,error}=await supabase.from('order_chat_messages').select('id,order_id,sender_id,message,created_at').eq('order_id',activeOrder.id).order('created_at',{ascending:true}).limit(100);
  if(!error){
   const rows=data||[];
   const incoming=rows.filter((m:any)=>m.sender_id!==session.user.id);
   if(incoming.length>previousMessageCount.current && previousMessageCount.current>0){
    void Notifications.scheduleNotificationAsync({content:{title:'رسالة جديدة من الكابتن',body:incoming[incoming.length-1]?.message||'افتح المحادثة للرد',sound:'default'},trigger:null});
   }
   previousMessageCount.current=incoming.length;
   setChatMessages(rows);
  }
 },[session,activeOrder?.id]);
 useEffect(()=>{
  if(!chatOpen||!activeOrder?.id||!['accepted','arrived_pickup','picked_up','arrived_dropoff'].includes(activeOrder.status))return;
  void loadChat();const timer=setInterval(()=>void loadChat(),3000);
  return ()=>clearInterval(timer);
 },[chatOpen,activeOrder?.id,activeOrder?.status,loadChat]);
 const sendChat=async()=>{
  const message=chatText.trim();if(!message||!supabase||!session||!activeOrder?.id||chatBusy)return;
  setChatBusy(true);
  try{const {error}=await supabase.from('order_chat_messages').insert({order_id:activeOrder.id,sender_id:session.user.id,message});if(error)throw error;setChatText('');await loadChat();}
  catch(e:any){Alert.alert('تعذر إرسال الرسالة',e?.message||'حاول مرة أخرى.');}
  finally{setChatBusy(false);}
 };
 const loadHistory=async()=>{
  if(!supabase||!session)return;
  const {data,error}=await supabase.from('delivery_orders').select('id,status,delivery_fee,distance_km,created_at,pickup_address,dropoff_address,order_type').eq('customer_id',session.user.id).order('created_at',{ascending:false}).limit(40);
  if(error)Alert.alert('سجل الرحلات',error.message);else setHistory((data||[]) as Order[]);
 };
 useEffect(()=>{if(screen==='trips')void loadHistory();},[screen,session]);

 const cancelOrder=async()=>{
  if(!supabase||!activeOrder?.id||activeOrder.status!=='pending')return;
  const client=supabase;
  Alert.alert('إلغاء الطلب','متأكد إنك عايز تلغي الطلب؟',[{text:'رجوع',style:'cancel'},{text:'إلغاء',style:'destructive',onPress:async()=>{
   setBusy(true);try{const {data,error}=await client.rpc('forira_cancel_pending_order',{p_order_id:activeOrder.id});if(error)throw error;if(data!==true)throw new Error('الكابتن قبل الطلب بالفعل أو لا يمكن إلغاؤه الآن.');setActiveOrder({...activeOrder,status:'cancelled'});}
   catch(e:any){Alert.alert('تعذر الإلغاء',e?.message||'حاول مرة أخرى.');}finally{setBusy(false);}
  }}]);
 };
 const rateCaptain=async()=>{
  if(!supabase||!activeOrder?.id)return;setBusy(true);
  try{const {error}=await supabase.rpc('forira_rate_driver',{p_order_id:activeOrder.id,p_rating:rating,p_comment:null});if(error)throw error;setRatingSent(true);Alert.alert('شكرًا ليك','تم تسجيل تقييم الكابتن.');}
  catch(e:any){Alert.alert('تعذر إرسال التقييم',e?.message||'حاول مرة أخرى.');}finally{setBusy(false);}
 };
 const changePhoto=async()=>{
  if(!supabase||!session)return;setBusy(true);
  try{
   const perm=await ImagePicker.requestMediaLibraryPermissionsAsync();if(!perm.granted)throw new Error('اسمح بالوصول إلى الصور أولاً.');
   const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:.8});
   if(result.canceled||!result.assets[0]?.uri)return;
   const response=await fetch(result.assets[0].uri);const blob=await response.blob();
   if(blob.size>5*1024*1024)throw new Error('الصورة أكبر من 5 ميجابايت.');
   const path=session.user.id+'/customer-'+Date.now()+'.jpg';
   const {error:upErr}=await supabase.storage.from('forira-driver-photos').upload(path,blob,{contentType:'image/jpeg',upsert:false});if(upErr)throw upErr;
   const {data}=supabase.storage.from('forira-driver-photos').getPublicUrl(path);
   const {error}=await supabase.rpc('forira_set_customer_avatar',{p_avatar_url:data.publicUrl});if(error)throw error;
   setAvatar(data.publicUrl);Alert.alert('تم تحديث الصورة','صورتك الشخصية اتحدثت.');
  }catch(e:any){Alert.alert('الصورة الشخصية',e?.message||'حاول مرة أخرى.');}finally{setBusy(false);}
 };

 if(!ready)return <View style={styles.loading}><ActivityIndicator size="large" color={C.orange}/></View>;
 if(!session)return <SafeAreaView style={styles.authPage}><StatusBar barStyle="light-content" backgroundColor={C.navy}/><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}><ScrollView contentContainerStyle={styles.authContent}>
  <View style={styles.brandMark}><Text style={{fontSize:34}}>🏍️</Text></View><Text style={styles.brand}>FORIRA</Text><Text style={styles.authSub}>مشوارك وتوصيلك… أسهل وأسرع</Text>
  <View style={styles.authCard}><Text style={styles.authTitle}>{otpPending?'تأكيد رقم الموبايل':authMode==='signup'?'إنشاء حساب جديد':'أهلاً بيك من جديد'}</Text>
   {otpPending?<><Field label="كود SMS" value={otp} onChangeText={setOtp} keyboardType="number-pad" placeholder="••••••"/><Btn title="تأكيد الرقم" onPress={verifyOtp} disabled={busy}/></>:<>
    <View style={styles.switchRow}><Pressable onPress={()=>setMethod('phone')} style={[styles.switchItem,method==='phone'&&styles.switchActive]}><Text style={[styles.switchText,method==='phone'&&styles.switchTextActive]}>رقم الموبايل</Text></Pressable><Pressable onPress={()=>setMethod('email')} style={[styles.switchItem,method==='email'&&styles.switchActive]}><Text style={[styles.switchText,method==='email'&&styles.switchTextActive]}>البريد الإلكتروني</Text></Pressable></View>
    {authMode==='signup'&&<Field label="الاسم بالكامل" value={name} onChangeText={setName} placeholder="اسمك"/ >}
    {method==='phone'?<Field label="رقم الموبايل المصري" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="01012345678"/>:<Field label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="name@example.com"/>}
    <Field label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry placeholder="6 أحرف على الأقل"/>
    <Btn title={busy?'جاري التنفيذ…':authMode==='signup'?'إنشاء حساب':'تسجيل الدخول'} onPress={auth} disabled={busy}/>
    <Pressable onPress={()=>setAuthMode(authMode==='signup'?'login':'signup')} style={{padding:14}}><Text style={styles.authLink}>{authMode==='signup'?'عندك حساب؟ سجّل دخولك':'مستخدم جديد؟ أنشئ حساب'}</Text></Pressable>
   </>}
  </View><Text style={styles.authFoot}>خدمة فوريرا متاحة داخل الإسكندرية</Text>
 </ScrollView></KeyboardAvoidingView></SafeAreaView>;

 return <SafeAreaView style={styles.page}><StatusBar barStyle="dark-content" backgroundColor={C.cream}/>
  <View style={styles.topBar}><View><Text style={styles.topEyebrow}>أهلاً بيك في</Text><Text style={styles.topBrand}>FORIRA <Text style={{color:C.orange}}>●</Text></Text></View><Pressable onPress={()=>setScreen('profile')} style={styles.avatarSmall}>{avatar?<Image source={{uri:avatar}} style={styles.avatarImage}/>:<Text style={{fontSize:20}}>👤</Text>}</Pressable></View>
  {screen==='home'?<ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:110}}>
   <View style={styles.hero}><Text style={styles.heroTitle}>رايح فين النهارده؟</Text><Text style={styles.heroSub}>حدد مكان الاستلام والتسليم واحنا علينا الباقي</Text><View style={styles.heroPill}><Text style={styles.heroPillText}>الإسكندرية • دفع كاش</Text></View></View>
   <View style={styles.mapCard}><View style={styles.mapHeader}><Text style={styles.sectionTitle}>حدد موقعك على الخريطة</Text><Pressable onPress={()=>void useCurrentLocation()}><Text style={styles.linkText}>موقعي الحالي ↗</Text></Pressable></View><View style={styles.mapBox}><WebView ref={mapRef} originWhitelist={['*']} source={{html:MAP_HTML}} javaScriptEnabled domStorageEnabled onLoadEnd={syncMap} onMessage={e=>{try{const m=JSON.parse(e.nativeEvent.data);if(m.type!=='mapTap')return;const p={lat:Number(m.lat),lng:Number(m.lng)};if(p.lat<30.9||p.lat>31.4||p.lng<29.7||p.lng>30.2){Alert.alert('خارج نطاق الخدمة','اختار مكان داخل الإسكندرية.');return;}if(mapTarget==='pickup')setPickupPoint(p);else setDropoffPoint(p);setQuote(null);void Location.reverseGeocodeAsync({latitude:p.lat,longitude:p.lng}).then(r=>{const a=r[0];const label=[a?.name,a?.street,a?.district,a?.city].filter(Boolean).join('، ')||'موقع محدد على الخريطة';if(mapTarget==='pickup')setPickup(label);else setDropoff(label);}).catch(()=>{if(mapTarget==='pickup')setPickup('موقع محدد على الخريطة');else setDropoff('موقع محدد على الخريطة');});}catch{}}}/></View><View style={styles.mapTools}><Pressable onPress={()=>setMapTarget('pickup')} style={[styles.mapTool,mapTarget==='pickup'&&styles.mapToolActive]}><Text style={styles.mapToolText}>● الاستلام</Text></Pressable><Pressable onPress={()=>setMapTarget('dropoff')} style={[styles.mapTool,mapTarget==='dropoff'&&styles.mapToolActive]}><Text style={styles.mapToolText}>◆ التسليم</Text></Pressable><Pressable onPress={()=>mapRef.current?.injectJavaScript('window.foriraCenter();true;')} style={styles.mapTool}><Text style={styles.mapToolText}>◎ توسيط</Text></Pressable><Pressable onPress={()=>void useCurrentLocation()} style={styles.mapTool}><Text style={styles.mapToolText}>⌖ موقعي</Text></Pressable></View><View style={styles.mapHint}><Text style={styles.mapHintText}>{mapTarget==='pickup'?'حرّك الخريطة واضغط لتحديد مكان الاستلام':'حرّك الخريطة واضغط لتحديد مكان التسليم'} • استخدم أزرار التكبير والتصغير</Text></View></View>
   <View style={styles.formCard}><Text style={styles.sectionTitle}>تفاصيل الطلب</Text>
    <View style={styles.targetRow}><Pressable onPress={()=>setMapTarget('pickup')} style={[styles.targetBtn,mapTarget==='pickup'&&styles.targetSelected]}><Text style={[styles.targetText,mapTarget==='pickup'&&styles.targetTextSelected]}>● تحديد الاستلام</Text></Pressable><Pressable onPress={()=>setMapTarget('dropoff')} style={[styles.targetBtn,mapTarget==='dropoff'&&styles.targetSelected]}><Text style={[styles.targetText,mapTarget==='dropoff'&&styles.targetTextSelected]}>◆ تحديد التسليم</Text></Pressable></View>
    <View style={styles.addressWrap}><Field label="مكان الاستلام" value={pickup} onChangeText={(v:string)=>onAddressChange('pickup',v)} placeholder="اكتب عنوان الاستلام"/>{suggestionTarget==='pickup'&&(suggestionBusy?<ActivityIndicator color={C.orange}/>:suggestions.map((s,i)=><Pressable key={i} onPress={()=>chooseSuggestion(s)} style={styles.suggestion}><Text style={styles.suggestionText}>{s.label}</Text></Pressable>))}</View>
    <View style={styles.addressWrap}><Field label="مكان التسليم" value={dropoff} onChangeText={(v:string)=>onAddressChange('dropoff',v)} placeholder="اكتب عنوان التسليم"/>{suggestionTarget==='dropoff'&&(suggestionBusy?<ActivityIndicator color={C.orange}/>:suggestions.map((s,i)=><Pressable key={i} onPress={()=>chooseSuggestion(s)} style={styles.suggestion}><Text style={styles.suggestionText}>{s.label}</Text></Pressable>))}</View>
    <Text style={[styles.fieldLabel,{marginTop:12}]}>نوع الخدمة</Text><View style={styles.targetRow}><Pressable onPress={()=>{setOrderType('package');setQuote(null);}} style={[styles.targetBtn,orderType==='package'&&styles.targetSelected]}><Text style={[styles.targetText,orderType==='package'&&styles.targetTextSelected]}>توصيل طرد</Text></Pressable><Pressable onPress={()=>{setOrderType('passenger');setQuote(null);}} style={[styles.targetBtn,orderType==='passenger'&&styles.targetSelected]}><Text style={[styles.targetText,orderType==='passenger'&&styles.targetTextSelected]}>مشوار شخص</Text></Pressable></View>
    {orderType==='package'&&<Field label="تفاصيل إضافية (اختياري)" value={details} onChangeText={setDetails} placeholder="وصف الطلب أو ملاحظات للكابتن" multiline/>}
    <Btn title={quoteBusy?'جاري حساب المسافة والسعر…':'احسب السعر والمسافة'} onPress={getQuote} disabled={quoteBusy}/>
    {quote&&<View style={styles.quoteBox}><View><Text style={styles.quoteCaption}>السعر التقديري</Text><Text style={styles.quotePrice}>{money(quote.delivery_fee)}</Text></View><View style={{alignItems:'flex-end'}}><Text style={styles.quoteCaption}>المسافة</Text><Text style={styles.quoteDistance}>{Number(quote.distance_km).toFixed(2)} كم</Text></View></View>}
    <Text style={styles.tariff}>{quote?`التعريفة الحالية: بداية ${quote.base_fare} + ${quote.price_per_km} جنيه/كم • الحد الأدنى ${quote.minimum_fee} جنيه`:'احسب السعر لعرض التعريفة المعتمدة'}</Text>
    <Btn title={orderBusy?'جاري إرسال الطلب…':'أكد الطلب واطلب كابتن'} onPress={createOrder} disabled={!quote||orderBusy}/>
   </View>
   {activeOrder&&<View style={styles.activeCard}><Text style={styles.sectionTitle}>طلبك الحالي</Text><Text style={styles.orderStatus}>{statusLabel[activeOrder.status]||activeOrder.status}</Text><Text style={styles.muted}>رقم الطلب: {activeOrder.id.slice(0,8)}</Text><Text style={styles.orderPrice}>{money(activeOrder.delivery_fee)}</Text>
    {captain&&<View style={styles.captainRow}>{captain.avatar_url?<Image source={{uri:captain.avatar_url}} style={styles.captainAvatar}/>:<View style={styles.captainAvatar}><Text>🏍️</Text></View>}<View style={{flex:1}}><Text style={styles.captainName}>{captain.full_name||'كابتن فوريرا'}</Text><Text style={styles.muted}>⭐ {captain.rating??'—'} • {captain.vehicle_type||'موتوسيكل'}</Text></View>{captain.phone&&<Pressable onPress={()=>Linking.openURL('tel:'+captain.phone)} style={styles.callBtn}><Text style={{color:'white',fontWeight:'800'}}>اتصال</Text></Pressable>}</View>}
    {activeOrder.status==='pending'&&<Btn title="إلغاء الطلب" kind="secondary" onPress={cancelOrder}/>}
    {captain&&['accepted','arrived_pickup','picked_up','arrived_dropoff'].includes(activeOrder.status)&&<><Btn title={chatOpen?'إخفاء المحادثة':'محادثة الكابتن'} kind="secondary" onPress={()=>setChatOpen(!chatOpen)}/>{chatOpen&&<View style={styles.chatBox}><Text style={styles.fieldLabel}>المحادثة مع الكابتن</Text><ScrollView style={{maxHeight:210}} nestedScrollEnabled>{chatMessages.map(m=><View key={m.id} style={[styles.chatBubble,m.sender_id===session.user.id?styles.chatMine:styles.chatTheirs]}><Text style={[styles.chatMessage,m.sender_id===session.user.id&&{color:'white'}]}>{m.message}</Text><Text style={[styles.chatTime,m.sender_id===session.user.id&&{color:'#FFE2D8'}]}>{new Date(m.created_at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})}</Text></View>)}</ScrollView><View style={styles.chatComposer}><TextInput value={chatText} onChangeText={setChatText} placeholder="اكتب رسالتك للكابتن…" placeholderTextColor="#9AA7AF" textAlign="right" style={styles.chatInput}/><Pressable onPress={sendChat} disabled={chatBusy||!chatText.trim()} style={[styles.chatSend,(chatBusy||!chatText.trim())&&{opacity:.5}]}><Text style={{color:'white',fontWeight:'900'}}>إرسال</Text></Pressable></View></View>}</>}
    {activeOrder.status==='delivered'&&!ratingSent&&<View><Text style={styles.fieldLabel}>قيّم الكابتن</Text><View style={styles.stars}>{[1,2,3,4,5].map(n=><Pressable key={n} onPress={()=>setRating(n)}><Text style={{fontSize:30,color:n<=rating?'#F5A623':'#C9D1D7'}}>★</Text></Pressable>)}</View><Btn title="إرسال التقييم" onPress={rateCaptain}/></View>}
    {activeOrder.status==='cancelled'&&activeOrder.cancellation_reason==='no_captain_timeout'&&<Text style={styles.muted}>تم إلغاء الطلب تلقائيًا لعدم قبول أي كابتن خلال 10 دقائق.</Text>}
   </View>}
  </ScrollView>:screen==='trips'?<ScrollView contentContainerStyle={{padding:18,paddingBottom:110}}><Text style={styles.pageTitle}>رحلاتي</Text><Text style={styles.pageSub}>كل طلباتك السابقة والحالية</Text>{history.map(o=><View key={o.id} style={styles.historyCard}><View style={styles.historyTop}><Text style={styles.orderStatus}>{statusLabel[o.status]||o.status}</Text><Text style={styles.orderPrice}>{money(o.delivery_fee)}</Text></View><Text style={styles.historyAddress}>من: {o.pickup_address||'—'}</Text><Text style={styles.historyAddress}>إلى: {o.dropoff_address||'—'}</Text><Text style={styles.muted}>{o.created_at?new Date(o.created_at).toLocaleString('ar-EG'):''}</Text></View>)}</ScrollView>:<ScrollView contentContainerStyle={{padding:18,paddingBottom:110}}><Text style={styles.pageTitle}>حسابي</Text><View style={styles.profileCard}><Pressable onPress={changePhoto} style={styles.avatarLarge}>{avatar?<Image source={{uri:avatar}} style={styles.avatarLargeImage}/>:<Text style={{fontSize:34}}>👤</Text>}<View style={styles.cameraBadge}><Text style={{color:'white'}}>✎</Text></View></Pressable><Text style={styles.profileName}>{profileName||'عميل فوريرا'}</Text><Text style={styles.muted}>{session.user.email||session.user.phone||''}</Text><Btn title="تغيير الصورة الشخصية" kind="secondary" onPress={changePhoto} disabled={busy}/></View><View style={styles.profileCard}><Text style={styles.sectionTitle}>الدفع</Text><Text style={styles.muted}>الدفع نقدًا للكابتن عند انتهاء الرحلة</Text></View><Btn title="تسجيل الخروج" kind="ghost" onPress={()=>supabase?.auth.signOut()}/></ScrollView>}
  <View style={styles.bottomNav}><Pressable onPress={()=>setScreen('home')} style={styles.navItem}><Text style={[styles.navIcon,screen==='home'&&styles.navActive]}>⌂</Text><Text style={[styles.navLabel,screen==='home'&&styles.navActive]}>الرئيسية</Text></Pressable><Pressable onPress={()=>setScreen('trips')} style={styles.navItem}><Text style={[styles.navIcon,screen==='trips'&&styles.navActive]}>◷</Text><Text style={[styles.navLabel,screen==='trips'&&styles.navActive]}>رحلاتي</Text></Pressable><Pressable onPress={()=>setScreen('profile')} style={styles.navItem}><Text style={[styles.navIcon,screen==='profile'&&styles.navActive]}>♙</Text><Text style={[styles.navLabel,screen==='profile'&&styles.navActive]}>حسابي</Text></Pressable></View>
 </SafeAreaView>;
}

const styles=StyleSheet.create({
 loading:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:C.cream},
 page:{flex:1,backgroundColor:C.cream},authPage:{flex:1,backgroundColor:C.navy},authContent:{flexGrow:1,justifyContent:'center',padding:22,paddingTop:48,paddingBottom:40},
 brandMark:{width:86,height:86,borderRadius:28,backgroundColor:C.orange,alignItems:'center',justifyContent:'center',alignSelf:'center',marginBottom:12},brand:{fontSize:29,fontWeight:'900',letterSpacing:3,color:'white',textAlign:'center'},authSub:{color:'#C6D4DD',textAlign:'center',marginTop:7,marginBottom:26,fontSize:14},
 authCard:{backgroundColor:'white',borderRadius:28,padding:22,elevation:8,borderWidth:1,borderColor:'#EAF0F3'},authTitle:{fontSize:22,fontWeight:'900',color:C.ink,textAlign:'right',marginBottom:18},switchRow:{flexDirection:'row',backgroundColor:'#F0F3F5',padding:4,borderRadius:13,marginBottom:16},switchItem:{flex:1,padding:11,borderRadius:10,alignItems:'center'},switchActive:{backgroundColor:'white',elevation:2},switchText:{fontWeight:'700',color:C.muted},switchTextActive:{color:C.navy},authLink:{textAlign:'center',color:C.orange,fontWeight:'800'},authFoot:{color:'#A9BAC5',textAlign:'center',marginTop:24},
 topBar:{height:76,paddingHorizontal:20,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:C.white},topEyebrow:{fontSize:11,color:C.muted,textAlign:'right'},topBrand:{fontSize:22,fontWeight:'900',letterSpacing:2,color:C.navy},avatarSmall:{width:43,height:43,borderRadius:15,backgroundColor:'#EEF2F4',alignItems:'center',justifyContent:'center',overflow:'hidden'},avatarImage:{width:'100%',height:'100%'},
 hero:{margin:16,marginBottom:12,padding:23,backgroundColor:C.navy,borderRadius:26,overflow:'hidden',borderWidth:1,borderColor:'#23485D',elevation:4},heroTitle:{fontSize:26,fontWeight:'900',color:'white',textAlign:'right'},heroSub:{fontSize:13,color:'#C8D6DF',textAlign:'right',marginTop:7},heroPill:{alignSelf:'flex-end',backgroundColor:'#23485D',paddingHorizontal:12,paddingVertical:7,borderRadius:20,marginTop:15},heroPillText:{color:'#E7F0F4',fontSize:11,fontWeight:'700'},
 mapCard:{marginHorizontal:16,backgroundColor:'white',borderRadius:24,padding:14,elevation:4,borderWidth:1,borderColor:'#EDF1F3'},mapHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:10},sectionTitle:{fontSize:16,fontWeight:'900',color:C.ink,textAlign:'right'},linkText:{fontSize:12,color:C.orange,fontWeight:'800'},mapBox:{height:330,borderRadius:18,overflow:'hidden'},mapTools:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:10},mapTool:{paddingHorizontal:13,paddingVertical:10,borderRadius:12,backgroundColor:'#EEF2F5',borderWidth:1,borderColor:'#DCE4E9'},mapToolActive:{backgroundColor:'#FFF0EA',borderColor:C.orange},mapToolText:{color:C.navy,fontWeight:'900',fontSize:13},mapHint:{paddingTop:8},mapHintText:{fontSize:11,color:C.muted,textAlign:'right'},
 formCard:{margin:16,marginTop:13,backgroundColor:'white',borderRadius:24,padding:18,elevation:4,borderWidth:1,borderColor:'#EDF1F3'},targetRow:{flexDirection:'row',gap:9,marginTop:14,marginBottom:12},targetBtn:{flex:1,borderWidth:1,borderColor:C.line,borderRadius:12,padding:11,alignItems:'center'},targetSelected:{borderColor:C.orange,backgroundColor:'#FFF4F0'},targetText:{fontSize:12,color:C.muted,fontWeight:'800'},targetTextSelected:{color:C.orange},addressWrap:{marginBottom:3},fieldWrap:{marginTop:10,marginBottom:5},fieldLabel:{fontSize:12,fontWeight:'800',color:C.ink,textAlign:'right',marginBottom:7},input:{backgroundColor:'#F5F7F8',borderWidth:1,borderColor:'#E8EDF0',borderRadius:13,paddingHorizontal:14,paddingVertical:13,color:C.ink,fontSize:14,minHeight:48},suggestion:{padding:12,borderBottomWidth:1,borderBottomColor:C.line},suggestionText:{textAlign:'right',color:C.ink,fontSize:13},
 btn:{backgroundColor:C.orange,borderRadius:16,paddingVertical:16,paddingHorizontal:16,alignItems:'center',justifyContent:'center',marginTop:13,minHeight:54},btnSecondary:{backgroundColor:'#F1F4F6',borderWidth:1,borderColor:'#E1E8EC'},btnGhost:{backgroundColor:'transparent',borderWidth:1,borderColor:C.line},btnText:{fontSize:14,fontWeight:'900',color:'white'},
 quoteBox:{marginTop:14,backgroundColor:'#F1F7F5',borderRadius:15,padding:15,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},quoteCaption:{fontSize:11,color:C.muted,textAlign:'right'},quotePrice:{fontSize:24,fontWeight:'900',color:C.green,marginTop:3},quoteDistance:{fontSize:17,fontWeight:'900',color:C.navy,marginTop:6},tariff:{fontSize:10,color:C.muted,textAlign:'center',marginTop:10},
 activeCard:{marginHorizontal:16,marginBottom:18,padding:19,backgroundColor:'white',borderRadius:24,elevation:3,borderWidth:1,borderColor:'#EDF1F3'},orderStatus:{fontSize:15,fontWeight:'900',color:C.navy,textAlign:'right'},muted:{fontSize:11,color:C.muted,textAlign:'right',marginTop:5},orderPrice:{fontSize:20,fontWeight:'900',color:C.orange,textAlign:'right',marginTop:8},captainRow:{flexDirection:'row',alignItems:'center',marginTop:14,padding:12,backgroundColor:'#F6F8F9',borderRadius:15,gap:10},captainAvatar:{width:45,height:45,borderRadius:16,backgroundColor:'#E6ECEF',alignItems:'center',justifyContent:'center'},captainName:{fontWeight:'900',color:C.ink,textAlign:'right'},callBtn:{backgroundColor:C.green,paddingHorizontal:16,paddingVertical:10,borderRadius:11},stars:{flexDirection:'row',justifyContent:'flex-end',gap:7,marginTop:8},chatBox:{marginTop:12,padding:12,backgroundColor:'#F5F7F8',borderRadius:14},chatBubble:{maxWidth:'88%',padding:10,borderRadius:13,marginVertical:4},chatMine:{alignSelf:'flex-end',backgroundColor:C.navy},chatTheirs:{alignSelf:'flex-start',backgroundColor:'white',borderWidth:1,borderColor:C.line},chatMessage:{fontSize:13,color:C.ink,textAlign:'right'},chatTime:{fontSize:9,color:C.muted,textAlign:'right',marginTop:4},chatComposer:{flexDirection:'row',alignItems:'center',gap:8,marginTop:10},chatInput:{flex:1,backgroundColor:'white',borderRadius:12,padding:11,color:C.ink},chatSend:{backgroundColor:C.orange,paddingHorizontal:14,paddingVertical:12,borderRadius:12},
 pageTitle:{fontSize:25,fontWeight:'900',color:C.navy,textAlign:'right',marginTop:10},pageSub:{fontSize:13,color:C.muted,textAlign:'right',marginTop:5,marginBottom:15},historyCard:{backgroundColor:'white',padding:16,borderRadius:17,marginTop:11},historyTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},historyAddress:{textAlign:'right',fontSize:13,color:C.ink,marginTop:8},
 profileCard:{backgroundColor:'white',borderRadius:20,padding:18,alignItems:'center',marginTop:17},avatarLarge:{width:96,height:96,borderRadius:32,backgroundColor:'#EEF2F4',alignItems:'center',justifyContent:'center',overflow:'hidden'},avatarLargeImage:{width:'100%',height:'100%'},cameraBadge:{position:'absolute',bottom:0,right:0,backgroundColor:C.orange,width:28,height:28,borderRadius:14,alignItems:'center',justifyContent:'center'},profileName:{fontSize:19,fontWeight:'900',color:C.navy,marginTop:12},
 bottomNav:{position:'absolute',bottom:0,left:0,right:0,height:80,backgroundColor:'white',borderTopWidth:1,borderTopColor:'#E8EDF0',flexDirection:'row',justifyContent:'space-around',alignItems:'center',paddingBottom:8,elevation:18},navItem:{alignItems:'center',justifyContent:'center',flex:1},navIcon:{fontSize:24,color:'#9AA7AF'},navLabel:{fontSize:10,color:'#9AA7AF',fontWeight:'700',marginTop:2},navActive:{color:C.orange}
});
