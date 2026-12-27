// Simple in-memory rate limits, enough for a single server.
const failures = new Map();
const WINDOW = 15 * 60 * 1000;

// After 10 wrong passwords for one account, block it for 15 minutes.
function limitFailures(req, res, next) {
  const key = String(req.body?.username ?? req.body?.email ?? '').trim().toLowerCase();
  const now = Date.now();
  const entry = failures.get(key);
  if (entry && now - entry.since > WINDOW) failures.delete(key);
  if ((failures.get(key)?.count ?? 0) >= 10) {
    return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes' });
  }
  res.on('finish', () => {
    if (res.statusCode === 401) {
      if (failures.size > 10000) failures.clear();
      const e = failures.get(key) ?? { count: 0, since: now };
      failures.set(key, { ...e, count: e.count + 1 });
    } else if (res.statusCode === 200) failures.delete(key);
  });
  next();
}

// At most 30 new admission accounts an hour, to slow down spam.
let recent = [];
function limitRegistrations(req, res, next) {
  const now = Date.now();
  recent = recent.filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= 30) return res.status(429).json({ error: 'Too many registrations. Try again later' });
  recent.push(now);
  next();
}

module.exports = { limitFailures, limitRegistrations };
