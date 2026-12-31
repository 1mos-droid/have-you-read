import { join } from '../lib/church.js';
import { bodyOf, reply } from '../lib/http.js';

export const POST = request => reply(async () => join(await bodyOf(request)));
