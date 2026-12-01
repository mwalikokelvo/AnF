import { parseWeatherRequest, formatWeather, type WeatherResult } from '../kevo-weather';

describe('Kevo Weather', () => {
  it('parses weather requests', () => {
    expect(parseWeatherRequest('what is the weather in london')).toBe('london');
    expect(parseWeatherRequest('weather in nairobi')).toBe('nairobi');
    expect(parseWeatherRequest('forecast for paris')).toBe('paris');
    expect(parseWeatherRequest('hello')).toBeNull();
  });

  it('formats weather result', () => {
    const w: WeatherResult = {
      place: 'London, United Kingdom',
      tempC: 12.5,
      windKmh: 15,
      code: 2,
      description: 'partly cloudy',
      forecast: 'Today 8 to 14°C.',
    };
    const spoken = formatWeather(w);
    expect(spoken).toContain('London');
    expect(spoken).toContain('12.5');
    expect(spoken).toContain('partly cloudy');
  });
});
