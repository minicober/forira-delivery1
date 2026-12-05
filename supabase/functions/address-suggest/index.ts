// FORIRA address autocomplete proxy. API key stays in Supabase secrets.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Authentication required" });
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY"), key = Deno.env.get("GEOAPIFY_API_KEY");
  if (!url || !anon || !key) return json(503, { error: "Address search is not configured" });
  const supabase = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) return json(401, { error: "Invalid session" });
    const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", auth.user.id).single();
    if (!profile || profile.role !== "customer" || profile.is_active === false) return json(403, { error: "Active customer account required" });
    const body = await req.json();
    const q = typeof body.query === "string" ? body.query.trim() : "";
    if (q.length < 3 || q.length > 120) return json(200, { suggestions: [] });
    const search = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
    search.searchParams.set("text", q + ", Alexandria, Egypt");
    search.searchParams.set("filter", "rect:29.7,30.9,30.2,31.4");
    search.searchParams.set("format", "json");
    search.searchParams.set("limit", "6");
    search.searchParams.set("lang", "ar");
    search.searchParams.set("apiKey", key);
    const response = await fetch(search, { signal: AbortSignal.timeout(9000) });
    if (!response.ok) return json(502, { error: "Address provider unavailable" });
    const result = await response.json();
    const suggestions = (result.results || []).filter((p: any) => typeof p.lat === "number" && typeof p.lon === "number" && p.lat >= 30.9 && p.lat <= 31.4 && p.lon >= 29.7 && p.lon <= 30.2).map((p: any) => ({
      label: [p.address_line1 || p.name, p.address_line2, p.city || p.suburb].filter(Boolean).join("، "),
      lat: p.lat, lng: p.lon,
    })).filter((p: any) => p.label);
    return json(200, { suggestions });
  } catch {
    return json(400, { error: "Invalid address search request" });
  }
});
