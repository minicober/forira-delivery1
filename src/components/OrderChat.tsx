import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';

export default function OrderChat({ orderId, userId, client }: { orderId: string; userId: string; client?: any }) {
  const db = client || supabase;
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadMessages() {
    if (!db || !orderId) return;
    const { data, error } = await db.from('order_messages')
      .select('id, sender_id, kind, body, created_at')
      .eq('order_id', orderId).order('created_at', { ascending: true }).limit(100);
    if (!error && data) setMessages(data);
  }

  useEffect(() => {
    loadMessages();
    const timer = setInterval(loadMessages, 5000);
    return () => clearInterval(timer);
  }, [orderId]);

  async function sendMessage() {
    const message = draft.trim();
    if (!db || !message || busy) return;
    setBusy(true);
    try {
      const { error } = await db.from('order_messages').insert({
        order_id: orderId, sender_id: userId, kind: 'text', body: message
      });
      if (error) throw error;
      setDraft('');
      await loadMessages();
    } catch (e) {
      Alert.alert('تعذر إرسال الرسالة', e instanceof Error ? e.message : 'حاول مرة أخرى.');
    } finally { setBusy(false); }
  }

  return <View style={{backgroundColor:'#F7FAFC',borderRadius:15,padding:12,marginTop:12,borderWidth:1,borderColor:'#DCE6EB'}}>
    <Text style={{fontSize:15,fontWeight:'900',color:'#142B3B',textAlign:'right',marginBottom:8}}>محادثة الطلب</Text>
    <ScrollView style={{maxHeight:180}} nestedScrollEnabled>
      {messages.length === 0 ? <Text style={{color:'#718096',textAlign:'center',padding:12}}>ابدأ المحادثة مع الطرف الآخر</Text> : messages.map(m =>
        <View key={m.id} style={{alignSelf:m.sender_id===userId?'flex-end':'flex-start',maxWidth:'88%',backgroundColor:m.sender_id===userId?'#DDF7F2':'#FFFFFF',borderRadius:12,padding:9,marginVertical:4,borderWidth:1,borderColor:'#E2E8F0'}}>
          <Text style={{color:'#1A2D3D',textAlign:'right'}}>{m.body}</Text>
          <Text style={{fontSize:9,color:'#718096',textAlign:'right',marginTop:3}}>{new Date(m.created_at).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})}</Text>
        </View>
      )}
    </ScrollView>
    <View style={{flexDirection:'row',alignItems:'center',gap:8,marginTop:8}}>
      <Pressable disabled={busy||!draft.trim()} onPress={sendMessage} style={{backgroundColor:'#142B3B',paddingHorizontal:15,paddingVertical:12,borderRadius:10,opacity:busy||!draft.trim()?0.5:1}}>
        <Text style={{color:'#fff',fontWeight:'900'}}>إرسال</Text>
      </Pressable>
      <TextInput value={draft} onChangeText={setDraft} placeholder="اكتب رسالتك..." placeholderTextColor="#94A3B8" multiline style={{flex:1,minHeight:44,maxHeight:90,backgroundColor:'#fff',borderRadius:10,paddingHorizontal:12,paddingVertical:8,textAlign:'right',borderWidth:1,borderColor:'#DCE6EB',color:'#142B3B'}}/>
    </View>
  </View>;
}
