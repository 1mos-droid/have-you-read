// The church's page: read today's passage, answer a few questions, and the pastor knows.
import { api, demo } from './api.js';
import { canBeInstalled, isApp, offer } from './install.js';
import { $, bigTick, demoBar, drawBoard, el, explain, inNkjv, label, loadChapter, longDay, minutes, parts, passage, store, tick, verse } from './ui.js';

// On this phone: who is reading { id, name }, what they last finished, and any answers still waiting to be sent.
const phone = store(demo ? 'have-you-read-demo-phone' : 'have-you-read-phone');
const remember = changes => phone.write({ ...phone.read(), ...changes });
const page = $('page');
let today, verses, loadedAt, news, busy = false;

function show(...content) {
  const first = page.hasAttribute('aria-busy');
  message = undefined;
  page.replaceChildren(...content.filter(Boolean));
  page.removeAttribute('aria-busy');
  if (first) return;
  scrollTo(0, 0);
  page.querySelector('h2')?.focus({ preventScroll: true });
}

// With no connection, try again every few seconds, because a phone doesn't always say when it's back.
// The message on the screen stays still meanwhile. If someone presses the button during a slow try, only the newer one counts.
let message, next, timer, turn = 0;
function begin(quiet) {
  next = undefined;
  clearTimeout(timer);
  if (!quiet) page.setAttribute('aria-busy', 'true');
  return ++turn;
}
function tryAgain() {
  if (next && !document.hidden) next({ quiet: true });
}
function keepTrying(work, name, ...content) {
  next = work;
  timer = setTimeout(tryAgain, 5000);
  if (message === name) { page.removeAttribute('aria-busy'); return; }
  show(...content);
  message = name;
}

const title = text => el('h2', { tabindex: -1 }, text);
const button = (text, click, kind = 'main') => el('button', { type: 'button', class: kind, on: { click } }, text);
const onMyScreen = kind => offer('Put this on my phone screen', { kind, iphoneNote: 'The first time you open it, it asks for your name.' });
const all = (count, word) => (count === 1 ? `the ${word}` : `all ${count} ${word}s`);

function reading() {
  const { name } = phone.read(), { pastor } = today;
  const text = verses.slice(today.reading.from - 1, today.reading.to).join(' ');
  show(
    news && el('p', { class: 'look', role: 'status' }, news),
    el('p', {}, name && `Welcome back, ${name}. `, `${pastor} has asked the church to read this today. It takes about ${minutes(text)}. `,
      el('a', { href: inNkjv(today.reading), target: '_blank', rel: 'noopener' }, 'Read it in the NKJV instead')),
    el('h2', { class: 'unseen', tabindex: -1 }, label(today.reading)),
    passage(verses, today.reading),
    el('p', { class: 'soft small' }, 'World English Bible.', text.includes('Yahweh') && ' “Yahweh” is God’s name. Many Bibles write it as “the LORD”.'),
    button('I’ve read it', () => (phone.read().id ? question(0, []) : whoAreYou())),
    onMyScreen(),
  );
  news = undefined;
}

function whoAreYou(hint) {
  const input = el('input', { id: 'name', autocomplete: 'name', autocapitalize: 'words', maxlength: 40, required: true, 'aria-describedby': 'why' });
  const trouble = el('p', { class: 'trouble', role: 'alert' });
  const submit = el('button', { class: 'main' }, 'Go to the questions');
  const join = async details => {
    submit.disabled = true;
    trouble.textContent = '';
    try {
      const { id, name, taken } = await api.join(details);
      if (taken) return isThisYou(name);
      remember({ id, name });
      question(0, []);
    } catch ({ code }) {
      trouble.textContent = code === 'no-name' ? 'Please write your name.' : explain(code).join('. ');
      submit.disabled = false;
    }
  };
  const isThisYou = name => show(
    title(`Are you the same ${name}?`),
    el('p', {}, `${name} is already on ${today.pastor}’s list.`),
    button('Yes, that’s me', () => join({ name, same: true })),
    button(`No, I’m a different ${name}`, () => whoAreYou(`Add another name or letter, such as ${name} K, so that ${today.pastor} can tell you apart.`), 'plain'),
    trouble,
  );
  show(
    title('What’s your name?'),
    el('form', { on: { submit: event => { event.preventDefault(); join({ name: input.value }); } } },
      el('label', { for: 'name' }, hint ?? `Write it the way ${today.pastor} knows you. You only do this once.`),
      input, trouble, submit,
      el('p', { class: 'soft small', id: 'why' }, `Only ${today.pastor}’s private page shows that you’ve read, and how you answered.`)),
  );
  input.focus();
}

const shuffled = list => list.map(item => [Math.random(), item]).sort(([a], [b]) => a - b).map(([, item]) => item);

