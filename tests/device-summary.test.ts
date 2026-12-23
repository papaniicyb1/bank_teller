import { describe, expect, it } from "vitest";
import { createLoginHistoryData, summarizeDevice } from "../src/lib/device-summary";

describe("sign-in device summaries", () => {
  it("summarizes common browser and operating system combinations", () => {
    expect(summarizeDevice("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36"))
      .toBe("Chrome on Windows");
    expect(summarizeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1"))
      .toBe("Safari on iOS");
    expect(summarizeDevice(null)).toBe("Unknown browser on an unknown device");
  });

  it("stores only a pseudonymized IP fingerprint and a coarse device label", () => {
    const history = createLoginHistoryData(
      "user-id",
      "Mozilla/5.0 (Windows NT 10.0) Chrome/126.0.0.0",
      "203.0.113.8",
      "test-secret",
    );

    expect(history.deviceLabel).toBe("Chrome on Windows");
    expect(history.ipHash).not.toContain("203.0.113.8");
    expect(JSON.stringify(history)).not.toContain("Mozilla");
  });
});
