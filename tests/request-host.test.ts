import { describe, expect, it } from "vitest";
import { isAllowedRequestHost } from "../src/lib/request-host";

describe("canonical request host validation", () => {
  it("allows the configured host in all environments", () => {
    expect(isAllowedRequestHost("bank.example", "https://bank.example", false)).toBe(true);
    expect(isAllowedRequestHost("bank.example:443", "https://bank.example", false)).toBe(true);
    expect(isAllowedRequestHost("bank.example.attacker.test", "https://bank.example", false)).toBe(false);
  });

  it("allows only same-port loopback aliases in development", () => {
    expect(isAllowedRequestHost("127.0.0.1:3000", "http://localhost:3000", true)).toBe(true);
    expect(isAllowedRequestHost("[::1]:3000", "http://localhost:3000", true)).toBe(true);
    expect(isAllowedRequestHost("127.0.0.1:3001", "http://localhost:3000", true)).toBe(false);
    expect(isAllowedRequestHost("127.0.0.1:3000", "https://bank.example", true)).toBe(false);
    expect(isAllowedRequestHost("127.0.0.1:3000", "http://localhost:3000", false)).toBe(false);
  });

  it("rejects malformed or missing host configuration", () => {
    expect(isAllowedRequestHost("localhost:3000/evil", "http://localhost:3000", true)).toBe(false);
    expect(isAllowedRequestHost(null, "http://localhost:3000", true)).toBe(false);
    expect(isAllowedRequestHost("localhost:3000", undefined, true)).toBe(true);
    expect(isAllowedRequestHost("bank.example", undefined, true)).toBe(false);
  });
});
