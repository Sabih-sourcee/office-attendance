"use client";

import {
  breakdownDay,
  format12,
  formatDuration,
  isWorkingDay,
  normalizeRecord,
  type DayRecord,
} from "@/lib/attendance";

type Props = {
  month: string; // YYYY-MM
  records: DayRecord[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
};

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

export function MonthCalendar({ month, records, selectedDate, onSelectDate }: Props) {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstDow = new Date(y, m - 1, 1).getDay(); // 0 Sun
  const startOffset = firstDow === 0 ? 6 : firstDow - 1;

  const byDate = new Map(records.map((r) => [r.date, normalizeRecord(r)]));

  const cells: Array<{ date: string | null; day: number | null }> = [];
  for (let i = 0; i < startOffset; i++) cells.push({ date: null, day: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${y}-${pad2(m)}-${pad2(d)}`;
    cells.push({ date, day: d });
  }

  return (
    <div className="cal-artifact">
      <div className="cal-weekdays">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="cal-weekday">
            {d}
          </div>
        ))}
      </div>
      <div className="cal-grid">
        {cells.map((cell, idx) => {
          if (!cell.date || cell.day === null) {
            return <div key={`empty-${idx}`} className="cal-cell empty" />;
          }
          const record = byDate.get(cell.date);
          const working = isWorkingDay(cell.date);
          const b = record ? breakdownDay(record) : null;
          const selected = selectedDate === cell.date;
          const open = record?.status === "present" && record.timeIn && !record.timeOut;
          const leave = record?.status === "paid_leave";
          const absent = record?.status === "absent";

          return (
            <button
              key={cell.date}
              type="button"
              className={[
                "cal-cell",
                working ? "working" : "off",
                record ? "has-data" : "",
                open ? "open" : "",
                leave ? "leave" : "",
                absent ? "absent" : "",
                selected ? "selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelectDate(cell.date!)}
              disabled={!working && !record}
            >
              <span className="cal-daynum">{cell.day}</span>
              {leave ? (
                <span className="cal-range">Paid leave</span>
              ) : absent ? (
                <span className="cal-range">Absent</span>
              ) : b && b.timeIn && b.timeOut ? (
                <span className="cal-range">
                  {format12(b.timeIn)}
                  <br />
                  {format12(b.timeOut)}
                </span>
              ) : open && record?.timeIn ? (
                <span className="cal-range muted">In {format12(record.timeIn)}</span>
              ) : working ? (
                <span className="cal-range muted">—</span>
              ) : (
                <span className="cal-range muted">Off</span>
              )}
              {b && b.status === "present" ? (
                <span className="cal-dur">{formatDuration(b.totalMinutes)}</span>
              ) : leave ? (
                <span className="cal-dur">7h</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
