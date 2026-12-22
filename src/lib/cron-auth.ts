import { timingSafeEqual } from "node:crypto";

export function hasBearerSecret(request: Pick<Request, "headers">, secret: string): boolean {
  const authorization = request.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const provided = Buffer.from(authorization);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export function isTrustedVercelCronRequest(
  request: Pick<Request, "headers">,
  secret: string,
  isVercelRuntime: boolean,
): boolean {
  return isVercelRuntime &&
    request.headers.get("user-agent")?.includes("vercel-cron/1.0") === true &&
    Boolean(request.headers.get("x-vercel-cron-schedule")) &&
    hasBearerSecret(request, secret);
}
