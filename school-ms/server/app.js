const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { fail, hashPassword, signToken, authenticate } = require('./util');
const { limitFailures, limitRegistrations } = require('./limits');

const app = express();
app.use(express.json());
// Private data must never be cached by a proxy such as Vercel's network.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use(['/api/login', '/api/admission/login'], limitFailures);
app.use('/api/admission/register', limitRegistrations);

app.post('/api/login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  const user = db.get('SELECT * FROM users WHERE username = ?', String(username).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) fail(401, 'Wrong username or password');
  res.json({ token: signToken(user), user: { username: user.username, role: user.role } });
});

const admissions = require('./routes/admissions');
app.use('/api', admissions.open);
const bus = require('./routes/bus');
app.use('/api', bus.open);

app.use('/api', authenticate);

app.put('/api/password', (req, res) => {
  const user = db.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!bcrypt.compareSync(String(req.body.current || ''), user.password_hash)) fail(400, 'Current password is wrong');
  db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(req.body.next), user.id);
  res.json({ ok: true });
});

app.use('/api', require('./routes/people'), require('./routes/exams'), require('./routes/fees'), require('./routes/notifications'),
  require('./routes/messages'), require('./routes/school'), require('./routes/library'),
  require('./routes/study'), admissions.office, bus.signedIn);
app.use('/api', () => fail(404, 'Not found'));

// Serve the built React app, if present.
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (/UNIQUE constraint/.test(err.message)) return res.status(409).json({ error: 'That record already exists' });
  if (/FOREIGN KEY constraint/.test(err.message)) {
    return res.status(409).json({ error: 'This record is used elsewhere (students, subjects, marks or fees), so it cannot be removed' });
  }
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message });
});

module.exports = app;
