/**
 * Simple tests for the three new Kevo capabilities.
 */

import { getAirQuality, formatAirQuality } from './kevo-air-quality';
import { getCryptoPrice, formatCryptoPrice } from './kevo-crypto';
import { recommendSimilar, formatRecommendations, type TrackMeta } from './kevo-local-recs';

async function run() {
  console.log('Testing Air Quality...');
  const aq = await getAirQuality(52.52, 13.41, 'Berlin');
  console.log(formatAirQuality(aq));

  console.log('Testing Crypto...');
  const btc = await getCryptoPrice('bitcoin');
  console.log(formatCryptoPrice(btc, 'Bitcoin'));

  console.log('Testing Local Recs...');
  const tracks: TrackMeta[] = [
    { id: '1', title: 'Song A', artist: 'Artist X', genre: 'Rock' },
    { id: '2', title: 'Song B', artist: 'Artist X', genre: 'Rock' },
    { id: '3', title: 'Song C', artist: 'Artist Y', genre: 'Jazz' },
  ];
  const recs = recommendSimilar(tracks, tracks[0]);
  console.log(formatRecommendations(recs));
  console.log('All tests ran (network dependent for first two).');
}

if (require.main === module) run();
