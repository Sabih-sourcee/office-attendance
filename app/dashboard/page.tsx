"use client";

import { useMemo, useState } from "react";
import {
  breakdownDay,
  format12,
  formatDuration,
  formatHM,
  isWorkingDay,
  money,
  monthKey,
  normalizeRecord,
  parseHM,
  summarizeMonth,
  todayISO,
  weekdayLabel,
  type DayStatus,
} from "@/lib/attendance";
import { defaultPayFromProfile, removeRecord, upsertRecord } from "@/lib/storage";
import { CornerNav } from "@/components/CornerNav";
import { MonthCalendar } from "@/components/MonthCalendar";
import { AccountPanel } from "@/components/AccountPanel";
import { Onboarding } from "@/components/Onboarding";
import { useAttendance } from "@/lib/useAttendance";

type Draft = {
  date: string;
  mode: DayStatus;
  timeIn: string;
  timeOut: string;
  leaveReason: string;
};

export default function DashboardPage() {
  const {
    ready,
    store,
    session,
    syncNote,
    needsOnboarding,
    persist,
    applySession,
    applyStoreFromAuth,
    completeOnboarding,
  } = useAttendance();
  const [monthFilter, setMonthFilter] = useState(() => monthKey());
  const [selectedDate, setSelectedDate] = useState<string | null>(todayISO());
  const [editing, setEditing] = useState<Draft | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [year, monthNum] = monthFilter.split("-").map(Number);

  const monthRecords = useMemo(() => {
    return store.records
      .filter((r) => r.date.startsWith(monthFilter))
      .map((r) => normalizeRecord(r))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [store.records, monthFilter]);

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

  const selectedRecord = selectedDate
    ? store.records.find((r) => r.date === selectedDate)
    : undefined;
  const selectedNorm = selectedRecord ? normalizeRecord(selectedRecord) : undefined;
  const selectedBreakdown = selectedNorm ? breakdownDay(selectedNorm) : null;

  function openEditor(date: string, existing?: ReturnType<typeof normalizeRecord>) {
    setError("");
    setMessage("");
    setSelectedDate(date);
    if (!existing) {
      setEditing({
        date,
        mode: "present",
        timeIn: "11:00",
        timeOut: "",
        leaveReason: "",
      });
      return;
    }
    setEditing({
      date,
      mode: existing.status,
      timeIn: existing.timeIn ?? "11:00",
      timeOut: existing.timeOut ?? "",
      leaveReason: existing.leaveReason ?? "",
    });
  }

  function saveEdit() {
    if (!editing) return;
    setError("");
    setMessage("");

    if (!/^\d{4}-\d{2}-\d{2}$/.test(editing.date)) {
      setError("Date must be YYYY-MM-DD.");
      return;
    }
    if (!isWorkingDay(editing.date)) {
      setError("That date is Sunday — Mon–Sat only.");
      return;
    }

    if (editing.mode === "absent") {
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date: editing.date,
          status: "absent",
          timeIn: null,
          timeOut: null,
        }),
      });
      setMessage(`Marked ${editing.date} as absent.`);
      setEditing(null);
      return;
    }

    if (editing.mode === "paid_leave") {
      const reason = editing.leaveReason.trim();
      if (!reason) {
        setError("Enter a reason for paid leave.");
        return;
      }
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date: editing.date,
          status: "paid_leave",
          timeIn: null,
          timeOut: null,
          leaveReason: reason,
        }),
      });
      setMessage(`Saved paid leave for ${editing.date}.`);
      setEditing(null);
      return;
    }

    const inMin = parseHM(editing.timeIn);
    if (inMin === null) {
      setError("Time in must be a valid time.");
      return;
    }

    const outTrim = editing.timeOut.trim();
    if (outTrim) {
      const outMin = parseHM(outTrim);
      if (outMin === null) {
        setError("Time out must be a valid time.");
        return;
      }
      const b = breakdownDay({
        date: editing.date,
        status: "present",
        timeIn: formatHM(inMin),
        timeOut: formatHM(outMin),
      });
      if (!b || b.totalMinutes < 1) {
        setError("Time out must be at least 1 minute after time in.");
        return;
      }
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date: editing.date,
          status: "present",
          timeIn: formatHM(inMin),
          timeOut: formatHM(outMin),
        }),
      });
    } else {
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date: editing.date,
          status: "present",
          timeIn: formatHM(inMin),
          timeOut: null,
        }),
      });
    }

    setMessage(`Saved ${editing.date}.`);
    setEditing(null);
  }

  function revertTimeOut(date: string, timeIn: string) {
    setError("");
    void persist({
      ...store,
      records: upsertRecord(store.records, {
        date,
        status: "present",
        timeIn,
        timeOut: null,
      }),
    });
    setMessage(`Cleared time out for ${date}.`);
    if (editing?.date === date) {
      setEditing({ ...editing, mode: "present", timeIn, timeOut: "" });
    }
  }

  function revertWholeDay(date: string) {
    setError("");
    void persist({
      ...store,
      records: removeRecord(store.records, date),
    });
    setMessage(`Removed ${date}.`);
    if (editing?.date === date) setEditing(null);
  }

  function onSelectDate(date: string) {
    const existing = store.records.find((r) => r.date === date);
    if (existing) openEditor(date, normalizeRecord(existing));
    else if (isWorkingDay(date)) openEditor(date);
  }

  if (!ready) {
    return (
      <main className="app">
        <p className="meta">Loading dashboard…</p>
      </main>
    );
  }

  if (needsOnboarding) {
    return <Onboarding store={store} onComplete={completeOnboarding} />;
  }

  return (
    <main className="app">
      <CornerNav href="/" label="Home" />

      <header className="topbar">
        <div>
          <h1 className="brand">Dashboard</h1>
          <p className="meta">
            {store.profile?.name} · {store.profile?.company}
          </p>
        </div>
        <p className="meta">
          {money(defaultPayFromProfile(store.profile).salary)}/mo
        </p>
      </header>

      {syncNote ? <p className="sync-pill">{syncNote}</p> : null}

      <section className="section">
        <h2>Profile & sync</h2>
        <AccountPanel
          session={session}
          store={store}
          onSession={applySession}
          onStore={applyStoreFromAuth}
          onPersist={(next) => void persist(next)}
        />
      </section>

      <section className="section">
        <div className="dash-toolbar panel">
          <label className="field">
            Month
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setSelectedDate(`${e.target.value}-01`);
              }}
            />
          </label>
          <p className="meta" style={{ margin: 0 }}>
            Tap a day to set hours, paid leave (with reason), or absent.
          </p>
        </div>

        <div className="cal-shell">
          <MonthCalendar
            month={monthFilter}
            records={monthRecords}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
          />
        </div>
      </section>

      {selectedDate ? (
        <section className="section">
          <h2>Day detail</h2>
          <div className="panel day-artifact">
            <p className="eyebrow">{weekdayLabel(selectedDate)}</p>
            {selectedNorm?.status === "paid_leave" ? (
              <>
                <p className="day-range">Paid leave</p>
                <p className="meta">{selectedNorm.leaveReason}</p>
                <p className="meta">Counts as full 7h toward pay.</p>
              </>
            ) : selectedNorm?.status === "absent" ? (
              <>
                <p className="day-range">Absent</p>
                <p className="meta">No pay minutes for this day.</p>
              </>
            ) : selectedBreakdown && selectedBreakdown.timeIn && selectedBreakdown.timeOut ? (
              <>
                <p className="day-range">
                  {format12(selectedBreakdown.timeIn)} → {format12(selectedBreakdown.timeOut)}
                </p>
                <div className="stat-row">
                  <div className="stat">
                    <strong>{formatDuration(selectedBreakdown.totalMinutes)}</strong>
                    <span>In office</span>
                  </div>
                  <div className="stat">
                    <strong>{formatDuration(selectedBreakdown.regularMinutes)}</strong>
                    <span>Toward 7h shift</span>
                  </div>
                  <div className="stat">
                    <strong>{formatDuration(selectedBreakdown.compensationMinutes)}</strong>
                    <span>Compensation (&gt;7h)</span>
                  </div>
                  <div className="stat">
                    <strong>{formatDuration(selectedBreakdown.shortfallMinutes)}</strong>
                    <span>Short of 7h</span>
                  </div>
                </div>
              </>
            ) : selectedNorm?.timeIn ? (
              <p className="day-range">
                Timed in at {format12(selectedNorm.timeIn)} · still open
              </p>
            ) : (
              <p className="meta">No punch yet — mark present, paid leave, or absent below.</p>
            )}
          </div>
        </section>
      ) : null}

      {message ? <p className="verify-result ok">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      {editing ? (
        <section className="section">
          <h2>Edit day</h2>
          <div className="panel edit-card">
            <label className="field">
              Date
              <input
                type="date"
                value={editing.date}
                onChange={(e) => setEditing({ ...editing, date: e.target.value })}
              />
            </label>

            <div className="btn-row wrap">
              {(
                [
                  ["present", "Present (times)"],
                  ["paid_leave", "Paid leave"],
                  ["absent", "Absent"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`ghost-btn ${editing.mode === value ? "active-tab" : ""}`}
                  onClick={() => setEditing({ ...editing, mode: value })}
                >
                  {label}
                </button>
              ))}
            </div>

            {editing.mode === "present" ? (
              <>
                <div className="edit-grid">
                  <label className="field">
                    Time in
                    <input
                      type="time"
                      value={editing.timeIn}
                      onChange={(e) => setEditing({ ...editing, timeIn: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Time out
                    <input
                      type="time"
                      value={editing.timeOut}
                      onChange={(e) => setEditing({ ...editing, timeOut: e.target.value })}
                    />
                  </label>
                </div>
                <p className="meta">
                  Preview: {format12(editing.timeIn || "00:00")}
                  {editing.timeOut ? ` → ${format12(editing.timeOut)}` : " · open"}
                  {editing.timeIn && editing.timeOut
                    ? (() => {
                        const b = breakdownDay({
                          date: editing.date,
                          status: "present",
                          timeIn: editing.timeIn,
                          timeOut: editing.timeOut,
                        });
                        if (!b) return "";
                        return ` · ${formatDuration(b.totalMinutes)} total · compensation ${formatDuration(b.compensationMinutes)}`;
                      })()
                    : ""}
                </p>
              </>
            ) : null}

            {editing.mode === "paid_leave" ? (
              <label className="field">
                Reason (required)
                <input
                  type="text"
                  value={editing.leaveReason}
                  onChange={(e) => setEditing({ ...editing, leaveReason: e.target.value })}
                  placeholder="e.g. family emergency, medical"
                />
              </label>
            ) : null}

            {editing.mode === "absent" ? (
              <p className="meta">Marked as unpaid absent — 0 minutes for this day.</p>
            ) : null}

            <div className="btn-row">
              <button type="button" className="punch-btn in compact" onClick={saveEdit}>
                Save changes
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  setEditing(null);
                  setError("");
                }}
              >
                Cancel
              </button>
              {editing.mode === "present" && editing.timeOut ? (
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => revertTimeOut(editing.date, editing.timeIn)}
                >
                  Revert time out
                </button>
              ) : null}
              <button
                type="button"
                className="danger-btn"
                onClick={() => revertWholeDay(editing.date)}
              >
                Clear day
              </button>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section">
        <h2>Month pay snapshot</h2>
        <div className="panel grid-4">
          <div className="metric">
            <strong>{formatDuration(summary.workedMinutes)}</strong>
            <span>Worked + paid leave</span>
          </div>
          <div className="metric">
            <strong>{formatDuration(summary.compensationMinutes)}</strong>
            <span>Compensation (&gt;7h)</span>
          </div>
          <div className="metric">
            <strong>{money(summary.grossEarned)}</strong>
            <span>Gross</span>
          </div>
          <div className="metric">
            <strong>{money(summary.calculatedNet)}</strong>
            <span>Net after loan</span>
          </div>
        </div>
        <p className="foot">
          Paid leave days: {summary.paidLeaveDays} · Absent days: {summary.absentDays} · Short of
          7h: {formatDuration(summary.shortfallMinutes)}
        </p>
      </section>
    </main>
  );
}
