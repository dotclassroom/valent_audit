import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { GoogleConnection } from "./components/GoogleConnection.jsx";
import { formatDateTime } from "./format.js";
import { AuditBody, SECTION_LINKS } from "./sections.jsx";

const POLL_MS = 3000;

function SetupChecklist({ setup }) {
  if (setup.sampleMode) return null;
  const items = [
    { done: setup.configured.clientUrl, label: "CLIENT_URL" },
    { done: setup.configured.ahrefs, label: "AHREFS_API_KEY" },
    { done: setup.configured.gscSite, label: "GSC_SITE_URL" },
    { done: setup.configured.gscAuth, label: "a Search Console connection (see below)" },
    { done: setup.configured.psiKey, label: "PSI_API_KEY (without it PageSpeed usually fails on quota)" },
  ];
  const missing = items.filter((item) => !item.done);
  if (!missing.length) return null;
  return (
    <div className="notice" role="status">
      <strong>Not set up yet:</strong> {missing.map((item) => item.label).join("; ")}. Settings go in Netlify's environment variables,
      followed by a redeploy. Audits still run; the sources without settings show an error. See the README.
    </div>
  );
}

function RunStatus({ run }) {
  if (!run) return null;
  if (run.state === "running") {
    return (
      <span className="run-status" role="status">
        <span className="spinner" aria-hidden="true" /> {run.step ?? "Running"}…
      </span>
    );
  }
  if (run.state === "error") return <span className="run-status error" role="status">Last run failed: {run.error}</span>;
  return null;
}

// After Google sign-in the callback returns to /?google=connected or /?google=error&message=...
function readGoogleReturn() {
  const params = new URLSearchParams(window.location.search);
  const result = params.get("google");
  if (!result) return null;
  window.history.replaceState(null, "", window.location.pathname + window.location.hash);
  return result === "connected"
    ? { ok: true, text: "Search Console connected. Check GSC_SITE_URL matches one of the properties listed, then run an audit." }
    : { ok: false, text: params.get("message") || "Google sign-in didn't complete." };
}

export default function App() {
  const [googleReturn] = useState(readGoogleReturn);
  const [setup, setSetup] = useState(null);
  const [run, setRun] = useState(null);
  const [audits, setAudits] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const pollTimer = useRef(null);

  const refreshSetup = useCallback(async () => {
    const status = await api.status();
    setSetup(status.setup);
  }, []);

  const loadAudits = useCallback(async (selectNewest = false) => {
    const { audits: list } = await api.audits();
    setAudits(list);
    setSelectedId((current) => (selectNewest || !current ? list[0]?.id ?? null : current));
  }, []);

  const poll = useCallback(async () => {
    clearTimeout(pollTimer.current);
    try {
      const status = await api.status();
      setRun(status.run);
      setSetup(status.setup);
      if (status.run.state === "running") {
        pollTimer.current = setTimeout(poll, POLL_MS);
      } else if (status.run.state === "done") {
        await loadAudits(true);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [loadAudits]);

  // First load: settings, run status and the list of audits.
  useEffect(() => {
    (async () => {
      try {
        const status = await api.status();
        setSetup(status.setup);
        setRun(status.run);
        await loadAudits();
        if (status.run.state === "running") pollTimer.current = setTimeout(poll, POLL_MS);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
    return () => clearTimeout(pollTimer.current);
  }, [loadAudits, poll]);

  // Load the selected audit.
  useEffect(() => {
    if (!selectedId) {
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    api
      .audit(selectedId)
      .then((data) => !cancelled && setSnapshot(data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  async function startAudit() {
    setError(null);
    setRun({ state: "running", step: "Starting" });
    try {
      await api.runAudit();
      pollTimer.current = setTimeout(poll, POLL_MS);
    } catch (err) {
      setRun(null);
      setError(err.message);
    }
  }

  const running = run?.state === "running";
  const client = snapshot?.client ?? setup?.client;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-logo">
              <img className="brand-mark" src="/brand/valent-mark-black.png" alt="" />
              <img className="brand-wordmark" src="/brand/valent-wordmark-black.png" alt="Valent" />
            </span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-name">Visibility Report</span>
            {client && (
              <span className="client">
                {client.name}
                {client.url && (
                  <a href={client.url} target="_blank" rel="noreferrer" className="muted">
                    {client.domain ?? client.url}
                  </a>
                )}
              </span>
            )}
          </div>
          <div className="actions">
            {audits.length > 0 && (
              <label className="picker">
                <span className="sr-only">Audit</span>
                <select value={selectedId ?? ""} onChange={(event) => setSelectedId(event.target.value)}>
                  {audits.map((audit, index) => (
                    <option key={audit.id} value={audit.id}>
                      {formatDateTime(audit.createdAt)}
                      {index === 0 ? " (latest)" : ""}
                      {audit.mode === "sample" ? " · sample" : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" className="primary" onClick={startAudit} disabled={running || loading}>
              {running ? "Running…" : "Run audit"}
            </button>
            <button type="button" className="secondary" onClick={api.logout}>
              Sign out
            </button>
          </div>
        </div>
        <nav className="section-nav" aria-label="Themes">
          {SECTION_LINKS.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              {section.name}
            </a>
          ))}
          <RunStatus run={run} />
        </nav>
      </header>

      <main>
        {error && (
          <div className="source-error" role="alert">
            {error}
          </div>
        )}
        {googleReturn && (
          <div className={googleReturn.ok ? "notice" : "source-error"} role="status">
            {googleReturn.text}
          </div>
        )}
        {setup && <SetupChecklist setup={setup} />}
        {setup && !setup.sampleMode && <GoogleConnection google={setup.google} onChange={refreshSetup} />}
        {snapshot?.mode === "sample" && (
          <div className="notice">
            <strong>Sample data.</strong> This audit was generated with SAMPLE_MODE on and describes a made-up business, not a real site.
          </div>
        )}

        {loading ? (
          <p className="muted">Loading…</p>
        ) : !audits.length ? (
          <div className="empty">
            <h1>No audits yet</h1>
            <p className="muted">Run the first audit to pull Ahrefs, Search Console and PageSpeed data. It takes a few minutes.</p>
            <button type="button" className="primary" onClick={startAudit} disabled={running}>
              {running ? "Running…" : "Run first audit"}
            </button>
          </div>
        ) : snapshot ? (
          <>
            <p className="muted audit-meta">
              Audit run {formatDateTime(snapshot.createdAt)} · took {Math.round(snapshot.durationMs / 1000)} s
            </p>
            <AuditBody snapshot={snapshot} />
          </>
        ) : (
          <p className="muted">Loading audit…</p>
        )}
      </main>
    </div>
  );
}
