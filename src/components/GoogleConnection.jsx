import { useState } from "react";
import { api } from "../api.js";
import { formatDateTime } from "../format.js";
import { SourceTag } from "./ui.jsx";

const PERMISSIONS = {
  siteOwner: "Owner",
  siteFullUser: "Full",
  siteRestrictedUser: "Restricted",
  siteUnverifiedUser: "Unverified",
};

// Lists the properties the connected account can see, so GSC_SITE_URL can be copied exactly.
function SiteList({ gscSiteUrl }) {
  const [state, setState] = useState({ status: "idle" });

  async function load() {
    setState({ status: "loading" });
    try {
      const { sites } = await api.googleSites();
      setState({ status: "done", sites });
    } catch (error) {
      setState({ status: "error", error: error.message });
    }
  }

  if (state.status === "idle") {
    return (
      <button type="button" className="link-button" onClick={load}>
        Show the properties this account can see
      </button>
    );
  }
  if (state.status === "loading") return <p className="muted small">Loading properties…</p>;
  if (state.status === "error") return <p className="small error-text">{state.error}</p>;
  if (!state.sites.length) return <p className="muted small">This Google account can't see any Search Console properties.</p>;

  const inUseFound = state.sites.some((site) => site.siteUrl === gscSiteUrl);
  return (
    <div className="site-list">
      <p className="muted small">
        Set <code>GSC_SITE_URL</code> in Netlify to one of these, exactly as written, then redeploy.
        {gscSiteUrl && !inUseFound && (
          <>
            {" "}
            <strong className="error-text">The current value, {gscSiteUrl}, isn't in this list.</strong>
          </>
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Property</th>
            <th scope="col">Your access</th>
            <th scope="col" />
          </tr>
        </thead>
        <tbody>
          {state.sites.map((site) => (
            <tr key={site.siteUrl}>
              <td>
                <code>{site.siteUrl}</code>
              </td>
              <td>{PERMISSIONS[site.permissionLevel] ?? site.permissionLevel}</td>
              <td>{site.siteUrl === gscSiteUrl ? <strong>In use</strong> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The Search Console sign-in: connect, reconnect, disconnect and see which properties are available.
export function GoogleConnection({ google, onChange }) {
  const [busy, setBusy] = useState(false);
  if (!google) return null;

  async function disconnect() {
    if (!window.confirm("Disconnect Search Console? Audits won't get Search Console data until you connect again.")) return;
    setBusy(true);
    try {
      await api.googleDisconnect();
      await onChange();
    } finally {
      setBusy(false);
    }
  }

  if (!google.oauthConfigured && !google.connected) {
    if (google.serviceAccount) return null; // Using a service account instead.
    return (
      <div className="connection">
        <SourceTag source="gsc" /> Search Console sign-in isn't set up yet: add <code>GOOGLE_OAUTH_CLIENT_ID</code> and{" "}
        <code>GOOGLE_OAUTH_CLIENT_SECRET</code> in Netlify and redeploy. The README has the steps.
      </div>
    );
  }

  if (!google.connected) {
    return (
      <div className="connection">
        <SourceTag source="gsc" />
        <span>Search Console isn't connected.</span>
        <a className="button primary" href="/api/google/connect">
          Connect Search Console
        </a>
        <span className="muted small">Sign in with the Google account that can see the client's property.</span>
      </div>
    );
  }

  return (
    <div className="connection connection-on">
      <div className="connection-row">
        <SourceTag source="gsc" />
        <span>
          Search Console connected as <strong>{google.email ?? "your Google account"}</strong>
          <span className="muted small"> · since {formatDateTime(google.connectedAt)}</span>
        </span>
        <span className="connection-actions">
          <a className="button secondary" href="/api/google/connect">
            Reconnect
          </a>
          <button type="button" className="secondary" onClick={disconnect} disabled={busy}>
            Disconnect
          </button>
        </span>
      </div>
      <SiteList gscSiteUrl={google.gscSiteUrl} />
    </div>
  );
}
