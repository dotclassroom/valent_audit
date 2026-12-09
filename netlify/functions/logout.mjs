import { clearedCookie } from "../shared/auth.mjs";
import { json } from "../shared/http.mjs";

export default async () => json({ ok: true }, { headers: { "Set-Cookie": clearedCookie() } });

export const config = { path: "/api/logout" };
