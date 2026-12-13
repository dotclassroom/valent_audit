// POST /api/google/disconnect -> forgets the stored Google sign-in and revokes it at Google.

import { revokeToken } from "../shared/google-oauth.mjs";
import { json, requireSession } from "../shared/http.mjs";
import { deleteGoogleConnection, readGoogleConnection } from "../shared/store.mjs";

export default async (request) => {
  if (request.method !== "POST") return json({ error: "Use POST." }, { status: 405 });
  const [, denied] = await requireSession(request);
  if (denied) return denied;

  const connection = await readGoogleConnection();
  if (connection?.refreshToken) await revokeToken(connection.refreshToken);
  await deleteGoogleConnection();
  return json({ ok: true });
};

export const config = { path: "/api/google/disconnect" };
