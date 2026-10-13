import type { DayRecord } from "./attendance";

const STORAGE_KEY = "office-attendance-v1";

export type Store = {
  records: DayRecord[];
  receivedByMonth: Record<string, string>;
};

const empty: Store = { records: [], receivedByMonth: {} };

export function loadStore(): Store {
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Store;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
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
