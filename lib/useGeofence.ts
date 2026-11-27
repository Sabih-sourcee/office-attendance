"use client";

import { useEffect, useRef, useState } from "react";
import {
  distanceMeters,
  GEOFENCE_RADIUS_M,
  OFFICE_LOCATION,
  type GeofencePermission,
  type GeofenceStatus,
} from "./geofence";

type Options = {
  /** When false, stop watching GPS. */
  enabled?: boolean;
  /** Fired once when crossing into the office radius. */
  onEnter?: () => void;
  /** Fired once when leaving beyond the office radius. */
  onExit?: () => void;
};

const CONFIRM_READINGS = 2;

const initial: GeofenceStatus = {
  permission: "prompt",
  watching: false,
  inside: null,
  distanceM: null,
  accuracyM: null,
  error: null,
  lastUpdated: null,
};

export function useGeofence(options: Options = {}): GeofenceStatus {
  const { enabled = true, onEnter, onExit } = options;
  const [status, setStatus] = useState<GeofenceStatus>(initial);

  const onEnterRef = useRef(onEnter);
  const onExitRef = useRef(onExit);
  onEnterRef.current = onEnter;
  onExitRef.current = onExit;

  const confirmedInsideRef = useRef<boolean | null>(null);
  const pendingInsideRef = useRef<boolean | null>(null);
  const pendingCountRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setStatus((s) => ({ ...s, watching: false }));
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatus({
        ...initial,
        permission: "unsupported",
        error: "Location is not supported in this browser.",
      });
      return;
    }

    let cancelled = false;
    let watchId: number | null = null;

    confirmedInsideRef.current = null;
    pendingInsideRef.current = null;
    pendingCountRef.current = 0;

    async function resolvePermission(): Promise<GeofencePermission> {
      try {
        if (navigator.permissions?.query) {
          const result = await navigator.permissions.query({
            name: "geolocation" as PermissionName,
          });
          if (result.state === "granted") return "granted";
          if (result.state === "denied") return "denied";
          return "prompt";
        }
      } catch {
        // Permissions API may reject geolocation on some browsers.
      }
      return "prompt";
    }

    function applyReading(inside: boolean, distanceM: number, accuracyM: number) {
      if (pendingInsideRef.current === inside) {
        pendingCountRef.current += 1;
      } else {
        pendingInsideRef.current = inside;
        pendingCountRef.current = 1;
      }

      if (pendingCountRef.current < CONFIRM_READINGS) {
        setStatus((s) => ({
          ...s,
          watching: true,
          distanceM,
          accuracyM,
          lastUpdated: Date.now(),
          error: null,
        }));
        return;
      }

      const prev = confirmedInsideRef.current;
      confirmedInsideRef.current = inside;

      setStatus((s) => ({
        ...s,
        watching: true,
        inside,
        distanceM,
        accuracyM,
        lastUpdated: Date.now(),
        error: null,
        permission: "granted",
      }));

      if (prev === null) {
        if (inside) onEnterRef.current?.();
        else onExitRef.current?.();
        return;
      }
      if (prev === false && inside) onEnterRef.current?.();
      if (prev === true && !inside) onExitRef.current?.();
    }

    void (async () => {
      const permission = await resolvePermission();
      if (cancelled) return;

      if (permission === "denied") {
        setStatus({
          ...initial,
          permission: "denied",
          error: "Location permission denied. Enable it to auto punch.",
        });
        return;
      }

      setStatus((s) => ({
        ...s,
        permission,
        watching: true,
        error: null,
      }));

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (cancelled) return;
          const here = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          const distanceM = distanceMeters(here, OFFICE_LOCATION);
          const accuracyM = pos.coords.accuracy;
          applyReading(distanceM <= GEOFENCE_RADIUS_M, distanceM, accuracyM);
        },
        (err) => {
          if (cancelled) return;
          const denied = err.code === err.PERMISSION_DENIED;
          setStatus((s) => ({
            ...s,
            watching: false,
            permission: denied ? "denied" : s.permission,
            error: denied
              ? "Location permission denied. Enable it to auto punch."
              : err.message || "Could not read your location.",
          }));
        },
        {
          enableHighAccuracy: true,
          maximumAge: 10_000,
          timeout: 20_000,
        },
      );
    })();

    return () => {
      cancelled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled]);

  return status;
}
