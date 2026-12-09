// Password gate in front of every page. Signed-out visitors go to /login.html;
// signed-out API calls get 401. The functions check the session again themselves.

import { isAuthenticated } from "../shared/auth.mjs";

export default async (request, context) => {
  const password = Netlify.env.get("DASHBOARD_PASSWORD");
  if (!password) {
    return new Response("DASHBOARD_PASSWORD is not set in Netlify environment variables.", { status: 500 });
  }
  if (await isAuthenticated(request, password)) return context.next();

  const { pathname } = new URL(request.url);
  if (pathname.startsWith("/api/") || pathname.startsWith("/.netlify/")) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  return Response.redirect(new URL("/login.html", request.url), 302);
};

export const config = {
  path: "/*",
  excludedPath: ["/login.html", "/api/login", "/favicon.svg"],
};
