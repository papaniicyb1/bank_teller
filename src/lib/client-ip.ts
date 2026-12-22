import { isIP } from "node:net";

export function getClientIp(request: Pick<Request, "headers">): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return [realIp, forwarded].find((candidate) => candidate && isIP(candidate));
}
