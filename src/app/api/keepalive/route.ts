/**
 * GET /api/keepalive
 * Called once a day by a Vercel cron job (see vercel.json) so the free Supabase project
 * sees regular database activity and doesn't pause after 7 idle days.
 * Uses only the public anon key; row-level security means it reads no user data.
 */
export async function GET(request: Request) {
  // Reading the request keeps this route dynamic (never pre-rendered at build time).
  const from = request.headers.get("user-agent") ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ ok: false, reason: "Supabase is not configured" }, { status: 500 });

  try {
    const res = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    return Response.json({ ok: res.ok, status: res.status, at: new Date().toISOString(), cron: from.includes("vercel-cron") });
  } catch (e) {
    return Response.json({ ok: false, reason: (e as Error).message }, { status: 502 });
  }
}
