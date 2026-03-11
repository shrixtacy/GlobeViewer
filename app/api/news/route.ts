import { NextResponse } from 'next/server';
import { getEvents } from '@/lib/db';

export async function GET() {
  return NextResponse.json(getEvents());
}
