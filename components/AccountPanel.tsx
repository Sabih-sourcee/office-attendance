"use client";

import { useState } from "react";
import { DEFAULT_LOAN_CUT, money } from "@/lib/attendance";
import { clearSession, saveSession, type Session } from "@/lib/session";
import {
  isProfileComplete,
  type Profile,
  type Store,
} from "@/lib/storage";
import { loginAccount, registerAccount } from "@/lib/sync-client";

type Props = {
  session: Session | null;
  store: Store;
  onSession: (session: Session | null) => void;
  onStore: (store: Store) => void;
  onPersist: (store: Store) => void;
};

export function AccountPanel({ session, store, onSession, onStore, onPersist }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [accountId, setAccountId] = useState(session?.accountId ?? "");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [name, setName] = useState(store.profile?.name ?? "");
  const [company, setCompany] = useState(store.profile?.company ?? "");
  const [salary, setSalary] = useState(String(store.profile?.salary ?? ""));
  const [loanCut, setLoanCut] = useState(
    String(store.profile?.loanCut ?? DEFAULT_LOAN_CUT),
  );

  function saveProfile() {
    setError("");
    const salaryNum = Number(String(salary).replace(/,/g, ""));
    const loanNum = Number(String(loanCut).replace(/,/g, ""));
    const profile: Profile = {
      name: name.trim(),
      company: company.trim(),
      salary: salaryNum,
      loanCut: Number.isFinite(loanNum) && loanNum >= 0 ? loanNum : DEFAULT_LOAN_CUT,
    };
    if (!isProfileComplete(profile)) {
      setError("Name, company, and a valid salary are required.");
      return;
    }
    onPersist({ ...store, profile });
    setInfo("Profile saved. Pay math now uses your salary.");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");

    try {
      if (mode === "register") {
        const res = await registerAccount(accountId, passcode, store);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        const next: Session = { accountId: res.accountId, passcode };
        saveSession(next);
        onSession(next);
        onStore(res.payload);
        setInfo("Account created. Your punches now sync across devices.");
        setPasscode("");
      } else {
        const res = await loginAccount(accountId, passcode);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        const next: Session = { accountId: res.accountId, passcode };
        saveSession(next);
        onSession(next);
        onStore(res.payload);
        if (res.payload.profile) {
          setName(res.payload.profile.name);
          setCompany(res.payload.profile.company);
          setSalary(String(res.payload.profile.salary));
          setLoanCut(String(res.payload.profile.loanCut));
        }
        setInfo("Signed in. Cloud data loaded on this device.");
        setPasscode("");
      }
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    clearSession();
    onSession(null);
    setInfo("Signed out on this device. Local copy kept.");
  }

  return (
    <div className="panel account-panel">
      {store.profile ? (
        <>
          <p className="meta" style={{ marginTop: 0 }}>
            Profile & pay settings
          </p>
          <div className="edit-card" style={{ marginBottom: "1rem" }}>
            <label className="field">
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              Company
              <input value={company} onChange={(e) => setCompany(e.target.value)} />
            </label>
            <div className="edit-grid">
              <label className="field">
                Salary (Rs/mo)
                <input
                  type="number"
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                  min={1}
                />
              </label>
              <label className="field">
                Loan cut (Rs)
                <input
                  type="number"
                  value={loanCut}
                  onChange={(e) => setLoanCut(e.target.value)}
                  min={0}
                />
              </label>
            </div>
            <p className="meta">
              Full-month net if fully attended:{" "}
              {money(
                Math.max(
                  0,
                  Number(salary || 0) -
                    (Number.isFinite(Number(loanCut)) ? Number(loanCut) : DEFAULT_LOAN_CUT),
                ),
              )}
            </p>
            <button type="button" className="ghost-btn" onClick={saveProfile}>
              Save profile
            </button>
          </div>
        </>
      ) : null}

      {session ? (
        <div className="record-head">
          <div>
            <strong>Synced as {session.accountId}</strong>
            <p className="meta">Same username + passcode works on phone and PC.</p>
          </div>
          <button type="button" className="ghost-btn" onClick={logout}>
            Sign out
          </button>
        </div>
      ) : (
        <>
          <div className="btn-row" style={{ marginBottom: "0.75rem" }}>
            <button
              type="button"
              className={`ghost-btn ${mode === "login" ? "active-tab" : ""}`}
              onClick={() => setMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`ghost-btn ${mode === "register" ? "active-tab" : ""}`}
              onClick={() => setMode("register")}
            >
              Create username
            </button>
          </div>
          <form className="edit-card" onSubmit={handleSubmit}>
            <label className="field">
              Username
              <input
                value={accountId}
                onChange={(e) => setAccountId(e.target.value.toLowerCase())}
                placeholder="e.g. sabih_office"
                autoComplete="username"
                required
                minLength={3}
                maxLength={24}
                pattern="[a-z0-9_]{3,24}"
              />
            </label>
            <label className="field">
              Passcode (4–8 digits)
              <input
                type="password"
                inputMode="numeric"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder="••••"
                autoComplete="current-password"
                required
                minLength={4}
                maxLength={8}
              />
            </label>
            <button type="submit" className="punch-btn in compact" disabled={busy}>
              {busy ? "Please wait…" : mode === "register" ? "Create & sync" : "Sign in & sync"}
            </button>
          </form>
        </>
      )}

      {error ? <p className="error">{error}</p> : null}
      {info ? <p className="verify-result ok">{info}</p> : null}
    </div>
  );
}
