import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const response = await fetch('https://api.wheretheiss.at/v1/satellites/25544', {
      next: { revalidate: 10 } // Cache for 10 seconds
    });

    if (!response.ok) {
      throw new Error('Failed to fetch ISS data');
    }

    const data = await response.json();
    return NextResponse.json([formatIssData(data)]);
  } catch (error) {
    console.error('ISS API Error:', error);
    return NextResponse.json([getFallbackIssData()]);
  }
}

function formatIssData(data: any) {
  return {
    id: 'iss-25544',
    layer: 'space',
    object: 'International Space Station (ISS)',
    altitude: `${data.altitude.toFixed(2)} km`,
    lat: data.latitude,
    lng: data.longitude,
    timestamp: new Date().toISOString(),
    source: 'WhereIsTheISS',
    speed: `${data.velocity.toFixed(2)} km/h`
  };
}

function getFallbackIssData() {
  return {
    id: 'iss-fallback',
    layer: 'space',
    object: 'International Space Station (ISS)',
    altitude: '420.50 km',
    lat: 0,
    lng: 0,
    timestamp: new Date().toISOString(),
    source: 'WhereIsTheISS (Fallback)',
    speed: '27600 km/h'
  };
}
