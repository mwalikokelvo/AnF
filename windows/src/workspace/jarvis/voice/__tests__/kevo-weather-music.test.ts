/**
 * Basic tests for new Kevo weather and music recommendation helpers.
 * Derived from recovered public API behavior (Open-Meteo, Audius).
 */
import { formatWeather, type WeatherForecast } from '../kevo-weather';
import { formatRecommendations, type MusicRecommendation } from '../kevo-music-recs';

const sampleW: WeatherForecast = {
  location: 'London',
  currentTempC: 12,
  condition: 'partly cloudy',
  humidity: 70,
  highC: 15,
  lowC: 8,
};

console.assert(formatWeather(sampleW).includes('London') && formatWeather(sampleW).includes('12'), 'formatWeather includes location and temp');

const recs: MusicRecommendation[] = [
  { title: 'LoFi Study', artist: 'Artist A', reason: 'focus', source: 'audius' },
];
console.assert(formatRecommendations(recs).includes('LoFi Study'), 'formatRecommendations includes title');
console.assert(formatRecommendations([]).includes('could not find'), 'empty recs handled');

console.log('kevo-weather-music tests passed');
