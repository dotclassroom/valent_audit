// One-time move of what the app kept in Netlify Blobs before Supabase:
// saved audits and the Search Console sign-in. Runs the first time the
// dashboard loads after this version is deployed, then records that it ran.
// Delete this file (and @netlify/blobs) once the live site has moved over.

import { getStore } from "@netlify/blobs";
import { db, must } from "./db.mjs";
import { readGoogleConnection, saveGoogleConnection, saveSnapshot } from "./store.mjs";

const DONE_KEY = "legacy-blobs-imported";

export async function importLegacyBlobsOnce() {
  const done = must(await db().from("app_state").select("key").eq("key", DONE_KEY).maybeSingle(), "app_state");
  if (done) return;

  let store;
  try {
    store = getStore({ name: "audits", consistency: "strong" });
  } catch {
    return; // No Blobs here (e.g. plain Node): nothing to import.
  }

  let snapshots = 0;
  const index = (await store.get("index", { type: "json" }).catch(() => null)) ?? [];
  for (const entry of index) {
    const snapshot = await store.get(`snapshots/${entry.id}`, { type: "json" }).catch(() => null);
    if (snapshot) {
      await saveSnapshot(snapshot);
      snapshots += 1;
    }
  }

  let google = false;
  const connection = await store.get("google-connection", { type: "json" }).catch(() => null);
  if (connection?.refreshToken && !(await readGoogleConnection())) {
    await saveGoogleConnection(connection);
    google = true;
  }

  must(
    await db().from("app_state").upsert({ key: DONE_KEY, value: { snapshots, google, at: new Date().toISOString() } }),
    "app_state",
  );
  console.log(`Imported ${snapshots} audit(s) from Netlify Blobs${google ? " and the Google sign-in" : ""}.`);
}
