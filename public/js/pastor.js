// The pastor's private page: who has read, who hasn't, how the questions went, and what comes next.
import { api, demo } from './api.js';
import { books } from './books.js';
import { canBeInstalled, iphone, offer } from './install.js';
import { plan } from './plan.js';
import { $, clock, copy, demoBar, drawBoard, el, explain, label, loadChapter, longDay, parts, passage, shortDay, store, tick, whatsapp } from './ui.js';

// The key is the end of the private link. Once it has worked it is remembered, so the page also opens from /pastor on the same phone.
const saved = store('have-you-read-pastor');
let key = location.hash.slice(1) || saved.read().key;

const churchLink = `${location.origin}/${demo ? '?demo' : ''}`;
const privateLink = () => `${location.origin}/pastor#${key}`;
let board, day, shown, touched = Date.now();

const button = (text, click, kind = 'plain') => el('button', { type: 'button', class: kind, on: { click } }, text);
const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;
const shift = (date, by) => new Date(Date.parse(date) + by * 86_400_000).toISOString().slice(0, 10);

// A long list starts with the first few names.
const opened = new Set();
function names(id, people, line) {
  const whole = opened.has(id) || people.length <= 15;
  const list = el('ul', { class: 'people' }, people.slice(0, whole ? people.length : 12).map(line));
  if (whole) return list;
  return [list, button(`Show all ${people.length}`, event => { opened.add(id); event.currentTarget.remove(); list.append(...people.slice(12).map(line)); }, 'link')];
}

// Only redraw the parts that changed, so an open list stays open while names arrive.
const drawn = {};
function part(id, data, draw) {
  const now = JSON.stringify(data);
  if (drawn[id] === now) return;
  drawn[id] = now;
  $(id).replaceChildren(...[draw()].flat(Infinity).filter(Boolean));
}

function draw() {
  const { reading, read, notYet, today, coming, since } = board;
  const isToday = board.day === today;
  const { name, place } = reading ? parts(reading) : { name: 'No reading', place: '' };
  drawBoard($('board'), { note: longDay(board.day), rows: [[name, place], ['Have read', read.length], ['Not yet', notYet.length]] });

  part('send', [isToday, reading, read.length, board.day, since], () => [
    isToday && reading && el('a', { class: 'main send', target: '_blank', rel: 'noopener', href: whatsapp(message(reading, read.length)) },
      read.length ? 'Remind the church on WhatsApp' : 'Send it to the church on WhatsApp'),
    el('div', { class: 'days' },
      board.day > since ? button(`← ${shortDay(shift(board.day, -1))}`, () => go(shift(board.day, -1)), 'link') : el('span'),
      !isToday && button('Back to today', () => go(), 'link')),
  ]);

  part('read', [read, isToday], () => [
    el('h2', {}, 'Have read'),
    read.length
      ? names('read', read, person => el('li', { class: fresh(person) && 'new' },
        tick(), el('span', { class: 'name' }, person.name),
        el('span', { class: 'when' }, `${person.first} of ${person.of} right`, el('small', {}, clock(person.at)))))
      : el('p', { class: 'soft' }, isToday ? 'Nobody yet. Names appear here by themselves as people finish.' : 'Nobody read on this day.'),
  ]);

  part('notYet', [notYet, isToday, read.length], () => [
    el('h2', {}, isToday ? 'Not yet' : 'Didn’t read'),
    notYet.length
      ? names('notYet', notYet, person => el('li', {}, el('span', { class: 'ring' }), el('span', { class: 'name' }, person.name)))
      : el('p', { class: 'soft' }, read.length ? 'Everyone on your list has read.' : 'No names yet. People join your list the first time they use the church’s link.'),
  ]);

  part('questions', [reading, read.length, isToday], () => (reading ? [
    el('h2', {}, 'The questions'),
    el('ol', { class: 'asked' }, reading.questions.map(question => asked(question, read.length))),
    isToday && button('Change today’s reading', () => edit(board.day, reading), 'link'),
  ] : isToday && [
    el('h2', {}, 'Nothing is chosen for today'),
    button('Choose today’s reading', () => edit(board.day), 'main'),
  ]));

  part('coming', coming, () => [
    el('h2', {}, 'Next readings'),
    el('ul', { class: 'coming' }, coming.map(({ date, reading: next }) => el('li', {}, el('details', {},
      el('summary', {}, el('span', { class: 'day' }, shortDay(date)), el('b', {}, next ? label(next) : 'Nothing chosen')),
      el('div', { class: 'inside' },
        next && el('ol', { class: 'asked' }, next.questions.map(question => asked(question))),
        button(next ? 'Change this reading' : 'Choose a reading', () => edit(date, next))))))),
  ]);

  if (isToday) {
    const people = [...read, ...notYet].map(({ id, name: who }) => ({ id, name: who })).sort((a, b) => a.name.localeCompare(b.name));
    part('names', people, () => people.length > 0 && el('details', {}, el('summary', {}, 'Take a name off the list'),
      el('ul', { class: 'people' }, people.map(person => el('li', {}, el('span'), el('span', { class: 'name' }, person.name), remover(person))))));
  }
}

