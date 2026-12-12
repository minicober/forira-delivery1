import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
async function clients(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) throw new Error("AUTH_REQUIRED");
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) throw new Error("INVALID_SESSION");
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  return { user: data.user, admin };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  try {
    const { user, admin } = await clients(req);
    const {data:profile,error:profileError}=await admin.from("profiles").select("role").eq("id",user.id).maybeSingle();
    if(profileError||!profile)return reply({error:"PROFILE_NOT_FOUND"},403);
    if(profile.role!=="customer")return reply({error:"CUSTOMER_ONLY"},403);
    const b = await req.json();
    if (!b.quote_id || !["parcel", "person"].includes(b.order_type) || !["cash", "instapay"].includes(b.payment_method)) return reply({ error: "INVALID_ORDER_INPUT" }, 400);
    if (b.order_type === "parcel" && (typeof b.package_description !== "string" || !b.package_description.trim())) return reply({ error: "PACKAGE_DESCRIPTION_REQUIRED" }, 400);
    const { data: q, error: qe } = await admin.from("fare_quotes").select("*").eq("id", b.quote_id).eq("customer_id", user.id).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (qe) throw qe;
    if (!q) return reply({ error: "QUOTE_EXPIRED_OR_NOT_FOUND" }, 409);
    const { data: orderData, error } = await admin.from("delivery_orders").insert({
      quote_id: q.id, customer_id: user.id, order_type: b.order_type,
      pickup_address: q.pickup_address, pickup_lat: q.pickup_lat, pickup_lng: q.pickup_lng,
      dropoff_address: q.dropoff_address, dropoff_lat: q.dropoff_lat, dropoff_lng: q.dropoff_lng,
      route_distance_km: q.route_distance_km, fare_egp: q.total_fare_egp,
      payment_method: b.payment_method, payment_status: "unpaid", status: "pending",
      package_description: b.order_type === "parcel" ? b.package_description.trim() : null
    }).select("id,order_type,route_distance_km,fare_egp,payment_method,payment_status,status,created_at").single();
    if (error) throw error;
    return reply({ order: orderData, fare_matches_quote: Number(orderData.fare_egp) === Number(q.total_fare_egp) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN_ERROR";
    return reply({ error: msg === "AUTH_REQUIRED" || msg === "INVALID_SESSION" ? msg : "ORDER_CREATE_FAILED" }, msg === "AUTH_REQUIRED" || msg === "INVALID_SESSION" ? 401 : 500);
  }
});
