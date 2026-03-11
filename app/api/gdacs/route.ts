import { NextResponse } from 'next/server';
import { XMLParser } from 'fast-xml-parser';

export async function GET() {
  try {
    const response = await fetch('https://www.gdacs.org/xml/rss.xml', {
      next: { revalidate: 300 } // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error('Failed to fetch GDACS data');
    }

    const xmlData = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_"
    });
    const jsonObj = parser.parse(xmlData);

    const items = jsonObj.rss.channel.item || [];
    const events = items.map((item: any) => {
      // GDACS RSS items often have geo:lat and geo:long
      const lat = parseFloat(item['geo:lat'] || item['georss:point']?.split(' ')[0] || 0);
      const lng = parseFloat(item['geo:long'] || item['georss:point']?.split(' ')[1] || 0);

      return {
        id: item.guid?.['#text'] || item.link,
        title: item.title,
        summary: item.description,
        lat,
        lng,
        timestamp: item.pubDate,
        link: item.link,
        source: 'GDACS',
        category: 'Disaster',
        severity: item['gdacs:severity']?.['#text'] || 'Unknown',
        eventtype: item['gdacs:eventtype']?.['#text'] || 'Unknown'
      };
    });

    return NextResponse.json(events);
  } catch (error) {
    console.error('GDACS API Error:', error);
    return NextResponse.json([]);
  }
}
