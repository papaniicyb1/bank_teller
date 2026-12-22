export const MAX_PESWAS_AMOUNT = 2_147_483_647;

export function parseGhsToPesewas(value: string): number {
  const normalized = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(normalized)) {
    throw new RangeError("Amount must be a non-negative GHS value with at most two decimals");
  }

  const [cedis, pesewas = ""] = normalized.split(".");
  const amount = Number(cedis) * 100 + Number(pesewas.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount > MAX_PESWAS_AMOUNT) {
    throw new RangeError("Amount is outside the supported range");
  }
  return amount;
}

export function formatPesewas(pesewas: number): string {
  if (!Number.isSafeInteger(pesewas)) {
    throw new RangeError("Pesewa amount must be a safe integer");
  }

  const absolute = Math.abs(pesewas);
  const sign = pesewas < 0 ? "-" : "";
  const cedis = Math.floor(absolute / 100);
  const remainder = absolute % 100;

  return `${sign}GHS ${cedis}.${remainder.toString().padStart(2, "0")}`;
}
