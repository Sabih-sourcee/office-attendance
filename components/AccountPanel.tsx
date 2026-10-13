"use client";

import { useState } from "react";
import type { Store } from "@/lib/storage";
import { clearSession, saveSession, type Session } from "@/lib/session";
import { loginAccount, registerAccount } from "@/lib/sync-client";

type Props = {
  session: Session | null;
  store: Store;
  onSession: (session: Session | null) => void;
  onStore: (store: Store) => void;
};

export function AccountPanel({ session, store, onSession, onStore }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [accountId, setAccountId] = useState(session?.accountId ?? "");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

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
        const next: Session = {
          accountId: res.accountId,
          passcode,
        };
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
        const next: Session = {
          accountId: res.accountId,
          passcode,
        };
        saveSession(next);
        onSession(next);
        onStore(res.payload);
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

  if (session) {
    return (
      <div className="panel account-panel">
        <div className="record-head">
          <div>
            <strong>Synced as {session.accountId}</strong>
            <p className="meta">Same ID + passcode works on phone and PC.</p>
          </div>
          <button type="button" className="ghost-btn" onClick={logout}>
            Sign out
          </button>
        </div>
        {info ? <p className="verify-result ok">{info}</p> : null}
      </div>
    );
  }

  return (
    <div className="panel account-panel">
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
          Create ID
        </button>
      </div>
      <p className="meta" style={{ marginTop: 0 }}>
        {mode === "register"
          ? "Create an Account ID + passcode, then use them on your other devices."
          : "Enter your Account ID and passcode to load punches from the cloud."}
      </p>
      <form className="edit-card" onSubmit={handleSubmit}>
        <label className="field">
          Account ID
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
        {error ? <p className="error">{error}</p> : null}
        {info ? <p className="verify-result ok">{info}</p> : null}
        <button type="submit" className="punch-btn in compact" disabled={busy}>
          {busy ? "Please wait…" : mode === "register" ? "Create & sync" : "Sign in & sync"}
        </button>
      </form>
    </div>
  );
}
