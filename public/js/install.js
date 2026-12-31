// Puts the app on the phone's own screen, where it opens like any other app and not inside the browser.
// The app asks by itself as soon as the browser allows it, and one tap opens the phone's own "Install?" question.
// Apple lets no page do that, so an iPhone gets the steps instead, once the person has finished.
import { demo } from './api.js';
import { el, shareIcon, store } from './ui.js';

export const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/.test(navigator.userAgent);
export const isApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const WEEK = 7 * 86_400_000;

let app; // What this page installs: { icon, note, kept }. Empty in the demo, so nobody who tries it ends up with the pastor's real church on their phone.
let question; // The browser's own question. It only comes while the app isn't installed.
let place; // 'reading' or 'finished'. Empty while someone is busy with their name or the questions.
let open = false; // Whether the card is asking, or saying how it went.
let stuck = !('onbeforeinstallprompt' in window); // This browser can't ask, so all it can have is the steps.

const button = (text, click, kind) => el('button', { type: 'button', class: kind, on: { click } }, text);
const card = el('aside', { class: 'ask', 'aria-label': 'Install the app', 'aria-live': 'polite', hidden: true });
const inPage = el('div', { class: 'install', hidden: true }, button('Install the app', () => (question ? install() : ask()), 'plain'));

export function canBeInstalled(name, { manifest = true, note } = {}) {
  if (demo) return;
  if (manifest) document.head.append(el('link', { rel: 'manifest', href: `/${name}.webmanifest` }));
  navigator.serviceWorker?.register('/sw.js').catch(() => { /* the app still works, but only with a connection */ });
  const kept = store(`have-you-read-app-${name}`);
  if (isApp) { kept.write({ installed: true }); return; }
  app = { icon: el('img', { src: `/icons/${name}-192.png`, alt: '', width: 52, height: 52 }), note, kept };
  setTimeout(() => { stuck = true; update(); }, 40_000); // A phone can take half a minute to allow it.
}

// Pages say where the person is, and place the button that stays after "Not now".
export function mayAsk(where) { place = where; if (app) update(); }
export const installButton = () => inPage;

function update() {
  const { installed, notNow: refused = 0 } = app.kept.read();
  const goodMoment = question ? place : iphone && place === 'finished';
  if (goodMoment && !open && !installed && Date.now() - refused > WEEK) { ask(); return; }
  card.hidden = !open || !place;
  inPage.hidden = Boolean(open || installed || !(question || iphone || (android && stuck)));
  document.body.classList.toggle('asking', !card.hidden);
}

function fill(title, text, more) {
  open = true;
  card.replaceChildren(
    el('div', { class: 'what' }, app.icon, el('div', {}, el('h2', {}, title), text && el('p', {}, text)), !text && button('Not now', notNow, 'link')),
    more ?? '');
  if (!card.isConnected) document.body.append(card);
  update();
}

function close() {
  open = false;
  update();
}

function ask() {
  if (!question) { fill('Install the app', null, steps()); return; }
  fill('Install the app', android ? 'It opens straight from your phone screen, without the browser.' : 'It opens in its own window, without the browser.',
    el('div', { class: 'row' }, button('Install', install, 'main'), button('Not now', notNow, 'plain')));
}

function notNow() {
  app.kept.write({ notNow: Date.now() });
  close();
}

async function install() {
  if (!question) return;
  const asking = question;
  question = undefined; // It works only once. If the answer is no, the browser sends a new one.
  asking.prompt();
  const { outcome } = await asking.userChoice;
  if (outcome !== 'accepted') { notNow(); return; }
  app.kept.write({ installed: true });
  fill('Installing…', 'This takes a few seconds.');
  setTimeout(close, 60_000);
}

addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  if (!app) return;
  question = event;
  app.kept.write({ notNow: app.kept.read().notNow });
  if (open) ask(); else update();
});
addEventListener('appinstalled', () => {
  if (!app) return;
  app.kept.write({ installed: true });
  fill('It’s installed', 'Next time, open it from its icon.');
  setTimeout(close, 6000);
});

const steps = () => el('ol', { class: 'steps' }, iphone ? [
  el('li', {}, 'Tap Share ', shareIcon(), '. If you don’t see it, tap the three dots first.'),
  el('li', {}, 'Scroll down and tap ', el('b', {}, 'Add to Home Screen'), ', then ', el('b', {}, 'Add'), '.'),
  app.note && el('li', {}, app.note),
] : [
  el('li', {}, 'Tap the three dots at the top. If you see ', el('b', {}, 'Open in Chrome'), ', tap it, then tap the three dots again.'),
  el('li', {}, 'Tap ', el('b', {}, 'Add to Home screen'), ', then ', el('b', {}, 'Install'), '.'),
]);
