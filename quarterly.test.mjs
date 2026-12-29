import test from 'node:test';
import assert from 'node:assert/strict';
import { nextQuarter, startQuarterly } from '../backend/quarterly.mjs';
import { refreshTimetable } from '../scripts/timetable.mjs';

test('three calendar months clamp to month end, overdue startup runs once and skips fresh sources', () => {
  assert.equal(nextQuarter('2026-11-30T08:00:00Z'), Date.parse('2027-02-28T08:00:00Z'));
  const calls = [];
  const options = { now: () => Date.UTC(2027, 2, 1), refresh: async (...args) => calls.push(args) };
  startQuarterly({ ...options, last: '2027-01-01' })();
  assert.equal(calls.length, 0);
  startQuarterly({ ...options, last: '2026-11-01' })();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'all');
  assert.equal(calls[0][2].includeTimetable, true);
});

test('timetable refresh binds identity, year and time and rejects a failed replacement', async () => {
  const code = '12345';
  const name = 'test';
  const academicYear = '2026-2027';
  const catalog = [{ code, curricula: [{ name, academicYear }] }];
  const listing = { code, name, academicYear, retrievedAt: '2026-11-01',
    sections: [{ meetings: [{ day: 'יום ראשון', term: 'א', start: '09:00', end: '11:00' }] }] };
  const run = value => refreshTimetable(catalog, undefined, async () => ({ listing: value }), 0);
  await run(listing);
  assert.equal(catalog[0].publicListing, listing);
  await assert.rejects(run({ ...listing, code: '12346' }));
  await assert.rejects(run({ ...listing, retrievedAt: '2025-11-01' }));
  await assert.rejects(run({ ...listing, sections: [] }));
  assert.equal(catalog[0].publicListing, listing);
});
