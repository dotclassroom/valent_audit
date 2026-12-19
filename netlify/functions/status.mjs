// GET /api/status -> the current or last audit run, plus which settings are configured.

import { publicSetup } from "../shared/config.mjs";
import { json, requireSession } from "../shared/http.mjs";
import { importLegacyBlobsOnce } from "../shared/legacy-blobs.mjs";
import { isRunInProgress, readGoogleConnection, readStatus } from "../shared/store.mjs";

export default async (request, context) => {
  const [config, denied] = await requireSession(request);
  if (denied) return denied;

  // Only the live site imports: Deploy Previews use the dev database, which
  // shouldn't receive the live audits or Google sign-in.
  try {
    if (context?.deploy?.context === "production") await importLegacyBlobsOnce();
  } catch (error) {
    console.error("Importing from Netlify Blobs failed; will retry on next load", error);
  }

  const status = await readStatus();
  // A run that has gone quiet for longer than the background limit has died.
  const run = status.state === "running" && !isRunInProgress(status)
    ? { ...status, state: "error", error: "The audit stopped before finishing. Check the function log in Netlify." }
    : status;

  return json({ run, setup: publicSetup(config, await readGoogleConnection()) });
};

export const config = { path: "/api/status" };
