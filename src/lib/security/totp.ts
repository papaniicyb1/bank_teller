import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(secret: string): Buffer {
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of secret.toUpperCase().replace(/=+$/, "")) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error("Invalid authenticator secret");
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function createTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function createTotp(secret: string, timeMs = Date.now()): string {
  const counter = Math.floor(timeMs / 30_000);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 15;
  const code =
    (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, "0");
}

export function verifyTotp(secret: string, token: string, timeMs = Date.now()): boolean {
  if (!/^\d{6}$/.test(token)) return false;
  const candidate = Buffer.from(token);
  for (const window of [-30_000, 0, 30_000]) {
    const expected = Buffer.from(createTotp(secret, timeMs + window));
    if (timingSafeEqual(candidate, expected)) return true;
  }
  return false;
}

function encryptionKey(key: string | undefined = process.env.OTP_ENCRYPTION_KEY): Buffer {
  if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
    throw new Error("OTP_ENCRYPTION_KEY must be configured as 64 hex characters");
  }
  return Buffer.from(key, "hex");
}

export function encryptTotpSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptTotpSecret(value: string): string {
  const [iv, tag, ciphertext] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  if (!iv || !tag || !ciphertext || iv.length !== 12 || tag.length !== 16) {
    throw new Error("Stored authenticator secret is invalid");
  }
  const keys = [process.env.OTP_ENCRYPTION_KEY, process.env.OTP_ENCRYPTION_KEY_PREVIOUS]
    .filter((key): key is string => Boolean(key));
  if (!keys.length) throw new Error("OTP_ENCRYPTION_KEY must be configured");

  for (const key of keys) {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(key), iv);
    decipher.setAuthTag(tag);
    try {
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } catch {
      continue;
    }
  }
  throw new Error("Stored authenticator secret could not be decrypted with configured keys");
}
