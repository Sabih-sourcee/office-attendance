"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  breakdownDay,
  format12,
  formatClock12,
  formatDuration,
  isPresentDone,
  isPresentOpen,
  isWorkingDay,
  money,
  monthKey,
  normalizeRecord,
  nowHM,
  summarizeMonth,
  todayISO,
  weekdayLabel,
} from "@/lib/attendance";
import {
  formatDistance,
  GEOFENCE_RADIUS_M,
  OFFICE_LOCATION,
} from "@/lib/geofence";
import { defaultPayFromProfile, getTodayRecord, upsertRecord } from "@/lib/storage";
import { CornerNav } from "@/components/CornerNav";
import { Onboarding } from "@/components/Onboarding";
import { useAttendance } from "@/lib/useAttendance";
import { useGeofence } from "@/lib/useGeofence";

type Phase =
  | "time-in"
  | "time-out"
  | "done"
  | "off-day"
  | "paid-leave"
  | "absent";

export default function HomePage() {
  const { ready, store, session, syncNote, needsOnboarding, persist, completeOnboarding } =
    useAttendance();
  const [tick, setTick] = useState(() => new Date());
  const [error, setError] = useState("");
  const [autoNote, setAutoNote] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setTick(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const date = todayISO(tick);
  const month = monthKey(tick);
  const [year, monthNum] = month.split("-").map(Number);
  const todayRaw = getTodayRecord(store.records, date);
  const today = todayRaw ? normalizeRecord(todayRaw) : undefined;
  const workingToday = isWorkingDay(date);
  const pay = defaultPayFromProfile(store.profile);

  const phase: Phase = !workingToday
    ? "off-day"
    : today?.status === "paid_leave"
      ? "paid-leave"
      : today?.status === "absent"
        ? "absent"
        : !today
          ? "time-in"
          : isPresentDone(today)
            ? "done"
            : isPresentOpen(today)
              ? "time-out"
              : "time-in";

  const liveBreakdown = useMemo(() => {
    if (!today || !isPresentDone(today)) return null;
    return breakdownDay(today);
  }, [today]);

  const summary = useMemo(
    () =>
      summarizeMonth(
        year,
        monthNum,
        store.records,
        defaultPayFromProfile(store.profile),
      ),
    [year, monthNum, store.records, store.profile],
  );

  const receivedRaw = store.receivedByMonth[month] ?? "";
  const receivedNum =
    receivedRaw.trim() === "" ? null : Number(String(receivedRaw).replace(/,/g, ""));
  const receivedValid = receivedNum !== null && !Number.isNaN(receivedNum);
  const diff = receivedValid ? receivedNum! - summary.calculatedNet : null;

  const handleTimeIn = useCallback(
    (source: "manual" | "geo" = "manual") => {
      setError("");
      if (!workingToday) {
        if (source === "manual") {
          setError("Today is Sunday — no office punch (Mon–Sat only).");
        }
        return false;
      }
      if (today?.status === "paid_leave" || today?.status === "absent") {
        if (source === "manual") {
          setError("Today is marked leave/absent. Clear it in Dashboard to punch.");
        }
        return false;
      }
      if (today?.timeIn) {
        if (source === "manual") {
          setError("Time in already recorded for today. Only one time in per day.");
        }
        return false;
      }
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date,
          status: "present",
          timeIn: nowHM(tick),
          timeOut: null,
        }),
      });
      if (source === "geo") {
        setAutoNote(`Auto timed in at office (${OFFICE_LOCATION.name}).`);
      }
      return true;
    },
    [workingToday, today, store, date, tick, persist],
  );

  const handleTimeOut = useCallback(
    (source: "manual" | "geo" = "manual") => {
      setError("");
      if (!today?.timeIn) {
        if (source === "manual") setError("Time in first.");
        return false;
      }
      if (today.timeOut) {
        if (source === "manual") {
          setError("Time out already recorded for today. Only one time out per day.");
        }
        return false;
      }
      const out = nowHM(tick);
      const b = breakdownDay({
        date,
        status: "present",
        timeIn: today.timeIn,
        timeOut: out,
      });
      if (!b || b.totalMinutes < 1) {
        if (source === "manual") {
          setError("Time out must be at least 1 minute after time in.");
        }
        return false;
      }
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date,
          status: "present",
          timeIn: today.timeIn,
          timeOut: out,
        }),
      });
      if (source === "geo") {
        setAutoNote(`Auto timed out — left ${GEOFENCE_RADIUS_M}m office zone.`);
      }
      return true;
    },
    [today, store, date, tick, persist],
  );

  const handleTimeInRef = useRef(handleTimeIn);
  const handleTimeOutRef = useRef(handleTimeOut);
  handleTimeInRef.current = handleTimeIn;
  handleTimeOutRef.current = handleTimeOut;

  const geoEnabled =
    ready &&
    !needsOnboarding &&
    workingToday &&
    today?.status !== "paid_leave" &&
    today?.status !== "absent" &&
    phase !== "done";

  const geo = useGeofence({
    enabled: geoEnabled,
    onEnter: () => {
      handleTimeInRef.current("geo");
    },
    onExit: () => {
      handleTimeOutRef.current("geo");
    },
  });

  if (!ready) {
    return (
      <main className="app">
        <p className="meta">Loading DeskShift…</p>
      </main>
    );
  }

  if (needsOnboarding) {
    return <Onboarding store={store} onComplete={completeOnboarding} />;
  }

  return (
    <main className="app">
      <CornerNav href="/dashboard" label="Dashboard" />

      <header className="topbar">
        <div>
          <h1 className="brand">DeskShift</h1>
          <p className="meta">
            {store.profile?.name} · {store.profile?.company}
          </p>
        </div>
        <p className="meta">
          {money(pay.salary)}/mo · 11 AM–6 PM · Mon–Sat
        </p>
      </header>

      {session ? (
        <p className="sync-pill">
          Synced · {session.accountId}
          {syncNote ? ` · ${syncNote}` : ""}
        </p>
      ) : (
        <p className="sync-pill muted">Not synced — check Dashboard account settings</p>
      )}

      <section className="hero" aria-live="polite">
        <p className="eyebrow">{weekdayLabel(date)}</p>

        {phase === "time-in" && (
          <>
            <h2>Arrive at the office to time in</h2>
            <p className="lead">
              DeskShift auto-punches when you enter {OFFICE_LOCATION.name} (within{" "}
              {GEOFENCE_RADIUS_M}m). Keep this tab open. Manual punch still works as backup.
            </p>
            <p className="clock">Now {formatClock12(tick)}</p>
            <div className="punch-zone">
              <span className="status-chip idle">Waiting for office arrival</span>
              <button
                type="button"
                className="punch-btn in"
                onClick={() => handleTimeIn("manual")}
              >
                Time in manually
              </button>
            </div>
          </>
        )}

        {phase === "time-out" && today?.timeIn && (
          <>
            <h2>Leave the office to time out</h2>
            <p className="lead">
              Timed in at <strong>{format12(today.timeIn)}</strong>. Auto time-out when you
              go more than {GEOFENCE_RADIUS_M}m away — or punch manually below.
            </p>
            <p className="clock">Now {formatClock12(tick)}</p>
            <div className="punch-zone">
              <span className="status-chip">Timed in · {format12(today.timeIn)}</span>
              <button
                type="button"
                className="punch-btn out"
                onClick={() => handleTimeOut("manual")}
              >
                Time out manually
              </button>
            </div>
          </>
        )}

        {phase === "done" && today && liveBreakdown && liveBreakdown.timeIn && liveBreakdown.timeOut && (
          <>
            <h2>Shift complete for today</h2>
            <p className="lead">
              {format12(liveBreakdown.timeIn)} → {format12(liveBreakdown.timeOut)}. Come back
              tomorrow for the next punch.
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
                  <span>Total in office</span>
                </div>
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.regularMinutes)}</strong>
                  <span>Toward 7h shift</span>
                </div>
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.compensationMinutes)}</strong>
                  <span>Compensation (&gt;7h)</span>
                </div>
                <div className="stat">
                  <strong>{formatDuration(liveBreakdown.shortfallMinutes)}</strong>
                  <span>Short of 7h</span>
                </div>
              </div>
            </div>
          </>
        )}

        {phase === "paid-leave" && today && (
          <>
            <h2>Paid leave today</h2>
            <p className="lead">{today.leaveReason || "Paid leave"} — counts as a full 7h day.</p>
            <div className="punch-zone">
              <span className="status-chip">Paid leave</span>
              <button type="button" className="punch-btn done" disabled>
                No punch needed
              </button>
            </div>
          </>
        )}

        {phase === "absent" && (
          <>
            <h2>Marked absent today</h2>
            <p className="lead">
              No pay minutes for today. Change this in Dashboard if it should be paid leave or a
              punch day.
            </p>
            <div className="punch-zone">
              <span className="status-chip warn">Absent</span>
              <button type="button" className="punch-btn done" disabled>
                No punch
              </button>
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
        {autoNote ? <p className="verify-result ok">{autoNote}</p> : null}

        {geoEnabled || geo.error || geo.permission === "denied" ? (
          <div className="geo-status" aria-live="polite">
            <p className="geo-title">Location trigger</p>
            {geo.permission === "denied" || geo.permission === "unsupported" ? (
              <p className="meta">{geo.error}</p>
            ) : geo.error ? (
              <p className="meta">{geo.error}</p>
            ) : geo.inside === null ? (
              <p className="meta">Getting your location… Allow access when prompted.</p>
            ) : (
              <p className="meta">
                {geo.inside ? "Inside office zone" : "Outside office zone"}
                {geo.distanceM !== null ? ` · ${formatDistance(geo.distanceM)} away` : ""}
                {geo.accuracyM !== null
                  ? ` · GPS ±${Math.round(geo.accuracyM)}m`
                  : ""}
              </p>
            )}
            <p className="meta geo-place">
              Zone: {OFFICE_LOCATION.name} · {GEOFENCE_RADIUS_M}m radius
            </p>
          </div>
        ) : null}
      </section>

      <section className="section">
        <h2>This month</h2>
        <div className="panel">
          <div className="grid-4">
            <div className="metric">
              <strong>{formatDuration(summary.workedMinutes)}</strong>
              <span>Worked (incl. paid leave)</span>
            </div>
            <div className="metric">
              <strong>{formatDuration(summary.compensationMinutes)}</strong>
              <span>Compensation (&gt;7h only)</span>
            </div>
            <div className="metric">
              <strong>{money(summary.grossEarned)}</strong>
              <span>Gross from minutes</span>
            </div>
            <div className="metric">
              <strong>{money(summary.calculatedNet)}</strong>
              <span>Net after {money(summary.loanCut)} loan</span>
            </div>
          </div>

          <p className="meta" style={{ marginTop: "0.85rem" }}>
            Short of 7h: {formatDuration(summary.shortfallMinutes)} · Paid leave:{" "}
            {summary.paidLeaveDays} · Absent: {summary.absentDays}
          </p>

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
            Gross {money(summary.salary)} − loan {money(summary.loanCut)} ={" "}
            {money(summary.expectedNet)} if fully attended. Compensation only when a day’s
            time-in → time-out is longer than 7 hours.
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
                  <th>Type</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Total</th>
                  <th>Comp</th>
                  <th>Short</th>
                  <th>Earned</th>
                </tr>
              </thead>
              <tbody>
                {summary.days.map((d) => (
                  <tr key={d.date}>
                    <td>{d.date}</td>
                    <td>
                      {d.status === "paid_leave"
                        ? "Paid leave"
                        : d.status === "absent"
                          ? "Absent"
                          : "Present"}
                    </td>
                    <td>{d.timeIn ? format12(d.timeIn) : d.status === "paid_leave" ? d.leaveReason ?? "—" : "—"}</td>
                    <td>{d.timeOut ? format12(d.timeOut) : "—"}</td>
                    <td>{formatDuration(d.totalMinutes)}</td>
                    <td>{formatDuration(d.compensationMinutes)}</td>
                    <td>{formatDuration(d.shortfallMinutes)}</td>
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
