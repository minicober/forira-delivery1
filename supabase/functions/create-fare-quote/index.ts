import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return reply({ error: "AUTH_REQUIRED" }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: u, error: ue } = await userClient.auth.getUser();
    if (ue || !u.user) return reply({ error: "INVALID_SESSION" }, 401);
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const {data:profile,error:profileError}=await admin.from("profiles").select("role").eq("id",u.user.id).maybeSingle();
    if(profileError||!profile)return reply({error:"PROFILE_NOT_FOUND"},403);
    if(profile.role!=="customer")return reply({error:"CUSTOMER_ONLY"},403);
    const b = await req.json();
    const vals = [b.pickup_lat, b.pickup_lng, b.dropoff_lat, b.dropoff_lng];
    if (vals.some((v) => typeof v !== "number" || !Number.isFinite(v)) || b.pickup_lat < -90 || b.pickup_lat > 90 || b.dropoff_lat < -90 || b.dropoff_lat > 90 || b.pickup_lng < -180 || b.pickup_lng > 180 || b.dropoff_lng < -180 || b.dropoff_lng > 180 || typeof b.pickup_address !== "string" || !b.pickup_address.trim() || typeof b.dropoff_address !== "string" || !b.dropoff_address.trim()) return reply({ error: "INVALID_ROUTE_INPUT" }, 400);
    const coords = [b.pickup_lng, b.pickup_lat, b.dropoff_lng, b.dropoff_lat].join(",");
    const routeUrl = (host: string) => host + "/route/v1/driving/" + coords + "?overview=full&geometries=polyline&steps=false";
    const providers = [
      "https://router.project-osrm.org",
      "https://routing.openstreetmap.de/routed-car",
    ];
    let route: any = null;
    let providerUnavailable = true;
    for (const provider of providers) {
      try {
        const response = await fetch(routeUrl(provider), { signal: AbortSignal.timeout(9000) });
        if (!response.ok) continue;
        const candidate = await response.json();
        if (candidate.code === "Ok" && candidate.routes?.[0] && candidate.routes[0].distance > 0) {
          route = candidate;
          providerUnavailable = false;
          break;
        }
        if (candidate.code && candidate.code !== "Ok") providerUnavailable = false;
      } catch {
        // Try the backup routing provider before returning an error.
      }
    }
    if (!route) return providerUnavailable
      ? reply({ error: "ROUTE_SERVICE_UNAVAILABLE", message: "تعذر الاتصال بخدمات حساب الطريق. حاول مرة أخرى بعد قليل." }, 503)
      : reply({ error: "ROUTE_NOT_FOUND", message: "لم يتم العثور على طريق مناسب بين العنوانين." }, 422);
    const km = Math.round((route.routes[0].distance / 1000) * 100) / 100;
    const fare = Math.max(20, Math.round((15 + 5 * km) * 100) / 100);
    const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { data, error } = await admin.from("fare_quotes").insert({ customer_id: u.user.id, pickup_address: b.pickup_address.trim(), pickup_lat: b.pickup_lat, pickup_lng: b.pickup_lng, dropoff_address: b.dropoff_address.trim(), dropoff_lat: b.dropoff_lat, dropoff_lng: b.dropoff_lng, route_distance_km: km, base_fare_egp: 15, per_km_egp: 5, minimum_fare_egp: 20, total_fare_egp: fare, route_polyline: route.routes[0].geometry, expires_at: expires }).select("id,route_distance_km,base_fare_egp,per_km_egp,minimum_fare_egp,total_fare_egp,route_polyline,expires_at").single();
    if (error) throw error;
    return reply({ quote: data, currency: "EGP", pricing_rule: "max(20, 15 + 5 × road_km)", route_source: "OSRM/OpenStreetMap" });
  } catch (_e) { return reply({ error: "QUOTE_FAILED" }, 500); }
});