import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { books } from '../public/js/books.js';
import { plan } from '../public/js/plan.js';

const days = Object.keys(plan);
const chapter = ({ book, chapter }) => JSON.parse(readFileSync(new URL(`../public/bible/${book}/${chapter}.json`, import.meta.url)));

test('there is a reading for tonight and for every day of January', () => {
  const january = Array.from({ length: 31 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
  assert.deepEqual(days, ['2026-12-31', ...january]);
});

test('January goes through all of Mark, with no verse left out or read twice', () => {
  const read = days.slice(1).flatMap(day => {
    const { book, chapter, from, to } = plan[day];
    assert.equal(book, 'MRK');
    return Array.from({ length: to - from + 1 }, (_, i) => `${chapter}:${from + i}`);
  });
  const all = books.find(({ code }) => code === 'MRK').verses.flatMap((count, c) => Array.from({ length: count }, (_, v) => `${c + 1}:${v + 1}`));
  assert.deepEqual(read, all);
});

test('every day has three questions whose answer is in that day’s verses', () => {
  for (const day of days) {
    const reading = plan[day], verses = chapter(reading);
    assert.equal(reading.questions.length, 3, day);
    for (const { q, options, verse } of reading.questions) {
      assert.ok(verse >= reading.from && verse <= reading.to && verses[verse - 1], `${day}: ${q}`);
      assert.equal(new Set(options.map(option => option.toLowerCase())).size, 3, `${day}: ${q}`);
      assert.ok(q.endsWith('?') && q.length <= 90 && options.every(option => option && option.length <= 48), `${day}: ${q}`);
    }
  }
});

test('no day is a long read', () => {
  for (const day of days) {
    const { from, to } = plan[day];
    const words = chapter(plan[day]).slice(from - 1, to).join(' ').split(/\s+/).length;
    assert.ok(words < 1000, `${day}: ${words} words`);
  }
});
