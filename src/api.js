async function request(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options });
  if (response.status === 401) {
    window.location.href = "/login.html";
    throw new Error("Not signed in.");
  }
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await response.json().catch(() => ({})) : {};
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  if (!isJson) throw new Error(`Unexpected response from ${path}.`);
  return body;
}

export const api = {
  status: () => request("/api/status"),
  audits: () => request("/api/audits"),
  async audit(id) {
    const snapshot = await request(`/api/audits?id=${encodeURIComponent(id)}`);
    if (!snapshot?.sources) throw new Error("That audit couldn't be loaded.");
    return snapshot;
  },
  async runAudit() {
    // Background function: answers 202 immediately, then progress shows in /api/status.
    const response = await fetch("/.netlify/functions/run-audit-background", { method: "POST", credentials: "same-origin" });
    if (response.status === 401) window.location.href = "/login.html";
    if (!response.ok) throw new Error(`Couldn't start the audit (${response.status}).`);
  },
  googleSites: () => request("/api/google/sites"),
  async googleDisconnect() {
    await request("/api/google/disconnect", { method: "POST" });
  },
  async logout() {
    await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
    window.location.href = "/login.html";
  },
};
