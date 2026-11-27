/** Defaults used only until the user finishes onboarding. */
export const DEFAULT_SALARY = 50_000;
export const DEFAULT_LOAN_CUT = 5_000;
export const SHIFT_START_MIN = 11 * 60; // 11:00
export const SHIFT_END_MIN = 18 * 60; // 18:00
export const MINUTES_PER_DAY = SHIFT_END_MIN - SHIFT_START_MIN; // 420
/** Mon–Sat (JS getDay: 0=Sun … 6=Sat) */
export const WORK_DAYS = new Set([1, 2, 3, 4, 5, 6]);

export type PaySettings = {
  salary: number;
  loanCut: number;
};

export type DayStatus = "present" | "paid_leave" | "absent";

export type DayRecord = {
  date: string; // YYYY-MM-DD
  status: DayStatus;
  timeIn: string | null; // HH:mm — present only
  timeOut: string | null;
  leaveReason?: string; // paid_leave
};

export type DayBreakdown = {
  date: string;
  status: DayStatus;
  timeIn: string | null;
  timeOut: string | null;
  leaveReason?: string;
  totalMinutes: number;
  /** Minutes counted inside the standard 7h shift cap for pay display */
  regularMinutes: number;
  /** Only minutes beyond 7h (time-in → time-out span > 420) */
  compensationMinutes: number;
  /** Minutes short of 7h when present and completed */
  shortfallMinutes: number;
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

/** Normalize older records that lacked status / optional fields. */
export function normalizeRecord(raw: Partial<DayRecord> & { date: string }): DayRecord {
  if (raw.status === "paid_leave") {
    return {
      date: raw.date,
      status: "paid_leave",
      timeIn: null,
      timeOut: null,
      leaveReason: (raw.leaveReason ?? "").trim() || "Paid leave",
    };
  }
  if (raw.status === "absent") {
    return {
      date: raw.date,
      status: "absent",
      timeIn: null,
      timeOut: null,
    };
  }
  // present or legacy punch-only rows
  return {
    date: raw.date,
    status: "present",
    timeIn: raw.timeIn ?? null,
    timeOut: raw.timeOut ?? null,
  };
}

/**
 * Compensation = only the time beyond a full 7h shift (time-in → time-out).
 * Being late / short day is shortfall, not compensation.
 */
export function breakdownDay(record: DayRecord): DayBreakdown | null {
  const r = normalizeRecord(record);

  if (r.status === "paid_leave") {
    return {
      date: r.date,
      status: "paid_leave",
      timeIn: null,
      timeOut: null,
      leaveReason: r.leaveReason,
      totalMinutes: MINUTES_PER_DAY,
      regularMinutes: MINUTES_PER_DAY,
      compensationMinutes: 0,
      shortfallMinutes: 0,
    };
  }

  if (r.status === "absent") {
    return {
      date: r.date,
      status: "absent",
      timeIn: null,
      timeOut: null,
      totalMinutes: 0,
      regularMinutes: 0,
      compensationMinutes: 0,
      shortfallMinutes: MINUTES_PER_DAY,
    };
  }

  if (!r.timeIn || !r.timeOut) return null;

  const start = parseHM(r.timeIn);
  const end = parseHM(r.timeOut);
  if (start === null || end === null || end <= start) return null;

  const totalMinutes = end - start;
  const compensationMinutes = Math.max(0, totalMinutes - MINUTES_PER_DAY);
  const regularMinutes = Math.min(totalMinutes, MINUTES_PER_DAY);
  const shortfallMinutes = Math.max(0, MINUTES_PER_DAY - totalMinutes);

  return {
    date: r.date,
    status: "present",
    timeIn: r.timeIn,
    timeOut: r.timeOut,
    totalMinutes,
    regularMinutes,
    compensationMinutes,
    shortfallMinutes,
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

export function ratePerMinute(
  year: number,
  month1to12: number,
  salary: number = DEFAULT_SALARY,
): number {
  const expected = expectedMinutesForMonth(year, month1to12);
  return expected > 0 ? salary / expected : 0;
}

export type MonthSummary = {
  workingDays: number;
  expectedMinutes: number;
  rate: number;
  workedMinutes: number;
  regularMinutes: number;
  compensationMinutes: number;
  shortfallMinutes: number;
  paidLeaveDays: number;
  absentDays: number;
  grossEarned: number;
  calculatedNet: number;
  expectedNet: number;
  salary: number;
  loanCut: number;
  days: DayBreakdown[];
};

export function summarizeMonth(
  year: number,
  month1to12: number,
  records: DayRecord[],
  pay: PaySettings = { salary: DEFAULT_SALARY, loanCut: DEFAULT_LOAN_CUT },
): MonthSummary {
  const prefix = `${year}-${pad2(month1to12)}`;
  const days: DayBreakdown[] = [];
  const salary = Number.isFinite(pay.salary) && pay.salary > 0 ? pay.salary : DEFAULT_SALARY;
  const loanCut =
    Number.isFinite(pay.loanCut) && pay.loanCut >= 0 ? pay.loanCut : DEFAULT_LOAN_CUT;

  for (const raw of records) {
    if (!raw.date.startsWith(prefix)) continue;
    const r = normalizeRecord(raw);
    if (r.status === "present" && !r.timeOut) continue;
    const b = breakdownDay(r);
    if (b) days.push(b);
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  const workedMinutes = days.reduce((s, d) => s + d.totalMinutes, 0);
  const regularMinutes = days.reduce((s, d) => s + d.regularMinutes, 0);
  const compensationMinutes = days.reduce((s, d) => s + d.compensationMinutes, 0);
  const shortfallMinutes = days.reduce((s, d) => s + d.shortfallMinutes, 0);
  const paidLeaveDays = days.filter((d) => d.status === "paid_leave").length;
  const absentDays = days.filter((d) => d.status === "absent").length;
  const rate = ratePerMinute(year, month1to12, salary);
  const grossEarned = workedMinutes * rate;

  return {
    workingDays: countWorkingDaysInMonth(year, month1to12),
    expectedMinutes: expectedMinutesForMonth(year, month1to12),
    rate,
    workedMinutes,
    regularMinutes,
    compensationMinutes,
    shortfallMinutes,
    paidLeaveDays,
    absentDays,
    grossEarned,
    calculatedNet: Math.max(0, grossEarned - loanCut),
    expectedNet: Math.max(0, salary - loanCut),
    salary,
    loanCut,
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

export function isPresentOpen(record: DayRecord | undefined): boolean {
  if (!record) return false;
  const r = normalizeRecord(record);
  return r.status === "present" && !!r.timeIn && !r.timeOut;
}

export function isPresentDone(record: DayRecord | undefined): boolean {
  if (!record) return false;
  const r = normalizeRecord(record);
  return r.status === "present" && !!r.timeIn && !!r.timeOut;
}
