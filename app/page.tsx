'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { WorldEvent, LayerType, NewsEvent, EventCategory } from '@/lib/types';
import { processNewsItem } from '@/lib/ai';
import { formatDistanceToNow } from 'date-fns';
import { Activity, Globe2, RefreshCw, AlertTriangle, X, ExternalLink, MapPin, Clock, Filter, Layers, Plane, Ship, CloudRain, Zap, Rocket, DollarSign, Cpu, Compass, Search, Tv, Thermometer, Wind, Menu, ChevronRight, ChevronLeft } from 'lucide-react';
import { io } from 'socket.io-client';
import AerialView from '@/components/AerialView';

const Globe = dynamic(() => import('@/components/Globe'), { ssr: false });

const LAYER_ICONS: Record<LayerType, any> = {
  news: Activity,
  aviation: Plane,
  shipping: Ship,
  traffic: MapPin,
  weather: CloudRain,
  disaster: Zap,
  space: Rocket,
  economic: DollarSign,
  technology: Cpu,
  exploration: Compass,
};

export default function Dashboard() {
  const [events, setEvents] = useState<WorldEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<WorldEvent | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number; weather?: any; time?: string; address?: any; displayName?: string } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isVhsMode, setIsVhsMode] = useState(false);
  const [showUI, setShowUI] = useState(true); // Toggle for mobile UI
  const [mounted, setMounted] = useState(false);

  const safeJson = async (res: Response) => {
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return await res.json();
    }
    const text = await res.text();
    console.warn(`Expected JSON but got ${contentType}. Body starts with: ${text.slice(0, 100)}`);
    throw new Error(`Expected JSON but got ${contentType}`);
  };
  
  const [activeLayers, setActiveLayers] = useState<Record<LayerType, boolean>>({
    news: true,
    aviation: true,
    shipping: true,
    traffic: false,
    weather: true,
    disaster: true,
    space: true,
    economic: true,
    technology: true,
    exploration: false,
  });

  const handleEventClick = async (event: WorldEvent) => {
    setSelectedLocation(null);
    setSelectedEvent(event);

    try {
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${event.lat}&longitude=${event.lng}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`);
      const data = await safeJson(res);
      
      setSelectedEvent(prev => prev?.id === event.id ? {
        ...prev,
        weather: data.current,
        localTime: data.current?.time || new Date().toISOString()
      } : prev);
    } catch (error) {
      console.error('Failed to fetch event weather data:', error);
    }
  };

  const handleGlobeClick = async ({ lat, lng }: { lat: number; lng: number }) => {
    setSelectedEvent(null);
    setSelectedLocation({ lat, lng });

    try {
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`);
      const data = await safeJson(res);
      
      const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`);
      const geoData = await safeJson(geoRes);
      
      setSelectedLocation({
        lat,
        lng,
        weather: data.current,
        time: data.current?.time || new Date().toISOString(),
        address: geoData.address,
        displayName: geoData.display_name
      });
    } catch (error) {
      console.error('Failed to fetch location data:', error);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      const syncRes = await fetch('/api/sync', { method: 'POST' });
      const syncData = await syncRes.json();
      
      if (syncData.success && syncData.items) {
        // Limit to processing 5 new items per sync to avoid hitting rate limits too hard
        const itemsToProcess = syncData.items.slice(0, 5);
        
        for (const item of itemsToProcess) {
          try {
            // Add a small delay between requests even if not rate limited yet
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            const aiResult = await processNewsItem(item.title, item.description);
            if (aiResult) {
              const newEvent: NewsEvent = {
                id: Math.random().toString(36).substring(7),
                layer: 'news',
                title: item.title,
                summary: aiResult.summary,
                source: item.source,
                country: aiResult.country,
                city: aiResult.city,
                lat: aiResult.lat,
                lng: aiResult.lng,
                timestamp: item.timestamp,
                link: item.link,
                category: aiResult.category as EventCategory,
                isBreaking: aiResult.isBreaking,
              };
              
              // Save to server
              await fetch('/api/events', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newEvent)
              });
            }
          } catch (error: any) {
            console.error('Error processing item:', error);
          }
        }
      }

      const res = await fetch('/api/news');
      const data = await safeJson(res);
      // Merge new news events with existing non-news events
      setEvents(prev => {
        const nonNews = prev.filter(e => e.layer !== 'news');
        return [...data, ...nonNews].slice(0, 500);
      });
    } catch (error) {
      console.error('Sync failed:', error);
      setSyncError('Failed to sync events. Please try again.');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    // Fetch initial news events
    const fetchEvents = async () => {
      try {
        const res = await fetch('/api/news');
        const data = await safeJson(res);
        
        // Fetch USGS Earthquakes
        let earthquakeEvents: WorldEvent[] = [];
        try {
          const usgsRes = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson');
          if (usgsRes.ok) {
            const usgsData = await safeJson(usgsRes);
            if (usgsData && usgsData.features) {
              earthquakeEvents = usgsData.features.map((feature: any) => ({
                id: feature.id,
                layer: 'disaster',
                title: `M ${feature.properties.mag} Earthquake - ${feature.properties.place}`,
                summary: `A magnitude ${feature.properties.mag} earthquake occurred at ${new Date(feature.properties.time).toLocaleString()}. Depth: ${feature.geometry.coordinates[2]}km.`,
                lat: feature.geometry.coordinates[1],
                lng: feature.geometry.coordinates[0],
                timestamp: new Date(feature.properties.time).toISOString(),
                link: feature.properties.url,
                source: 'USGS',
                category: 'Environment',
                isBreaking: feature.properties.mag >= 5.0
              }));
            }
          }
        } catch (error) {
          console.error('Failed to fetch USGS data:', error);
        }

        // Fetch NASA EONET (Wildfires, Volcanoes, etc)
        let eonetEvents: WorldEvent[] = [];
        try {
          const eonetRes = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50');
          if (eonetRes.ok) {
            const eonetData = await safeJson(eonetRes);
            
            if (eonetData && eonetData.events) {
              eonetEvents = eonetData.events.map((event: any) => {
                const geometry = event.geometry[0];
                let lng = 0;
                let lat = 0;
                
                if (geometry.type === 'Point') {
                  lng = geometry.coordinates[0];
                  lat = geometry.coordinates[1];
                } else if (geometry.type === 'Polygon') {
                  lng = geometry.coordinates[0][0][0];
                  lat = geometry.coordinates[0][0][1];
                }

                const category = event.categories[0]?.title || 'Unknown';
                const isDisaster = ['Wildfires', 'Volcanoes', 'Floods', 'Landslides'].includes(category);

                return {
                  id: event.id,
                  layer: isDisaster ? 'disaster' : 'weather',
                  title: event.title,
                  summary: `Active ${category.toLowerCase()} event tracked by NASA.`,
                  lat,
                  lng,
                  timestamp: geometry.date,
                  link: event.sources[0]?.url || '',
                  source: 'NASA EONET',
                  category: 'Environment',
                  isBreaking: isDisaster
                };
              });
            }
          }
        } catch (error) {
          console.error('Failed to fetch NASA EONET data:', error);
        }

        // Fetch OpenSky Aviation Data
        let aviationEvents: WorldEvent[] = [];
        try {
          const openskyRes = await fetch('/api/opensky');
          if (openskyRes.ok) {
            const openskyData = await safeJson(openskyRes);
            if (openskyData && openskyData.states) {
              aviationEvents = openskyData.states
                .filter((state: any) => state[5] !== null && state[6] !== null)
                .slice(0, 150) // Limit to 150 flights to avoid overwhelming the UI
                .map((state: any) => ({
                  id: state[0],
                  layer: 'aviation',
                  flightNumber: state[1]?.trim() || 'Unknown',
                  airline: state[2] || 'Unknown',
                  origin: state[2] || 'Unknown',
                  destination: 'Unknown',
                  altitude: state[7] || 0,
                  speed: state[9] ? Math.round(state[9] * 3.6) : 0, // m/s to km/h
                  lat: state[6],
                  lng: state[5],
                  timestamp: new Date().toISOString(),
                }));
            }
          }
        } catch (error) {
          console.error('Failed to fetch OpenSky data:', error);
        }

        // Fetch GDACS Data
        let gdacsEvents: WorldEvent[] = [];
        try {
          const gdacsRes = await fetch('/api/gdacs');
          if (gdacsRes.ok) {
            const gdacsData = await safeJson(gdacsRes);
            gdacsEvents = gdacsData.map((event: any) => ({
              id: event.id,
              layer: 'disaster',
              title: event.title,
              summary: event.summary,
              lat: event.lat,
              lng: event.lng,
              timestamp: event.timestamp,
              link: event.link,
              source: 'GDACS',
              category: 'Environment',
              isBreaking: event.severity === 'Red' || event.severity === 'Orange'
            }));
          }
        } catch (error) {
          console.error('Failed to fetch GDACS data:', error);
        }

        // Fetch World Bank Economic Data
        let economicEvents: WorldEvent[] = [];
        try {
          const wbRes = await fetch('/api/worldbank');
          if (wbRes.ok) {
            const wbData = await safeJson(wbRes);
            // We'll map some major countries to their approximate coordinates for the demo
            const countryCoords: Record<string, [number, number]> = {
              'USA': [37.0902, -95.7129],
              'CHN': [35.8617, 104.1954],
              'IND': [20.5937, 78.9629],
              'BRA': [-14.235, -51.9253],
              'RUS': [61.524, 105.3188],
              'JPN': [36.2048, 138.2529],
              'DEU': [51.1657, 10.4515],
              'GBR': [55.3781, -3.436],
              'FRA': [46.2276, 2.2137],
              'AUS': [-25.2744, 133.7751],
              'CAN': [56.1304, -106.3468],
              'ZAF': [-30.5595, 22.9375],
            };

            economicEvents = wbData
              .filter((item: any) => countryCoords[item.countryiso3code] && item.value !== null)
              .map((item: any) => ({
                id: `wb-${item.countryiso3code}-${item.date}`,
                layer: 'economic',
                market: `${item.country.value} GDP Growth`,
                change: `${item.value.toFixed(2)}%`,
                lat: countryCoords[item.countryiso3code][0],
                lng: countryCoords[item.countryiso3code][1],
                timestamp: new Date().toISOString(),
                source: 'World Bank'
              }));
          }
        } catch (error) {
          console.error('Failed to fetch World Bank data:', error);
        }

        // Fetch UNESCO World Heritage Sites
        let unescoEvents: WorldEvent[] = [];
        try {
          const unescoRes = await fetch('/api/unesco');
          if (unescoRes.ok) {
            const unescoData = await safeJson(unescoRes);
            unescoEvents = unescoData.slice(0, 100).map((site: any) => ({
              id: site.id,
              layer: 'exploration',
              expedition: site.title,
              depth: 'N/A',
              summary: site.summary,
              lat: site.lat,
              lng: site.lng,
              timestamp: site.timestamp,
              link: site.link,
              source: 'UNESCO'
            }));
          }
        } catch (error) {
          console.error('Failed to fetch UNESCO data:', error);
        }

        // Fetch ISS Data
        let issEvents: WorldEvent[] = [];
        try {
          const issRes = await fetch('/api/iss');
          if (issRes.ok) {
            const issData = await safeJson(issRes);
            issEvents = issData;
          }
        } catch (error) {
          console.error('Failed to fetch ISS data:', error);
        }

        setEvents(prev => {
          const newEvents = [
            ...data, 
            ...earthquakeEvents, 
            ...eonetEvents, 
            ...aviationEvents, 
            ...gdacsEvents, 
            ...economicEvents,
            ...unescoEvents,
            ...issEvents
          ];
          const existingIds = new Set(newEvents.map(e => e.id));
          const keptEvents = prev.filter(e => !existingIds.has(e.id));
          return [...newEvents, ...keptEvents].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 500);
        });
        
        // Auto-sync news if no news data exists
        if (data.length === 0) {
          handleSync();
        }
      } catch (error) {
        console.error('Failed to fetch events:', error);
      }
    };

    fetchEvents();
    
    // Poll for updates every 60 seconds
    const intervalId = setInterval(fetchEvents, 60000);

    // Setup WebSocket connection
    const socket = io();
    
    socket.on('realtime-event', (event: any) => {
      // Transform the incoming event into a WorldEvent
      const newEvent = {
        id: event.id,
        layer: event.layer,
        lat: event.lat,
        lng: event.lng,
        timestamp: event.timestamp,
        ...event.data
      } as WorldEvent;

      setEvents(prev => {
        // Prevent duplicates
        if (prev.some(e => e.id === newEvent.id)) return prev;
        return [newEvent, ...prev].slice(0, 500);
      });
    });

    return () => {
      clearInterval(intervalId);
      socket.disconnect();
    };
  }, []);

  const toggleLayer = (layer: LayerType) => {
    setActiveLayers(prev => ({ ...prev, [layer]: !prev[layer] }));
  };

  const filteredEvents = events.filter(e => activeLayers[e.layer] && (
    searchQuery === '' || 
    JSON.stringify(e).toLowerCase().includes(searchQuery.toLowerCase())
  ));

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'Conflict': return 'text-red-500 bg-red-500/10 border-red-500/20';
      case 'Politics': return 'text-orange-500 bg-orange-500/10 border-orange-500/20';
      case 'Economics': return 'text-blue-500 bg-blue-500/10 border-blue-500/20';
      case 'Technology': return 'text-green-500 bg-green-500/10 border-green-500/20';
      case 'Diplomacy': return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20';
      default: return 'text-gray-400 bg-gray-500/10 border-gray-500/20';
    }
  };

  const getLayerColor = (layer: LayerType) => {
    switch (layer) {
      case 'news': return 'text-white bg-white/10 border-white/20';
      case 'aviation': return 'text-sky-400 bg-sky-400/10 border-sky-400/20';
      case 'shipping': return 'text-indigo-400 bg-indigo-400/10 border-indigo-400/20';
      case 'weather': return 'text-amber-400 bg-amber-400/10 border-amber-400/20';
      case 'disaster': return 'text-rose-500 bg-rose-500/10 border-rose-500/20';
      case 'space': return 'text-purple-400 bg-purple-400/10 border-purple-400/20';
      case 'economic': return 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20';
      case 'technology': return 'text-teal-400 bg-teal-400/10 border-teal-400/20';
      case 'exploration': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      default: return 'text-gray-400 bg-gray-500/10 border-gray-500/20';
    }
  };

  const renderEventDetails = (event: any) => {
    switch (event.layer) {
      case 'news':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.title}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span>{event.city !== 'Unknown' ? `${event.city}, ` : ''}{event.country}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span>{new Date(event.timestamp).toLocaleString()}</span>
              </div>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                <span>Source: {event.source}</span>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 mb-2 font-mono">AI Summary</h3>
                <p className="text-sm text-cyan-100 leading-relaxed bg-[#030712]/60 p-4 rounded-sm border border-cyan-500/20 font-mono">
                  {event.summary}
                </p>
              </div>
            </div>
            {event.link && (
              <div className="mt-6 border-t border-cyan-500/30 pt-4">
                <a href={event.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full py-3 bg-cyan-500/20 text-cyan-400 border border-cyan-500/50 rounded-sm text-sm font-medium hover:bg-cyan-500/30 transition-colors font-mono">
                  Read Full Article <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}
          </>
        );
      case 'aviation':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">Flight {event.flightNumber}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <Plane className="w-4 h-4" />
                <span>Altitude: {event.altitude} ft</span>
              </div>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                <span>Speed: {event.speed} knots</span>
              </div>
            </div>
          </>
        );
      case 'shipping':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.vesselName}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <Ship className="w-4 h-4" />
                <span>Type: {event.type}</span>
              </div>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                <span>Speed: {event.speed} knots</span>
              </div>
            </div>
          </>
        );
      case 'traffic':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.road}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span>Congestion: {event.congestionLevel}</span>
              </div>
            </div>
          </>
        );
      case 'weather':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">Weather Event: {event.type}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <CloudRain className="w-4 h-4" />
                <span>Severity Level: {event.severity}</span>
              </div>
            </div>
          </>
        );
      case 'disaster':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.title || `Disaster Alert: ${event.type}`}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4" />
                <span>{event.magnitude ? `Magnitude: ${event.magnitude}` : (event.severity ? `Severity: ${event.severity}` : 'Active Alert')}</span>
              </div>
              {event.source && (
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  <span>Source: {event.source}</span>
                </div>
              )}
            </div>
            {event.summary && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 mb-2 font-mono">Details</h3>
                  <p className="text-sm text-cyan-100 leading-relaxed bg-[#030712]/60 p-4 rounded-sm border border-cyan-500/20 font-mono">
                    {event.summary}
                  </p>
                </div>
              </div>
            )}
            {event.link && (
              <div className="mt-6 border-t border-cyan-500/30 pt-4">
                <a href={event.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full py-3 bg-cyan-500/20 text-cyan-400 border border-cyan-500/50 rounded-sm text-sm font-medium hover:bg-cyan-500/30 transition-colors font-mono">
                  View Alert Details <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}
          </>
        );
      case 'space':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.object}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <Rocket className="w-4 h-4" />
                <span>Altitude: {event.altitude}</span>
              </div>
              {event.speed && (
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  <span>Velocity: {event.speed}</span>
                </div>
              )}
              {event.source && (
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  <span>Source: {event.source}</span>
                </div>
              )}
            </div>
          </>
        );
      case 'economic':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.market}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                <span>Value/Change: {event.change}</span>
              </div>
              {event.source && (
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  <span>Source: {event.source}</span>
                </div>
              )}
            </div>
          </>
        );
      case 'technology':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.event}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4" />
                <span>Company: {event.company}</span>
              </div>
            </div>
          </>
        );
      case 'exploration':
        return (
          <>
            <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">{event.expedition}</h2>
            <div className="flex flex-col gap-3 mb-6 text-sm text-cyan-500/70 font-mono">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4" />
                <span>Type: {event.source === 'UNESCO' ? 'World Heritage Site' : 'Expedition'}</span>
              </div>
              {event.source && (
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  <span>Source: {event.source}</span>
                </div>
              )}
            </div>
            {event.summary && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 mb-2 font-mono">Description</h3>
                  <p className="text-sm text-cyan-100 leading-relaxed bg-[#030712]/60 p-4 rounded-sm border border-cyan-500/20 font-mono">
                    {event.summary}
                  </p>
                </div>
              </div>
            )}
            {event.link && (
              <div className="mt-6 border-t border-cyan-500/30 pt-4">
                <a href={event.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full py-3 bg-cyan-500/20 text-cyan-400 border border-cyan-500/50 rounded-sm text-sm font-medium hover:bg-cyan-500/30 transition-colors font-mono">
                  View Site Details <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            )}
          </>
        );
      default:
        return <div className="text-cyan-500/70 font-mono">Details not available.</div>;
    }
  };

  return (
    <div className={`relative h-screen w-full bg-[#030712] text-gray-200 overflow-hidden font-sans ${isVhsMode ? 'vhs-text' : ''}`}>
      {/* Mobile UI Toggle */}
      <div className="absolute top-6 right-6 z-50 md:hidden">
        <button 
          onClick={() => setShowUI(!showUI)}
          className="p-3 bg-black/60 backdrop-blur-xl border border-cyan-500/30 rounded-full text-cyan-400 shadow-[0_0_15px_rgba(0,255,255,0.2)] active:scale-95 transition-all"
          suppressHydrationWarning
        >
          {showUI ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Main Content (Globe) */}
      <div className="absolute inset-0 z-0">
        <Globe 
          events={events} 
          activeLayers={activeLayers} 
          onEventClick={(e) => {
            handleEventClick(e);
            if (window.innerWidth < 768) setShowUI(true);
          }}
          onGlobeClick={(e) => {
            handleGlobeClick(e);
            if (window.innerWidth < 768) setShowUI(true);
          }}
        />
      </div>

      {/* Top Left: Header & Stats */}
      <div className={`absolute top-6 left-6 z-10 flex flex-col gap-4 pointer-events-none transition-all duration-500 ${showUI ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0 md:translate-x-0 md:opacity-100'}`}>
        <div className="bg-black/40 backdrop-blur-xl border border-cyan-500/30 rounded-xl p-3 md:p-4 flex items-center justify-between pointer-events-auto shadow-[0_0_15px_rgba(0,255,255,0.05)] w-[calc(100vw-8rem)] md:w-80">
          <div className="flex items-center gap-2 md:gap-3">
            <Globe2 className="w-5 h-5 md:w-6 md:h-6 text-cyan-400" />
            <h1 className="text-lg md:text-xl font-bold tracking-widest uppercase text-cyan-100 font-mono">WorldPulse</h1>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setIsVhsMode(!isVhsMode)}
              className={`p-1.5 md:p-2 rounded-xl transition-colors ${isVhsMode ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50' : 'text-gray-400 hover:text-cyan-400 hover:bg-cyan-500/10 border border-transparent'}`}
              title="Toggle Terminal Mode"
              suppressHydrationWarning
            >
              <Tv className="w-4 h-4" />
            </button>
            <button 
              onClick={handleSync} 
              disabled={isSyncing}
              className={`p-1.5 md:p-2 rounded-xl hover:bg-cyan-500/10 transition-colors ${isSyncing ? 'animate-spin text-cyan-400' : 'text-gray-400 hover:text-cyan-400'}`}
              title="Sync News RSS"
              suppressHydrationWarning
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-2 md:gap-4 pointer-events-auto w-[calc(100vw-8rem)] md:w-80">
          <div className="bg-black/40 backdrop-blur-xl border border-cyan-500/30 rounded-xl p-3 md:p-4 flex-1 shadow-[0_0_15px_rgba(0,255,255,0.05)] h-[65px] md:h-[75px]">
            <div className="text-[8px] md:text-[10px] text-cyan-500/70 uppercase tracking-widest mb-1 font-mono">Active Streams</div>
            <div className="text-2xl md:text-3xl font-light text-cyan-100 font-mono">{filteredEvents.length}</div>
          </div>
          <div className="bg-black/40 backdrop-blur-xl border border-cyan-500/30 rounded-xl p-3 md:p-4 flex-1 shadow-[0_0_15px_rgba(0,255,255,0.05)] h-[65px] md:h-[75px]">
            <div className="text-[8px] md:text-[10px] text-red-500/70 uppercase tracking-widest mb-1 font-mono">Breaking</div>
            <div className="text-2xl md:text-3xl font-light text-red-500 font-mono">{events.filter(e => e.layer === 'news' && (e as NewsEvent).isBreaking).length}</div>
          </div>
        </div>

        {syncError && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-[10px] md:text-xs text-red-400 font-mono pointer-events-auto w-[calc(100vw-8rem)] md:w-80 shadow-[0_0_15px_rgba(255,0,0,0.1)] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{syncError}</span>
          </div>
        )}
      </div>

      {/* Left Panel: Event Feed */}
      <div className={`absolute top-44 md:top-48 bottom-32 md:bottom-24 left-6 w-[calc(100vw-3rem)] md:w-80 z-10 pointer-events-none transition-all duration-500 ${showUI ? 'translate-x-0 opacity-100' : '-translate-x-full opacity-0 md:translate-x-0 md:opacity-100'}`}>
        <div className="bg-black/40 backdrop-blur-xl border border-cyan-500/30 rounded-xl flex flex-col h-full pointer-events-auto shadow-[0_0_15px_rgba(0,255,255,0.05)] overflow-hidden">
          <div className="p-3 md:p-4 border-b border-cyan-500/30 bg-black/30">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 md:w-4 md:h-4 text-cyan-500/50" />
              <input 
                type="text" 
                placeholder="Search global events..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#030712]/60 border border-cyan-500/20 rounded-xl pl-8 md:pl-9 pr-4 py-2 text-xs md:text-sm text-cyan-100 placeholder:text-cyan-500/50 focus:outline-none focus:border-cyan-500/50 transition-colors font-mono"
                suppressHydrationWarning
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-2 md:space-y-3 custom-scrollbar">
            {filteredEvents.map(event => (
              <div 
                key={event.id}
                onClick={() => {
                  setSelectedEvent(event);
                  if (window.innerWidth < 768) setShowUI(true);
                }}
                className={`p-3 md:p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                  selectedEvent?.id === event.id 
                    ? 'bg-cyan-500/10 border-cyan-400 shadow-[0_0_10px_rgba(0,255,255,0.1)] scale-[1.01]' 
                    : 'bg-[#030712]/40 border-cyan-500/10 hover:border-cyan-500/30 hover:bg-cyan-500/5'
                }`}
              >
                <div className="flex items-start justify-between mb-1.5 md:mb-2">
                  <span className={`flex items-center gap-1 text-[8px] md:text-[10px] uppercase tracking-wider px-1.5 md:px-2 py-0.5 rounded-sm border font-mono ${event.layer === 'news' ? getCategoryColor((event as NewsEvent).category) : getLayerColor(event.layer)}`}>
                    {event.layer === 'news' ? (event as NewsEvent).category : event.layer}
                  </span>
                  {event.layer === 'news' && (event as NewsEvent).isBreaking && (
                    <span className="flex items-center gap-1 text-[8px] md:text-[10px] uppercase tracking-wider text-red-500 font-bold animate-pulse font-mono">
                      <AlertTriangle className="w-2.5 h-2.5 md:w-3 md:h-3" /> Breaking
                    </span>
                  )}
                </div>
                <h3 className="text-xs md:text-sm font-medium text-cyan-50 leading-snug mb-1.5 md:mb-2 line-clamp-2">
                  {event.layer === 'news' ? (event as NewsEvent).title : 
                   event.layer === 'aviation' ? `Flight ${(event as any).flightNumber}` :
                   event.layer === 'shipping' ? `Vessel ${(event as any).vesselName}` :
                   event.layer === 'traffic' ? `Traffic: ${(event as any).road}` :
                   event.layer === 'weather' ? `Weather: ${(event as any).type}` :
                   event.layer === 'disaster' ? `Alert: ${(event as any).type}` :
                   event.layer === 'space' ? `Space: ${(event as any).object}` :
                   event.layer === 'economic' ? `Market: ${(event as any).market}` :
                   event.layer === 'technology' ? `Tech: ${(event as any).event}` :
                   event.layer === 'exploration' ? `Expedition: ${(event as any).expedition}` : 'Event'}
                </h3>
                <div className="flex items-center justify-between text-[8px] md:text-[10px] text-cyan-500/70 font-mono">
                  <span className="flex items-center gap-1" suppressHydrationWarning>
                    <Clock className="w-2.5 h-2.5 md:w-3 md:h-3" /> 
                    {mounted ? formatDistanceToNow(new Date(event.timestamp), { addSuffix: true }) : 'Calculating...'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Center: Filter Dock */}
      <div className={`absolute bottom-6 left-1/2 -translate-x-1/2 z-10 pointer-events-none w-full max-w-5xl px-6 flex justify-center transition-all duration-500 ${showUI ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0 md:translate-y-0 md:opacity-100'}`}>
        <div className="bg-black/40 backdrop-blur-xl border border-cyan-500/30 rounded-xl p-1.5 md:p-2 flex items-center gap-1.5 md:gap-2 shadow-[0_0_20px_rgba(0,255,255,0.05)] pointer-events-auto overflow-x-auto no-scrollbar max-w-full">
          <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-3 border-r border-cyan-500/30">
            <Filter className="w-3 h-3 md:w-4 md:h-4 text-cyan-500/70" />
            <span className="text-[8px] md:text-[10px] font-medium text-cyan-500/70 uppercase tracking-widest mr-1 md:mr-2 font-mono">Filters</span>
          </div>
          <div className="flex gap-1.5 md:gap-2 px-1.5 md:px-2">
            {(Object.keys(activeLayers) as LayerType[]).map(layer => {
              const Icon = LAYER_ICONS[layer];
              return (
                <button
                  key={layer}
                  onClick={() => toggleLayer(layer)}
                  className={`flex items-center gap-1 md:gap-1.5 px-3 md:px-4 py-1.5 md:py-2 text-[8px] md:text-[10px] uppercase tracking-wider font-mono rounded-xl whitespace-nowrap border transition-all duration-200 ${
                    activeLayers[layer] 
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 shadow-[inset_0_0_10px_rgba(0,255,255,0.2)]' 
                      : 'bg-[#030712]/40 border-cyan-500/10 text-cyan-500/50 hover:text-cyan-300 hover:bg-cyan-500/10 hover:border-cyan-500/30'
                  }`}
                  suppressHydrationWarning
                >
                  <Icon className="w-3.5 h-3.5 md:w-4 md:h-4" />
                  <span className="font-medium">{layer}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Panel: Details */}
      {(selectedEvent || selectedLocation) && (
        <div className={`absolute top-0 md:top-6 bottom-0 md:bottom-24 right-0 md:right-6 w-full md:w-96 z-40 pointer-events-none transition-all duration-500 ${showUI ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 md:translate-x-0 md:opacity-100'}`}>
          <div className="bg-black/80 md:bg-black/40 backdrop-blur-2xl md:backdrop-blur-xl border-l md:border border-cyan-500/30 md:rounded-xl shadow-[0_0_20px_rgba(0,255,255,0.1)] flex flex-col h-full animate-in slide-in-from-right-8 duration-300 pointer-events-auto overflow-hidden">
            {selectedEvent ? (
              <>
                <div className="p-4 border-b border-cyan-500/30 bg-black/30 flex items-center justify-between">
                  <span className={`flex items-center gap-1 text-[10px] uppercase tracking-wider font-mono px-2 py-1 rounded-sm border ${selectedEvent.layer === 'news' ? getCategoryColor((selectedEvent as NewsEvent).category) : getLayerColor(selectedEvent.layer)}`}>
                    {selectedEvent.layer === 'news' ? (selectedEvent as NewsEvent).category : selectedEvent.layer}
                  </span>
                  <button 
                    onClick={() => setSelectedEvent(null)}
                    className="p-1.5 text-cyan-500/50 hover:text-cyan-100 rounded-xl hover:bg-cyan-500/20 transition-colors"
                    suppressHydrationWarning
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                  {renderEventDetails(selectedEvent)}

                  <div className="mt-6 pt-6 border-t border-cyan-500/30">
                    <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 mb-3 font-mono">Telemetry Data</h3>
                    <div className="grid grid-cols-2 gap-4 text-sm font-mono mb-4">
                      <div className="bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                        <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Latitude</div>
                        <div className="text-cyan-100">{selectedEvent.lat.toFixed(4)}°</div>
                      </div>
                      <div className="bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                        <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Longitude</div>
                        <div className="text-cyan-100">{selectedEvent.lng.toFixed(4)}°</div>
                      </div>
                    </div>

                    {/* @ts-ignore - Dynamic properties added on click */}
                    {selectedEvent.weather && (
                      <div className="space-y-4 mb-4">
                        <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 mb-2 font-mono border-b border-cyan-500/20 pb-2">Atmospheric Data</h3>
                        <div className="grid grid-cols-2 gap-4 font-mono">
                          <div className="flex items-center gap-3 bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                            <Thermometer className="w-5 h-5 text-cyan-400" />
                            <div>
                              <div className="text-cyan-500/50 text-[10px] uppercase">Temp</div>
                              {/* @ts-ignore */}
                              <div className="text-cyan-100">{selectedEvent.weather.temperature_2m}°C</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                            <Wind className="w-5 h-5 text-cyan-400" />
                            <div>
                              <div className="text-cyan-500/50 text-[10px] uppercase">Wind</div>
                              {/* @ts-ignore */}
                              <div className="text-cyan-100">{selectedEvent.weather.wind_speed_10m} km/h</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20 font-mono">
                      <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Local Time</div>
                      <div className="text-cyan-100 text-sm flex items-center gap-2" suppressHydrationWarning>
                        <Clock className="w-3 h-3" />
                        {/* @ts-ignore */}
                        {mounted ? new Date(selectedEvent.localTime || selectedEvent.timestamp).toLocaleString() : 'Loading...'}
                      </div>
                    </div>
                    
                    {selectedEvent.layer === 'news' && (selectedEvent as NewsEvent).city && (
                      <AerialView address={`${(selectedEvent as NewsEvent).city}, ${(selectedEvent as NewsEvent).country}`} />
                    )}
                  </div>
                </div>
              </>
            ) : selectedLocation ? (
              <>
                <div className="p-4 border-b border-cyan-500/30 bg-black/30 flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-mono px-2 py-1 rounded-sm border text-cyan-400 bg-cyan-400/10 border-cyan-400/20">
                    Location Data
                  </span>
                  <button 
                    onClick={() => setSelectedLocation(null)}
                    className="p-1.5 text-cyan-500/50 hover:text-cyan-100 rounded-xl hover:bg-cyan-500/20 transition-colors"
                    suppressHydrationWarning
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                  <h2 className="text-xl font-medium text-cyan-50 leading-tight mb-4 font-mono">Telemetry Scan</h2>
                  
                  {selectedLocation.displayName && (
                    <div className="mb-6 bg-[#030712]/60 p-4 rounded-sm border border-cyan-500/20 font-mono">
                      <div className="flex items-start gap-3">
                        <MapPin className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Identified Location</div>
                          <div className="text-cyan-100 text-sm leading-relaxed">
                            {selectedLocation.address?.city || selectedLocation.address?.town || selectedLocation.address?.village || ''}
                            {(selectedLocation.address?.city || selectedLocation.address?.town || selectedLocation.address?.village) && selectedLocation.address?.state ? ', ' : ''}
                            {selectedLocation.address?.state || ''}
                            {(selectedLocation.address?.state || selectedLocation.address?.city) && selectedLocation.address?.country ? ', ' : ''}
                            <span className="font-bold text-cyan-300">{selectedLocation.address?.country || ''}</span>
                          </div>
                          <div className="text-cyan-500/70 text-xs mt-2 line-clamp-2" title={selectedLocation.displayName}>
                            {selectedLocation.displayName}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4 text-sm font-mono mb-6">
                    <div className="bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                      <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Latitude</div>
                      <div className="text-cyan-100">{selectedLocation.lat.toFixed(4)}°</div>
                    </div>
                    <div className="bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                      <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Longitude</div>
                      <div className="text-cyan-100">{selectedLocation.lng.toFixed(4)}°</div>
                    </div>
                  </div>

                  {selectedLocation.weather ? (
                    <div className="space-y-4">
                      <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 mb-2 font-mono border-b border-cyan-500/20 pb-2">Atmospheric Data</h3>
                      <div className="grid grid-cols-2 gap-4 font-mono">
                        <div className="flex items-center gap-3 bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                          <Thermometer className="w-5 h-5 text-cyan-400" />
                          <div>
                            <div className="text-cyan-500/50 text-[10px] uppercase">Temp</div>
                            <div className="text-cyan-100">{selectedLocation.weather.temperature_2m}°C</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20">
                          <Wind className="w-5 h-5 text-cyan-400" />
                          <div>
                            <div className="text-cyan-500/50 text-[10px] uppercase">Wind</div>
                            <div className="text-cyan-100">{selectedLocation.weather.wind_speed_10m} km/h</div>
                          </div>
                        </div>
                      </div>
                      <div className="bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20 font-mono mt-4">
                        <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Local Time</div>
                        <div className="text-cyan-100 text-sm flex items-center gap-2" suppressHydrationWarning>
                          <Clock className="w-4 h-4 text-cyan-400" />
                          {mounted ? new Date(selectedLocation.time!).toLocaleString() : 'Loading...'}
                        </div>
                      </div>
                      
                      {selectedLocation.displayName && (
                        <AerialView address={selectedLocation.displayName} />
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-32 text-cyan-500/50 font-mono">
                      <RefreshCw className="w-6 h-6 animate-spin mb-2" />
                      <span className="text-xs uppercase tracking-widest">Acquiring Data...</span>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* VHS Overlay */}
      {isVhsMode && <div className="vhs-overlay vhs-flicker"></div>}
    </div>
  );
}
