// Puts the app on the phone's own screen, where it opens like any other app and not inside the browser.
import { demo } from './api.js';
import { el, shareIcon, store } from './ui.js';

export const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const onPhone = iphone || /Android/.test(navigator.userAgent);
export const isApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const app = store('have-you-read-app');

// Not in the demo, so that nobody who tries it ends up with the pastor's real church on their phone.
export function canBeInstalled(manifest) {
  if (demo) return;
  if (manifest) document.head.append(el('link', { rel: 'manifest', href: manifest }));
  if (isApp) app.write({ installed: true });
  navigator.serviceWorker?.register('/sw.js').catch(() => { /* the app still works, but only with a connection */ });
}

// Android's own question ("Install this app?") waits here until the button is pressed. It only comes while the app isn't on the phone.
// If it hasn't come, and always on an iPhone, the button shows the steps instead.
let question;
addEventListener('beforeinstallprompt', event => { event.preventDefault(); question = event; app.write({}); });
addEventListener('appinstalled', () => {
  app.write({ installed: true });
  for (const box of document.querySelectorAll('.install')) box.replaceChildren(el('p', {}, 'Done. Next time, open it from your phone screen.'));
});

const steps = note => el('ol', { class: 'look steps' }, iphone ? [
  el('li', {}, 'Tap Share ', shareIcon(), '. If you don’t see it, tap the three dots first.'),
  el('li', {}, 'Scroll down and tap ', el('b', {}, 'Add to Home Screen'), ', then ', el('b', {}, 'Add'), '.'),
  note && el('li', {}, note),
] : [
  el('li', {}, 'Tap the three dots at the top. If you see ', el('b', {}, 'Open in Chrome'), ', tap it, then tap the three dots again.'),
  el('li', {}, 'Tap ', el('b', {}, 'Add to Home screen'), ', then ', el('b', {}, 'Install'), '.'),
]);

export function offer(text, { kind = 'link', iphoneNote } = {}) {
  if (demo || isApp || !onPhone || app.read().installed) return null;
  const box = el('div', { class: 'install', 'aria-live': 'polite' }, el('button', { type: 'button', class: kind, on: { click() {
    if (question) { question.prompt(); question = undefined; return; }
    box.replaceChildren(steps(iphoneNote));
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } } }, text));
  return box;
}
