export const MAX_MINOR_UNITS_AMOUNT = 2_147_483_647;

export function parseUsdToMinorUnits(value: string): number {
  const normalized = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(normalized)) {
    throw new RangeError("Amount must be a non-negative USD value with at most two decimals");
  }

  const [dollars, cents = ""] = normalized.split(".");
  const amount = Number(`${dollars}${cents.padEnd(2, "0")}`);
  if (!Number.isSafeInteger(amount) || amount > MAX_MINOR_UNITS_AMOUNT) {
    throw new RangeError("Amount is outside the supported range");
  }
  return amount;
}

export function formatMinorUnits(minorUnits: number): string {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new RangeError("Minor-unit amount must be a safe integer");
  }

  const absolute = Math.abs(minorUnits);
  const sign = minorUnits < 0 ? "-" : "";
  const dollars = Math.floor(absolute / 100).toLocaleString("en-US");
  const cents = absolute % 100;

  return `${sign}$${dollars}.${cents.toString().padStart(2, "0")}`;
}
