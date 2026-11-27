"use client";

import { useState } from "react";
import { DEFAULT_LOAN_CUT } from "@/lib/attendance";
import { saveSession, type Session } from "@/lib/session";
import {
  isProfileComplete,
  type Profile,
  type Store,
} from "@/lib/storage";
import { loginAccount, pushStore, registerAccount } from "@/lib/sync-client";

type Props = {
  store: Store;
  onComplete: (store: Store, session: Session) => void;
};

type Step =
  | "welcome"
  | "name"
  | "company"
  | "salary"
  | "account"
  | "signin"
  | "signin-profile";

export function Onboarding({ store, onComplete }: Props) {
  const [step, setStep] = useState<Step>("welcome");
  const [name, setName] = useState(store.profile?.name ?? "");
  const [company, setCompany] = useState(store.profile?.company ?? "");
  const [salary, setSalary] = useState(
    store.profile?.salary ? String(store.profile.salary) : "50000",
  );
  const [loanCut, setLoanCut] = useState(
    store.profile?.loanCut != null ? String(store.profile.loanCut) : String(DEFAULT_LOAN_CUT),
  );
  const [accountId, setAccountId] = useState("");
  const [passcode, setPasscode] = useState("");
  const [pendingSession, setPendingSession] = useState<Session | null>(null);
  const [pendingStore, setPendingStore] = useState<Store | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function buildProfile(): Profile | null {
    const salaryNum = Number(String(salary).replace(/,/g, ""));
    const loanNum = Number(String(loanCut).replace(/,/g, ""));
    const profile: Profile = {
      name: name.trim(),
      company: company.trim(),
      salary: salaryNum,
      loanCut: Number.isFinite(loanNum) && loanNum >= 0 ? loanNum : DEFAULT_LOAN_CUT,
    };
    return isProfileComplete(profile) ? profile : null;
  }

  async function finishCreate() {
    setError("");
    const profile = buildProfile();
    if (!profile) {
      setError("Please complete name, company, and a valid salary.");
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(accountId.trim().toLowerCase())) {
      setError("Username must be 3–24 characters: letters, numbers, underscore.");
      return;
    }
    if (!/^[0-9]{4,8}$/.test(passcode)) {
      setError("Passcode must be 4–8 digits.");
      return;
    }

    setBusy(true);
    try {
      const payload: Store = { ...store, profile };
      const res = await registerAccount(accountId.trim().toLowerCase(), passcode, payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const session: Session = { accountId: res.accountId, passcode };
      saveSession(session);
      onComplete({ ...res.payload, profile: res.payload.profile ?? profile }, session);
    } finally {
      setBusy(false);
    }
  }

  async function finishSignIn() {
    setError("");
    if (!accountId.trim() || !passcode) {
      setError("Enter username and passcode.");
      return;
    }
    setBusy(true);
    try {
      const res = await loginAccount(accountId.trim().toLowerCase(), passcode);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const session: Session = { accountId: res.accountId, passcode };
      if (isProfileComplete(res.payload.profile)) {
        saveSession(session);
        onComplete(res.payload, session);
        return;
      }
      setPendingSession(session);
      setPendingStore(res.payload);
      setStep("signin-profile");
    } finally {
      setBusy(false);
    }
  }

  async function finishSignInProfile() {
    setError("");
    const profile = buildProfile();
    if (!profile || !pendingSession || !pendingStore) {
      setError("Complete name, company, and salary.");
      return;
    }
    setBusy(true);
    try {
      const next: Store = { ...pendingStore, profile };
      const res = await pushStore(pendingSession, next);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      saveSession(pendingSession);
      onComplete({ ...res.payload, profile }, pendingSession);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app onboarding">
      <header className="topbar">
        <h1 className="brand">DeskShift</h1>
        <p className="meta">First-time setup</p>
      </header>

      <section className="hero onboard-hero">
        {step === "welcome" && (
          <>
            <p className="eyebrow">Welcome</p>
            <h2>Set up your office profile</h2>
            <p className="lead">
              We’ll use your name, company, and salary for pay calculations. Then create a
              username + passcode so phone and PC stay in sync.
            </p>
            <div className="punch-zone">
              <button
                type="button"
                className="punch-btn in"
                onClick={() => {
                  setError("");
                  setStep("name");
                }}
              >
                I’m new — create setup
              </button>
              <button
                type="button"
                className="punch-btn out"
                onClick={() => {
                  setError("");
                  setStep("signin");
                }}
              >
                I already have a username
              </button>
            </div>
          </>
        )}

        {step === "name" && (
          <>
            <p className="eyebrow">Step 1 of 4</p>
            <h2>What’s your name?</h2>
            <p className="lead">Shown on your home screen.</p>
            <label className="field" style={{ marginTop: "1rem" }}>
              Full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ali Khan"
                autoFocus
              />
            </label>
            <div className="btn-row" style={{ marginTop: "1.25rem" }}>
              <button
                type="button"
                className="punch-btn in compact"
                disabled={!name.trim()}
                onClick={() => setStep("company")}
              >
                Continue
              </button>
              <button type="button" className="ghost-btn" onClick={() => setStep("welcome")}>
                Back
              </button>
            </div>
          </>
        )}

        {step === "company" && (
          <>
            <p className="eyebrow">Step 2 of 4</p>
            <h2>Which company?</h2>
            <p className="lead">Your workplace name.</p>
            <label className="field" style={{ marginTop: "1rem" }}>
              Company
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Acme Pvt Ltd"
                autoFocus
              />
            </label>
            <div className="btn-row" style={{ marginTop: "1.25rem" }}>
              <button
                type="button"
                className="punch-btn in compact"
                disabled={!company.trim()}
                onClick={() => setStep("salary")}
              >
                Continue
              </button>
              <button type="button" className="ghost-btn" onClick={() => setStep("name")}>
                Back
              </button>
            </div>
          </>
        )}

        {step === "salary" && (
          <>
            <p className="eyebrow">Step 3 of 4</p>
            <h2>Monthly salary</h2>
            <p className="lead">
              Pay is calculated to the minute from this amount. Loan cut is subtracted from net.
            </p>
            <label className="field" style={{ marginTop: "1rem" }}>
              Gross salary (Rs / month)
              <input
                type="number"
                inputMode="decimal"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                placeholder="50000"
                autoFocus
                min={1}
              />
            </label>
            <label className="field">
              Monthly loan / cut (Rs)
              <input
                type="number"
                inputMode="decimal"
                value={loanCut}
                onChange={(e) => setLoanCut(e.target.value)}
                placeholder="5000"
                min={0}
              />
            </label>
            <div className="btn-row" style={{ marginTop: "1.25rem" }}>
              <button
                type="button"
                className="punch-btn in compact"
                disabled={!Number(String(salary).replace(/,/g, "")) || Number(salary) <= 0}
                onClick={() => setStep("account")}
              >
                Continue
              </button>
              <button type="button" className="ghost-btn" onClick={() => setStep("company")}>
                Back
              </button>
            </div>
          </>
        )}

        {step === "account" && (
          <>
            <p className="eyebrow">Step 4 of 4</p>
            <h2>Username & passcode</h2>
            <p className="lead">
              Use these on your phone and other PC to open the same attendance and pay data.
            </p>
            <label className="field" style={{ marginTop: "1rem" }}>
              Username
              <input
                value={accountId}
                onChange={(e) => setAccountId(e.target.value.toLowerCase())}
                placeholder="e.g. ali_office"
                autoComplete="username"
                autoFocus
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
                autoComplete="new-password"
              />
            </label>
            <p className="meta">
              {name.trim()} · {company.trim()} · Rs{" "}
              {Number(String(salary).replace(/,/g, "") || 0).toLocaleString()}/mo
            </p>
            {error ? <p className="error">{error}</p> : null}
            <div className="btn-row" style={{ marginTop: "1.25rem" }}>
              <button
                type="button"
                className="punch-btn in compact"
                disabled={busy}
                onClick={() => void finishCreate()}
              >
                {busy ? "Creating…" : "Finish & open DeskShift"}
              </button>
              <button type="button" className="ghost-btn" onClick={() => setStep("salary")}>
                Back
              </button>
            </div>
          </>
        )}

        {step === "signin" && (
          <>
            <p className="eyebrow">Sign in</p>
            <h2>Open your existing account</h2>
            <p className="lead">Enter the username and passcode you created earlier.</p>
            <label className="field" style={{ marginTop: "1rem" }}>
              Username
              <input
                value={accountId}
                onChange={(e) => setAccountId(e.target.value.toLowerCase())}
                placeholder="your_username"
                autoComplete="username"
                autoFocus
              />
            </label>
            <label className="field">
              Passcode
              <input
                type="password"
                inputMode="numeric"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder="••••"
                autoComplete="current-password"
              />
            </label>
            {error ? <p className="error">{error}</p> : null}
            <div className="btn-row" style={{ marginTop: "1.25rem" }}>
              <button
                type="button"
                className="punch-btn in compact"
                disabled={busy}
                onClick={() => void finishSignIn()}
              >
                {busy ? "Signing in…" : "Sign in"}
              </button>
              <button type="button" className="ghost-btn" onClick={() => setStep("welcome")}>
                Back
              </button>
            </div>
          </>
        )}

        {step === "signin-profile" && (
          <>
            <p className="eyebrow">Complete profile</p>
            <h2>Add your details</h2>
            <p className="lead">This account needs name, company, and salary for pay math.</p>
            <label className="field" style={{ marginTop: "1rem" }}>
              Full name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              Company
              <input value={company} onChange={(e) => setCompany(e.target.value)} />
            </label>
            <label className="field">
              Gross salary (Rs / month)
              <input
                type="number"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                min={1}
              />
            </label>
            <label className="field">
              Monthly loan / cut (Rs)
              <input
                type="number"
                value={loanCut}
                onChange={(e) => setLoanCut(e.target.value)}
                min={0}
              />
            </label>
            {error ? <p className="error">{error}</p> : null}
            <div className="btn-row" style={{ marginTop: "1.25rem" }}>
              <button
                type="button"
                className="punch-btn in compact"
                disabled={busy}
                onClick={() => void finishSignInProfile()}
              >
                {busy ? "Saving…" : "Save & continue"}
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
