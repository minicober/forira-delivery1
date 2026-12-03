import React, { useMemo, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { isSupabaseConfigured, supabase } from "./src/lib/supabase";

type Role = "customer" | "driver" | "admin";
type Order = { id: string; pickup: string; dropoff: string; description: string; price: number; status: string };

const palette = {
  navy: "#102A43", blue: "#1769AA", cyan: "#27B7C5",
  bg: "#F3F6FA", white: "#FFFFFF", text: "#172B4D",
  muted: "#627D98", border: "#D9E2EC", green: "#16845B"
};

function money(value: number) { return `${value.toFixed(0)} جنيه`; }

export default function App() {
  const [role, setRole] = useState<Role>("customer");
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [description, setDescription] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [busy, setBusy] = useState(false);

  const estimate = useMemo(() => 20, []);

  async function createOrder() {
    if (!pickup.trim() || !dropoff.trim() || !description.trim()) {
      Alert.alert("بيانات ناقصة", "اكتب عنوان الاستلام والتسليم ووصف الطلب.");
      return;
    }
    if (!supabase) {
      Alert.alert("نسخة تجريبية", "تم تجهيز واجهة الطلب. ربط قاعدة البيانات يحتاج إعداد عنوان Supabase ومفتاحه العام الآمن.");
      return;
    }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        Alert.alert("تسجيل الدخول", "تسجيل الدخول مطلوب قبل إنشاء طلب حقيقي. سنضيف شاشة الحساب في الخطوة التالية.");
        return;
      }
      const { error } = await supabase.from("delivery_orders").insert({
        customer_id: auth.user.id,
        pickup_address: pickup.trim(),
        dropoff_address: dropoff.trim(),
        package_description: description.trim(),
        delivery_fee: estimate,
        payment_method: "cash",
        status: "pending"
      });
      if (error) throw error;
      Alert.alert("تم إرسال الطلب", "طلبك اتسجل بنجاح.");
      setPickup(""); setDropoff(""); setDescription("");
    } catch (e) {
      Alert.alert("تعذر إرسال الطلب", e instanceof Error ? e.message : "حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  function RoleButton({ value, label }: { value: Role; label: string }) {
    const active = role === value;
    return <Pressable onPress={() => setRole(value)} style={[styles.roleButton, active && styles.roleActive]}>
      <Text style={[styles.roleText, active && styles.roleTextActive]}>{label}</Text>
    </Pressable>;
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brand}>FORIRA</Text>
        <Text style={styles.tagline}>اطلب وإحنا نوصل</Text>
        <Text style={styles.city}>خدمة توصيل داخل الإسكندرية</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.roles}>
          <RoleButton value="customer" label="العميل" />
          <RoleButton value="driver" label="المندوب" />
          <RoleButton value="admin" label="الإدارة" />
        </View>

        {role === "customer" && <>
          <Text style={styles.heading}>اطلب مندوبك</Text>
          <Text style={styles.subheading}>هنستلم غرضك من مكانك ونوصله للعنوان المطلوب.</Text>
          <View style={styles.card}>
            <Text style={styles.label}>عنوان الاستلام</Text>
            <TextInput value={pickup} onChangeText={setPickup} placeholder="مثال: سموحة، شارع ..." style={styles.input} />
            <Text style={styles.label}>عنوان التسليم</Text>
            <TextInput value={dropoff} onChangeText={setDropoff} placeholder="مثال: سيدي جابر، شارع ..." style={styles.input} />
            <Text style={styles.label}>وصف الغرض</Text>
            <TextInput value={description} onChangeText={setDescription} placeholder="اكتب وصفًا مختصرًا للغرض" style={[styles.input, styles.multiline]} multiline />
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>السعر المبدئي</Text>
              <Text style={styles.price}>{money(estimate)}</Text>
            </View>
            <Text style={styles.hint}>السعر النهائي يُحسب حسب المسافة بعد ربط خدمة الخرائط والتسعير.</Text>
            <Pressable disabled={busy} onPress={createOrder} style={styles.primary}>
              <Text style={styles.primaryText}>{busy ? "جاري الإرسال..." : "اطلب التوصيل"}</Text>
            </Pressable>
          </View>
        </>}

        {role === "driver" && <>
          <Text style={styles.heading}>مساحة المندوب</Text>
          <Text style={styles.subheading}>هنا هتظهر الطلبات المتاحة وحالة توصيلاتك.</Text>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>مرحبًا بك في FORIRA</Text>
            <Text style={styles.body}>بعد تسجيل حساب المندوب ومراجعته من الإدارة، ستظهر لك الطلبات القريبة ويمكنك قبول الطلب وتحديث حالته.</Text>
            <View style={styles.notice}><Text style={styles.noticeText}>حساب المندوب وتأكيد الهوية لم يتم تفعليهما بعد.</Text></View>
          </View>
        </>}

        {role === "admin" && <>
          <Text style={styles.heading}>لوحة الإدارة</Text>
          <Text style={styles.subheading}>ملخص مبدئي لإدارة عمليات FORIRA.</Text>
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statNumber}>{orders.length}</Text><Text style={styles.statLabel}>طلبات تجريبية</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>15 ج</Text><Text style={styles.statLabel}>رسوم أساسية</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>5 ج</Text><Text style={styles.statLabel}>لكل كم</Text></View>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>إعدادات التسعير الحالية</Text>
            <Text style={styles.body}>رسوم أساسية 15 جنيه + 5 جنيه لكل كيلومتر، والحد الأدنى 20 جنيه. يجب تحميل السعر الفعلي من قاعدة البيانات قبل التشغيل التجاري.</Text>
          </View>
        </>}

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>FORIRA — اطلب وإحنا نوصل</Text>
          <Text style={styles.footerText}>{isSupabaseConfigured ? "إعدادات Supabase موجودة" : "وضع معاينة: قاعدة البيانات غير مربوطة بعد"}</Text>
          <Text style={styles.footerText}>نسخة تأسيسية — ليست جاهزة للنشر التجاري بعد.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.bg },
  header: { backgroundColor: palette.navy, paddingTop: 54, paddingBottom: 28, paddingHorizontal: 22, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  brand: { color: palette.white, fontSize: 30, fontWeight: "900", letterSpacing: 2, textAlign: "right" },
  tagline: { color: palette.white, fontSize: 20, fontWeight: "700", textAlign: "right", marginTop: 4 },
  city: { color: "#B9DCEB", textAlign: "right", marginTop: 8, fontSize: 13 },
  content: { padding: 18, paddingBottom: 36 },
  roles: { flexDirection: "row-reverse", backgroundColor: palette.white, borderRadius: 14, padding: 5, marginBottom: 24 },
  roleButton: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: "center" },
  roleActive: { backgroundColor: palette.navy },
  roleText: { color: palette.muted, fontWeight: "700" },
  roleTextActive: { color: palette.white },
  heading: { color: palette.text, fontSize: 23, fontWeight: "800", textAlign: "right" },
  subheading: { color: palette.muted, textAlign: "right", lineHeight: 23, marginTop: 7, marginBottom: 16 },
  card: { backgroundColor: palette.white, borderRadius: 18, padding: 17, borderWidth: 1, borderColor: palette.border },
  label: { color: palette.text, fontWeight: "700", textAlign: "right", marginTop: 12, marginBottom: 7 },
  input: { borderWidth: 1, borderColor: palette.border, borderRadius: 11, padding: 13, textAlign: "right", color: palette.text, backgroundColor: "#FBFCFE" },
  multiline: { minHeight: 78, textAlignVertical: "top" },
  priceRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginTop: 18 },
  priceLabel: { color: palette.muted, fontWeight: "700" },
  price: { color: palette.green, fontSize: 20, fontWeight: "900" },
  hint: { color: palette.muted, fontSize: 12, textAlign: "right", marginTop: 5, lineHeight: 18 },
  primary: { backgroundColor: palette.blue, borderRadius: 12, padding: 15, alignItems: "center", marginTop: 18 },
  primaryText: { color: palette.white, fontWeight: "800", fontSize: 16 },
  cardTitle: { color: palette.text, fontSize: 17, fontWeight: "800", textAlign: "right" },
  body: { color: palette.muted, textAlign: "right", lineHeight: 24, marginTop: 10 },
  notice: { backgroundColor: "#FFF7E6", borderRadius: 10, padding: 12, marginTop: 15 },
  noticeText: { color: "#8A5A00", textAlign: "right", fontWeight: "700" },
  stats: { flexDirection: "row", gap: 8, marginBottom: 14 },
  stat: { flex: 1, backgroundColor: palette.white, padding: 12, borderRadius: 13, alignItems: "center", borderWidth: 1, borderColor: palette.border },
  statNumber: { color: palette.blue, fontWeight: "900", fontSize: 18 },
  statLabel: { color: palette.muted, fontSize: 11, marginTop: 5 },
  footer: { alignItems: "center", marginTop: 24, gap: 5 },
  footerTitle: { color: palette.navy, fontWeight: "800" },
  footerText: { color: palette.muted, fontSize: 11, textAlign: "center" }
});
