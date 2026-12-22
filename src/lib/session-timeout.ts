export const SESSION_MAX_AGE_SECONDS = 30 * 60;
export const SESSION_IDLE_TIMEOUT_MS = SESSION_MAX_AGE_SECONDS * 1000;
export const SESSION_IDLE_WARNING_MS = 5 * 60 * 1000;

export type SessionIdleState = "active" | "warning" | "expired";

export function getSessionIdleState(
  lastActivityAt: number,
  now = Date.now(),
): SessionIdleState {
  const idleDuration = Math.max(0, now - lastActivityAt);
  if (idleDuration >= SESSION_IDLE_TIMEOUT_MS) return "expired";
  if (idleDuration >= SESSION_IDLE_TIMEOUT_MS - SESSION_IDLE_WARNING_MS) return "warning";
  return "active";
}
