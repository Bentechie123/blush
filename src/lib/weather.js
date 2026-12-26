'use strict';
// Open-Meteo: free, no account. Only the city she types is ever sent.
const GEO = process.env.BLUSH_GEO || 'https://geocoding-api.open-meteo.com';
const API = process.env.BLUSH_API || 'https://api.open-meteo.com';

const CODES = [
  [[0], 'Clear', 'sun'], [[1], 'Mostly clear', 'cloud-sun'], [[2], 'Partly cloudy', 'cloud-sun'], [[3], 'Cloudy', 'cloud'],
  [[45, 48], 'Fog', 'cloud-fog'], [[51, 53, 55, 56, 57], 'Drizzle', 'cloud-rain'], [[61, 63, 65, 66, 67], 'Rain', 'cloud-rain'],
  [[71, 73, 75, 77], 'Snow', 'cloud-snow'], [[80, 81, 82], 'Showers', 'cloud-rain'], [[85, 86], 'Snow showers', 'cloud-snow'],
  [[95, 96, 99], 'Thunderstorm', 'cloud-lightning'],
];
function sky(code, day = true) {
  const [, text, icon] = CODES.find(([c]) => c.includes(code)) || [0, 'Cloudy', 'cloud'];
  if (day) return { text, icon };
  return { text, icon: { sun: 'moon', 'cloud-sun': 'cloud-moon' }[icon] || icon };
}

async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('weather ' + r.status);
  return r.json();
}

async function findCity(q) {
  const d = await json(`${GEO}/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=en&format=json`);
  return (d.results || []).map(c => ({
    name: String(c.name), where: [c.admin1, c.country].filter(Boolean).join(', '), lat: c.latitude, lon: c.longitude,
  }));
}

function shape(d) {
  const n = v => { if (!Number.isFinite(v)) throw new Error('weather data'); return Math.round(v); };
  return {
    temp: n(d.current.temperature_2m), ...sky(d.current.weather_code, d.current.is_day !== 0),
    high: n(d.daily.temperature_2m_max[0]), low: n(d.daily.temperature_2m_min[0]),
    days: d.daily.time.map((date, i) => ({
      date, high: n(d.daily.temperature_2m_max[i]), low: n(d.daily.temperature_2m_min[i]), icon: sky(d.daily.weather_code[i]).icon,
    })),
  };
}
async function forecast(lat, lon, units) {
  return shape(await json(`${API}/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5` +
    `&temperature_unit=${units === 'C' ? 'celsius' : 'fahrenheit'}`));
}
module.exports = { findCity, forecast, shape, sky, CODES };
