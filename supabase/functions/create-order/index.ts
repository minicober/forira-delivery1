// FORIRA: create a cash delivery order using the signed-in customer's JWT.
// Routing is provided by Geoapify. Keep GEOAPIFY_API_KEY in Supabase secrets only.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validCoordinate(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Authentication required" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const geoapifyKey = Deno.env.get("GEOAPIFY_API_KEY");
  if (!supabaseUrl || !anonKey) return json(500, { error: "Server configuration incomplete" });
  if (!geoapifyKey) return json(503, { error: "Routing service is not configured yet" });

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return json(401, { error: "Invalid session" });
    const userId = authData.user.id;

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role, is_active").eq("id", userId).single();
    if (profileError || !profile || profile.role !== "customer" || profile.is_active === false) {
      return json(403, { error: "An active customer account is required" });
    }

    const body = await req.json();
    const pickupAddress = typeof body.pickup_address === "string" ? body.pickup_address.trim() : "";
    const dropoffAddress = typeof body.dropoff_address === "string" ? body.dropoff_address.trim() : "";
    const packageDescription = typeof body.package_description === "string" ? body.package_description.trim() : "";
    const { pickup_lat, pickup_lng, dropoff_lat, dropoff_lng } = body;

    if (!pickupAddress || pickupAddress.length > 500 || !dropoffAddress || dropoffAddress.length > 500) {
      return json(400, { error: "Valid pickup and dropoff addresses are required" });
    }
    if (packageDescription.length > 1000) return json(400, { error: "Package description is too long" });
    if (![pickup_lat, dropoff_lat].every((v) => validCoordinate(v, -90, 90)) ||
        ![pickup_lng, dropoff_lng].every((v) => validCoordinate(v, -180, 180))) {
      return json(400, { error: "Valid pickup and dropoff coordinates are required" });
    }

    const { data: pricing, error: pricingError } = await supabase
      .from("pricing_settings")
      .select("base_fee, price_per_km, minimum_fee")
      .eq("id", 1).single();
    if (pricingError || !pricing) return json(500, { error: "Pricing settings unavailable" });

    // Geoapify expects latitude,longitude waypoint pairs and returns route distance in meters.
    const waypoints = `${pickup_lat},${pickup_lng}|${dropoff_lat},${dropoff_lng}`;
    const routeUrl = new URL("https://api.geoapify.com/v1/routing");
    routeUrl.searchParams.set("waypoints", waypoints);
    routeUrl.searchParams.set("mode", "drive");
    routeUrl.searchParams.set("apiKey", geoapifyKey);

    const routeResponse = await fetch(routeUrl, {
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!routeResponse.ok) {
      // Do not expose provider response bodies or the API key to callers.
      return json(routeResponse.status === 429 ? 503 : 502, {
        error: routeResponse.status === 429
          ? "Routing service daily limit reached"
          : "Routing service failed",
      });
    }

    const route = await routeResponse.json();
    const meters = route?.features?.[0]?.properties?.distance;
    if (typeof meters !== "number" || !Number.isFinite(meters) || meters <= 0) {
      return json(422, { error: "No valid driving route found" });
    }

    const distanceKm = Math.round((meters / 1000) * 100) / 100;
    const calculated = Number(pricing.base_fee) + distanceKm * Number(pricing.price_per_km);
    const deliveryFee = Math.max(Number(pricing.minimum_fee), Math.ceil(calculated));

    const { data: order, error: insertError } = await supabase
      .from("delivery_orders")
      .insert({
        customer_id: userId,
        driver_id: null,
        pickup_address: pickupAddress,
        pickup_lat,
        pickup_lng,
        dropoff_address: dropoffAddress,
        dropoff_lat,
        dropoff_lng,
        package_description: packageDescription,
        distance_km: distanceKm,
        delivery_fee: deliveryFee,
        payment_method: "cash",
        payment_status: "unpaid",
        status: "pending",
      })
      .select("id, status, distance_km, delivery_fee, created_at")
      .single();

    if (insertError || !order) return json(400, { error: "Order could not be created" });
    return json(201, { order, routing_attribution: "Powered by Geoapify" });
  } catch {
    return json(400, { error: "Invalid request or order data" });
  }
});
