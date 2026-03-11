import { NextResponse } from 'next/server';

export async function GET() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout

  try {
    const username = process.env.OPENSKY_USERNAME || 'shriyanshdash12@gmail.com-api-client';
    const password = process.env.OPENSKY_PASSWORD || 'FncMEYJ3rD7izoNvZ3DfeycNJnVHGIDw';
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

    const response = await fetch('https://opensky-network.org/api/states/all', {
      headers: {
        'Authorization': authHeader
      },
      cache: 'no-store',
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return NextResponse.json({ states: [], error: `OpenSky API responded with status: ${response.status}` }, { status: 200 });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error: any) {
    clearTimeout(timeoutId);
    
    if (error.name === 'AbortError') {
      console.warn('OpenSky API request timed out');
      return NextResponse.json({ 
        states: [], 
        error: 'OpenSky API request timed out' 
      }, { status: 200 });
    }

    console.error('OpenSky API Error:', error);
    return NextResponse.json({ 
      states: [], 
      error: 'Failed to fetch OpenSky data' 
    }, { status: 200 });
  }
}
