// Audit snapshots, run status and the Google sign-in, kept in Supabase.
//
// Phase 1, step 1 keeps the same functions the dashboard already used with
// Netlify Blobs, so nothing else had to change:
//   audit_snapshots  -> one row per saved audit (was snapshots/<id> + index)
//   app_state        -> the manual audit's run status (was "status")
//   connections      -> the Search Console sign-in for the client, with the
//                       refresh token encrypted (was "google-connection")
//
// There is still one client, built from the environment variables. Step 2
// (client workspaces) replaces that with a client picker.

import { readConfig } from "./config.mjs";
import { db, must } from "./db.mjs";
import { SAMPLE_CLIENT } from "./sample.mjs";
import { decryptSecret, encryptSecret } from "./secrets.mjs";

export const RUN_TIMEOUT_MS = 15 * 60 * 1000;
const STATUS_KEY = "manual-audit-status";

export function slugFor(domain) {
  return (domain ?? "client").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "client";
}

// The client this deployment works for, created on first use.
export async function currentClient(config = readConfig()) {
  const source = config.sampleMode ? SAMPLE_CLIENT : config.client;
  const row = {
    slug: slugFor(source.domain),
    name: source.name,
    url: source.url,
    domain: source.domain,
    brand_terms: source.brandTerms ?? [],
  };
  const existing = must(await db().from("clients").select("id, slug").eq("slug", row.slug).maybeSingle(), "clients");
  if (existing) return existing;
  return must(await db().from("clients").insert(row).select("id, slug").single(), "clients");
}

export async function readIndex() {
  const client = await currentClient();
  const rows = must(
    await db()
      .from("audit_snapshots")
      .select("id, created_at, mode, sources_ok")
      .eq("client_id", client.id)
      .order("created_at", { ascending: false }),
    "audit_snapshots",
  );
  return rows.map((row) => ({ id: row.id, createdAt: row.created_at, mode: row.mode, sources: row.sources_ok }));
}

export async function readSnapshot(id) {
  if (!/^[\w-]+$/.test(id)) return null;
  const client = await currentClient();
  const row = must(
    await db().from("audit_snapshots").select("snapshot").eq("id", id).eq("client_id", client.id).maybeSingle(),
    "audit_snapshots",
  );
  return row?.snapshot ?? null;
}

export async function saveSnapshot(snapshot) {
  const client = await currentClient();
  must(
    await db()
      .from("audit_snapshots")
      .upsert({
        id: snapshot.id,
        client_id: client.id,
        created_at: snapshot.createdAt,
        mode: snapshot.mode,
        sources_ok: Object.fromEntries(Object.entries(snapshot.sources).map(([name, result]) => [name, result.ok])),
        snapshot,
      }),
    "audit_snapshots",
  );
}

export async function readStatus() {
  const row = must(await db().from("app_state").select("value").eq("key", STATUS_KEY).maybeSingle(), "app_state");
  return row?.value ?? { state: "idle" };
}

export async function writeStatus(status) {
  const value = { ...status, updatedAt: new Date().toISOString() };
  must(await db().from("app_state").upsert({ key: STATUS_KEY, value, updated_at: value.updatedAt }), "app_state");
}

// A run that started less than 15 minutes ago and hasn't finished is still live.
export function isRunInProgress(status, nowMs = Date.now()) {
  return status?.state === "running" && nowMs - Date.parse(status.startedAt) < RUN_TIMEOUT_MS;
}

// Returns { refreshToken, email, scope, connectedAt } or null, as before.
export async function readGoogleConnection() {
  const client = await currentClient();
  const row = must(
    await db()
      .from("connections")
      .select("secret_encrypted, account_email, settings, connected_at, auth_mode")
      .eq("client_id", client.id)
      .eq("source", "gsc")
      .maybeSingle(),
    "connections",
  );
  if (!row?.secret_encrypted || row.auth_mode !== "oauth") return null;
  return {
    refreshToken: decryptSecret(row.secret_encrypted),
    email: row.account_email,
    scope: row.settings?.scope ?? null,
    connectedAt: row.connected_at,
  };
}

export async function saveGoogleConnection(connection) {
  const client = await currentClient();
  const now = new Date().toISOString();
  must(
    await db()
      .from("connections")
      .upsert(
        {
          client_id: client.id,
          source: "gsc",
          auth_mode: "oauth",
          account_email: connection.email,
          secret_encrypted: encryptSecret(connection.refreshToken),
          settings: { scope: connection.scope },
          connected_at: connection.connectedAt ?? now,
          updated_at: now,
        },
        { onConflict: "client_id,source" },
      ),
    "connections",
  );
}

export async function deleteGoogleConnection() {
  const client = await currentClient();
  must(
    await db()
      .from("connections")
      .update({ secret_encrypted: null, auth_mode: null, account_email: null, connected_at: null, updated_at: new Date().toISOString() })
      .eq("client_id", client.id)
      .eq("source", "gsc"),
    "connections",
  );
}
