"use client";

import { useCallback, useEffect, useState } from "react";
import { loadSession, type Session } from "./session";
import { loadStore, saveStore, type Store } from "./storage";
import { pullStore, pushStore } from "./sync-client";

function normalizeStore(raw: unknown): Store {
  if (!raw || typeof raw !== "object") {
    return { records: [], receivedByMonth: {} };
  }
  const obj = raw as Partial<Store>;
  return {
    records: Array.isArray(obj.records) ? obj.records : [],
    receivedByMonth: obj.receivedByMonth ?? {},
  };
}

export function useAttendance() {
  const [ready, setReady] = useState(false);
  const [store, setStore] = useState<Store>({ records: [], receivedByMonth: {} });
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
          setStore(cloud);
          saveStore(cloud);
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

  return {
    ready,
    store,
    session,
    syncNote,
    persist,
    applySession,
    applyStoreFromAuth,
  };
}
