// Audit snapshots and run status, kept in Netlify Blobs.
//
// Keys:
//   index              -> [{ id, createdAt, mode, sources: { ahrefs, gsc, psi } }], newest first
//   snapshots/<id>     -> the full snapshot
//   status             -> { state: "idle" | "running" | "done" | "error", ... }
//   google-connection  -> { refreshToken, email, scope, connectedAt } for Search Console sign-in

import { getStore } from "@netlify/blobs";

export const RUN_TIMEOUT_MS = 15 * 60 * 1000;

export function auditStore() {
  return getStore({ name: "audits", consistency: "strong" });
}

export async function readIndex(store = auditStore()) {
  return (await store.get("index", { type: "json" })) ?? [];
}

export async function readSnapshot(id, store = auditStore()) {
  if (!/^[\w-]+$/.test(id)) return null;
  return store.get(`snapshots/${id}`, { type: "json" });
}

export async function saveSnapshot(snapshot, store = auditStore()) {
  await store.setJSON(`snapshots/${snapshot.id}`, snapshot);
  const index = await readIndex(store);
  const entry = {
    id: snapshot.id,
    createdAt: snapshot.createdAt,
    mode: snapshot.mode,
    sources: Object.fromEntries(Object.entries(snapshot.sources).map(([name, result]) => [name, result.ok])),
  };
  await store.setJSON("index", [entry, ...index.filter((item) => item.id !== snapshot.id)]);
}

export async function readStatus(store = auditStore()) {
  return (await store.get("status", { type: "json" })) ?? { state: "idle" };
}

export async function writeStatus(status, store = auditStore()) {
  await store.setJSON("status", { ...status, updatedAt: new Date().toISOString() });
}

// A run that started less than 15 minutes ago and hasn't finished is still live.
export function isRunInProgress(status, nowMs = Date.now()) {
  return status?.state === "running" && nowMs - Date.parse(status.startedAt) < RUN_TIMEOUT_MS;
}

export async function readGoogleConnection(store = auditStore()) {
  return store.get("google-connection", { type: "json" });
}

export async function saveGoogleConnection(connection, store = auditStore()) {
  await store.setJSON("google-connection", connection);
}

export async function deleteGoogleConnection(store = auditStore()) {
  await store.delete("google-connection");
}
