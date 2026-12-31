// The church's records, kept in the database.
import { churchOn } from '../public/js/church.js';
import { redis } from './redis.js';

export const { start, today, join, done, board, change, remove } = churchOn(redis);
