import type { DemoEvent, DemoEventInput } from "@demo/types";
import { useCallback, useEffect, useRef, useState } from "react";

export function useDemoTimeline() {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const nextIdRef = useRef(1);
  const eventsRef = useRef(events);

  useEffect(() => {
    eventsRef.current = events;
  });

  const addEvent = useCallback((eventInput: DemoEventInput) => {
    const nextEvent: DemoEvent = {
      ...eventInput,
      id: nextIdRef.current++,
      timestamp: Date.now(),
    };

    setEvents((current) => [nextEvent, ...current].slice(0, 60));
    return nextEvent;
  }, []);

  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  const replayEvent = useCallback(async (eventId: number): Promise<boolean> => {
    const targetEvent = eventsRef.current.find((event) => event.id === eventId);
    if (!(targetEvent?.replayAction && targetEvent.replayable)) {
      return false;
    }

    await targetEvent.replayAction();
    return true;
  }, []);

  return {
    addEvent,
    clearEvents,
    events,
    replayEvent,
  };
}
