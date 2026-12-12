import { describe, expect, it } from 'vitest';

import { normalizeText, searchStations, type SearchableStation } from './station-search';

function station(
  id: string,
  name: string,
  overrides: Partial<SearchableStation> = {},
): SearchableStation {
  return { id, name, ...overrides };
}

describe('normalizeText', () => {
  it('lower-cases, strips accents and collapses separators', () => {
    expect(normalizeText('CRÉTEIL')).toBe('creteil');
    expect(normalizeText('Gare  du   Nord!')).toBe('gare du nord');
    expect(normalizeText('Paris-Nord')).toBe('paris nord');
    expect(normalizeText('  Champs-Élysées — Eiffel  ')).toBe('champs elysees eiffel');
  });
});

describe('searchStations', () => {
  it('ignores case and accents', () => {
    const stations = [station('creteil', 'Créteil'), station('epinay', 'Épinay-sur-Orge')];
    expect(searchStations(stations, 'CRETEIL').map((s) => s.id)).toEqual(['creteil']);
    expect(searchStations(stations, 'créteil').map((s) => s.id)).toEqual(['creteil']);
    expect(searchStations(stations, 'EPINAY').map((s) => s.id)).toEqual(['epinay']);
  });

  it('treats hyphens like spaces', () => {
    const stations = [
      station('elysees', 'Champs-Élysées'),
      station('gare-du-nord', 'Gare du Nord'),
    ];
    expect(searchStations(stations, 'champs elysees').map((s) => s.id)).toEqual(['elysees']);
    expect(searchStations(stations, 'gare-du-nord').map((s) => s.id)).toEqual(['gare-du-nord']);
  });

  it('scores exact before prefix before substring before all words', () => {
    const stations = [
      station('all-words', 'Nord Paris'),
      station('substring', 'Gare de Paris Nord'),
      station('prefix', 'Paris Nord Est'),
      station('exact', 'Paris Nord'),
    ];
    expect(searchStations(stations, 'paris nord').map((s) => s.id)).toEqual([
      'exact',
      'prefix',
      'substring',
      'all-words',
    ]);
  });

  it('finds stations through their normalized aliases', () => {
    const stations = [
      station('lyon', 'Gare de Lyon', { aliases: ['GDL'] }),
      station('defense', 'La Défense', { aliases: ['Grande Arche'] }),
      station('north', 'Gare du Nord'),
    ];
    expect(searchStations(stations, 'gdl').map((s) => s.id)).toEqual(['lyon']);
    expect(searchStations(stations, 'grande arche').map((s) => s.id)).toEqual(['defense']);
  });

  it('puts the busiest stations first when their matches are equal', () => {
    const stations = [
      station('small', 'Gare', { ridership: 10 }),
      station('big', 'Gare', { ridership: 1_000_000 }),
    ];
    expect(searchStations(stations, 'gare').map((s) => s.id)).toEqual(['big', 'small']);
  });

  it('breaks equal scores by name', () => {
    const stations = [
      station('north', 'Paris Nord', { ridership: 500 }),
      station('lyon', 'Paris Lyon', { ridership: 500 }),
    ];
    expect(searchStations(stations, 'paris').map((s) => s.id)).toEqual(['lyon', 'north']);
  });

  it('returns the most used stations for an empty query', () => {
    const stations = [
      station('a', 'Amboise', { ridership: 10 }),
      station('b', 'Bordeaux', { ridership: 1_000_000 }),
      station('c', 'Canet', { ridership: 50 }),
    ];
    expect(searchStations(stations, '').map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(searchStations(stations, '   ').map((s) => s.id)).toEqual(['b', 'c', 'a']);
  });

  it('returns at most limit stations', () => {
    const stations = Array.from({ length: 10 }, (_, index) =>
      station(`stop-${index}`, `Gare ${String.fromCharCode(65 + index)}`),
    );
    expect(searchStations(stations, 'gare', 3).map((s) => s.id)).toEqual([
      'stop-0',
      'stop-1',
      'stop-2',
    ]);
    expect(searchStations(stations, 'gare')).toHaveLength(8);
    expect(searchStations(stations, 'gare', 99)).toHaveLength(10);
  });

  it('returns nothing when no station matches', () => {
    expect(searchStations([station('a', 'Gare du Nord')], 'zzzz')).toEqual([]);
  });
});
