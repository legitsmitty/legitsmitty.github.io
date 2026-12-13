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

const slim = (x: any) => ({
  id: x.id, object: x.object, name: x.name, versionName: x.versionName ?? null,
  timeCreated: x.timeCreated ?? 0, duration: x.duration ?? null,
  children: Array.isArray(x.children) ? x.children.map((c: any) => c.id) : [],
});
async function allBoxes(key: string, project: string): Promise<any[]> {
  const all = await samply(key, "/projects/" + project + "/all");
  return (Array.isArray(all) ? all : all?.data ?? []).filter((x: any) => x && !x.trashed && !x.hidden);
}
// everything reachable from some roots: folders open up, stacks bring their versions
function scope(boxes: any[], roots: string[] | null): any[] {
  if (!roots) return boxes;
  const by = new Map(boxes.map((x: any) => [x.id, x])), keep = new Map<string, any>(), todo = [...roots];
  while (todo.length) {
    const id = todo.shift()!, x = by.get(id);
    if (!x || keep.has(id)) continue;
    keep.set(id, x);
    if (x.object === "folder" || x.object === "stack") for (const c of x.children ?? []) todo.push(c.id ?? c);
  }
  // a single file inside a stack: bring the whole stack, so new versions show up later
  for (const x of boxes) if (x.object === "stack" && (x.children ?? []).some((c: any) => keep.has(c.id ?? c)) && !keep.has(x.id)) {
    keep.set(x.id, x);
    for (const c of x.children ?? []) { const f = by.get(c.id ?? c); if (f) keep.set(f.id, f); }
  }
  return [...keep.values()];
}
// pull the ids that might be in a Samply link: path pieces and query values
function linkIds(u: URL): string[] {
  const out: string[] = [];
  const words = new Set(["project", "projects", "player", "players", "share", "shared", "embed", "folder", "track", "tracks", "preferences"]);
  for (const part of u.pathname.split("/").reverse()) if (okId(part) && part.length >= 6 && !words.has(part.toLowerCase())) out.push(part);
  for (const v of u.searchParams.values()) if (okId(v) && v.length >= 6) out.push(v);
  return [...new Set(out)].slice(0, 4);
}
const sameLink = (a: string, b: string) => {
  const n = (s: string) => String(s || "").replace(/^https?:\/\/(www\.)?/i, "").replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
  return !!a && !!b && n(a) === n(b);
};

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
      return json((await allBoxes(key, b.project)).map(slim));
    }
    if (op === "link") {
      let u: URL;
      try { u = new URL(String(b.url ?? "").trim()); } catch { return fail("Paste a full Samply link, like https://samply.app/p/..."); }
      if (!/(^|\.)samply\.app$/i.test(u.hostname)) return fail("That link isn't a Samply link");
      const ids = linkIds(u);
      let player: any = null, project: any = null;
      for (const id of ids) {
        try { player = await samply(key, "/players/" + id); if (player?.id) break; player = null; } catch (_) { player = null; }
      }
      if (!player) {
        const ps = await samply(key, "/players").catch(() => []);
        const list = Array.isArray(ps) ? ps : ps?.data ?? [];
        player = list.find((p: any) => sameLink(p.playerUrl, u.href) || ids.includes(p.id)) ?? null;
      }
      if (!player) for (const id of ids) {
        try { project = await samply(key, "/projects/" + id); if (project?.id) break; project = null; } catch (_) { project = null; }
      }
      if (!player && !project) return fail("Couldn't open that link with your Samply account. It has to be a link to one of your own projects or players");
      const pid = player ? player.projectid : project.id;
      if (!okId(pid)) return fail("That link doesn't point at a project");
      const boxes = await allBoxes(key, pid);
      const roots = player ? (Array.isArray(player.boxids) && player.boxids.length ? player.boxids : player.folderid ? [player.folderid] : null) : null;
      let name = player?.name || project?.name || "";
      if (!name) { try { name = (await samply(key, "/projects/" + pid))?.name || ""; } catch (_) { /* keep it blank */ } }
      return json({ project: pid, name, url: u.href, files: scope(boxes, roots).map(slim) });
    }
    if (op === "track") {
      // the current versions of one linked track: a stack's children, or a lone file (or the stack it has since joined)
      if (!okId(b.project) || !okId(b.track)) return fail("That song isn't linked to Samply");
      const boxes = await allBoxes(key, b.project), by = new Map(boxes.map((x: any) => [x.id, x]));
      let t = by.get(b.track);
      if (!t) return fail("That track isn't in Samply anymore");
      if (t.object === "file") t = boxes.find((x: any) => x.object === "stack" && (x.children ?? []).some((c: any) => (c.id ?? c) === t.id)) ?? t;
      const vs = t.object === "stack" ? (t.children ?? []).map((c: any) => by.get(c.id ?? c)).filter((f: any) => f && f.object === "file") : [t];
      return json({ track: t.id, name: t.name, versions: vs.map(slim) });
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
