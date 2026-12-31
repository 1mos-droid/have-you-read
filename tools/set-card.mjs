// WhatsApp shows a link's picture only if its full address is given, so this fills it in while Vercel builds the site.
import { readFileSync, writeFileSync } from 'node:fs';

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
for (const page of site ? ['index', 'demo'] : []) {
  const file = `public/${page}.html`;
  writeFileSync(file, readFileSync(file, 'utf8').replace('content="/card.jpg"', `content="https://${site}/card.jpg"`));
}
