import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';
import type { Session } from '@supabase/supabase-js';

const BRAND = '#123B52';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [details, setDetails] = useState('');

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleAuth() {
    if (!supabase) {
      Alert.alert('قاعدة البيانات غير مربوطة', 'يلزم إعداد رابط Supabase والمفتاح العام داخل بيئة التطبيق أولاً.');
      return;
    }
    if (!email.trim() || password.length < 6) {
      Alert.alert('راجع البيانات', 'اكتب البريد الإلكتروني وكلمة مرور لا تقل عن 6 أحرف.');
      return;
    }
    setAuthBusy(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) {
          Alert.alert('تم إنشاء الحساب', 'حسابك جاهز لتسجيل الدخول.');
        } else {
          Alert.alert('راجع بريدك الإلكتروني', 'تم إنشاء الحساب. افتح رسالة التأكيد ثم ارجع وسجّل الدخول.');
          setIsSignUp(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) {
      Alert.alert('تعذر إكمال العملية', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('تعذر تسجيل الخروج', error.message);
  }

  function submit() {
    if (!pickup.trim() || !dropoff.trim()) {
      Alert.alert('بيانات ناقصة', 'اكتب عنوان الاستلام وعنوان التسليم أولاً.');
      return;
    }
    Alert.alert('الطلب غير مفعّل بعد', 'تم تجهيز واجهة الطلب، لكن إرسال الطلبات الفعلية سيُفعّل بعد تأمين سياسات قاعدة البيانات وحساب السعر من الخادم.');
  }

  if (!authReady) {
    return <SafeAreaView style={styles.safe}><ActivityIndicator size="large" color={BRAND} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.logo}>FORIRA</Text>
          <Text style={styles.tagline}>اطلب وإحنا نوصل</Text>
          <Text style={styles.city}>خدمة توصيل داخل الإسكندرية</Text>
        </View>
        {!session ? (
          <View style={styles.card}>
            <Text style={styles.title}>{isSignUp ? 'إنشاء حساب عميل' : 'تسجيل الدخول'}</Text>
            <Text style={styles.label}>البريد الإلكتروني</Text>
            <TextInput value={email} onChangeText={setEmail} placeholder="name@example.com" placeholderTextColor="#89949B" style={styles.input} autoCapitalize="none" keyboardType="email-address" textAlign="left" />
            <Text style={styles.label}>كلمة المرور</Text>
            <TextInput value={password} onChangeText={setPassword} placeholder="6 أحرف على الأقل" placeholderTextColor="#89949B" style={styles.input} secureTextEntry textAlign="right" />
            <Pressable disabled={authBusy || !isSupabaseConfigured} onPress={handleAuth} style={[styles.button, (authBusy || !isSupabaseConfigured) && styles.disabled]}>
              <Text style={styles.buttonText}>{authBusy ? 'جاري التنفيذ...' : isSignUp ? 'إنشاء الحساب' : 'دخول'}</Text>
            </Pressable>
            <Pressable onPress={() => setIsSignUp(!isSignUp)} style={styles.switchButton}>
              <Text style={styles.switchText}>{isSignUp ? 'عندي حساب بالفعل — تسجيل الدخول' : 'مستخدم جديد؟ إنشاء حساب'}</Text>
            </Pressable>
            {!isSupabaseConfigured && <Text style={styles.note}>التسجيل سيعمل بعد إضافة رابط Supabase والمفتاح العام (anon/publishable) في إعدادات البناء.</Text>}
          </View>
        ) : (
          <>
            <View style={styles.accountRow}>
              <Text style={styles.accountText}>تم تسجيل الدخول: {session.user.email}</Text>
              <Pressable onPress={handleSignOut}><Text style={styles.signOut}>خروج</Text></Pressable>
            </View>
            <View style={styles.card}>
              <Text style={styles.title}>اطلب مندوب</Text>
              <Text style={styles.label}>عنوان الاستلام</Text>
              <TextInput value={pickup} onChangeText={setPickup} placeholder="مثال: سموحة، شارع ..." placeholderTextColor="#89949B" style={styles.input} textAlign="right" />
              <Text style={styles.label}>عنوان التسليم</Text>
              <TextInput value={dropoff} onChangeText={setDropoff} placeholder="مثال: محطة الرمل، شارع ..." placeholderTextColor="#89949B" style={styles.input} textAlign="right" />
              <Text style={styles.label}>وصف الحاجة (اختياري)</Text>
              <TextInput value={details} onChangeText={setDetails} placeholder="اكتب وصفاً مختصراً" placeholderTextColor="#89949B" style={[styles.input, styles.multiline]} multiline textAlign="right" />
              <View style={styles.priceRow}><Text style={styles.price}>20 جنيه</Text><Text style={styles.muted}>الحد الأدنى المبدئي للسعر</Text></View>
              <Pressable onPress={submit} style={styles.button}><Text style={styles.buttonText}>اطلب التوصيل</Text></Pressable>
              <Text style={styles.note}>إنشاء الطلب الفعلي لم يُفعّل بعد لحين استكمال حماية قاعدة البيانات والتسعير.</Text>
            </View>
          </>
        )}
        <View style={styles.footer}>
          <Text style={styles.footerText}>FORIRA • الإسكندرية</Text>
          <Text style={styles.status}>{isSupabaseConfigured ? 'إعدادات Supabase موجودة' : 'قاعدة البيانات غير مربوطة ببيئة التطبيق بعد'}</Text>
          <Text style={styles.status}>نسخة تطوير — ليست جاهزة للنشر التجاري.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F2F6F8'}, container:{flexGrow:1,padding:18,justifyContent:'center'},
  header:{backgroundColor:BRAND,borderRadius:22,padding:24,alignItems:'center',marginBottom:18},
  logo:{color:'#FFFFFF',fontSize:34,fontWeight:'900',letterSpacing:2}, tagline:{color:'#FFFFFF',fontSize:20,fontWeight:'700',marginTop:5}, city:{color:'#D7E5EB',fontSize:13,marginTop:8},
  card:{backgroundColor:'#FFFFFF',borderRadius:20,padding:18,elevation:2}, title:{fontSize:22,fontWeight:'800',color:BRAND,textAlign:'right',marginBottom:16},
  label:{fontSize:14,fontWeight:'700',color:'#314652',textAlign:'right',marginBottom:7,marginTop:10},
  input:{borderWidth:1,borderColor:'#DCE5E9',borderRadius:12,padding:13,fontSize:15,color:'#18313D',backgroundColor:'#FBFDFE'}, multiline:{minHeight:78,textAlignVertical:'top'},
  priceRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:18,marginBottom:14},price:{fontSize:20,fontWeight:'800',color:BRAND},muted:{fontSize:12,color:'#6D7D86'},
  button:{backgroundColor:BRAND,borderRadius:13,padding:16,alignItems:'center',marginTop:18},disabled:{opacity:0.45},buttonText:{color:'#FFFFFF',fontSize:16,fontWeight:'800'},
  switchButton:{padding:14,alignItems:'center'},switchText:{color:BRAND,fontWeight:'700'},note:{fontSize:11,color:'#77868E',textAlign:'center',marginTop:12,lineHeight:18},
  accountRow:{backgroundColor:'#E5EEF2',padding:12,borderRadius:12,marginBottom:14,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},accountText:{color:BRAND,fontSize:12,flex:1},signOut:{color:'#A33A3A',fontWeight:'800',padding:5},
  footer:{alignItems:'center',padding:20},footerText:{fontWeight:'700',color:BRAND},status:{fontSize:11,color:'#77868E',marginTop:5,textAlign:'center'}
});
