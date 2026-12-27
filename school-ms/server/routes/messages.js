// Direct messages between users.
const router = require('express').Router();
const db = require('../db');
const { fail, text } = require('../util');

// Every account with the name to show for it.
const DIRECTORY = `
  SELECT u.id, u.role, u.username,
         COALESCE(t.name, f.name, s.name, 'Administrator') AS name
  FROM users u LEFT JOIN teachers t ON t.user_id = u.id
  LEFT JOIN staff f ON f.user_id = u.id LEFT JOIN students s ON s.user_id = u.id`;

// Students may write to teachers and student support (staff), and reply to anyone who wrote to them.
// Everyone else may write to any user.
function contacts(user) {
  const rows = db.all(`SELECT * FROM (${DIRECTORY}) WHERE id <> ? ORDER BY role, name`, user.id);
  if (user.role !== 'student') return rows;
  const wrote = new Set(db.all('SELECT sender_id FROM messages WHERE recipient_id = ?', user.id).map((r) => r.sender_id));
  return rows.filter((r) => r.role === 'teacher' || r.role === 'staff' || wrote.has(r.id));
}

router.get('/messages/contacts', (req, res) => res.json(contacts(req.user).map(({ id, name, role }) => ({ id, name, role }))));

router.get('/messages', (req, res) => res.json(db.all(
  `SELECT m.id, m.sender_id, m.recipient_id, m.subject, m.body, m.created_at, m.read_at,
          m.recipient_id = ? AS incoming,
          COALESCE(a.name, 'Removed user') AS sender, b.name AS recipient
   FROM messages m LEFT JOIN (${DIRECTORY}) a ON a.id = m.sender_id JOIN (${DIRECTORY}) b ON b.id = m.recipient_id
   WHERE m.sender_id = ? OR m.recipient_id = ? ORDER BY m.id DESC`, req.user.id, req.user.id, req.user.id)));

router.get('/messages/unread', (req, res) => res.json(db.get(
  'SELECT COUNT(*) AS count FROM messages WHERE recipient_id = ? AND read_at IS NULL', req.user.id)));

router.post('/messages', (req, res) => {
  const to = contacts(req.user).find((c) => c.id === Number(req.body.recipient_id))
    || fail(403, 'You cannot send a message to that user');
  db.run('INSERT INTO messages (sender_id, recipient_id, subject, body) VALUES (?, ?, ?, ?)',
    req.user.id, to.id, text(req.body.subject, 'Subject').slice(0, 100), text(req.body.body, 'Message').slice(0, 2000));
  res.status(201).json({ ok: true });
});

router.put('/messages/:id/read', (req, res) => {
  const r = db.run(`UPDATE messages SET read_at = COALESCE(read_at, datetime('now')) WHERE id = ? AND recipient_id = ?`,
    req.params.id, req.user.id);
  if (!r.changes) fail(404, 'Message not found');
  res.json({ ok: true });
});

module.exports = router;
