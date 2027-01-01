import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDetails, evidenceFor, readListing } from '../scripts/timetable.mjs';

const academicYear = '2026-2027';
const department = 'softwareEngineering';
const row = cells => '<article class="row">' + cells.map(text => '<div class="col">' + text + '</div>').join('') + '</article>';
const html = '<strong>12345 Example</strong>שנה"ל: תשפ"ז /info/2027/0012345.pdf תנאי קדם לנושא' +
  row(['סוג הקשר', 'אוכלוסייה לגביה תקף', 'נושא נקשר', 'חליפי']) +
  row(['תנאי קדם - test', 'מגמה : הנדסת תוכנה', 'First', 'Alternative']) +
  row(['תנאי מקביל - test', 'מגמה : מדעי המחשב', 'Other', '']);
const course = (code, name) => ({ code, curricula: [{
  department, academicYear, name, verificationStatus: 'cached-official', sourceUrl: 'https://w3.braude.ac.il/example',
}] });

test('detail requires matching identity and year plus a readable relationship table', () => {
  assert.throws(() => parseDetails(html, '54321', academicYear));
  assert.throws(() => parseDetails(html, '12345', '2025-2026'));
  assert.throws(() => parseDetails(html.replace('חליפי', ''), '12345', academicYear));
  assert.throws(() => parseDetails(html.replace('תשפ"ז', 'תשפ"ו'), '12345', academicYear));
});

test('only exact populations merge and ambiguous alternatives keep their original text', () => {
  const detail = parseDetails(html, '12345', academicYear);
  const catalog = [course('12345', 'Example'), course('12346', 'First'),
    course('12347', 'Alternative'), course('12348', 'Alternative')];
  const record = catalog[0].curricula[0];
  const evidence = evidenceFor(detail, record, catalog);
  assert.equal(evidence.relationships.length, 1);
  assert.equal(evidence.relationships[0].subjectCode, '12346');
  assert.equal(evidence.relationships[0].alternative, 'Alternative');
  assert.equal(evidence.relationships[0].alternativeCode, null);
  assert.equal(evidenceFor(detail, { ...record, academicYear: '2024-2025' }, catalog), null);
  assert.equal(evidenceFor(detail, { ...record, department: 'other' }, catalog), null);
});

test('public groups require an exact year, code, weekday and positive duration', () => {
  const header = '<h2>קורס Example שנה"ל תשפ"ז</h2>';
  const group = 'data-progname="S_CourseDetails" data-arguments="-N12345,-N1,-N1,-N11,-N1">מערכת שעות';
  const valid = header + group + row(['&nbsp;א', '&nbsp;יום שני', '&nbsp;09:00', '&nbsp;10:30']);
  assert.equal(readListing(valid, '12345').sections[0].meetings[0].start, '09:00');
  assert.throws(() => readListing(valid.replace('תשפ"ז', 'תשפ"ו'), '12345'));
  assert.throws(() => readListing(valid, '12346'));
  for (const bad of [header + group, valid.replace('יום שני', ''), valid.replace('10:30', '08:00'),
    valid.replace('09:00', '09:60'), valid.replace('09:00', '')]) {
    assert.equal(readListing(bad, '12345').sections.length, 0);
  }
});
