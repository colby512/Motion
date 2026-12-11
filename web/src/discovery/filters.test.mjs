import assert from 'node:assert/strict';
import { test } from 'node:test';
import listings from './listings.json' with { type: 'json' };
import { parseCatalog } from './catalog.ts';
import { emptyFilters, filterListings } from './filters.ts';

test('catalog accepts the bundled listing shape and an empty list', () => {
  assert.deepEqual(parseCatalog(JSON.stringify(listings)), listings);
  assert.deepEqual(parseCatalog('[]'), []);
});

test('catalog rejects invalid JSON and malformed listing data', () => {
  assert.throws(() => parseCatalog('['), SyntaxError);
  assert.throws(() => parseCatalog('{}'), /Invalid discovery catalog/);
  assert.throws(() => parseCatalog(JSON.stringify([{ ...listings[0], skill: 0 }])), /Invalid discovery catalog/);
});

test('no filters returns every curated listing in catalog order', () => {
  assert.deepEqual(filterListings(listings, emptyFilters), listings);
});

test('each filter matches its own listing field', () => {
  const cases = [
    ['interest', 'Running', ['run-club']],
    ['time', 'Weekday PM', ['language-exchange', 'jam-session']],
    ['distance', '2–5 mi', ['run-club', 'jam-session']],
    ['skill', 'Beginner', ['run-club', 'language-exchange']],
  ];

  for (const [key, value, expected] of cases) {
    assert.deepEqual(filterListings(listings, { ...emptyFilters, [key]: value }).map(({ id }) => id), expected, key);
  }
});

test('active filters combine by intersection, including no matches', () => {
  const filters = { interest: 'Running', time: 'Weekend AM', distance: '2–5 mi', skill: 'Beginner' };
  assert.deepEqual(filterListings(listings, filters).map(({ id }) => id), ['run-club']);
  assert.deepEqual(filterListings(listings, { ...filters, time: 'Weekday PM' }), []);
});
