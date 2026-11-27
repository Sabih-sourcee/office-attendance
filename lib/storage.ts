import {
  DEFAULT_LOAN_CUT,
  DEFAULT_SALARY,
  normalizeRecord,
  type DayRecord,
} from "./attendance";

const STORAGE_KEY = "office-attendance-v1";

export type Profile = {
  name: string;
  company: string;
  salary: number;
  loanCut: number;
};

export type Store = {
  profile: Profile | null;
  records: DayRecord[];
  receivedByMonth: Record<string, string>;
};

const empty: Store = { profile: null, records: [], receivedByMonth: {} };

export function normalizeProfile(raw: unknown): Profile | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<Profile>;
  const name = typeof p.name === "string" ? p.name.trim() : "";
  const company = typeof p.company === "string" ? p.company.trim() : "";
  const salary = Number(p.salary);
  const loanCut = Number(p.loanCut);
  if (!name || !company) return null;
  if (!Number.isFinite(salary) || salary <= 0) return null;
  return {
    name,
    company,
    salary,
    loanCut: Number.isFinite(loanCut) && loanCut >= 0 ? loanCut : DEFAULT_LOAN_CUT,
  };
}

export function isProfileComplete(profile: Profile | null | undefined): boolean {
  return Boolean(profile && profile.name && profile.company && profile.salary > 0);
}

export function loadStore(): Store {
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Store;
    const records = Array.isArray(parsed.records)
      ? parsed.records
          .filter((r): r is DayRecord & { date: string } => !!r && typeof r.date === "string")
          .map((r) => normalizeRecord(r))
      : [];
    return {
      profile: normalizeProfile(parsed.profile),
      records,
      receivedByMonth: parsed.receivedByMonth ?? {},
    };
  } catch {
    return empty;
  }
}

export function saveStore(store: Store): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function upsertRecord(records: DayRecord[], next: DayRecord): DayRecord[] {
  const i = records.findIndex((r) => r.date === next.date);
  if (i === -1) return [...records, next];
  const copy = [...records];
  copy[i] = next;
  return copy;
}

export function getTodayRecord(records: DayRecord[], date: string): DayRecord | undefined {
  return records.find((r) => r.date === date);
}

export function removeRecord(records: DayRecord[], date: string): DayRecord[] {
  return records.filter((r) => r.date !== date);
}

export function defaultPayFromProfile(profile: Profile | null) {
  return {
    salary: profile?.salary ?? DEFAULT_SALARY,
    loanCut: profile?.loanCut ?? DEFAULT_LOAN_CUT,
  };
}
