import { today } from '../lib/church.js';
import { reply } from '../lib/http.js';

export const GET = () => reply(() => today());