function asked({ q, options, chose }, answered = 0) {
  const right = chose?.[0] ?? 0;
  const [most, wrong] = (chose ?? []).slice(1).map((times, i) => [times, options[i + 1]]).sort((a, b) => b[0] - a[0])[0] ?? [0];
  const bar = answered > 0 && el('i');
  if (bar) bar.style.width = `${(right / answered) * 100}%`;
  return el('li', {},
    el('p', { class: 'q' }, q), el('p', {}, `Answer: ${options[0]}`),
    !chose && el('p', { class: 'soft small' }, `Wrong answers: ${options.slice(1).join(', ')}`),
    bar && el('div', { class: 'bar' }, bar),
    bar && el('p', { class: 'soft small' }, `${right} of ${answered} right first time.`, most > 0 && ` ${count(most, 'person', 'people')} chose “${wrong}”.`));
}

const message = (reading, already) => (already
  ? `${count(already, 'person has', 'people have')} read ${label(reading)} today. If you haven’t yet, there is still time. Read it here, then answer ${count(reading.questions.length, 'short question', 'short questions')}: ${churchLink}`
  : `Today’s Bible reading is ${label(reading)}. Read it here, then answer ${count(reading.questions.length, 'short question', 'short questions')}: ${churchLink}`);

// Names that arrive while the page is open light up for a moment.
const began = new Date().toISOString();
const seen = new Set();
const fresh = ({ id, name, at }) => {
  const isNew = at > began && !seen.has(id + at);
  seen.add(id + at);
  if (isNew) $('news').textContent = `${name} has read.`;
  return isNew;
};

function remover({ id, name }) {
  let sure = false;
  const node = button('Remove', async () => {
    if (!sure) {
      sure = true;
      node.textContent = `Yes, remove ${name}`;
      setTimeout(() => { sure = false; node.textContent = 'Remove'; }, 4000);
      return;
    }
    node.disabled = true;
    try { await api.remove(key, { id }); await refresh(); } catch ({ code }) { node.textContent = explain(code)[0]; }
  });
  return node;
}

