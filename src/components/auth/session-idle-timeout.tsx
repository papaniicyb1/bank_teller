"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSession, signOut } from "next-auth/react";
import {
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_IDLE_WARNING_MS,
  getSessionIdleState,
} from "@/lib/session-timeout";

type SessionIdleTimeoutProps = {
  signInPath: string;
};

export function SessionIdleTimeout({ signInPath }: SessionIdleTimeoutProps) {
  const lastActivityAt = useRef<number | null>(null);
  const warningTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expirationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasExpired = useRef(false);
  const [warningMinutes, setWarningMinutes] = useState<number | null>(null);
  const [refreshError, setRefreshError] = useState("");

  const endSession = useCallback(() => {
    if (hasExpired.current) return;
    hasExpired.current = true;
    void signOut({ redirectTo: signInPath });
  }, [signInPath]);

  const scheduleTimeouts = useCallback((activityAt: number) => {
    if (warningTimer.current) clearTimeout(warningTimer.current);
    if (expirationTimer.current) clearTimeout(expirationTimer.current);

    const idleDuration = Date.now() - activityAt;
    const remaining = SESSION_IDLE_TIMEOUT_MS - idleDuration;
    const idleState = getSessionIdleState(activityAt);

    if (idleState === "expired" || remaining <= 0) {
      setWarningMinutes(null);
      endSession();
      return;
    }

    if (idleState === "warning") {
      setWarningMinutes(Math.max(1, Math.ceil(remaining / 60_000)));
    } else {
      setWarningMinutes(null);
      warningTimer.current = setTimeout(() => {
        setWarningMinutes(Math.ceil(SESSION_IDLE_WARNING_MS / 60_000));
      }, Math.max(0, remaining - SESSION_IDLE_WARNING_MS));
    }

    expirationTimer.current = setTimeout(endSession, remaining);
  }, [endSession]);

  const recordActivity = useCallback(() => {
    if (hasExpired.current) return;
    const activityAt = Date.now();
    lastActivityAt.current = activityAt;
    setRefreshError("");
    scheduleTimeouts(activityAt);
  }, [scheduleTimeouts]);

  useEffect(() => {
    recordActivity();

    let lastPointerActivity = 0;
    const shouldIgnoreEvent = (event: Event) =>
      event.target instanceof Element && event.target.closest("[data-session-idle-warning]") !== null;
    const onActivity = (event: Event) => {
      if (!shouldIgnoreEvent(event)) recordActivity();
    };
    const onPointerMove = (event: Event) => {
      if (shouldIgnoreEvent(event)) return;
      const now = Date.now();
      if (now - lastPointerActivity < 30_000) return;
      lastPointerActivity = now;
      recordActivity();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || lastActivityAt.current === null) return;
      scheduleTimeouts(lastActivityAt.current);
    };
    const activityEvents = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

    for (const eventName of activityEvents) {
      document.addEventListener(eventName, onActivity, { passive: true });
    }
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      for (const eventName of activityEvents) {
        document.removeEventListener(eventName, onActivity);
      }
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (warningTimer.current) clearTimeout(warningTimer.current);
      if (expirationTimer.current) clearTimeout(expirationTimer.current);
    };
  }, [recordActivity, scheduleTimeouts]);

  async function keepSessionActive() {
    try {
      const session = await getSession({ broadcast: false });
      if (!session?.user?.id) {
        endSession();
        return;
      }
      recordActivity();
    } catch {
      setRefreshError("Could not refresh your session. Sign out and sign in again.");
    }
  }

  if (warningMinutes === null) return null;

  return (
    <aside
      data-session-idle-warning
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-lg"
    >
      <p className="font-semibold">Your session is about to expire</p>
      <p className="mt-1 text-sm">
        You will be signed out in about {warningMinutes} {warningMinutes === 1 ? "minute" : "minutes"} due to inactivity.
      </p>
      {refreshError && <p role="alert" className="mt-2 text-sm">{refreshError}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          className="min-h-11 rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white"
          type="button"
          onClick={() => void keepSessionActive()}
        >
          Stay signed in
        </button>
        <button
          className="min-h-11 rounded-lg border border-amber-900 px-4 py-2 text-sm font-semibold"
          type="button"
          onClick={endSession}
        >
          Sign out now
        </button>
      </div>
    </aside>
  );
}
