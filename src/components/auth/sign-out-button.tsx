"use client";

import { signOut } from "next-auth/react";

export function SignOutButton() {
  return (
    <button
      className="text-sm font-semibold text-slate-600 hover:text-slate-950"
      type="button"
      onClick={() => signOut({ redirectTo: "/login" })}
    >
      Sign out
    </button>
  );
}
