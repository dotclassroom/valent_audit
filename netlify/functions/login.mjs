import { createSessionToken, passwordMatches, sessionCookie } from "../shared/auth.mjs";
import { readConfig } from "../shared/config.mjs";
import { json } from "../shared/http.mjs";

export default async (request) => {
  if (request.method !== "POST") return json({ error: "Use POST." }, { status: 405 });

  const { password } = readConfig();
  if (!password) {
    return json({ error: "DASHBOARD_PASSWORD is not set in Netlify environment variables." }, { status: 500 });
  }

  const body = await request.json().catch(() => ({}));
  if (!(await passwordMatches(body.password, password))) {
    // Slow down guessing a little.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return json({ error: "Wrong password." }, { status: 401 });
  }

  return json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(await createSessionToken(password)) } });
};

export const config = { path: "/api/login" };
