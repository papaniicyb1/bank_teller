import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { decryptTotpSecret, encryptTotpSecret } from "../src/lib/security/totp";

function readEnvValues(content: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const rawValue = match[2].trim();
    values[match[1]] = rawValue.replace(/^(['"])(.*)\1$/, "$2");
  }
  return values;
}

function setEnvValue(content: string, key: string, value: string | null): string {
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const matching = lines.reduce<number[]>((indices, line, index) => {
    if (line.startsWith(`${key}=`)) indices.push(index);
    return indices;
  }, []);
  if (matching.length > 1) throw new Error(`Duplicate ${key} entries found in .env`);
  if (matching.length === 0) {
    if (value === null) return content;
    return `${content.replace(/[\r\n]+$/, "")}${newline}${key}="${value}"${newline}`;
  }
  if (value === null) lines.splice(matching[0], 1);
  else lines[matching[0]] = `${key}="${value}"`;
  return lines.join(newline);
}

function writeEnvAtomically(path: string, content: string) {
  const temporary = `${path}.${randomBytes(8).toString("hex")}.tmp`;
  try {
    writeFileSync(temporary, content, { mode: 0o600 });
    renameSync(temporary, path);
  } catch (error) {
    if (existsSync(temporary)) unlinkSync(temporary);
    throw error;
  }
}

async function main() {
  const envPath = resolve(process.cwd(), ".env");
  const initialContent = readFileSync(envPath, "utf8");
  const initialValues = readEnvValues(initialContent);
  const databaseUrl = initialValues.DATABASE_URL;
  const currentOtpKey = initialValues.OTP_ENCRYPTION_KEY;
  const currentAuthSecret = initialValues.AUTH_SECRET;
  const previousOtpKey = initialValues.OTP_ENCRYPTION_KEY_PREVIOUS;

  if (!databaseUrl || !currentAuthSecret || !/^[a-fA-F0-9]{64}$/.test(currentOtpKey ?? "")) {
    throw new Error("The local .env must contain DATABASE_URL, AUTH_SECRET and a valid OTP_ENCRYPTION_KEY.");
  }
  const parsedDatabaseUrl = new URL(databaseUrl);
  if (!["localhost", "127.0.0.1", "::1"].includes(parsedDatabaseUrl.hostname)) {
    throw new Error("Refusing to rotate secrets against a non-local database.");
  }
  if (previousOtpKey && !/^[a-fA-F0-9]{64}$/.test(previousOtpKey)) {
    throw new Error("The staged previous OTP key in .env is invalid.");
  }

  const nextOtpKey = previousOtpKey ? currentOtpKey : randomBytes(32).toString("hex");
  const oldOtpKey = previousOtpKey ?? currentOtpKey;
  const nextAuthSecret = previousOtpKey ? currentAuthSecret : randomBytes(32).toString("base64url");
  let stagedContent = setEnvValue(initialContent, "AUTH_SECRET", nextAuthSecret);
  stagedContent = setEnvValue(stagedContent, "OTP_ENCRYPTION_KEY", nextOtpKey);
  stagedContent = setEnvValue(stagedContent, "OTP_ENCRYPTION_KEY_PREVIOUS", oldOtpKey);
  writeEnvAtomically(envPath, stagedContent);

  process.env.DATABASE_URL = databaseUrl;
  process.env.AUTH_SECRET = nextAuthSecret;
  process.env.OTP_ENCRYPTION_KEY = nextOtpKey;
  process.env.OTP_ENCRYPTION_KEY_PREVIOUS = oldOtpKey;

  const prisma = new PrismaClient();
  try {
    const storedUsers = await prisma.user.findMany({
      where: { otpSecret: { not: null } },
      select: { id: true, otpSecret: true },
    });
    const users = storedUsers.filter(
      (user): user is { id: string; otpSecret: string } => user.otpSecret !== null,
    );
    const updates = users.map((user) =>
      prisma.user.update({
        where: { id: user.id },
        data: { otpSecret: encryptTotpSecret(decryptTotpSecret(user.otpSecret)) },
      }),
    );
    if (updates.length) await prisma.$transaction(updates);

    delete process.env.OTP_ENCRYPTION_KEY_PREVIOUS;
    const updatedUsers = users.length
      ? await prisma.user.findMany({
          where: { id: { in: users.map((user) => user.id) } },
          select: { otpSecret: true },
        })
      : [];
    for (const user of updatedUsers) if (user.otpSecret) decryptTotpSecret(user.otpSecret);

    const finalContent = setEnvValue(stagedContent, "OTP_ENCRYPTION_KEY_PREVIOUS", null);
    writeEnvAtomically(envPath, finalContent);
    console.log(`Rotated local authentication secrets and re-encrypted ${users.length} authenticator records. Existing authenticator enrollments are preserved; sign in again after restart.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Local secret rotation did not finish. If a previous key was staged, it remains in .env so the database can still be recovered.");
  console.error(error instanceof Error ? error.name : "Unexpected rotation error.");
  process.exitCode = 1;
});
