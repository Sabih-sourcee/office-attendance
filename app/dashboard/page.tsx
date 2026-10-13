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
  parseHM,
  summarizeMonth,
  todayISO,
  weekdayLabel,
} from "@/lib/attendance";
import { removeRecord, upsertRecord } from "@/lib/storage";
import { CornerNav } from "@/components/CornerNav";
import { MonthCalendar } from "@/components/MonthCalendar";
import { AccountPanel } from "@/components/AccountPanel";
import { useAttendance } from "@/lib/useAttendance";

type Draft = {
  date: string;
  timeIn: string;
  timeOut: string;
};

export default function DashboardPage() {
  const {
    ready,
    store,
    session,
    syncNote,
    persist,
    applySession,
    applyStoreFromAuth,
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
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [store.records, monthFilter]);

  const summary = useMemo(
    () => summarizeMonth(year, monthNum, store.records),
    [year, monthNum, store.records],
  );

  const selectedRecord = selectedDate
    ? store.records.find((r) => r.date === selectedDate)
    : undefined;

  const selectedBreakdown =
    selectedRecord?.timeOut != null
      ? breakdownDay(selectedRecord.date, selectedRecord.timeIn, selectedRecord.timeOut)
      : null;

  function startEdit(date: string, timeIn: string, timeOut: string | null) {
    setError("");
    setMessage("");
    setSelectedDate(date);
    setEditing({
      date,
      timeIn,
      timeOut: timeOut ?? "",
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
      const b = breakdownDay(editing.date, editing.timeIn, outTrim);
      if (!b || b.totalMinutes < 1) {
        setError("Time out must be at least 1 minute after time in.");
        return;
      }
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date: editing.date,
          timeIn: formatHM(inMin),
          timeOut: formatHM(outMin),
        }),
      });
    } else {
      void persist({
        ...store,
        records: upsertRecord(store.records, {
          date: editing.date,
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
      records: upsertRecord(store.records, { date, timeIn, timeOut: null }),
    });
    setMessage(`Cleared time out for ${date}.`);
    if (editing?.date === date) setEditing({ date, timeIn, timeOut: "" });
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
    setSelectedDate(date);
    const existing = store.records.find((r) => r.date === date);
    if (existing) {
      startEdit(existing.date, existing.timeIn, existing.timeOut);
    } else if (isWorkingDay(date)) {
      startEdit(date, "11:00", "");
    }
  }

  if (!ready) {
    return (
      <main className="app">
        <p className="meta">Loading dashboard…</p>
      </main>
    );
  }

  return (
    <main className="app">
      <CornerNav href="/" label="Home" />

      <header className="topbar">
        <h1 className="brand">Dashboard</h1>
        <p className="meta">Calendar · fix punches · sync</p>
      </header>

      {syncNote ? <p className="sync-pill">{syncNote}</p> : null}

      <section className="section">
        <h2>Account ID + passcode</h2>
        <AccountPanel
          session={session}
          store={store}
          onSession={applySession}
          onStore={applyStoreFromAuth}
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
            Tap a day to see / edit your office period (12-hour clock).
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
            {selectedBreakdown ? (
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
                    <span>11 AM–6 PM</span>
                  </div>
                  <div className="stat">
                    <strong>{formatDuration(selectedBreakdown.earlyCompensation)}</strong>
                    <span>Early comp</span>
                  </div>
                  <div className="stat">
                    <strong>{formatDuration(selectedBreakdown.lateCompensation)}</strong>
                    <span>Late comp</span>
                  </div>
                </div>
              </>
            ) : selectedRecord ? (
              <p className="day-range">Timed in at {format12(selectedRecord.timeIn)} · still open</p>
            ) : (
              <p className="meta">No punch yet for this day.</p>
            )}
          </div>
        </section>
      ) : null}

      {message ? <p className="verify-result ok">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      {editing ? (
        <section className="section">
          <h2>Edit / reverse punch</h2>
          <div className="panel edit-card">
            <label className="field">
              Date
              <input
                type="date"
                value={editing.date}
                onChange={(e) => setEditing({ ...editing, date: e.target.value })}
              />
            </label>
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
              Preview:{" "}
              {format12(editing.timeIn || "00:00")}
              {editing.timeOut ? ` → ${format12(editing.timeOut)}` : " · open"}
            </p>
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
              {editing.timeOut ? (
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
                Revert whole day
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
            <span>Worked</span>
          </div>
          <div className="metric">
            <strong>{formatDuration(summary.earlyCompensation + summary.lateCompensation)}</strong>
            <span>Compensation</span>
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
      </section>
    </main>
  );
}
