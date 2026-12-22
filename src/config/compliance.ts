import { siteConfig } from "./site";

type ComplianceSiteConfiguration = {
  brand: string;
  LIVE_MODE: boolean;
  statusBanner: string;
  verifiedAuthorization: object | null;
};

const unsupportedClaims = [
  /\bFDIC\b/i,
  /\binsured\b/i,
  /\bdeposit protection\b/i,
  /\blicensed by\b/i,
  /\bregulated by\b/i,
];

export function getComplianceViolations(
  source: string,
  config: ComplianceSiteConfiguration = siteConfig,
): string[] {
  const violations: string[] = [];

  if (config.LIVE_MODE && !config.verifiedAuthorization) {
    violations.push("Live mode requires a verified authorization record.");
  }

  if (!config.verifiedAuthorization && /\bbank\b/i.test(config.brand)) {
    violations.push("The brand cannot imply licensed banking status without authorization.");
  }

  if (!config.LIVE_MODE && !/simulation/i.test(config.statusBanner)) {
    violations.push("The pre-launch status banner must identify the simulation.");
  }

  for (const claim of unsupportedClaims) {
    if (claim.test(source)) {
      violations.push(`Unsupported financial status claim found: ${claim.source}`);
    }
  }

  return violations;
}
