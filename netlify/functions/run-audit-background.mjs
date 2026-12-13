// POST /.netlify/functions/run-audit-background
//
// A Netlify background function: the caller gets 202 straight away and the
// audit keeps running for up to 15 minutes. Progress goes to the "status" blob,
// which the dashboard polls through /api/status.

import { runAudit } from "../shared/audit.mjs";
import { requireSession } from "../shared/http.mjs";
import { isRunInProgress, readGoogleConnection, readStatus, saveSnapshot, writeStatus } from "../shared/store.mjs";

export default async (request) => {
  const [config, denied] = await requireSession(request);
  if (denied) return;

  if (isRunInProgress(await readStatus())) return;

  const startedAt = new Date();
  // Never throw from here: Netlify retries a background function that errors,
  // which would start a second audit.
  try {
    await writeStatus({ state: "running", startedAt: startedAt.toISOString(), step: "Starting" });
    const snapshot = await runAudit({
      config,
      googleConnection: await readGoogleConnection(),
      now: startedAt,
      onStep: (step) => writeStatus({ state: "running", startedAt: startedAt.toISOString(), step }),
    });
    await saveSnapshot(snapshot);
    await writeStatus({ state: "done", startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), snapshotId: snapshot.id });
  } catch (error) {
    console.error("Audit failed", error);
    await writeStatus({ state: "error", startedAt: startedAt.toISOString(), error: error?.message ?? String(error) }).catch(() => {});
  }
};
