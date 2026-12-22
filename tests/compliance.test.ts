import { describe, expect, it } from "vitest";
import { getComplianceViolations } from "../src/config/compliance";
import { siteConfig } from "../src/config/site";

describe("site compliance guard", () => {
  it("rejects unsupported financial status claims", () => {
    expect(getComplianceViolations("This account is FDIC insured.")).toContain(
      "Unsupported financial status claim found: \\bFDIC\\b",
    );
  });

  it("rejects a banking brand without verified authorization", () => {
    expect(
      getComplianceViolations("", { ...siteConfig, brand: "PM Bank" }),
    ).toContain("The brand cannot imply licensed banking status without authorization.");
  });

  it("does not permit live mode without authorization", () => {
    expect(
      getComplianceViolations("", { ...siteConfig, LIVE_MODE: true }),
    ).toContain("Live mode requires a verified authorization record.");
  });

  it("accepts the configured fictional student demo", () => {
    expect(
      getComplianceViolations("Simulated balance; no real financial services."),
    ).toEqual([]);
  });
});
