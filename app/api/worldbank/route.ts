import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Fetching GDP growth for all countries for 2023
    const response = await fetch('https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=100&date=2023', {
      next: { revalidate: 86400 } // Cache for 24 hours
    });

    if (!response.ok) {
      throw new Error('Failed to fetch World Bank data');
    }

    const data = await response.json();
    const indicators = data[1] || [];

    return NextResponse.json(indicators.length > 0 ? indicators : getFallbackWorldBankData());
  } catch (error) {
    console.error('World Bank API Error:', error);
    return NextResponse.json(getFallbackWorldBankData());
  }
}

function getFallbackWorldBankData() {
  return [
    { country: { value: 'United States' }, countryiso3code: 'USA', value: 2.5, date: '2023' },
    { country: { value: 'China' }, countryiso3code: 'CHN', value: 5.2, date: '2023' },
    { country: { value: 'India' }, countryiso3code: 'IND', value: 7.0, date: '2023' },
    { country: { value: 'Brazil' }, countryiso3code: 'BRA', value: 2.9, date: '2023' },
    { country: { value: 'Germany' }, countryiso3code: 'DEU', value: -0.3, date: '2023' },
    { country: { value: 'Japan' }, countryiso3code: 'JPN', value: 1.9, date: '2023' },
    { country: { value: 'United Kingdom' }, countryiso3code: 'GBR', value: 0.1, date: '2023' },
    { country: { value: 'France' }, countryiso3code: 'FRA', value: 0.9, date: '2023' },
  ];
}
