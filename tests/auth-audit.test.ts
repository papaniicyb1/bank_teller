import { describe, expect, it } from "vitest";
import { createAuthAuditHashes, createLockWindowKey } from "../src/lib/auth-audit";

describe("authentication audit fingerprints", () => {
  it("normalizes emails and never returns raw identifiers", () => {
    const first = createAuthAuditHashes(" Person@Example.com ", "203.0.113.8", "a".repeat(32));
    const normalized = createAuthAuditHashes("person@example.com", "203.0.113.8", "a".repeat(32));

    expect(first).toEqual(normalized);
    expect(first.identityHash).not.toContain("person@example.com");
    expect(first.ipHash).not.toContain("203.0.113.8");
  });

  it("separates scopes and secrets, and deduplicates a lock window", () => {
    const hashes = createAuthAuditHashes("person@example.com", "203.0.113.8", "a".repeat(32));
    const sameWindow = createLockWindowKey(
      hashes.identityHash,
      ["ip-window", "email-window"],
      "a".repeat(32),
    );

    expect(sameWindow).toBe(createLockWindowKey(
      hashes.identityHash,
      ["email-window", "ip-window"],
      "a".repeat(32),
    ));
    expect(sameWindow).not.toBe(createLockWindowKey(
      hashes.identityHash,
      ["email-window", "ip-window"],
      "b".repeat(32),
    ));
    expect(sameWindow).not.toBe(createLockWindowKey(
      createAuthAuditHashes("other@example.com", undefined, "a".repeat(32)).identityHash,
      ["email-window", "ip-window"],
      "a".repeat(32),
    ));
    expect(hashes.identityHash).not.toBe(hashes.ipHash);
  });
});
