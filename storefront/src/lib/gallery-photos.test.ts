import { describe, expect, test } from 'bun:test';
import { photosForColour, type GalleryPhoto } from './gallery-photos';

const photo = (url: string, color?: string | null): GalleryPhoto => ({ url, alt: url, color });
const photos = [photo('group'), photo('black-1', 'Black'), photo('red', 'Red'), photo('black-2', 'Black'), photo('clasp')];
const colours = ['Black', 'Red', 'Khaki'];
const urls = (list: GalleryPhoto[]) => list.map((p) => p.url);

describe('photosForColour', () => {
  test('no colour chosen shows every photo in order', () => {
    expect(urls(photosForColour(photos, null, colours))).toEqual(['group', 'black-1', 'red', 'black-2', 'clasp']);
  });

  test("a colour shows its photos first, then the general ones, and hides other colours", () => {
    expect(urls(photosForColour(photos, 'Black', colours))).toEqual(['black-1', 'black-2', 'group', 'clasp']);
  });

  test('matching ignores case and spaces', () => {
    expect(urls(photosForColour(photos, ' black ', colours))).toEqual(['black-1', 'black-2', 'group', 'clasp']);
  });

  test('a colour with no photos of its own shows the general ones', () => {
    expect(urls(photosForColour(photos, 'Khaki', colours))).toEqual(['group', 'clasp']);
  });

  test('a tag for a colour no longer sold counts as general', () => {
    expect(urls(photosForColour([photo('old', 'Teal'), photo('black', 'Black')], 'Black', ['Black']))).toEqual(['black', 'old']);
  });

  test('never shows an empty gallery', () => {
    const onlyTagged = [photo('black', 'Black'), photo('red', 'Red')];
    expect(urls(photosForColour(onlyTagged, 'Khaki', ['Black', 'Red', 'Khaki']))).toEqual(['black', 'red']);
  });
});
