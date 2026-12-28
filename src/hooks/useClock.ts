import { useEffect, useRef, useState } from 'react';

interface ClockState {
  now: Date;
  networkSynced: boolean;
  clockDriftSec: number;
}

const SYNC_ENDPOINTS = [
  'https://www.google.com/generate_204',
  'https://cloudflare.com/cdn-cgi/trace',
];

async function fetchNetworkOffsetMs(): Promise<number | null> {
  for (const url of SYNC_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const start = Date.now();
      const res = await fetch(url, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      const end = Date.now();
      const dateHeader = res.headers.get('date');
      if (dateHeader) {
        const serverMs = Date.parse(dateHeader);
        if (!Number.isNaN(serverMs)) {
          const midpoint = start + (end - start) / 2;
          return serverMs - midpoint;
        }
      }
    } catch {
      // Try next endpoint or fall back to device clock
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Smart low-overhead clock hook:
 * - Only ticks rapidly when milliseconds are enabled.
 * - Ticks once per second when seconds are visible.
 * - Aligns to minute boundaries when only HH:MM is shown (60x fewer camera re-renders!).
 */
export function useClock(
  showMilliseconds: boolean,
  useNetworkTime: boolean,
  showSeconds = true
): ClockState {
  const offsetRef = useRef<number>(0);
  const [networkSynced, setNetworkSynced] = useState(false);
  const [clockDriftSec, setClockDriftSec] = useState(0);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    let active = true;
    if (!useNetworkTime) {
      offsetRef.current = 0;
      setNetworkSynced(false);
      setClockDriftSec(0);
      return;
    }

    fetchNetworkOffsetMs().then((offset) => {
      if (!active) return;
      if (offset !== null) {
        offsetRef.current = offset;
        setClockDriftSec(Math.round(Math.abs(offset) / 1000));
        setNetworkSynced(true);
      } else {
        setNetworkSynced(false);
      }
    });

    return () => {
      active = false;
    };
  }, [useNetworkTime]);

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval> | null = null;
    let active = true;

    const getNow = () => new Date(Date.now() + (useNetworkTime ? offsetRef.current : 0));

    if (showMilliseconds) {
      setNow(getNow());
      timerId = setInterval(() => {
        if (active) setNow(getNow());
      }, 100);
    } else if (showSeconds) {
      setNow(getNow());
      timerId = setInterval(() => {
        if (active) setNow(getNow());
      }, 1000);
    } else {
      // Only update right when the minute actually flips — zero idle camera stutter
      const scheduleMinuteTick = () => {
        if (!active) return;
        const current = getNow();
        setNow(current);
        const msToNextMinute = 60000 - (current.getSeconds() * 1000 + current.getMilliseconds()) + 50;
        timerId = setTimeout(scheduleMinuteTick, Math.max(1000, msToNextMinute));
      };
      scheduleMinuteTick();
    }

    return () => {
      active = false;
      if (timerId !== null) {
        clearTimeout(timerId as ReturnType<typeof setTimeout>);
        clearInterval(timerId as ReturnType<typeof setInterval>);
      }
    };
  }, [showMilliseconds, showSeconds, useNetworkTime]);

  return { now, networkSynced: useNetworkTime && networkSynced, clockDriftSec };
}
