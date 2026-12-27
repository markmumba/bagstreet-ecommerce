import { describe, expect, test } from 'bun:test';
import { photoSrcSet, photoUrl } from './image-sizes';

const large = 'https://media.example.com/abc-large.webp';

describe('photo sizes', () => {
  test('picks the smaller stored file', () => {
    expect(photoUrl(large, 'medium')).toBe('https://media.example.com/abc-medium.webp');
    expect(photoUrl(large, 'thumb')).toBe('https://media.example.com/abc-thumb.webp');
  });

  test('offers medium and large to the browser', () => {
    expect(photoSrcSet(large)).toBe(`https://media.example.com/abc-medium.webp 640w, ${large} 1200w`);
  });

  test('leaves photos without stored sizes alone', () => {
    const other = 'https://example.com/photo.jpg';
    expect(photoUrl(other, 'medium')).toBe(other);
    expect(photoSrcSet(other)).toBeUndefined();
    expect(photoUrl('', 'thumb')).toBe('');
  });
});
