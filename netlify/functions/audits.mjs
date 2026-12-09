// GET /api/audits          -> list of saved audits, newest first
// GET /api/audits?id=<id>  -> one full snapshot

import { json, requireSession } from "../shared/http.mjs";
import { readIndex, readSnapshot } from "../shared/store.mjs";

export default async (request) => {
  const [, denied] = await requireSession(request);
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return json({ audits: await readIndex() });

  if (!/^[\w-]+$/.test(id)) return json({ error: "Invalid audit id." }, { status: 400 });
  const snapshot = await readSnapshot(id);
  return snapshot ? json(snapshot) : json({ error: "Audit not found." }, { status: 404 });
};

export const config = { path: "/api/audits" };
