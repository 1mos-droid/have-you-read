// The demo's database: the few Redis commands church.js uses, kept in this browser instead of on the server.
export function browserDb(name, storage = () => localStorage) {
  let spare; // only used if the browser blocks storage
  const load = () => { try { return JSON.parse(spare ?? storage().getItem(name) ?? '{}'); } catch { return {}; } };
  const save = data => { const text = JSON.stringify(data); try { storage().setItem(name, text); } catch { spare = text; } };
  const commands = {
    GET: (data, key) => data[key] ?? null,
    SET: (data, key, value, only) => (only === 'NX' && key in data ? null : ((data[key] = value), 'OK')),
    DEL: (data, key) => Number(delete data[key]),
    HGET: (data, key, field) => data[key]?.[field] ?? null,
    HMGET: (data, key, ...fields) => fields.map(field => data[key]?.[field] ?? null),
    HGETALL: (data, key) => Object.entries(data[key] ?? {}).flat(),
    HSET: (data, key, field, value) => { (data[key] ??= {})[field] = value; return 1; },
    HSETNX: (data, key, field, value) => (field in (data[key] ??= {}) ? 0 : ((data[key][field] = value), 1)),
    HDEL: (data, key, field) => Number(delete data[key]?.[field]),
  };
  return async (...list) => {
    const data = load();
    const results = list.map(([command, ...rest]) => commands[command](data, ...rest));
    save(data);
    return results;
  };
}
