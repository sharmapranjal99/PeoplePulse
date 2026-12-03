import { useEffect, useState } from 'react';

// Current time in ms, refreshed every `intervalMs` so relative labels
// ("5 min ago") stay up to date. The interval is cleared on unmount.
export default function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}
