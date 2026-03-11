'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import Globe from 'react-globe.gl';
import { WorldEvent, LayerType, NewsEvent, AviationEvent, ShippingEvent } from '@/lib/types';

interface GlobeProps {
  events: WorldEvent[];
  activeLayers: Record<LayerType, boolean>;
  onEventClick: (event: WorldEvent) => void;
  onGlobeClick?: (coords: { lat: number; lng: number }) => void;
}

export default function WorldGlobe({ events, activeLayers, onEventClick, onGlobeClick }: GlobeProps) {
  const globeEl = useRef<any>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  useEffect(() => {
    if (globeEl.current) {
      globeEl.current.controls().autoRotate = true;
      globeEl.current.controls().autoRotateSpeed = 0.5;
      globeEl.current.pointOfView({ altitude: 2.5 });
    }
  }, []);

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'Conflict': return '#ef4444'; // red
      case 'Politics': return '#f97316'; // orange
      case 'Economics': return '#3b82f6'; // blue
      case 'Technology': return '#22c55e'; // green
      case 'Diplomacy': return '#eab308'; // yellow
      default: return '#a8a29e'; // gray
    }
  };

  const getLayerColor = (layer: LayerType) => {
    switch (layer) {
      case 'aviation': return '#38bdf8'; // sky blue
      case 'shipping': return '#818cf8'; // indigo
      case 'weather': return '#fcd34d'; // amber
      case 'disaster': return '#f43f5e'; // rose
      case 'space': return '#c084fc'; // purple
      case 'economic': return '#10b981'; // emerald
      case 'technology': return '#2dd4bf'; // teal
      case 'exploration': return '#fb923c'; // orange
      default: return '#ffffff';
    }
  };

  const pointsData = useMemo(() => {
    return events.filter(e => activeLayers[e.layer]).map(event => {
      let color = getLayerColor(event.layer);
      let size = 0.5;
      
      if (event.layer === 'news') {
        color = getCategoryColor((event as NewsEvent).category);
        size = (event as NewsEvent).isBreaking ? 1.5 : 0.5;
      } else if (event.layer === 'disaster') {
        size = 1.0;
      }

      return {
        lat: event.lat,
        lng: event.lng,
        size,
        color,
        event,
      };
    });
  }, [events, activeLayers]);

  const ringsData = useMemo(() => {
    return events
      .filter(e => activeLayers[e.layer])
      .filter(e => (e.layer === 'news' && (e as NewsEvent).isBreaking) || e.layer === 'disaster')
      .map(event => ({
        lat: event.lat,
        lng: event.lng,
        color: event.layer === 'news' ? getCategoryColor((event as NewsEvent).category) : getLayerColor(event.layer),
        maxR: event.layer === 'disaster' ? 8 : 5,
        propagationSpeed: 2,
        repeatPeriod: 1000,
      }));
  }, [events, activeLayers]);

  // Simulate arcs for aviation and shipping
  const arcsData = useMemo(() => {
    return events
      .filter(e => activeLayers[e.layer] && (e.layer === 'aviation' || e.layer === 'shipping'))
      .map(event => {
        // Generate a deterministic pseudo-random destination for the arc based on event id
        const hash = event.id.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a }, 0);
        const rand1 = Math.abs(Math.sin(hash)) * 40;
        const rand2 = Math.abs(Math.cos(hash)) * 40;
        const destLat = event.lat + (rand1 - 20);
        const destLng = event.lng + (rand2 - 20);
        return {
          startLat: event.lat,
          startLng: event.lng,
          endLat: destLat,
          endLng: destLng,
          color: getLayerColor(event.layer),
          event
        };
      });
  }, [events, activeLayers]);

  // Heatmap for traffic
  const hexBinData = useMemo(() => {
    return events
      .filter(e => activeLayers[e.layer] && e.layer === 'traffic')
      .map(event => ({
        lat: event.lat,
        lng: event.lng,
        weight: 1,
      }));
  }, [events, activeLayers]);

  return (
    <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing">
      {dimensions.width > 0 && (
        <Globe
          ref={globeEl}
          width={dimensions.width}
          height={dimensions.height}
          globeImageUrl="//unpkg.com/three-globe/example/img/earth-night.jpg"
          bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
          backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
          pointsData={pointsData}
          pointLat="lat"
          pointLng="lng"
          pointColor="color"
          pointAltitude="size"
          pointRadius={0.5}
          pointsMerge={false}
          onPointClick={(point: any) => onEventClick(point.event)}
          ringsData={ringsData}
          ringColor="color"
          ringMaxRadius="maxR"
          ringPropagationSpeed="propagationSpeed"
          ringRepeatPeriod="repeatPeriod"
          arcsData={arcsData}
          arcStartLat="startLat"
          arcStartLng="startLng"
          arcEndLat="endLat"
          arcEndLng="endLng"
          arcColor="color"
          arcDashLength={0.4}
          arcDashGap={0.2}
          arcDashAnimateTime={1500}
          onArcClick={(arc: any) => onEventClick(arc.event)}
          hexBinPointsData={hexBinData}
          hexBinPointWeight="weight"
          hexBinResolution={4}
          hexMargin={0.2}
          hexTopColor={() => '#ef4444'}
          hexSideColor={() => '#991b1b'}
          hexAltitude={(d: any) => d.sumWeight * 0.1}
          onGlobeClick={onGlobeClick}
        />
      )}
    </div>
  );
}
