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

async function geocodeAlexandria(address: string, apiKey: string): Promise<{ lat: number; lng: number } | null> {
  const url = new URL("https://api.geoapify.com/v1/geocode/search");
  url.searchParams.set("text", `${address}, Alexandria, Egypt`);
  url.searchParams.set("filter", "rect:29.7,30.9,30.2,31.4");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("apiKey", apiKey);
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;
  const result = await response.json();
  const item = result?.results?.[0];
  const lat = item?.lat;
  const lng = item?.lon;
  if (!validCoordinate(lat, 30.9, 31.4) || !validCoordinate(lng, 29.7, 30.2)) return null;
  return { lat, lng };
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
    const orderType = body.order_type === "passenger" ? "passenger" : "package";
    if (!pickupAddress || pickupAddress.length > 500 || !dropoffAddress || dropoffAddress.length > 500) {
      return json(400, { error: "اكتب عنوان الاستلام والتسليم بالتفصيل" });
    }
    if (packageDescription.length > 1000) return json(400, { error: "Package description is too long" });
    if (orderType === "passenger" && packageDescription !== "توصيل شخص واحد") return json(400, { error: "Passenger rides are limited to one passenger" });

    // Prefer validated customer map pins; geocode text only when a pin is absent.
    const pickupLat = body.pickup_lat, pickupLng = body.pickup_lng;
    const dropoffLat = body.dropoff_lat, dropoffLng = body.dropoff_lng;
    const hasPickupPin = validCoordinate(pickupLat,30.9,31.4) && validCoordinate(pickupLng,29.7,30.2);
    const hasDropoffPin = validCoordinate(dropoffLat,30.9,31.4) && validCoordinate(dropoffLng,29.7,30.2);
    const [geoPickup,geoDropoff] = await Promise.all([
      hasPickupPin ? Promise.resolve(null) : geocodeAlexandria(pickupAddress,geoapifyKey),
      hasDropoffPin ? Promise.resolve(null) : geocodeAlexandria(dropoffAddress,geoapifyKey),
    ]);
    const pickupPoint = hasPickupPin ? {lat:pickupLat as number,lng:pickupLng as number} : geoPickup;
    const dropoffPoint = hasDropoffPin ? {lat:dropoffLat as number,lng:dropoffLng as number} : geoDropoff;
    if(!pickupPoint||!dropoffPoint) return json(422,{error:"تعذر تحديد أحد العنوانين داخل الإسكندرية. حدد النقطتين على الخريطة أو أضف وصف العنوان."});
    const pickup_lat=pickupPoint.lat, pickup_lng=pickupPoint.lng;
    const dropoff_lat=dropoffPoint.lat, dropoff_lng=dropoffPoint.lng;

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
    // Passenger meter tariff: 15 EGP flag-fall + 5 EGP per routed kilometer.
    // Package delivery continues to use the existing database pricing settings.
    const baseFare = orderType === "passenger" ? 15 : Number(pricing.base_fee);
    const pricePerKm = orderType === "passenger" ? 5 : Number(pricing.price_per_km);
    const calculated = baseFare + distanceKm * pricePerKm;
    const deliveryFee = Math.max(Number(pricing.minimum_fee), Math.ceil(calculated));

    if (body.quote_only === true) {
      return json(200, { quote: { distance_km: distanceKm, delivery_fee: deliveryFee, order_type: orderType, base_fare: baseFare, price_per_km: pricePerKm, minimum_fee: Number(pricing.minimum_fee), currency: "EGP" } });
    }

    // Reject a changed server-side calculation instead of silently creating
    // an order at a different fare than the customer confirmed.
    if (typeof body.expected_delivery_fee === "number" &&
        Math.round(body.expected_delivery_fee) !== deliveryFee) {
      return json(409, {
        error: "تغير السعر المحسوب. أعد حساب السعر قبل تأكيد الطلب.",
        quote: { distance_km: distanceKm, delivery_fee: deliveryFee, order_type: orderType, base_fare: baseFare, price_per_km: pricePerKm, currency: "EGP" },
      });
    }
    if (typeof body.expected_distance_km === "number" &&
        Math.round(body.expected_distance_km * 100) !== Math.round(distanceKm * 100)) {
      return json(409, {
        error: "تغيرت المسافة المحسوبة. أعد حساب السعر قبل تأكيد الطلب.",
        quote: { distance_km: distanceKm, delivery_fee: deliveryFee, order_type: orderType, base_fare: baseFare, price_per_km: pricePerKm, currency: "EGP" },
      });
    }

    const { data: order, error: insertError } = await supabase
      .from("delivery_orders")
      .insert({
        customer_id: userId,
        order_type: orderType,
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
