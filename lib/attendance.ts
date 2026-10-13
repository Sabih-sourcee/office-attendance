export const GROSS_SALARY = 50_000;
export const LOAN_CUT = 5_000;
export const SHIFT_START_MIN = 11 * 60; // 11:00
export const SHIFT_END_MIN = 18 * 60; // 18:00
export const MINUTES_PER_DAY = SHIFT_END_MIN - SHIFT_START_MIN; // 420
/** Mon–Sat (JS getDay: 0=Sun … 6=Sat) */
export const WORK_DAYS = new Set([1, 2, 3, 4, 5, 6]);

export type DayRecord = {
  date: string; // YYYY-MM-DD
  timeIn: string; // HH:mm
  timeOut: string | null;
};

export type DayBreakdown = {
  date: string;
  timeIn: string;
  timeOut: string;
  totalMinutes: number;
  regularMinutes: number;
  earlyCompensation: number;
  lateCompensation: number;
};

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function todayISO(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function nowHM(d = new Date()): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function parseHM(hm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function formatHM(totalMin: number): string {
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

/** Display 24h "HH:mm" as 12-hour clock, e.g. "11:05 AM". */
export function format12(hm: string): string {
  const mins = parseHM(hm);
  if (mins === null) return hm;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(m)} ${period}`;
}

export function formatClock12(d = new Date()): string {
  return d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function money(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const [intPart, dec] = abs.toFixed(2).split(".");
  const int = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}Rs ${int}.${dec}`;
}

export function minutesBetween(timeIn: string, timeOut: string): number | null {
  const a = parseHM(timeIn);
  const b = parseHM(timeOut);
  if (a === null || b === null || b <= a) return null;
  return b - a;
}

/** Early before 11:00 and late after 18:00 count as compensation minutes. */
export function breakdownDay(
  date: string,
  timeIn: string,
  timeOut: string,
): DayBreakdown | null {
  const start = parseHM(timeIn);
  const end = parseHM(timeOut);
  if (start === null || end === null || end <= start) return null;

  const totalMinutes = end - start;
  const overlapStart = Math.max(start, SHIFT_START_MIN);
  const overlapEnd = Math.min(end, SHIFT_END_MIN);
  const regularMinutes = Math.max(0, overlapEnd - overlapStart);
  const earlyCompensation =
    start < SHIFT_START_MIN ? Math.min(SHIFT_START_MIN, end) - start : 0;
  const lateCompensation =
    end > SHIFT_END_MIN ? end - Math.max(SHIFT_END_MIN, start) : 0;

  return {
    date,
    timeIn,
    timeOut,
    totalMinutes,
    regularMinutes,
    earlyCompensation,
    lateCompensation,
  };
}

export function isWorkingDay(isoDate: string): boolean {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return WORK_DAYS.has(dow);
}

export function countWorkingDaysInMonth(year: number, month1to12: number): number {
  const total = new Date(year, month1to12, 0).getDate();
  let count = 0;
  for (let day = 1; day <= total; day++) {
    const dow = new Date(year, month1to12 - 1, day).getDay();
    if (WORK_DAYS.has(dow)) count++;
  }
  return count;
}

export function expectedMinutesForMonth(year: number, month1to12: number): number {
  return countWorkingDaysInMonth(year, month1to12) * MINUTES_PER_DAY;
}

export function ratePerMinute(year: number, month1to12: number): number {
  const expected = expectedMinutesForMonth(year, month1to12);
  return expected > 0 ? GROSS_SALARY / expected : 0;
}

export type MonthSummary = {
  workingDays: number;
  expectedMinutes: number;
  rate: number;
  workedMinutes: number;
  regularMinutes: number;
  earlyCompensation: number;
  lateCompensation: number;
  grossEarned: number;
  calculatedNet: number;
  expectedNet: number;
  days: DayBreakdown[];
};

export function summarizeMonth(
  year: number,
  month1to12: number,
  records: DayRecord[],
): MonthSummary {
  const prefix = `${year}-${pad2(month1to12)}`;
  const days: DayBreakdown[] = [];
  for (const r of records) {
    if (!r.date.startsWith(prefix) || !r.timeOut) continue;
    const b = breakdownDay(r.date, r.timeIn, r.timeOut);
    if (b) days.push(b);
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  const workedMinutes = days.reduce((s, d) => s + d.totalMinutes, 0);
  const regularMinutes = days.reduce((s, d) => s + d.regularMinutes, 0);
  const earlyCompensation = days.reduce((s, d) => s + d.earlyCompensation, 0);
  const lateCompensation = days.reduce((s, d) => s + d.lateCompensation, 0);
  const rate = ratePerMinute(year, month1to12);
  const grossEarned = workedMinutes * rate;

  return {
    workingDays: countWorkingDaysInMonth(year, month1to12),
    expectedMinutes: expectedMinutesForMonth(year, month1to12),
    rate,
    workedMinutes,
    regularMinutes,
    earlyCompensation,
    lateCompensation,
    grossEarned,
    calculatedNet: Math.max(0, grossEarned - LOAN_CUT),
    expectedNet: GROSS_SALARY - LOAN_CUT,
    days,
  };
}

export function weekdayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}
