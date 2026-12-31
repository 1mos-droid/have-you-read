// The page for anyone who wants to try the app without joining the pastor's real church.
const frames = document.querySelectorAll('iframe');
const wide = matchMedia('(min-width: 820px)');
const open = () => { if (wide.matches) for (const frame of frames) frame.src ||= frame.dataset.src; };
wide.addEventListener('change', open);
open();

document.getElementById('again').addEventListener('click', ({ currentTarget }) => {
  try { for (const name of ['have-you-read-demo', 'have-you-read-demo-phone']) localStorage.removeItem(name); } catch { /* nothing was kept */ }
  for (const frame of frames) if (frame.src) frame.contentWindow.location.reload();
  currentTarget.textContent = 'Done. The demo has started again.';
  setTimeout(() => { currentTarget.textContent = 'Start the demo again'; }, 3000);
});
