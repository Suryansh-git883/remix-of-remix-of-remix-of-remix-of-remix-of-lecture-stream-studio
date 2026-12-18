// Server-function auth with Firebase: the browser attaches the signed-in user's ID token,
// the server verifies it with Firebase before any handler runs.
import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

export const attachFirebaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const headers: Record<string, string> = {};
  // The preview runs inside a frame where browsers may drop the admin cookie; send the token too.
  const admin = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("ms_admin") : null;
  if (admin) headers["X-Admin-Session"] = admin;
  const delegated = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("ms_delegate") : null;
  if (delegated) headers["X-Delegate-Session"] = delegated;
  return next({ headers });
});

export const requireFirebaseAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const header = getRequest()?.headers.get("authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Error("Please sign in.");
  const { verifyIdToken } = await import("@/server/firebase");
  const user = await verifyIdToken(token);
  return next({ context: { userId: user.uid, email: user.email, displayName: user.displayName } });
});

/** Admin panel access: a valid passcode session cookie makes the caller the admin. */
export const requirePasscodeAdmin = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const req = getRequest();
  const { isAdminRequest, ADMIN_UID } = await import("@/server/admin-session");
  if (!req || !(await isAdminRequest(req))) throw new Error("Enter the pass key to open the panel.");
  return next({ context: { userId: ADMIN_UID, email: "", displayName: "Admin" } });
});

/** Both panels share actions, but every delegated action revalidates its admin key. */
export const requireTeamAccess = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const req = getRequest();
  const { isAdminRequest, ADMIN_UID } = await import("@/server/admin-session");
  if (req && await isAdminRequest(req)) return next({ context: { userId: ADMIN_UID, email: "", displayName: "Main admin" } });
  const { delegatedAdminFor } = await import("@/server/delegated-session");
  const admin = req ? await delegatedAdminFor(req) : null;
  if (!admin) throw new Error("Enter a valid admin key to open the panel.");
  return next({ context: { userId: `key-admin:${admin.id}`, email: "", displayName: String(admin["holderName"] ?? "Admin") } });
});
