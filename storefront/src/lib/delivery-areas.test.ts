import { describe, expect, test } from 'bun:test';
import { normalise, searchDeliveryAreas, sortDeliveryAreas } from './delivery-areas';

const areas = [
  { id: 1, name: 'Kahawa Sukari, Runda, Ruaka', price: '550.00' },
  { id: 2, name: 'Store pick-up – Digital Shopping Mall, Moi Avenue', price: '0.00' },
  { id: 3, name: 'Westlands, ABC, Kilimani, South B & C', price: '350.00' },
  { id: 4, name: "Murang'a, Nyeri, Meru", price: '300.00' },
  { id: 5, name: 'CBD', price: '100.00' },
  { id: 6, name: 'Githurai, Mwiki, Runda, Kamiti Road', price: '500.00' },
  { id: 7, name: 'Upperhill, Kariokor', price: '300.00' },
];

describe('sortDeliveryAreas', () => {
  test('free first, then by price, then by name', () => {
    expect(sortDeliveryAreas(areas).map((a) => a.id)).toEqual([2, 5, 4, 7, 3, 6, 1]);
  });
  test('does not change the input', () => {
    const copy = [...areas];
    sortDeliveryAreas(areas);
    expect(areas).toEqual(copy);
  });
});

describe('searchDeliveryAreas', () => {
  const ids = (query: string) => searchDeliveryAreas(areas, query).map((a) => a.id);

  test('finds a place anywhere in the name', () => {
    expect(ids('ruaka')).toEqual([1]);
    expect(ids('Kilimani')).toEqual([3]);
  });
  test('returns every area that lists the place', () => {
    expect(ids('runda')).toEqual([1, 6]);
  });
  test('matches the start of words, not the middle', () => {
    expect(ids('ru')).toEqual([1, 6]);
    expect(ids('rio')).toEqual([]);
  });
  test('needs every word typed', () => {
    expect(ids('south b')).toEqual([3]);
    expect(ids('kamiti road')).toEqual([6]);
    expect(ids('kamiti westlands')).toEqual([]);
  });
  test('ignores case, apostrophes and punctuation', () => {
    expect(ids('muranga')).toEqual([4]);
    expect(ids("MURANG'A")).toEqual([4]);
    expect(ids('pick up')).toEqual([2]);
  });
  test('an empty or blank query returns everything', () => {
    expect(ids('')).toHaveLength(areas.length);
    expect(ids('   ')).toHaveLength(areas.length);
  });
});

test('normalise', () => {
  expect(normalise("  Murang'a — Pick-Up ")).toBe('muranga pick up');
});
