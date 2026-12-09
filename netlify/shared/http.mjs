import { isAuthenticated } from "./auth.mjs";
import { readConfig } from "./config.mjs";

export function json(body, init = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...(init.headers ?? {}) },
  });
}

// Every function checks the session itself, as well as the edge gate.
// Returns [config, null] when signed in, or [null, errorResponse] when not.
export async function requireSession(request) {
  const config = readConfig();
  if (!config.password) {
    return [null, json({ error: "DASHBOARD_PASSWORD is not set in Netlify environment variables." }, { status: 500 })];
  }
  if (!(await isAuthenticated(request, config.password))) {
    return [null, json({ error: "Not signed in." }, { status: 401 })];
  }
  return [config, null];
}
