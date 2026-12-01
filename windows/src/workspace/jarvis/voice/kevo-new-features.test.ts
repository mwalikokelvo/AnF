import { createPlaylist } from './kevo-playlist';

test('createPlaylist rejects empty', () => {
  expect(createPlaylist('')).toMatch(/name/);
});

test('createPlaylist accepts name', () => {
  expect(createPlaylist('Workout')).toMatch(/Workout/);
});
