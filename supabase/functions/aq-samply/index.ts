// Album Quest <-> Samply: imports song versions from a player's own Samply account.
// Each player pastes their own Samply API token (samply.app/preferences/api). It is kept in
// public.aq_samply and never sent back to the browser; this function reads it with the
// service role and makes the Samply calls server-side (Samply's API has no browser CORS).
// Deployed with JWT verification off: Album Quest uses its own session tokens, checked by session_account().
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://samply.app/api/v0";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-file-name, content-length",
};
const MAX_BYTES = 400 * 1024 * 1024; // a WAV this big would not fit the 50 MB FLAC cap anyway

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (msg: string, status = 400) => json({ error: msg }, status);
const okId = (s: unknown) => typeof s === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(s);

async function samply(key: string, path: string): Promise<any> {
  const r = await fetch(API + path, { headers: { Authorization: "Bearer " + key } });
  if (r.status === 401 || r.status === 403) throw new Error("Samply turned that token down. Make a new one at samply.app/preferences/api");
  if (r.status === 429) throw new Error("Samply says slow down. Wait a minute and try again");
  if (r.status === 404) throw new Error("Samply could not find that");
  if (!r.ok) throw new Error("Samply had a problem (" + r.status + ")");
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return fail("method not allowed", 405);
  let b: any;
  try { b = await req.json(); } catch { return fail("bad request"); }
  const { token, op } = b ?? {};
  if (typeof token !== "string" || !token) return fail("Log in first", 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    if (op === "connect") {
      const key = String(b.key ?? "").trim();
      if (key.length < 10 || key.length > 400 || /\s/.test(key)) return fail("That does not look like a Samply token");
      const projects = await samply(key, "/projects");
      const { error } = await db.rpc("aq_samply_set", { p_token: token, p_key: key });
      if (error) return fail(error.message, 401);
      return json({ ok: true, projects: Array.isArray(projects) ? projects.length : 0 });
    }
    const { data: key, error } = await db.rpc("aq_samply_key", { p_token: token });
    if (error) return fail(error.message, 401);
    if (!key) return fail("Connect Samply first", 409);

    if (op === "projects") {
      const ps = await samply(key, "/projects");
      return json((Array.isArray(ps) ? ps : ps?.data ?? [])
        .filter((p: any) => p && !p.archived)
        .map((p: any) => ({ id: p.id, name: p.name, timeModified: p.timeModified ?? p.timeCreated ?? 0 }))
        .sort((a: any, c: any) => c.timeModified - a.timeModified));
    }
    if (op === "files") {
      if (!okId(b.project)) return fail("Pick a project");
      const all = await samply(key, "/projects/" + b.project + "/all");
      const boxes = (Array.isArray(all) ? all : all?.data ?? []).filter((x: any) => x && !x.trashed && !x.hidden);
      return json(boxes.map((x: any) => ({
        id: x.id, object: x.object, name: x.name, versionName: x.versionName ?? null,
        timeCreated: x.timeCreated ?? 0, duration: x.duration ?? null,
        children: Array.isArray(x.children) ? x.children.map((c: any) => c.id) : [],
      })));
    }
    if (op === "download") {
      if (!okId(b.project) || !okId(b.file)) return fail("Pick a version");
      const d = await samply(key, "/projects/" + b.project + "/files/" + b.file + "/download");
      if (!d?.url) throw new Error("Samply did not give a download link");
      const r = await fetch(d.url);
      if (!r.ok || !r.body) throw new Error("Could not download it from Samply (" + r.status + ")");
      const len = Number(r.headers.get("content-length") || 0);
      if (len > MAX_BYTES) return fail("That file is over 400 MB");
      const h: Record<string, string> = { ...CORS, "Content-Type": r.headers.get("content-type") || "application/octet-stream" };
      if (len) h["Content-Length"] = String(len);
      return new Response(r.body, { headers: h });
    }
    return fail("unknown op");
  } catch (e) {
    return fail(String((e as Error).message || e), 502);
  }
});
