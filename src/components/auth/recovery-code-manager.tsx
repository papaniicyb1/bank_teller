"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function RecoveryCodeManager({ initialRemaining }: { initialRemaining: number }) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(initialRemaining);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [otp, setOtp] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/portal/security/recovery-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp, confirmReplace }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const error =
          result && typeof result === "object" && "error" in result
            ? String(result.error)
            : "Recovery codes could not be created.";
        setMessage(error);
        return;
      }
      if (!result || typeof result !== "object" || !("codes" in result) || !isStringArray(result.codes)) {
        setMessage("The server returned an invalid recovery-code response.");
        return;
      }

      setCodes(result.codes);
      setRemaining(result.codes.length);
      setOtp("");
      setConfirmReplace(false);
      router.refresh();
    } catch {
      setMessage("Recovery codes could not be created. Try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold">Recovery codes</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Use one code instead of an authenticator code when signing in. Each code works once.
        Store them somewhere private; they cannot be viewed again.
      </p>
      <p className="mt-2 text-sm font-medium" aria-live="polite">
        {remaining} unused {remaining === 1 ? "code" : "codes"}
      </p>

      {codes ? (
        <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-950">
            Save these codes now. This is the only time they will be shown.
          </p>
          <ol className="mt-3 grid gap-2 font-mono text-sm sm:grid-cols-2">
            {codes.map((code) => <li key={code}><code>{code}</code></li>)}
          </ol>
        </div>
      ) : (
        <form className="mt-4 space-y-3" onSubmit={generate}>
          {remaining > 0 && (
            <label className="flex items-start gap-2 text-sm leading-5">
              <input
                className="mt-1"
                type="checkbox"
                checked={confirmReplace}
                onChange={(event) => setConfirmReplace(event.currentTarget.checked)}
                required
              />
              I understand generating new codes will invalidate all existing unused codes.
            </label>
          )}
          <label className="block text-sm font-medium">
            Confirm with your six-digit authenticator code
            <input
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono tracking-[0.3em]"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={otp}
              onChange={(event) => setOtp(event.currentTarget.value)}
              required
            />
          </label>
          {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
          <button
            className="min-h-11 rounded-lg bg-emerald-800 px-4 py-2 font-semibold text-white disabled:opacity-60"
            type="submit"
            disabled={busy}
          >
            {busy ? "Verifying…" : remaining > 0 ? "Replace recovery codes" : "Generate recovery codes"}
          </button>
        </form>
      )}
      {message && codes && <p role="alert" className="mt-3 text-sm text-red-800">{message}</p>}
    </section>
  );
}
