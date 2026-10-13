"use client";

import { useEffect, useMemo, useState } from "react";
import {
  GROSS_SALARY,
  LOAN_CUT,
  breakdownDay,
  format12,
  formatClock12,
  formatDuration,
  isWorkingDay,
  money,
  monthKey,
  nowHM,
  summarizeMonth,
  todayISO,
  weekdayLabel,
} from "@/lib/attendance";
import { getTodayRecord, upsertRecord } from "@/lib/storage";
import { CornerNav } from "@/components/CornerNav";
import { useAttendance } from "@/lib/useAttendance";

type Phase = "time-in" | "time-out" | "done" | "off-day";

export default function HomePage() {
  const { ready, store, session, syncNote, persist } = useAttendance();
  const [tick, setTick] = useState(() => new Date());
  const [error, setError] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setTick(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const date = todayISO(tick);
  const month = monthKey(tick);
  const [year, monthNum] = month.split("-").map(Number);
  const today = getTodayRecord(store.records, date);
  const workingToday = isWorkingDay(date);

  const phase: Phase = !workingToday
    ? "off-day"
    : !today
      ? "time-in"
      : today.timeOut
        ? "done"
        : "time-out";

  const liveBreakdown = useMemo(() => {
    if (!today?.timeOut) return null;
    return breakdownDay(today.date, today.timeIn, today.timeOut);
  }, [today]);

  const summary = useMemo(
    () => summarizeMonth(year, monthNum, store.records),
    [year, monthNum, store.records],
  );

  const receivedRaw = store.receivedByMonth[month] ?? "";
  const receivedNum =
    receivedRaw.trim() === "" ? null : Number(String(receivedRaw).replace(/,/g, ""));
  const receivedValid = receivedNum !== null && !Number.isNaN(receivedNum);
  const diff = receivedValid ? receivedNum! - summary.calculatedNet : null;

  function handleTimeIn() {
    setError("");
    if (!workingToday) {
      setError("Today is Sunday — no office punch (Mon–Sat only).");
      return;
    }
    if (today?.timeIn) {
      setError("Time in already recorded for today. Only one time in per day.");
      return;
    }
    void persist({
      ...store,
      records: upsertRecord(store.records, {
        date,
        timeIn: nowHM(tick),
        timeOut: null,
      }),
    });
  }

  function handleTimeOut() {
    setError("");
    if (!today?.timeIn) {
      setError("Time in first.");
      return;
    }
    if (today.timeOut) {
      setError("Time out already recorded for today. Only one time out per day.");
      return;
    }
    const out = nowHM(tick);
    const b = breakdownDay(date, today.timeIn, out);
    if (!b || b.totalMinutes < 1) {
      setError("Time out must be at least 1 minute after time in.");
      return;
    }
    void persist({
      ...store,
      records: upsertRecord(store.records, { ...today, timeOut: out }),
    });
  }

  if (!ready) {
    return (
      <main className="app">
        <p className="meta">Loading DeskShift…</p>
      </main>
    );
  }

  return (
    <main className="app">
      <CornerNav href="/dashboard" label="Dashboard" />

      <header className="topbar">
        <h1 className="brand">DeskShift</h1>
        <p className="meta">11:00 AM–6:00 PM · Mon–Sat</p>
      </header>

      {session ? (
        <p className="sync-pill">Synced · {session.accountId}{syncNote ? ` · ${syncNote}` : ""}</p>
      ) : (
        <p className="sync-pill muted">
          Local only — open Dashboard to create an ID + passcode for phone/PC sync
        </p>
      )}

      <section className="hero" aria-live="polite">
        <p className="eyebrow">{weekdayLabel(date)}</p>

        {phase === "time-in" && (
          <>
            <h2>Time in to start your shift</h2>
            <p className="lead">
              One time in and one time out per day. Early or late minutes count as
              compensation toward your pay.
            </p>
            <p className="clock">Now {formatClock12(tick)}</p>
            <div className="punch-zone">
              <span className="status-chip idle">Waiting for time in</span>
              <button type="button" className="punch-btn in" onClick={handleTimeIn}>
                Time in
              </button>
            </div>
          </>
        )}

        {phase === "time-out" && today && (
          <>
            <h2>Time out when you leave</h2>
            <p className="lead">
              You timed in at <strong>{format12(today.timeIn)}</strong>. Press time out once —
              you cannot punch again until tomorrow.
            </p>
            <p className="clock">Now {formatClock12(tick)}</p>
            <div className="punch-zone">
              <span className="status-chip">Timed in · {format12(today.timeIn)}</span>
              <button type="button" className="punch-btn out" onClick={handleTimeOut}>
                Time out
              </button>
            </div>
          </>
        )}

        {phase === "done" && today && liveBreakdown && (
          <>
            <h2>Shift complete for today</h2>
            <p className="lead">
              {format12(today.timeIn)} → {format12(today.timeOut!)}. Come back tomorrow for the
              next punch.
            </p>
            <div className="punch-zone">
              <span className="status-chip">Day locked · 1 in + 1 out used</span>
              <button type="button" className="punch-btn done" disabled>
                Already timed out
              </button>
            </div>
            <div className="today-card">
              <h3>Today’s minutes</h3>
              <div className="stat-row">
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.totalMinutes)}</strong>
                  <span>Total worked</span>
                </div>
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.regularMinutes)}</strong>
                  <span>Inside 11–6</span>
                </div>
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.earlyCompensation)}</strong>
                  <span>Early compensation</span>
                </div>
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.lateCompensation)}</strong>
                  <span>Late compensation</span>
                </div>
              </div>
            </div>
          </>
        )}

        {phase === "off-day" && (
          <>
            <h2>Office is off today</h2>
            <p className="lead">
              DeskShift runs Mon–Sat. Sunday punches are blocked so the month count stays
              accurate.
            </p>
            <div className="punch-zone">
              <span className="status-chip warn">Sunday · no punch</span>
              <button type="button" className="punch-btn done" disabled>
                Time in unavailable
              </button>
            </div>
          </>
        )}

        {error ? <p className="error">{error}</p> : null}
      </section>

      <section className="section">
        <h2>This month</h2>
        <div className="panel">
          <div className="grid-4">
            <div className="metric">
              <strong>{formatDuration(summary.workedMinutes)}</strong>
              <span>Worked (incl. compensation)</span>
            </div>
            <div className="metric">
              <strong>{formatDuration(summary.earlyCompensation + summary.lateCompensation)}</strong>
              <span>Compensation total</span>
            </div>
            <div className="metric">
              <strong>{money(summary.grossEarned)}</strong>
              <span>Gross from minutes</span>
            </div>
            <div className="metric">
              <strong>{money(summary.calculatedNet)}</strong>
              <span>Net after Rs 5,000 loan</span>
            </div>
          </div>

          <div className="verify">
            <label>
              Amount received this month (Rs)
              <input
                type="number"
                inputMode="decimal"
                placeholder="45000"
                value={receivedRaw}
                onChange={(e) =>
                  void persist({
                    ...store,
                    receivedByMonth: {
                      ...store.receivedByMonth,
                      [month]: e.target.value,
                    },
                  })
                }
              />
            </label>
            {diff === null ? (
              <p className="meta">Enter what you received to check against calculated net.</p>
            ) : Math.abs(diff) < 0.5 ? (
              <p className="verify-result ok">Received amount matches calculated net.</p>
            ) : diff < 0 ? (
              <p className="verify-result bad">
                Underpaid by {money(Math.abs(diff))} vs calculated net.
              </p>
            ) : (
              <p className="verify-result warn">
                Over calculated net by {money(diff)} — check allowances/overtime extras.
              </p>
            )}
          </div>

          <p className="foot">
            Expected full month: {summary.workingDays} Mon–Sat days × 7h ={" "}
            {summary.expectedMinutes.toLocaleString()} min · Rate {money(summary.rate)}/min ·
            Gross Rs {GROSS_SALARY.toLocaleString()} − loan Rs {LOAN_CUT.toLocaleString()} ={" "}
            {money(summary.expectedNet)} if fully attended.
          </p>
        </div>
      </section>

      {summary.days.length > 0 ? (
        <section className="section">
          <h2>Attendance log</h2>
          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Total</th>
                  <th>Early</th>
                  <th>Late</th>
                  <th>Earned</th>
                </tr>
              </thead>
              <tbody>
                {summary.days.map((d) => (
                  <tr key={d.date}>
                    <td>{d.date}</td>
                    <td>{format12(d.timeIn)}</td>
                    <td>{format12(d.timeOut)}</td>
                    <td>{formatDuration(d.totalMinutes)}</td>
                    <td>{formatDuration(d.earlyCompensation)}</td>
                    <td>{formatDuration(d.lateCompensation)}</td>
                    <td>{money(d.totalMinutes * summary.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </main>
  );
}
