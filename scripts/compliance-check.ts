import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { getComplianceViolations } from "../src/config/compliance";

async function collectSource(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return collectSource(path);
      return /\.(?:ts|tsx|css)$/.test(entry.name) ? [path] : [];
    }),
  );
  return files.flat();
}

async function main() {
  const sourceFiles = (await collectSource(join(process.cwd(), "src"))).filter(
    (file) => !file.endsWith(join("config", "compliance.ts")),
  );
  const source = (
    await Promise.all(sourceFiles.map((file) => readFile(file, "utf8")))
  ).join("\n");
  const violations = getComplianceViolations(source);

  if (violations.length > 0) {
    for (const violation of violations) console.error(`Compliance check failed: ${violation}`);
    process.exitCode = 1;
    return;
  }

  console.log("Compliance check passed: simulation status and branding are explicit.");
}

main().catch((error: unknown) => {
  console.error("Compliance check could not inspect source files.", error);
  process.exitCode = 1;
});
