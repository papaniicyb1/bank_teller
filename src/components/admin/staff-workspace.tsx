"use client";

import { useState } from "react";

type Role = "TELLER" | "CUSTOMER_SERVICE" | "LOAN_OFFICER" | "BRANCH_MANAGER" | "COMPLIANCE_OFFICER";
type Branch = { id: string; name: string };
type Staff = {
  id: string;
  staffNumber: string;
  branchId: string;
  user: { email: string; phone: string; role: string; status: string };
};
const roles: { value: Role; label: string }[] = [
  { value: "TELLER", label: "Teller" },
  { value: "CUSTOMER_SERVICE", label: "Customer service" },
  { value: "LOAN_OFFICER", label: "Loan officer" },
  { value: "BRANCH_MANAGER", label: "Branch manager" },
  { value: "COMPLIANCE_OFFICER", label: "Compliance officer" },
];

export function StaffWorkspace({ staff, branches }: { staff: Staff[]; branches: Branch[] }) {
  const [rows, setRows] = useState(staff);
  const [form, setForm] = useState({ email: "", phone: "", staffNumber: "", role: "TELLER" as Role, branchId: branches[0]?.id ?? "", password: "" });
  const [issuedUri, setIssuedUri] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(url: string, method: "POST" | "PATCH", body: object) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) {
        setNotice(result.error ?? "The staff change could not be saved.");
        return null;
      }
      return result;
    } catch {
      setNotice("The staff change could not be saved. Check your connection.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIssuedUri("");
    const result = await submit("/api/admin/staff", "POST", form);
    if (!result) return;
    setIssuedUri(result.provisioningUri);
    setNotice(result.instructions);
    setForm({ email: "", phone: "", staffNumber: "", role: "TELLER", branchId: branches[0]?.id ?? "", password: "" });
  }

  async function update(index: number) {
    const member = rows[index];
    const result = await submit(`/api/admin/staff/${member.id}`, "PATCH", {
      role: member.user.role,
      status: member.user.status,
      branchId: member.branchId,
    });
    if (result) setNotice(`Access updated for ${member.user.email}.`);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={invite} className="rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Invite staff member</h2>
        <p className="mt-1 text-sm text-zinc-600">The account stays pending until the employee verifies their authenticator. Deliver the temporary password separately; the demo sends no email.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input required type="email" placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="rounded-md border border-zinc-300 px-3 py-2" />
          <input required type="tel" placeholder="+233200000000" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="rounded-md border border-zinc-300 px-3 py-2" />
          <input required placeholder="Staff number" value={form.staffNumber} onChange={(event) => setForm({ ...form, staffNumber: event.target.value })} className="rounded-md border border-zinc-300 px-3 py-2" />
          <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Role })} className="rounded-md border border-zinc-300 px-3 py-2">
            {roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
          </select>
          <select required value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })} className="rounded-md border border-zinc-300 px-3 py-2">
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
          <input required type="password" autoComplete="new-password" placeholder="Temporary password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="rounded-md border border-zinc-300 px-3 py-2" />
        </div>
        <button disabled={busy || !branches.length} className="mt-4 rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Create pending staff account</button>
        {issuedUri && <div className="mt-4 break-all rounded-lg bg-amber-50 p-4 text-sm"><strong>One-time authenticator provisioning URI:</strong><p className="mt-2 font-mono">{issuedUri}</p><p className="mt-2">Copy it into the employee’s authenticator through your approved secure handoff. It cannot be recovered later.</p></div>}
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Staff access</h2>
        {rows.map((member, index) => (
          <article key={member.id} className="rounded-xl border border-zinc-200 bg-white p-4">
            <div className="flex flex-wrap justify-between gap-2"><strong>{member.user.email}</strong><span className="text-xs text-zinc-500">{member.staffNumber} · {member.user.status.toLowerCase()}</span></div>
            <p className="mt-1 text-sm text-zinc-600">{member.user.phone}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <select disabled={member.user.role === "SUPER_ADMIN"} value={member.user.role} onChange={(event) => setRows((current) => current.map((row, i) => i === index ? { ...row, user: { ...row.user, role: event.target.value } } : row))} className="rounded-md border border-zinc-300 px-3 py-2">
                {roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                {member.user.role === "SUPER_ADMIN" && <option value="SUPER_ADMIN">Super admin</option>}
              </select>
              <select value={member.branchId} onChange={(event) => setRows((current) => current.map((row, i) => i === index ? { ...row, branchId: event.target.value } : row))} className="rounded-md border border-zinc-300 px-3 py-2">
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
              <select disabled={member.user.role === "SUPER_ADMIN"} value={member.user.status} onChange={(event) => setRows((current) => current.map((row, i) => i === index ? { ...row, user: { ...row.user, status: event.target.value } } : row))} className="rounded-md border border-zinc-300 px-3 py-2">
                <option value="ACTIVE">Active</option><option value="DISABLED">Disabled</option><option value="PENDING_OTP">Pending OTP</option>
              </select>
            </div>
            <button type="button" disabled={busy || member.user.role === "SUPER_ADMIN"} onClick={() => void update(index)} className="mt-3 rounded-md border border-zinc-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Save access</button>
          </article>
        ))}
        {!rows.length && <p className="rounded-xl bg-white p-5 text-sm text-zinc-600">No staff accounts found.</p>}
      </section>
      {notice && <p role="status" className="text-sm text-zinc-700">{notice}</p>}
    </div>
  );
}
