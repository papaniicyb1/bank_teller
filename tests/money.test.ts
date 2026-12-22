import { describe, expect, it } from "vitest";
import { formatPesewas, parseGhsToPesewas } from "../src/lib/money";

describe("GHS money conversion", () => {
  it.each([
    ["0", 0],
    ["1", 100],
    ["1.2", 120],
    ["1.23", 123],
    ["1250.05", 125005],
  ])("converts %s GHS to integer pesewas", (value, expected) => {
    expect(parseGhsToPesewas(value)).toBe(expected);
  });

  it.each(["", "-1", "01", "1.234", "1e2", "Infinity"])(
    "rejects invalid monetary input %s",
    (value) => {
      expect(() => parseGhsToPesewas(value)).toThrow(RangeError);
    },
  );

  it("rejects amounts larger than the database integer range", () => {
    expect(() => parseGhsToPesewas("21474836.48")).toThrow(RangeError);
  });

  it("formats pesewas without floating-point rounding", () => {
    expect(formatPesewas(125005)).toBe("GHS 1250.05");
    expect(formatPesewas(-1)).toBe("-GHS 0.01");
  });

  it("rejects fractional pesewas", () => {
    expect(() => formatPesewas(12.5)).toThrow(RangeError);
  });
});
