"use client";

import { useCallback, useEffect, useState } from "react";
import { normalizeRecord, type DayRecord } from "./attendance";
import { loadSession, type Session } from "./session";
import {
  isProfileComplete,
  loadStore,
  normalizeProfile,
  saveStore,
  type Store,
} from "./storage";
import { pullStore, pushStore } from "./sync-client";

function normalizeStore(raw: unknown): Store {
  if (!raw || typeof raw !== "object") {
    return { profile: null, records: [], receivedByMonth: {} };
  }
  const obj = raw as Partial<Store>;
  const records = Array.isArray(obj.records)
    ? obj.records
        .filter(
          (r): r is DayRecord & { date: string } =>
            !!r && typeof (r as DayRecord).date === "string",
        )
        .map((r) => normalizeRecord(r))
    : [];
  return {
    profile: normalizeProfile(obj.profile),
    records,
    receivedByMonth: obj.receivedByMonth ?? {},
  };
}

export function useAttendance() {
  const [ready, setReady] = useState(false);
  const [store, setStore] = useState<Store>({
    profile: null,
    records: [],
    receivedByMonth: {},
  });
  const [session, setSession] = useState<Session | null>(null);
  const [syncNote, setSyncNote] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const local = loadStore();
      const sess = loadSession();
      if (cancelled) return;
      setStore(local);
      setSession(sess);

      if (sess) {
        const res = await pullStore(sess);
        if (cancelled) return;
        if (res.ok) {
          const cloud = normalizeStore(res.payload);
          // Keep local profile if cloud is missing one
          const merged: Store = {
            ...cloud,
            profile: cloud.profile ?? local.profile,
          };
          setStore(merged);
          saveStore(merged);
          setSyncNote("Cloud data loaded");
        } else {
          setSyncNote(res.error);
        }
      }
      setReady(true);
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback(
    async (next: Store, activeSession: Session | null = session) => {
      setStore(next);
      saveStore(next);
      if (!activeSession) return;
      const res = await pushStore(activeSession, next);
      if (res.ok) {
        setSyncNote("Saved to cloud");
      } else {
        setSyncNote(res.error);
      }
    },
    [session],
  );

  const applySession = useCallback((next: Session | null) => {
    setSession(next);
  }, []);

  const applyStoreFromAuth = useCallback((next: Store) => {
    const normalized = normalizeStore(next);
    setStore(normalized);
    saveStore(normalized);
  }, []);

  const completeOnboarding = useCallback((nextStore: Store, nextSession: Session) => {
    const normalized = normalizeStore(nextStore);
    setStore(normalized);
    saveStore(normalized);
    setSession(nextSession);
    setSyncNote("Setup complete");
  }, []);

  const needsOnboarding = ready && !isProfileComplete(store.profile);

  return {
    ready,
    store,
    session,
    syncNote,
    needsOnboarding,
    persist,
    applySession,
    applyStoreFromAuth,
    completeOnboarding,
  };
}
