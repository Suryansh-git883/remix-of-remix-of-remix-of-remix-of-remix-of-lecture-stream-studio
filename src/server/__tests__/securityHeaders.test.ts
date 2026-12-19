import { describe, expect, it } from "vitest";
import { withSecurityHeaders } from "../security-headers";

describe("security headers", () => {
  it("adds hardening headers and HSTS on https while keeping the body and status", async () => {
    const res = withSecurityHeaders(new Response("hi", { status: 201, headers: { "X-Powered-By": "x" } }), new Request("https://site.test/"));
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("hi");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'self'");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=");
    expect(res.headers.has("X-Powered-By")).toBe(false);
  });
  it("keeps a header the handler set and skips HSTS on http", () => {
    const res = withSecurityHeaders(new Response("", { headers: { "Referrer-Policy": "no-referrer" } }), new Request("http://localhost/"));
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.has("Strict-Transport-Security")).toBe(false);
  });
});
