import { describe, expect, it } from "vitest";
import { csvCell, formatStatementDate, getDefaultStatementRange, parseStatementRange } from "../src/lib/statement";

describe("statement date ranges and CSV fields", () => {
  it("accepts valid inclusive ranges up to 366 days and rejects invalid dates", () => {
    expect(parseStatementRange("2025-01-01", "2025-12-31")).not.toBeNull();
    expect(parseStatementRange("2024-01-01", "2024-01-02")).toMatchObject({
      from: new Date("2024-01-01T00:00:00.000Z"),
      toExclusive: new Date("2024-01-03T00:00:00.000Z"),
    });
    expect(parseStatementRange("2025-02-29", "2025-03-01")).toBeNull();
    expect(parseStatementRange("2025-03-02", "2025-03-01")).toBeNull();
    expect(parseStatementRange("2024-01-01", "2025-01-02")).toBeNull();
  });

  it("uses a stable thirty-day UTC default and neutralizes spreadsheet formulas", () => {
    const range = getDefaultStatementRange(new Date("2025-04-15T12:00:00.000Z"));
    expect(formatStatementDate(range.from)).toBe("2025-03-17");
    expect(formatStatementDate(new Date(range.toExclusive.getTime() - 86_400_000))).toBe("2025-04-15");
    expect(csvCell('=HYPERLINK("https://bad.test")')).toBe('"\'=HYPERLINK(""https://bad.test"")"');
  });
});
