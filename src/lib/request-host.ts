const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isAllowedRequestHost(
  requestHost: string | null,
  canonicalOrigin: string | undefined,
  development: boolean,
) {
  if (!requestHost) return false;

  try {
    const canonical = canonicalOrigin ? new URL(canonicalOrigin) : null;
    const request = new URL(`${canonical?.protocol ?? "http:"}//${requestHost}`);
    if (
      request.pathname !== "/" ||
      request.search ||
      request.hash ||
      request.username ||
      request.password
    ) {
      return false;
    }

    if (!canonical) {
      return development && loopbackHosts.has(request.hostname.toLowerCase());
    }

    if (request.host.toLowerCase() === canonical.host.toLowerCase()) return true;
    return development &&
      loopbackHosts.has(request.hostname.toLowerCase()) &&
      loopbackHosts.has(canonical.hostname.toLowerCase()) &&
      request.port === canonical.port;
  } catch {
    return false;
  }
}
