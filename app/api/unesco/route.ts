import { NextResponse } from 'next/server';
import { XMLParser } from 'fast-xml-parser';

export async function GET() {
  try {
    const response = await fetch('https://whc.unesco.org/en/list/xml', {
      next: { revalidate: 86400 } // Cache for 24 hours
    });

    if (!response.ok) {
      console.warn('UNESCO XML feed unavailable, using fallback data.');
      return NextResponse.json(getFallbackUnescoData());
    }

    const xmlData = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_"
    });
    const jsonObj = parser.parse(xmlData);

    const rows = jsonObj.query?.row || [];
    const sites = rows.map((row: any) => ({
      id: `unesco-${row.id_number}`,
      title: row.site,
      summary: row.short_description?.['#text'] || row.short_description || 'UNESCO World Heritage Site',
      lat: parseFloat(row.latitude),
      lng: parseFloat(row.longitude),
      timestamp: new Date().toISOString(),
      link: `https://whc.unesco.org/en/list/${row.id_number}`,
      source: 'UNESCO',
      category: 'Exploration',
      country: row.states
    }));

    return NextResponse.json(sites.length > 0 ? sites : getFallbackUnescoData());
  } catch (error) {
    console.error('UNESCO API Error:', error);
    return NextResponse.json(getFallbackUnescoData());
  }
}

function getFallbackUnescoData() {
  return [
    {
      id: 'unesco-fallback-1',
      title: 'Great Wall of China',
      summary: 'The Great Wall was continuously built from the 3rd century BC to the 17th century AD on the northern border of the country as the great military defence project of successive Chinese Empires.',
      lat: 40.4319,
      lng: 116.5704,
      timestamp: new Date().toISOString(),
      link: 'https://whc.unesco.org/en/list/438',
      source: 'UNESCO (Fallback)',
      category: 'Exploration',
      country: 'China'
    },
    {
      id: 'unesco-fallback-2',
      title: 'Pyramids of Giza',
      summary: 'The capital of the Old Kingdom of Egypt has some extraordinary funerary monuments, including rock tombs, ornate mastabas, temples and pyramids.',
      lat: 29.9792,
      lng: 31.1342,
      timestamp: new Date().toISOString(),
      link: 'https://whc.unesco.org/en/list/86',
      source: 'UNESCO (Fallback)',
      category: 'Exploration',
      country: 'Egypt'
    },
    {
      id: 'unesco-fallback-3',
      title: 'Machu Picchu',
      summary: 'Machu Picchu stands 2,430 m above sea-level, in the middle of a tropical mountain forest, in an extraordinarily beautiful setting.',
      lat: -13.1631,
      lng: -72.5450,
      timestamp: new Date().toISOString(),
      link: 'https://whc.unesco.org/en/list/274',
      source: 'UNESCO (Fallback)',
      category: 'Exploration',
      country: 'Peru'
    },
    {
      id: 'unesco-fallback-4',
      title: 'Acropolis, Athens',
      summary: 'The Acropolis of Athens and its monuments are universal symbols of the classical spirit and civilization.',
      lat: 37.9715,
      lng: 23.7257,
      timestamp: new Date().toISOString(),
      link: 'https://whc.unesco.org/en/list/404',
      source: 'UNESCO (Fallback)',
      category: 'Exploration',
      country: 'Greece'
    }
  ];
}
