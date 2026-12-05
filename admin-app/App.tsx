import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';

type Driver = {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  national_id: string | null;
  vehicle_type: string | null;
  vehicle_plate: string | null;
  driver_type: string | null;
  verification_status: string;
  is_available: boolean;
};

const NAVY = '#102E43';
const ORANGE = '#FF7417';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    if (!session || !supabase) {
      setRole(null);
      setDrivers([]);
      return;
    }
    supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          Alert.alert('تعذر التحقق من الصلاحية', error.message);
          setRole('denied');
          return;
        }
        setRole(data?.role ?? 'denied');
      });
    return () => { active = false; };
  }, [session]);

  async function loadDrivers() {
    if (!supabase || role !== 'admin') return;
    setLoading(true);
    try {
      const { data, error } = await supabase.from('driver_profiles')
        .select('user_id, full_name, phone, national_id, vehicle_type, vehicle_plate, driver_type, verification_status, is_available')
        .order('full_name', { ascending: true });
      if (error) throw error;
      setDrivers((data ?? []) as Driver[]);
    } catch (e) {
      Alert.alert('تعذر تحميل طلبات الكباتن', e instanceof Error ? e.message : 'حاول مرة أخرى.');
    } finally { setLoading(false); }
  }

  useEffect(() => {
    if (role === 'admin') loadDrivers();
    else setDrivers([]);
  }, [role]);

  async function signIn() {
    if (!supabase) {
      Alert.alert('الاتصال غير مضبوط', 'لم يتم تضمين إعدادات قاعدة البيانات في هذه النسخة.');
      return;
    }
    if (!email.trim() || password.length < 6) {
      Alert.alert('راجع البيانات', 'اكتب البريد وكلمة المرور (6 أحرف على الأقل).');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) Alert.alert('تعذر تسجيل الدخول', error.message);
  }

  async function review(userId: string, decision: 'approved' | 'rejected') {
    if (!supabase || role !== 'admin') return;
    setReviewBusy(true);
    try {
      const { data, error } = await supabase.from('driver_profiles')
        .update({ verification_status: decision, is_available: false })
        .eq('user_id', userId)
        .eq('verification_status', 'pending')
        .select('user_id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('الطلب لم يعد قيد المراجعة. حدّث القائمة.');
      Alert.alert(decision === 'approved' ? 'تم اعتماد الكابتن' : 'تم رفض الطلب');
      await loadDrivers();
    } catch (e) {
      Alert.alert('تعذر تحديث الطلب', e instanceof Error ? e.message : 'حاول مرة أخرى.');
    } finally { setReviewBusy(false); }
  }

  async function signOut() {
    const { error } = await supabase!.auth.signOut();
    if (error) Alert.alert('تعذر تسجيل الخروج', error.message);
  }

  if (!ready) return <SafeAreaView style={s.safe}><ActivityIndicator size="large" color={ORANGE} /></SafeAreaView>;

  return <SafeAreaView style={s.safe}>
    <StatusBar style="light" />
    <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
      <View style={s.header}>
        <Text style={s.brand}>FORIRA ADMIN</Text>
        <Text style={s.sub}>لوحة إدارة ومراجعة الكباتن</Text>
      </View>

      {!session ? <View style={s.card}>
        <Text style={s.title}>تسجيل دخول الإدارة</Text>
        <Text style={s.label}>البريد الإلكتروني</Text>
        <TextInput value={email} onChangeText={setEmail} placeholder="admin@example.com" placeholderTextColor="#8998A1" style={s.input} autoCapitalize="none" keyboardType="email-address" textAlign="left" />
        <Text style={s.label}>كلمة المرور</Text>
        <TextInput value={password} onChangeText={setPassword} placeholder="كلمة المرور" placeholderTextColor="#8998A1" style={s.input} secureTextEntry />
        <Pressable disabled={busy || !isSupabaseConfigured} onPress={signIn} style={s.primary}>
          <Text style={s.primaryText}>{busy ? 'جاري الدخول...' : 'دخول الإدارة'}</Text>
        </Pressable>
        {!isSupabaseConfigured && <Text style={s.note}>إعداد اتصال قاعدة البيانات غير موجود.</Text>}
      </View> : role === null ? <ActivityIndicator size="large" color={ORANGE} /> : role !== 'admin' ? <View style={s.card}>
        <Text style={s.title}>غير مصرح بالدخول</Text>
        <Text style={s.note}>هذا التطبيق مخصص لحسابات الإدارة المعتمدة فقط.</Text>
        <Pressable onPress={signOut} style={s.primary}><Text style={s.primaryText}>تسجيل الخروج</Text></Pressable>
      </View> : <View style={s.card}>
        <View style={s.row}>
          <View style={{flex:1}}><Text style={s.title}>طلبات الكباتن</Text><Text style={s.note}>{session.user.email}</Text></View>
          <Pressable onPress={signOut}><Text style={s.logout}>خروج</Text></Pressable>
        </View>
        <View style={s.stats}>
          <Text style={s.stat}>معلق: {drivers.filter(d => d.verification_status === 'pending').length}</Text>
          <Text style={s.stat}>معتمد: {drivers.filter(d => d.verification_status === 'approved').length}</Text>
        </View>
        <Pressable onPress={loadDrivers} disabled={loading} style={s.secondary}><Text style={s.secondaryText}>{loading ? 'جاري التحديث...' : 'تحديث القائمة ↻'}</Text></Pressable>
        {loading && drivers.length === 0 ? <ActivityIndicator color={ORANGE} /> : drivers.length === 0 ? <Text style={s.note}>لا توجد طلبات كباتن.</Text> : drivers.map(d => <View key={d.user_id} style={s.driver}>
          <Text style={s.driverName}>{d.full_name || 'كابتن بدون اسم'}</Text>
          <Text style={s.detail}>الهاتف: {d.phone || 'غير مسجل'}</Text>
          <Text style={s.detail}>الرقم القومي: {d.national_id || 'غير مسجل'}</Text>
          <Text style={s.detail}>نوع الحساب: {d.driver_type === 'company' ? 'تابع للشركة' : 'مستقل'}</Text>
          <Text style={s.detail}>المركبة: {d.vehicle_type || 'غير محدد'} • اللوحة: {d.vehicle_plate || 'غير مسجلة'}</Text>
          <Text style={s.status}>الحالة: {d.verification_status === 'approved' ? 'معتمد' : d.verification_status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}</Text>
          {d.verification_status === 'pending' && <View style={s.row}>
            <Pressable disabled={reviewBusy} onPress={() => review(d.user_id, 'approved')} style={[s.approve, reviewBusy && s.disabled]}><Text style={s.actionText}>موافقة</Text></Pressable>
            <Pressable disabled={reviewBusy} onPress={() => review(d.user_id, 'rejected')} style={[s.reject, reviewBusy && s.disabled]}><Text style={s.actionText}>رفض</Text></Pressable>
          </View>}
        </View>)}
        <Text style={s.note}>بعد الموافقة، يجب على الكابتن تفعيل حالة متاح من تطبيقه لاستقبال الطلبات.</Text>
      </View>}
      <Text style={s.footer}>FORIRA • إدارة آمنة بصلاحية admin فقط</Text>
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F2F5F7'},
  container:{flexGrow:1,padding:18,paddingBottom:30},
  header:{backgroundColor:NAVY,borderRadius:22,padding:24,marginBottom:18},
  brand:{color:'#fff',fontSize:26,fontWeight:'900',letterSpacing:1},
  sub:{color:'#FFD4B8',fontSize:15,marginTop:8,textAlign:'right'},
  card:{backgroundColor:'#fff',borderRadius:20,padding:18},
  title:{fontSize:21,fontWeight:'900',color:NAVY,textAlign:'right',marginBottom:14},
  label:{fontSize:14,fontWeight:'700',color:NAVY,textAlign:'right',marginTop:12,marginBottom:7},
  input:{borderWidth:1,borderColor:'#DCE4E8',borderRadius:12,padding:13,color:NAVY,backgroundColor:'#FAFCFD'},
  primary:{backgroundColor:ORANGE,borderRadius:12,padding:15,alignItems:'center',marginTop:18},
  primaryText:{color:'#fff',fontWeight:'900',fontSize:16},
  note:{color:'#687A84',fontSize:12,textAlign:'right',lineHeight:19,marginTop:12},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  logout:{color:'#B42318',fontWeight:'800'},
  stats:{backgroundColor:'#EEF3F6',borderRadius:12,padding:13,flexDirection:'row',justifyContent:'space-around',marginVertical:8},
  stat:{color:NAVY,fontWeight:'800'},
  secondary:{borderWidth:1,borderColor:ORANGE,borderRadius:10,padding:12,alignItems:'center',marginVertical:10},
  secondaryText:{color:ORANGE,fontWeight:'800'},
  driver:{borderWidth:1,borderColor:'#E2E8EC',borderRadius:14,padding:14,marginTop:12},
  driverName:{fontSize:17,fontWeight:'900',color:NAVY,textAlign:'right',marginBottom:7},
  detail:{fontSize:13,color:'#42545E',textAlign:'right',lineHeight:22},
  status:{fontSize:13,fontWeight:'800',color:ORANGE,textAlign:'right',marginTop:7,marginBottom:8},
  approve:{backgroundColor:'#16834A',padding:12,borderRadius:10,flex:1,alignItems:'center'},
  reject:{backgroundColor:'#B42318',padding:12,borderRadius:10,flex:1,alignItems:'center'},
  actionText:{color:'#fff',fontWeight:'900'},
  disabled:{opacity:0.5},
  footer:{textAlign:'center',color:'#82919A',fontSize:11,marginTop:20}
});