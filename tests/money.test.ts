import { describe, expect, it } from "vitest";
import { formatMinorUnits, parseUsdToMinorUnits } from "../src/lib/money";

describe("USD money conversion", () => {
  it.each([
    ["0", 0],
    ["1", 100],
    ["1.2", 120],
    ["1.23", 123],
    ["1250.05", 125005],
  ])("converts %s USD to integer cents", (value, expected) => {
    expect(parseUsdToMinorUnits(value)).toBe(expected);
  });

  it.each(["", "-1", "01", "1.234", "1e2", "Infinity"])(
    "rejects invalid monetary input %s",
    (value) => {
      expect(() => parseUsdToMinorUnits(value)).toThrow(RangeError);
    },
  );

  it("rejects amounts larger than the database integer range", () => {
    expect(() => parseUsdToMinorUnits("21474836.48")).toThrow(RangeError);
  });

  it("formats minor units without floating-point rounding", () => {
    expect(formatMinorUnits(125005)).toBe("$1,250.05");
    expect(formatMinorUnits(-1)).toBe("-$0.01");
  });

  it("rejects fractional minor units", () => {
    expect(() => formatMinorUnits(12.5)).toThrow(RangeError);
  });
});
