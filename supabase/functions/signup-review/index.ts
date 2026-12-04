// New-account approval for Invest Desk.
//  notify : called by a newly registered user once their two-step sign-in is on; emails the owner a review link.
//  get    : the review page loads who is asking (needs the secret token from that email).
//  decide : approve or reject (same token, single use).
import { createClient } from "jsr:@supabase/supabase-js@2";

const SITE = "https://adheesh987.github.io/Finance-investment-/";
const ORIGINS = ["https://adheesh987.github.io", "http://localhost:8765"];
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const cors = (o: string) => ({ "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "no-store" });
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const TOKEN = /^[a-f0-9]{64}$/;

async function sendMail(to: string, subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, why: "RESEND_API_KEY not set" };
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("MAIL_FROM") || "Invest Desk <onboarding@resend.dev>", to: [to], subject, html }) });
  return { ok: r.ok, why: r.ok ? "" : (await r.text()).slice(0, 200) };
}

async function notify(req: Request) {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return [401, { error: "sign in first" }];
  let aal = "aal1"; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  if (aal !== "aal2") return [403, { error: "finish two-step sign-in first" }];
  const { data: m } = await admin.from("members").select("status,label,email").eq("user_id", user.id).maybeSingle();
  if (!m || m.status !== "pending") return [200, { status: m?.status || "none" }];
  const { data: open } = await admin.from("reviews").select("token,created_at").eq("user_id", user.id).is("decided_at", null).maybeSingle();
  if (open && Date.now() - new Date(open.created_at).getTime() < 24 * 3600e3) return [200, { status: "pending", sent: true }];   // at most one email a day per person
  if (open) await admin.from("reviews").delete().eq("token", open.token);
  const { data: rv, error } = await admin.from("reviews").insert({ user_id: user.id }).select("token").single();
  if (error) return [500, { error: "could not create review" }];
  const { data: owner } = await admin.from("members").select("email").eq("role", "owner").eq("active", true).limit(1).maybeSingle();
  if (!owner?.email) return [500, { error: "no owner" }];
  const link = `${SITE}#review=${rv.token}`;
  const sent = await sendMail(owner.email, `Approve new Invest Desk account: ${m.label}`,
    `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:20px;border:1px solid #eee;border-radius:10px">
      <h2 style="color:#ff9f1c;margin-top:0">New account waiting for approval</h2>
      <p>Someone has registered on Invest Desk and turned on two-step sign-in.</p>
      <table style="font-size:14px"><tr><td style="color:#666;padding-right:12px">Username</td><td><b>${esc(m.label)}</b></td></tr>
      <tr><td style="color:#666;padding-right:12px">Email</td><td>${esc(user.email || "")}</td></tr>
      <tr><td style="color:#666;padding-right:12px">Registered</td><td>${esc(new Date(user.created_at).toUTCString())}</td></tr></table>
      <p style="margin:22px 0"><a href="${link}" style="background:#ff9f1c;color:#000;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Review: approve or reject</a></p>
      <p style="font-size:12px;color:#888">The link opens a page where you choose Approve or Reject. It works once. If you don't recognise this person, reject.</p></div>`);
  return [200, { status: "pending", sent: sent.ok, why: sent.why }];
}

async function lookup(token: string) {
  if (!TOKEN.test(token || "")) return null;
  const { data: rv } = await admin.from("reviews").select("token,user_id,created_at,decided_at").eq("token", token).maybeSingle();
  if (!rv || rv.decided_at || Date.now() - new Date(rv.created_at).getTime() > 14 * 864e5) return null;
  const { data: m } = await admin.from("members").select("label,email,status,joined_at,role").eq("user_id", rv.user_id).maybeSingle();
  return m && m.role !== "owner" ? { rv, m } : null;
}

Deno.serve(async req => {
  const h = cors(req.headers.get("origin") || "");
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "POST" || !ORIGINS.includes(req.headers.get("origin") || "")) return new Response('{"error":"not allowed"}', { status: 403, headers: h });
  let body: Record<string, unknown> = {}; try { body = await req.json(); } catch { /* */ }
  let out: [number, unknown] = [400, { error: "unknown action" }];
  try {
    if (body.action === "notify") out = await notify(req) as [number, unknown];
    else if (body.action === "get") { const x = await lookup(String(body.token)); out = x ? [200, { label: x.m.label, email: x.m.email, joined: x.m.joined_at, status: x.m.status }] : [404, { error: "This review link has already been used or has expired." }]; }
    else if (body.action === "decide") {
      const x = await lookup(String(body.token));
      if (!x) out = [404, { error: "This review link has already been used or has expired." }];
      else {
        const ok = body.approve === true;
        await admin.from("members").update({ status: ok ? "approved" : "rejected", active: ok, decided_at: new Date().toISOString() }).eq("user_id", x.rv.user_id).neq("role", "owner");
        await admin.from("reviews").update({ decided_at: new Date().toISOString() }).eq("token", x.rv.token);
        out = [200, { status: ok ? "approved" : "rejected", label: x.m.label }];
      }
    }
  } catch (e) { out = [500, { error: "server error" }]; console.error(e); }
  return new Response(JSON.stringify(out[1]), { status: out[0], headers: h });
});
