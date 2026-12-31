// Turns the World English Bible (public domain) into one small file per chapter, plus a table of books.
// The words are left exactly as they are; only the layout changes.
// Usage: npm pack world-english-bible, unpack it, then: node tools/make-bible.mjs <folder>/json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = process.argv[2];
const table = `GEN Genesis|EXO Exodus|LEV Leviticus|NUM Numbers|DEU Deuteronomy|JOS Joshua|JDG Judges|RUT Ruth|1SA 1 Samuel|2SA 2 Samuel|1KI 1 Kings|2KI 2 Kings|1CH 1 Chronicles|2CH 2 Chronicles|EZR Ezra|NEH Nehemiah|EST Esther|JOB Job|PSA Psalms|PRO Proverbs|ECC Ecclesiastes|SNG Song of Solomon|ISA Isaiah|JER Jeremiah|LAM Lamentations|EZK Ezekiel|DAN Daniel|HOS Hosea|JOL Joel|AMO Amos|OBA Obadiah|JON Jonah|MIC Micah|NAM Nahum|HAB Habakkuk|ZEP Zephaniah|HAG Haggai|ZEC Zechariah|MAL Malachi|MAT Matthew|MRK Mark|LUK Luke|JHN John|ACT Acts|ROM Romans|1CO 1 Corinthians|2CO 2 Corinthians|GAL Galatians|EPH Ephesians|PHP Philippians|COL Colossians|1TH 1 Thessalonians|2TH 2 Thessalonians|1TI 1 Timothy|2TI 2 Timothy|TIT Titus|PHM Philemon|HEB Hebrews|JAS James|1PE 1 Peter|2PE 2 Peter|1JN 1 John|2JN 2 John|3JN 3 John|JUD Jude|REV Revelation`
  .split('|').map(row => [row.slice(0, 3), row.slice(4)]);

const books = table.map(([code, name]) => {
  const parts = JSON.parse(readFileSync(`${source}/${name.toLowerCase().replaceAll(' ', '')}.json`, 'utf8'));
  const chapters = [];
  for (const { type, chapterNumber: c, verseNumber: v, value } of parts) {
    if (type !== 'paragraph text' && type !== 'line text') continue;
    const verses = (chapters[c - 1] ??= []);
    const text = value.replace(/\s+/g, ' ');
    const before = verses[v - 1];
    verses[v - 1] = before === undefined ? text : before + (type === 'line text' && before.trim() && text.trim() ? '\n' : '') + text;
  }
  mkdirSync(`public/bible/${code}`, { recursive: true });
  chapters.forEach((verses, i) => writeFileSync(`public/bible/${code}/${i + 1}.json`,
    JSON.stringify(Array.from(verses, text => text === undefined ? null : text.replace(/ *\n */g, '\n').replace(/ {2,}/g, ' ').trim()))));
  return { code, name, verses: chapters.map(verses => verses.length) };
});

const file = `// Made by tools/make-bible.mjs: every book, and how many verses each chapter has.\nexport const books = [\n${books.map(book => `  ${JSON.stringify(book)},`).join('\n')}\n];\n`;
writeFileSync('public/js/books.js', file);
console.log(books.length, 'books,', books.reduce((n, b) => n + b.verses.length, 0), 'chapters,', books.reduce((n, b) => n + b.verses.reduce((a, c) => a + c, 0), 0), 'verses');
