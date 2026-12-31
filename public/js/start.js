// Used once: makes the pastor's private page and gives out the two links.
import { api } from './api.js';
import { $, copy, drawBoard, el, explain, store, whatsapp } from './ui.js';

const page = $('page');
const show = (...content) => { page.replaceChildren(...content); page.removeAttribute('aria-busy'); page.querySelector('h2')?.focus(); };
const title = text => el('h2', { tabindex: -1 }, text);
const link = (text, href, kind = 'main') => el('a', { class: kind, href, target: '_blank', rel: 'noopener' }, text);
const copier = (text, address) => el('button', { type: 'button', class: 'plain', on: { click: event => copy(address, event.currentTarget) } }, text);

function form() {
  const input = el('input', { id: 'pastor', maxlength: 40, required: true, autocomplete: 'off', autocapitalize: 'words' });
  const trouble = el('p', { class: 'trouble', role: 'alert' });
  const submit = el('button', { class: 'main' }, 'Make the pastor’s page');
  show(title('Set up your church'), el('p', {}, 'You only do this once.'),
    el('form', { on: { submit: async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const { key } = await api.start({ pastor: input.value, zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        store('have-you-read-pastor').write({ key });
        links(key);
      } catch ({ code }) {
        if (code === 'already-started') return already();
        trouble.textContent = code === 'no-name' ? 'Please write a name.' : explain(code).join('. ');
        submit.disabled = false;
      }
    } } },
      el('label', { for: 'pastor' }, 'What does the church call the pastor? For example: Pastor James'), input, trouble, submit));
}

function links(key) {
  const mine = `${location.origin}/pastor#${key}`, church = `${location.origin}/`;
  show(title('It’s ready'),
    el('section', { class: 'private' },
      el('h2', {}, '1. The pastor’s private link'),
      el('p', {}, 'This opens the list of who has read. It’s shown only once, so send it to the pastor now. Don’t post it in the group.'),
      link('Send it to the pastor on WhatsApp', whatsapp(`Your private page, where you can see who has read. Please keep this link to yourself: ${mine}`)),
      el('div', { class: 'row' }, copier('Copy it', mine), link('Open the page', mine, 'plain'))),
    el('section', { class: 'private' },
      el('h2', {}, '2. The church’s link'),
      el('p', {}, 'Everyone uses this one, every day. The pastor can also send it from the private page.'),
      el('div', { class: 'row' }, copier('Copy it', church), link('Open the page', church, 'plain'))));
}

const already = () => show(title('Your church is already set up'),
  el('p', {}, 'Open the private link that was made the first time. If it’s lost, the README explains how to make a new one.'),
  link('Open the church’s page', '/'));

async function check() {
  page.setAttribute('aria-busy', 'true');
  try { await api.today(); already(); } catch ({ code }) {
    if (code === 'not-started') return form();
    const [heading, text] = explain(code);
    show(title(heading), el('p', {}, text), el('button', { type: 'button', class: 'main', on: { click: check } }, 'Try again'));
  }
}
drawBoard($('board'), { note: '', rows: [] });
check();
