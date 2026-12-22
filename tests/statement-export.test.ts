import { describe, expect, it } from "vitest";
import { csvCell } from "../src/lib/statement";

describe("CSV statement field encoding", () => {
  it("quotes delimiters and embedded quotes", () => {
    expect(csvCell('Electricity, "meter"')).toBe('"Electricity, ""meter"""');
  });

  it("prefixes spreadsheet formula-like values as text", () => {
    expect(csvCell("=1+1")).toBe("\"'=1+1\"");
    expect(csvCell("  @SUM(A1:A2)")).toBe("\"'  @SUM(A1:A2)\"");
  });
});