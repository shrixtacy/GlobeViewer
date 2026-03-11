import { NextResponse } from 'next/server';
import { addEvent } from '@/lib/db';

export async function POST(req: Request) {
  try {
    const event = await req.json();
    addEvent(event);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to add event:', error);
    return NextResponse.json({ success: false, error: 'Failed to add event' }, { status: 500 });
  }
}
