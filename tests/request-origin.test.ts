import { describe, expect, it } from "vitest";
import { getClientIp } from "../src/lib/client-ip";
import { hasSameOrigin } from "../src/lib/request-origin";

describe("request origin and client IP", () => {
  it("accepts only an exact same-origin header", () => {
    expect(hasSameOrigin(new Request("https://bank.example/api/action", {
      method: "POST",
      headers: { origin: "https://bank.example" },
    }))).toBe(true);
    expect(hasSameOrigin(new Request("https://bank.example/api/action", {
      method: "POST",
      headers: { origin: "https://attacker.example" },
    }))).toBe(false);
    expect(hasSameOrigin(new Request("https://bank.example/api/action", { method: "POST" }))).toBe(false);
  });

  it("accepts valid IP headers and ignores malformed forwarded values", () => {
    expect(getClientIp(new Request("https://bank.example", {
      headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.4" },
    }))).toBe("203.0.113.7");
    expect(getClientIp(new Request("https://bank.example", {
      headers: { "x-real-ip": "not-an-ip", "x-forwarded-for": "also-invalid" },
    }))).toBeUndefined();
    expect(getClientIp(new Request("https://bank.example", {
      headers: { "x-real-ip": "not-an-ip", "x-forwarded-for": "203.0.113.8, 10.0.0.4" },
    }))).toBe("203.0.113.8");
  });
});
