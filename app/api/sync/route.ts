import { NextResponse } from 'next/server';
import { fetchRSSFeeds } from '@/lib/rss';
import { getEvents } from '@/lib/db';
import { NewsEvent } from '@/lib/types';

export async function POST() {
  try {
    const items = await fetchRSSFeeds();
    const currentEvents = getEvents();
    const newItems = [];

    for (const item of items) {
      // Check if already exists (simple duplicate check by title)
      if (currentEvents.some(e => e.layer === 'news' && (e as NewsEvent).title === item.title)) {
        continue;
      }
      newItems.push(item);
    }

    return NextResponse.json({ success: true, items: newItems });
  } catch (error) {
    console.error('Sync error:', error);
    return NextResponse.json({ success: false, error: 'Failed to sync' }, { status: 500 });
  }
}