// Choosing a different passage and questions for a day
function edit(date, current) {
  const from = current ?? { book: 'MRK', chapter: 1, from: 1, to: 1, questions: [] };
  const dialog = $('editor');
  const choices = (list, value) => list.map(([option, text]) => el('option', { value: option, selected: option === value }, text));
  const select = (id, list, value) => el('select', { id }, choices(list, value));
  const numbers = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => [first + i, first + i]);
  const fill = (node, list, value) => node.replaceChildren(...choices(list, value));
  const versesIn = (code, chapter) => books.find(book => book.code === code).verses[chapter - 1];

  const book = select('book', books.map(({ code, name }) => [code, name]), from.book);
  const chapter = select('chapter', numbers(1, books.find(({ code }) => code === from.book).verses.length), from.chapter);
  const start = select('from', numbers(1, versesIn(from.book, from.chapter)), from.from);
  const end = select('to', numbers(1, versesIn(from.book, from.chapter)), from.to);
  const preview = el('div', { class: 'preview', tabindex: 0, role: 'region', 'aria-label': 'The passage' });
  const trouble = el('p', { class: 'trouble', role: 'alert' });
  const chosen = () => ({ book: book.value, chapter: Number(chapter.value), from: Number(start.value), to: Number(end.value) });

  const field = (id, text, value) => { const input = el('input', { id, value: value ?? '', maxlength: 120, autocomplete: 'off' }); return [el('label', { for: id }, text), input]; };
  const longField = (id, text, value = '') => [el('label', { for: id }, text), el('textarea', { id, rows: 2, maxlength: 200 }, value)];
  const blocks = [0, 1, 2].map(i => {
    const { q, options = [] } = from.questions[i] ?? {};
    const fields = [longField(`q${i}`, 'Question', q), field(`right${i}`, 'Right answer', options[0]), field(`wrong${i}`, 'Wrong answer', options[1]), field(`other${i}`, 'Another wrong answer', options[2])];
    return { inputs: fields.map(([, input]) => input), node: el('fieldset', { hidden: i > 0 && !q }, el('legend', {}, `Question ${i + 1}`), fields.map(([text, input]) => el('div', {}, text, input))) };
  });
  const more = button('Add another question', () => {
    const next = blocks.find(({ node }) => node.hidden);
    next.node.hidden = false;
    next.inputs[0].focus();
    more.hidden = blocks.every(({ node }) => !node.hidden);
  }, 'link');
  more.hidden = blocks.every(({ node }) => !node.hidden);

  const look = async () => {
    const place = chosen();
    try { const text = await loadChapter(place); if (label(place) === label(chosen())) preview.replaceChildren(passage(text, place)); } catch { preview.textContent = explain('offline')[1]; }
  };
  // The old questions don't fit a new passage, so they are cleared, unless the pastor has started writing.
  const moved = () => {
    const inputs = blocks.flatMap(block => block.inputs);
    if (inputs.every(input => input.value === input.defaultValue)) {
      for (const input of inputs) input.value = input.defaultValue = '';
      for (const { node } of blocks.slice(1)) node.hidden = true;
      more.hidden = false;
    }
    look();
  };
  const newChapter = () => {
    const last = versesIn(book.value, chapter.value);
    fill(start, numbers(1, last), 1);
    fill(end, numbers(1, last), last);
    moved();
  };
  book.addEventListener('change', () => { fill(chapter, numbers(1, books.find(({ code }) => code === book.value).verses.length), 1); newChapter(); });
  chapter.addEventListener('change', newChapter);
  start.addEventListener('change', () => { end.value = Math.max(end.value, start.value); moved(); });
  end.addEventListener('change', () => { start.value = Math.min(end.value, start.value); moved(); });

  const save = async reading => {
    trouble.textContent = '';
    try {
      await api.change(key, { date, reading });
      dialog.close();
      if (date === board.today) scrollTo({ top: 0, behavior: 'smooth' });
      await refresh();
    } catch ({ code }) {
      trouble.textContent = code === 'bad-reading' ? 'Each question needs a right answer and at least one different wrong answer.' : explain(code).join('. ');
    }
  };
  const submit = event => {
    event.preventDefault();
    const questions = blocks.map(({ inputs }) => inputs.map(input => input.value.trim())).filter(values => values.some(Boolean));
    if (!questions.length) { trouble.textContent = 'Write at least one question.'; return; }
    const place = chosen();
    save({ ...place, questions: questions.map(([q, ...options]) => {
      const before = from.questions.find(question => question.q === q);
      return { q, options: options.filter((option, i) => option || i === 0), ...(before?.verse && label(place) === label(from) && { verse: before.verse }) };
    }) });
  };

  const answered = date === board.today ? board.read.length : 0;
  dialog.replaceChildren(el('form', { on: { submit } },
    el('h2', { tabindex: -1 }, `Reading for ${longDay(date)}`),
    answered > 0 && el('p', {}, `${count(answered, 'person has', 'people have')} already answered today. If you save a change, they’ll be asked to read again.`),
    el('div', { class: 'pickers' }, el('label', {}, 'Book', book), el('label', {}, 'Chapter', chapter), el('label', {}, 'From verse', start), el('label', {}, 'To verse', end)),
    preview,
    el('p', { class: 'soft small' }, 'One question is enough. People see the answers in a mixed order.'),
    blocks.map(({ node }) => node),
    more,
    trouble,
    el('button', { class: 'main' }, 'Save'),
    el('div', { class: 'row' },
      button('Cancel', () => dialog.close()),
      !demo && plan[date] && current?.rev !== 'plan' && button('Go back to the planned reading', () => save(null)))));
  dialog.showModal();
  dialog.scrollTop = 0;
  look();
}

