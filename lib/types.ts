export type EventCategory = 'Conflict' | 'Politics' | 'Economics' | 'Technology' | 'Environment' | 'Diplomacy' | 'Other';

export type LayerType = 'news' | 'aviation' | 'shipping' | 'traffic' | 'weather' | 'disaster' | 'space' | 'economic' | 'technology' | 'exploration';

export interface BaseEvent {
  id: string;
  layer: LayerType;
  lat: number;
  lng: number;
  timestamp: string;
}

export interface NewsEvent extends BaseEvent {
  layer: 'news';
  title: string;
  summary: string;
  source: string;
  country: string;
  city: string;
  link: string;
  category: EventCategory;
  isBreaking: boolean;
}

export interface AviationEvent extends BaseEvent {
  layer: 'aviation';
  flightNumber: string;
  airline: string;
  origin: string;
  destination: string;
  altitude: number;
  speed: number;
}

export interface ShippingEvent extends BaseEvent {
  layer: 'shipping';
  vesselName: string;
  type: string;
  speed: number;
}

export interface WeatherEvent extends BaseEvent {
  layer: 'weather';
  type: string;
  severity: number;
}

export interface DisasterEvent extends BaseEvent {
  layer: 'disaster';
  type: string;
  magnitude: string;
}

export interface SpaceEvent extends BaseEvent {
  layer: 'space';
  object: string;
  altitude: string;
}

export interface EconomicEvent extends BaseEvent {
  layer: 'economic';
  market: string;
  change: string;
}

export interface TechnologyEvent extends BaseEvent {
  layer: 'technology';
  event: string;
  company: string;
}

export interface ExplorationEvent extends BaseEvent {
  layer: 'exploration';
  expedition: string;
  depth: string;
}

export interface TrafficEvent extends BaseEvent {
  layer: 'traffic';
  congestionLevel: string;
  road: string;
}

export type WorldEvent = NewsEvent | AviationEvent | ShippingEvent | TrafficEvent | WeatherEvent | DisasterEvent | SpaceEvent | EconomicEvent | TechnologyEvent | ExplorationEvent;