function question(number, picks) {
  busy = true;
  const { questions } = today.reading;
  const { q, options, verse: where } = questions[number];
  const last = number === questions.length - 1;
  const tries = [];
  const told = el('div', { class: 'told', 'aria-live': 'polite' });
  const answers = shuffled(options.map((text, option) => el('button', { type: 'button', class: 'answer', on: { click: event => pick(event.currentTarget, option) } }, text)));
  const pick = (chosen, option) => {
    tries.push(option);
    chosen.disabled = true;
    if (option !== 0) {
      chosen.classList.add('wrong');
      told.replaceChildren(el('div', { class: 'look' },
        el('p', {}, where ? 'Not that one. Look at this verse, then try again:' : 'Not that one. Try again.'), where && verse(verses, where)));
      return;
    }
    chosen.classList.add('right');
    chosen.append(tick());
    for (const answer of answers) answer.disabled = true;
    const next = button(last ? 'Finish' : 'Next question', () => (last ? finish([...picks, tries]) : question(number + 1, [...picks, tries])));
    told.replaceChildren(el('p', { class: 'good' }, 'That’s right.'), next);
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  show(
    el('p', { class: 'soft' }, `Question ${number + 1} of ${questions.length}`),
    title(q),
    el('div', { class: 'answers' }, answers),
    told,
    button(`Read ${label(today.reading)} again`, reading, 'link'),
  );
}

function finish(picks) {
  const { id } = phone.read(), { date, reading: { rev } } = today;
  remember({ waiting: { id, date, rev, picks } });
  send();
}

async function send({ quiet } = {}) {
  const mine = begin(quiet);
  const { waiting } = phone.read();
  try {
    await api.done(waiting);
    if (mine !== turn) return;
    busy = false;
    const { date, rev, picks } = waiting;
    remember({ waiting: undefined, finished: { date, rev, first: picks.filter(tries => tries[0] === 0).length, of: picks.length } });
    if (date === today.date) thanks(); else route();
  } catch ({ code }) {
    if (mine !== turn) return;
    const reasons = {
      changed: `${today?.pastor ?? 'Your pastor'} has chosen a new reading for today. Here it is.`,
      'wrong-day': 'It was too late to send your answers for an earlier day. Here is today’s reading.',
      'unknown-person': 'Your name is no longer on the list. Please read, then write your name again.',
    };
    if (!reasons[code]) return notSent();
    busy = false;
    news = reasons[code];
    remember({ waiting: undefined, ...(code === 'unknown-person' && { id: undefined, name: undefined }) });
    load();
  }
}

function notSent() {
  keepTrying(send, 'not sent',
    title('Your answers are saved'),
    el('p', {}, `They haven’t reached ${today?.pastor ?? 'your pastor'} yet, because this phone has no connection. They’ll be sent when you’re back online.`),
    button('Send them now', send),
  );
}

function thanks() {
  const { name, finished: { first, of } } = phone.read(), { pastor, reading: now, next } = today;
  show(
    bigTick(),
    title(`Well done, ${name}`),
    el('p', {}, `${pastor} can see that you’ve read ${label(now)} today. `,
      first === of ? `You got ${all(of, 'question')} right first time.` : first ? `You got ${first} of the ${of} questions right first time.` : `You found the right answer to ${all(of, 'question')}.`),
    next && el('p', {}, 'Tomorrow is ', el('b', {}, label(next)), isApp ? '. Open this app again to read it.' : '. Open the same link to read it.'),
    onMyScreen('plain'),
    demo && top === self && el('a', { class: 'main', href: '/pastor?demo' }, 'Now see the pastor’s page'),
    button(`Read ${label(now)} again`, reading, 'link'),
    button('Someone else is using this phone', () => { remember({ id: undefined, name: undefined, finished: undefined }); reading(); }, 'link'),
  );
}

function trouble(code) {
  const [heading, text] = explain(code);
  const content = [title(heading), el('p', {}, text), button('Try again', load)];
  if (code === 'offline') keepTrying(load, code, ...content); else show(...content);
}

function route() {
  const { finished } = phone.read();
  if (!today.reading) show(title('There’s no reading today'), el('p', {}, `${today.pastor} hasn’t chosen one yet. Please look again later.`));
  else if (finished?.date === today.date && finished.rev === today.reading.rev) thanks();
  else reading();
}

async function load({ quiet } = {}) {
  const mine = begin(quiet);
  try {
    today = await api.today();
    verses = today.reading && await loadChapter(today.reading);
  } catch ({ code }) {
    if (mine === turn) trouble(code ?? 'offline');
    return;
  }
  if (mine !== turn) return;
  loadedAt = Date.now();
  const { name, place } = today.reading ? parts(today.reading) : { name: 'No reading', place: '' };
  drawBoard($('board'), { note: longDay(today.date), rows: [[name, place]] });
  if (phone.read().waiting) await send({ quiet }); else route();
}

// Carry on, and send saved answers, as soon as there is a connection. Show the new day's reading if the page was left open.
addEventListener('online', tryAgain);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (next) tryAgain(); else if (!busy && Date.now() - loadedAt > 10 * 60_000) load();
});
canBeInstalled('/church.webmanifest');
load();
if (demo) demoBar('See the pastor’s page', '/pastor?demo');
