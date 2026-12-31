// Small pieces every page uses.
import { books } from './books.js';

export const $ = id => document.getElementById(id);

export function el(tag, { on = {}, ...settings } = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(settings)) {
    if (value === true) node.setAttribute(name, '');
    else if (value !== false && value != null) node.setAttribute(name, value);
  }
  for (const [name, handler] of Object.entries(on)) node.addEventListener(name, handler);
  node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return node;
}

const shape = (size, path, width) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  for (const [name, value] of Object.entries({ d: path, fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) line.setAttribute(name, value);
  svg.append(line);
  return svg;
};
export const tick = (size = 26) => shape(size, 'M4.5 12.8 9.6 18 19.5 6.6', 3.4);
export const shareIcon = () => { const svg = shape(24, 'M12 15V3M8 6.6l4-4 4 4M8.5 10H5v11h14V10h-3.5', 2); svg.classList.add('inline'); return svg; };
export const bigTick = () => { const svg = shape(74, 'M12 1.6a10.4 10.4 0 1 0 0 20.8 10.4 10.4 0 0 0 0-20.8M7.2 12.6l3.4 3.4 6.4-7.4', 2); svg.classList.add('tick'); return svg; };

// Bible places
const bookOf = code => books.find(book => book.code === code);
const oneName = { PSA: 'Psalm' };
export function parts({ book, chapter, from, to }) {
  const { name, verses } = bookOf(book);
  const whole = from === 1 && to === verses[chapter - 1];
  const range = from === to ? `${from}` : `${from}–${to}`;
  const place = verses.length === 1 ? (whole ? '' : range) : whole ? `${chapter}` : `${chapter}:${range}`;
  return { name: oneName[book] ?? name, place };
}
export const label = reading => { const { name, place } = parts(reading); return `${name} ${place}`.trim(); };
export const inNkjv = ({ book, chapter }) => `https://www.bible.com/bible/114/${book}.${chapter}`;
export const loadChapter = async ({ book, chapter }) => {
  const reply = await fetch(`/bible/${book}/${chapter}.json`);
  if (!reply.ok) throw new Error('No such chapter');
  return reply.json();
};
export const verse = (verses, number) => el('p', { class: 'verse' }, el('b', {}, number), el('span', {}, verses[number - 1]));
export const passage = (verses, { from, to }) => {
  const numbers = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(number => verses[number - 1]);
  return el('article', { class: 'passage', lang: 'en' }, numbers.map(number => verse(verses, number)));
};
export const minutes = text => {
  const count = Math.max(1, Math.round(text.split(/\s+/).length / 180));
  return count === 1 ? 'a minute' : `${count} minutes`;
};

// Days
const day = (date, options) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(date)).replace(',', '');
export const longDay = date => day(date, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = date => day(date, { weekday: 'short', day: 'numeric', month: 'short' });
export const clock = time => new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// The hymn board. Drawing it again only turns the cards that changed.
export function drawBoard(node, { note, rows }) {
  node.querySelector('.date').textContent = note;
  const place = node.querySelector('.rows');
  rows.forEach(([name, text], i) => {
    const ledge = place.children[i] ?? place.appendChild(el('div', { class: 'ledge' }, el('span', { class: 'name' }), el('span', { class: 'cards', 'aria-hidden': 'true' }), el('span', { class: 'unseen' })));
    const [title, cards, spoken] = ledge.children;
    const first = !spoken.textContent;
    title.textContent = name;
    spoken.textContent = text || ' ';
    const wanted = [...String(text)];
    if (cards.children.length !== wanted.length) cards.replaceChildren(...wanted.map(() => el('span', { class: 'card' })));
    wanted.forEach((letter, n) => {
      const card = cards.children[n];
      if (card.textContent === letter) return;
      card.textContent = letter;
      card.className = `card${/[\d]/.test(letter) ? '' : ' thin'}`;
      if (!first) { void card.offsetWidth; card.classList.add('turned'); }
    });
  });
  while (place.children.length > rows.length) place.lastChild.remove();
}

// What this phone remembers. Works, without remembering, if the browser blocks storage.
export function store(name) {
  let spare = {};
  return {
    read() { try { return JSON.parse(localStorage.getItem(name)) ?? {}; } catch { return spare; } },
    write(value) { spare = value; try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* keep the spare */ } },
  };
}

// Shown above the pages when someone opens one half of the demo by itself.
export const demoBar = (text, href) => {
  if (top === self) document.body.prepend(el('nav', { class: 'demo-bar', 'aria-label': 'Demo' }, el('span', {}, 'Demo with made-up names'), el('a', { href }, text)));
};

export const whatsapp = text => `https://wa.me/?text=${encodeURIComponent(text)}`;

export async function copy(text, button) {
  const before = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Press and hold the link to copy it'; }
  setTimeout(() => { button.textContent = before; }, 2500);
}

const troubles = {
  offline: ['No connection', 'Check your data or Wi-Fi, then try again.'],
  'not-started': ['Nearly ready', 'The pastor’s page hasn’t been made yet.'],
  'no-database': ['Nearly ready', 'The database isn’t connected yet. In Vercel, open this project’s Storage tab, add Upstash Redis, then redeploy.'],
  'wrong-key': ['This page is private', 'Open it from the link you were sent. If that doesn’t work, ask for the link again.'],
};
export const explain = code => troubles[code] ?? ['Something went wrong', 'It’s not you. Please try again in a minute.'];
