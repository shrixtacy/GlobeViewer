import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.NEXT_PUBLIC_GEMINI_API_KEY });

// Global state to track rate limiting across calls
let isGlobalRateLimited = false;
let rateLimitResetTime = 0;

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function processNewsItem(title: string, description: string, retryCount = 0): Promise<any> {
  // Check if we are in a global cooldown period
  if (isGlobalRateLimited) {
    if (Date.now() < rateLimitResetTime) {
      return heuristicProcessNewsItem(title, description);
    } else {
      isGlobalRateLimited = false;
    }
  }

  const MAX_RETRIES = 2; // Reduced retries to fail faster and switch to heuristic
  const INITIAL_DELAY = 1000;

  const prompt = `
    Analyze the following news article:
    Title: ${title}
    Description: ${description}

    Provide the following information:
    1. A concise 2-3 sentence summary.
    2. The primary category (Conflict, Politics, Economics, Technology, Environment, Diplomacy, Other).
    3. The country mentioned or most relevant to the event. If none, use "Global".
    4. The city mentioned or most relevant. If none, use "Unknown".
    5. The approximate latitude of the location. If unknown, use 0.
    6. The approximate longitude of the location. If unknown, use 0.
    7. Is this a breaking/major crisis event? (boolean)
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            category: { type: Type.STRING },
            country: { type: Type.STRING },
            city: { type: Type.STRING },
            lat: { type: Type.NUMBER },
            lng: { type: Type.NUMBER },
            isBreaking: { type: Type.BOOLEAN },
          },
          required: ['summary', 'category', 'country', 'city', 'lat', 'lng', 'isBreaking'],
        },
      },
    });

    const result = JSON.parse(response.text || '{}');
    return result;
  } catch (error: any) {
    // Check for rate limit / quota errors (429)
    const isRateLimit = 
      error?.status === 429 || 
      error?.code === 429 ||
      error?.error?.code === 429 ||
      error?.message?.includes('429') || 
      error?.message?.toLowerCase().includes('quota') ||
      error?.message?.toLowerCase().includes('rate limit');

    if (isRateLimit && retryCount < MAX_RETRIES) {
      const delay = INITIAL_DELAY * Math.pow(2, retryCount);
      console.warn(`Rate limit hit, retrying in ${delay}ms... (Attempt ${retryCount + 1}/${MAX_RETRIES})`);
      await sleep(delay);
      return processNewsItem(title, description, retryCount + 1);
    }

    if (isRateLimit) {
      // Silently fallback to heuristic
      isGlobalRateLimited = true;
      rateLimitResetTime = Date.now() + (60 * 1000); // 1 minute cooldown
      return heuristicProcessNewsItem(title, description);
    }

    console.error('Error processing news item with AI:', error);
    return null;
  }
}

function heuristicProcessNewsItem(title: string, description: string) {
  const text = (title + ' ' + description).toLowerCase();
  
  // Simple keyword-based category detection
  let category = 'Other';
  if (text.includes('war') || text.includes('conflict') || text.includes('missile') || text.includes('army') || text.includes('strike')) category = 'Conflict';
  else if (text.includes('election') || text.includes('government') || text.includes('minister') || text.includes('parliament') || text.includes('president')) category = 'Politics';
  else if (text.includes('market') || text.includes('stock') || text.includes('economy') || text.includes('gdp') || text.includes('inflation')) category = 'Economics';
  else if (text.includes('ai') || text.includes('tech') || text.includes('software') || text.includes('quantum') || text.includes('semiconductor')) category = 'Technology';
  else if (text.includes('climate') || text.includes('environment') || text.includes('storm') || text.includes('wildfire') || text.includes('flood')) category = 'Environment';
  else if (text.includes('summit') || text.includes('treaty') || text.includes('un ') || text.includes('diplomacy') || text.includes('nato')) category = 'Diplomacy';

  // Simple location detection (very basic)
  const locations: Record<string, [number, number]> = {
    'london': [51.5074, -0.1278],
    'new york': [40.7128, -74.0060],
    'beijing': [39.9042, 116.4074],
    'tokyo': [35.6895, 139.6917],
    'paris': [48.8566, 2.3522],
    'berlin': [52.5200, 13.4050],
    'washington': [38.8951, -77.0364],
    'moscow': [55.7558, 37.6173],
    'kyiv': [50.4501, 30.5234],
    'gaza': [31.5017, 34.4668],
    'taiwan': [23.6978, 120.9605],
    'india': [20.5937, 78.9629],
    'seoul': [37.5665, 126.9780],
    'tel aviv': [32.0853, 34.7818],
    'tehran': [35.6892, 51.3890],
    'beirut': [33.8938, 35.5018],
    'cairo': [30.0444, 31.2357],
    'istanbul': [41.0082, 28.9784],
    'hong kong': [22.3193, 114.1694],
    'singapore': [1.3521, 103.8198],
    'sydney': [-33.8688, 151.2093],
    'brazil': [-14.2350, -51.9253],
    'mexico': [23.6345, -102.5528],
    'canada': [56.1304, -106.3468],
    'australia': [-25.2744, 133.7751],
    'africa': [8.7832, 34.5085],
    'europe': [54.5260, 15.2551],
  };

  let lat = 0;
  let lng = 0;
  let city = 'Unknown';
  let country = 'Global';

  for (const [name, coords] of Object.entries(locations)) {
    if (text.includes(name)) {
      [lat, lng] = coords;
      city = name.charAt(0).toUpperCase() + name.slice(1);
      break;
    }
  }

  return {
    summary: description.slice(0, 150) + '...',
    category,
    country,
    city,
    lat,
    lng,
    isBreaking: text.includes('breaking') || text.includes('urgent') || text.includes('crisis')
  };
}