async function go(date) { day = date; touched = Date.now(); await refresh(); scrollTo(0, 0); }

// For an icon on the phone screen that has lost the key: links open in the browser, so the link is pasted here instead.
function pasteLink() {
  const input = el('input', { id: 'link', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', required: true });
  const trouble = el('p', { class: 'trouble', role: 'alert' });
  const submit = async event => {
    event.preventDefault();
    const [pasted] = input.value.match(/[0-9a-f]{48}/) ?? [];
    if (!pasted) { trouble.textContent = 'That isn’t your private link. Copy the whole message it came in, then paste it here.'; return; }
    try { await api.board(pasted); } catch ({ code }) {
      trouble.textContent = code === 'wrong-key' ? 'That link doesn’t work any more. Ask for a new one.' : explain(code).join('. ');
      return;
    }
    key = pasted;
    history.replaceState(null, '', `#${key}`);
    refresh();
  };
  return el('form', { on: { submit } }, el('label', { for: 'link' }, 'Or paste your private link here'), input, trouble, el('button', { class: 'main' }, 'Open my page'));
}

async function refresh() {
  try {
    board = await api.board(key, { date: day });
    if (!demo) saved.write({ key });
    $('trouble').hidden = true;
    $('page').hidden = false;
    draw();
  } catch ({ code }) {
    if (board && ['offline', 'broken'].includes(code)) { $('late').hidden = false; return; }
    if (shown === code) return; // the page looks again by itself, and must not wipe a link that is being pasted
    shown = code;
    const [heading, text] = explain(code);
    $('page').hidden = true;
    $('trouble').hidden = false;
    $('trouble').replaceChildren(el('h2', {}, heading), el('p', {}, text), code === 'wrong-key' ? pasteLink() : button('Try again', refresh, 'main'));
    return;
  }
  shown = undefined;
  $('late').hidden = true;
}

// Look for new names often while the pastor is using the page, and less often once it is left open.
async function watch() {
  await refresh();
  for (;;) {
    const idle = Date.now() - touched;
    await new Promise(done => setTimeout(done, idle < 5 * 60_000 ? 8000 : 60_000));
    if (!document.hidden && idle < 30 * 60_000 && !$('editor').open) await refresh();
  }
}
for (const event of ['pointerdown', 'keydown', 'scroll']) addEventListener(event, () => { touched = Date.now(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); if (!$('editor').open) refresh(); } });
if (demo) { addEventListener('storage', refresh); demoBar('See the church’s page', '/?demo'); }

$('copy-private').addEventListener('click', event => copy(privateLink(), event.currentTarget));
$('copy-church').addEventListener('click', event => copy(churchLink, event.currentTarget));
// An iPhone's icon opens the address the page has now, so the address must hold the key. A manifest would replace it with one that doesn't.
if (iphone && !demo && key) history.replaceState(null, '', `#${key}`);
canBeInstalled(!iphone && '/pastor.webmanifest');
$('install').replaceChildren(...[offer('Put this page on my phone screen')].filter(Boolean));
watch();
