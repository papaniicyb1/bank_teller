import { hashClientIp } from "./auth-audit";

export function summarizeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown browser on an unknown device";

  const browser = /Edg\//i.test(userAgent)
    ? "Microsoft Edge"
    : /Firefox\//i.test(userAgent)
      ? "Firefox"
      : /Chrome\//i.test(userAgent)
        ? "Chrome"
        : /Safari\//i.test(userAgent)
          ? "Safari"
          : "Unknown browser";
  const device = /iPhone|iPad/i.test(userAgent)
    ? "iOS"
    : /Android/i.test(userAgent)
      ? "Android"
      : /Windows NT/i.test(userAgent)
        ? "Windows"
        : /Mac OS X/i.test(userAgent)
          ? "macOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "unknown device";

  return `${browser} on ${device}`;
}

export function createLoginHistoryData(
  userId: string,
  userAgent: string | null,
  ip: string | undefined,
  secret: string,
) {
  return {
    userId,
    deviceLabel: summarizeDevice(userAgent),
    ipHash: ip ? hashClientIp(ip, secret) : null,
  };
}
