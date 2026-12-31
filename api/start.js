import { start } from '../lib/church.js';
import { bodyOf, reply } from '../lib/http.js';

export const POST = request => reply(async () => start(await bodyOf(request)));
