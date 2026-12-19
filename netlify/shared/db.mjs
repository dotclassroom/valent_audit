// The Supabase connection, used only inside Netlify functions.
//
// SUPABASE_SECRET_KEY bypasses row-level security, so it must never reach the
// browser. Every table has row-level security on with no policies, which means
// the publishable key (if it ever leaked into the page) could read nothing.

import { createClient } from "@supabase/supabase-js";

function env(name) {
  const value = globalThis.Netlify?.env?.get(name) ?? globalThis.process?.env?.[name];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

let cached = null;

export function supabaseConfigured() {
  return Boolean(env("SUPABASE_URL") && env("SUPABASE_SECRET_KEY"));
}

export function db() {
  if (cached) return cached;
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SECRET_KEY");
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must both be set in the environment variables.");
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}

// Supabase returns { data, error } rather than throwing. This turns an error
// into a thrown Error with the table name, so failures are never silent.
export function must({ data, error }, what) {
  if (error) throw new Error(`Database error (${what}): ${error.message}`);
  return data;
}
