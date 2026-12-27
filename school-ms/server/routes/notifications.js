// In-app notifications. Recipients are fixed at the moment of sending.
const router = require('express').Router();
const db = require('../db');
const { fail, text, allow } = require('../util');

const senders = allow('admin', 'teacher');
const ROLES = { teachers: 'teacher', staff: 'staff', students: 'student' };

// A teacher's classes are those they lead or teach a subject in.
const teacherClasses = (teacherId) => db.all(
  `SELECT id, name FROM classes WHERE class_teacher_id = ?
   OR id IN (SELECT class_id FROM subjects WHERE teacher_id = ?) ORDER BY name`, teacherId, teacherId);

function audienceList(user) {
  if (user.role === 'teacher') {
    return teacherClasses(user.teacherId).map((c) => ({ value: `class:${c.id}`, label: `Students of ${c.name}` }));
  }
  return [
    { value: 'all', label: 'Everyone' },
    { value: 'teachers', label: 'All teachers' },
    { value: 'staff', label: 'All staff' },
    { value: 'students', label: 'All students' },
    ...db.all('SELECT id, name FROM classes ORDER BY name').map((c) => ({ value: `class:${c.id}`, label: `Students of ${c.name}` })),
  ];
}

function recipients(audience) {
  if (audience === 'all') return db.all('SELECT id FROM users');
  if (ROLES[audience]) return db.all('SELECT id FROM users WHERE role = ?', ROLES[audience]);
  return db.all('SELECT user_id AS id FROM students WHERE class_id = ?', audience.slice('class:'.length));
}

router.get('/notifications', (req, res) => res.json(db.all(
  `SELECT n.id, n.title, n.message, n.created_at, r.read_at, COALESCE(u.username, 'Removed user') AS sender
   FROM notification_recipients r JOIN notifications n ON n.id = r.notification_id
   LEFT JOIN users u ON u.id = n.sender_id
   WHERE r.user_id = ? ORDER BY n.id DESC`, req.user.id)));

router.get('/notifications/unread', (req, res) => res.json(db.get(
  'SELECT COUNT(*) AS count FROM notification_recipients WHERE user_id = ? AND read_at IS NULL', req.user.id)));

router.put('/notifications/:id/read', (req, res) => {
  const r = db.run(
    `UPDATE notification_recipients SET read_at = COALESCE(read_at, datetime('now'))
     WHERE notification_id = ? AND user_id = ?`, req.params.id, req.user.id);
  if (!r.changes) fail(404, 'Notification not found');
  res.json({ ok: true });
});

router.get('/notifications/audiences', senders, (req, res) => res.json(audienceList(req.user)));

router.get('/notifications/sent', senders, (req, res) => res.json(db.all(
  `SELECT n.id, n.title, n.audience, n.created_at, COUNT(r.user_id) AS total, COUNT(r.read_at) AS read_count
   FROM notifications n LEFT JOIN notification_recipients r ON r.notification_id = n.id
   WHERE n.sender_id = ? GROUP BY n.id ORDER BY n.id DESC`, req.user.id)));

router.post('/notifications', senders, (req, res) => {
  const title = text(req.body.title, 'Title').slice(0, 100);
  const message = text(req.body.message, 'Message').slice(0, 2000);
  const chosen = audienceList(req.user).find((a) => a.value === req.body.audience)
    || fail(403, 'Choose an audience you are allowed to send to');
  const users = recipients(chosen.value).filter((u) => u.id !== req.user.id);
  if (!users.length) fail(400, 'There is nobody in that audience');

  db.transaction(() => {
    const id = db.run('INSERT INTO notifications (sender_id, audience, title, message) VALUES (?, ?, ?, ?)',
      req.user.id, chosen.label, title, message).lastInsertRowid;
    for (const u of users) db.run('INSERT INTO notification_recipients (notification_id, user_id) VALUES (?, ?)', id, u.id);
  });
  res.status(201).json({ sent: users.length });
});

// Withdraw a notification: the sender or an admin.
router.delete('/notifications/:id', senders, (req, res) => {
  const row = db.get('SELECT sender_id FROM notifications WHERE id = ?', req.params.id) || fail(404, 'Notification not found');
  if (req.user.role !== 'admin' && row.sender_id !== req.user.id) fail(403, 'You can only delete your own notifications');
  db.run('DELETE FROM notifications WHERE id = ?', req.params.id);
  res.json({ ok: true });
});

module.exports = router;
