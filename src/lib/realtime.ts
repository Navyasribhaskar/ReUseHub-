import { useEffect, useRef, useState } from 'react';
import { getApiUrl } from './api.ts';

export type RealtimeTopic =
  | 'connected'
  | 'listings'
  | 'food_donations'
  | 'deliveries'
  | 'organizations'
  | 'notifications'
  | 'impact'
  | 'reports'
  | 'admin';

export function useRealtimeEvents(
  topics: RealtimeTopic[],
  onEvent: (topic: RealtimeTopic) => void,
): { live: boolean } {
  const [live, setLive] = useState(false);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;
  const topicsKey = topics.join(',');

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const allowed = new Set(topicsKey.split(',').filter(Boolean));
    const es = new EventSource(getApiUrl('/api/events'));
    let consecutiveErrors = 0;

    es.onopen = () => {
      consecutiveErrors = 0;
      setLive(true);
    };
    es.onerror = () => {
      setLive(false);
      consecutiveErrors += 1;
      if (consecutiveErrors >= 3) {
        es.close();
      }
    };

    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as { topic?: RealtimeTopic };
        if (!parsed.topic) return;
        if (parsed.topic === 'connected') {
          consecutiveErrors = 0;
          setLive(true);
          return;
        }
        if (allowed.size === 0 || allowed.has(parsed.topic)) {
          handlerRef.current(parsed.topic);
        }
      } catch {
        // Ignore malformed event payloads
      }
    };

    return () => {
      setLive(false);
      es.close();
    };
  }, [topicsKey]);

  return { live };
}
