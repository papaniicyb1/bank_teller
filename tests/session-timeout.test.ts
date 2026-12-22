import { describe, expect, it } from "vitest";
import {
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_IDLE_WARNING_MS,
  SESSION_MAX_AGE_SECONDS,
  getSessionIdleState,
} from "../src/lib/session-timeout";

describe("session idle timeout policy", () => {
  it("warns five minutes before the 30-minute session limit", () => {
    expect(SESSION_MAX_AGE_SECONDS).toBe(30 * 60);
    expect(getSessionIdleState(0, SESSION_IDLE_TIMEOUT_MS - SESSION_IDLE_WARNING_MS - 1)).toBe("active");
    expect(getSessionIdleState(0, SESSION_IDLE_TIMEOUT_MS - SESSION_IDLE_WARNING_MS)).toBe("warning");
    expect(getSessionIdleState(0, SESSION_IDLE_TIMEOUT_MS - 1)).toBe("warning");
    expect(getSessionIdleState(0, SESSION_IDLE_TIMEOUT_MS)).toBe("expired");
  });

  it("does not treat a future activity timestamp as idle", () => {
    expect(getSessionIdleState(10_000, 9_000)).toBe("active");
  });
});
