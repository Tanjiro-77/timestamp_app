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

export function useClock(showMilliseconds: boolean, useNetworkTime: boolean): ClockState {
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
    const intervalMs = showMilliseconds ? 100 : 1000;
    const tick = () => {
      setNow(new Date(Date.now() + (useNetworkTime ? offsetRef.current : 0)));
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [showMilliseconds, useNetworkTime]);

  return { now, networkSynced: useNetworkTime && networkSynced, clockDriftSec };
}
