import { WorldEvent, NewsEvent } from './types';

// In-memory database for prototype
let events: WorldEvent[] = [];

export const getEvents = () => events;
export const addEvent = (event: WorldEvent) => {
  events.unshift(event);
  // Keep only the last 500 events to prevent memory issues
  if (events.length > 500) {
    events = events.slice(0, 500);
  }
};
