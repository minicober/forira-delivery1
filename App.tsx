import React, { useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, Alert } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { isSupabaseConfigured } from './src/lib/supabase';

const BRAND = '#123B52';

export default function App() {
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [details, setDetails] = useState('');

  const submit = () => {
    if (!pickup.trim() || !dropoff.trim()) {
      Alert.alert('بيانات ناقصة', 'اكتب عنوان الاستلام وعنوان التسليم أولاً.');
      return;
    }
    Alert.alert('نسخة تجريبية', 'واجهة فوريرا قيد التجهيز. لم يتم إرسال طلب توصيل فعلي بعد.');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.logo}>FORIRA</Text>
          <Text style={styles.tagline}>اطلب وإحنا نوصل</Text>
          <Text style={styles.city}>خدمة توصيل داخل الإسكندرية</Text>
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
          <Text style={styles.note}>السعر النهائي سيُحسب حسب المسافة بعد ربط خدمة الخرائط والتسعير.</Text>
        </View>
        <View style={styles.footer}><Text style={styles.footerText}>FORIRA • الإسكندرية</Text><Text style={styles.status}>{isSupabaseConfigured ? 'إعداد قاعدة البيانات موجود' : 'قاعدة البيانات لم تُربط بالتطبيق بعد'}</Text></View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F2F6F8'}, container:{flexGrow:1,padding:18},
  header:{backgroundColor:BRAND,borderRadius:22,padding:24,alignItems:'center',marginBottom:18},
  logo:{color:'#FFFFFF',fontSize:34,fontWeight:'900',letterSpacing:2}, tagline:{color:'#FFFFFF',fontSize:20,fontWeight:'700',marginTop:5}, city:{color:'#D7E5EB',fontSize:13,marginTop:8},
  card:{backgroundColor:'#FFFFFF',borderRadius:20,padding:18,elevation:2}, title:{fontSize:22,fontWeight:'800',color:BRAND,textAlign:'right',marginBottom:16},
  label:{fontSize:14,fontWeight:'700',color:'#314652',textAlign:'right',marginBottom:7,marginTop:10},
  input:{borderWidth:1,borderColor:'#DCE5E9',borderRadius:12,padding:13,fontSize:15,color:'#18313D',backgroundColor:'#FBFDFE'}, multiline:{minHeight:78,textAlignVertical:'top'},
  priceRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:18,marginBottom:14},price:{fontSize:20,fontWeight:'800',color:BRAND},muted:{fontSize:12,color:'#6D7D86'},
  button:{backgroundColor:BRAND,borderRadius:13,padding:16,alignItems:'center'},buttonText:{color:'#FFFFFF',fontSize:16,fontWeight:'800'},
  note:{fontSize:11,color:'#77868E',textAlign:'center',marginTop:12,lineHeight:18},footer:{alignItems:'center',padding:20},footerText:{fontWeight:'700',color:BRAND},status:{fontSize:11,color:'#77868E',marginTop:5,textAlign:'center'}
});
