/** Kevo weather via Open-Meteo (no key, free non-commercial).
 * Attribution required under CC BY 4.0 for data.
 */
export async function getWeather(lat = 52.52, lon = 13.41): Promise<string> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('weather unavailable');
  const data = await res.json();
  const temp = data.current?.temperature_2m;
  const code = data.current?.weather_code;
  return `Current temperature is ${temp} degrees Celsius, weather code ${code}. Data from Open-Meteo.`;
}
