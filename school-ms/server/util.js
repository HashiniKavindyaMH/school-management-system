const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./db');

// Use JWT_SECRET if set; otherwise create a random secret once and reuse it.
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(__dirname, '.jwt-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8');
}
const SECRET = loadSecret();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

// Returns a trimmed required string, or rejects the request.
function text(value, label) {
  const s = String(value ?? '').trim();
  if (!s) fail(400, `${label} is required`);
  return s;
}
const optional = (value) => String(value ?? '').trim() || null;

function hashPassword(password) {
  if (String(password ?? '').length < 8) fail(400, 'Password must be at least 8 characters');
  return bcrypt.hashSync(String(password), 10);
}

const signToken = (user) => jwt.sign({ id: user.id }, SECRET, { expiresIn: '8h' });

// Applicant tokens carry a different field, so they can never act as a user account.
const signApplicant = (applicant) => jwt.sign({ applicant }, SECRET, { expiresIn: '2h' });
function authenticateApplicant(req, res, next) {
  let payload;
  try { payload = jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), SECRET); } catch { fail(401, 'Please sign in again'); }
  req.applicant = (payload.applicant && db.get('SELECT * FROM applicants WHERE id = ?', payload.applicant)) || fail(401, 'Please sign in again');
  next();
}

// Reads the token and reloads the user, so deleted accounts lose access immediately.
function authenticate(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  let payload;
  try { payload = jwt.verify(token, SECRET); } catch { fail(401, 'Please sign in'); }
  const user = payload.id && db.get('SELECT id, username, role FROM users WHERE id = ?', payload.id);
  if (!user) fail(401, 'Please sign in');
  if (user.role === 'teacher') user.teacherId = db.get('SELECT id FROM teachers WHERE user_id = ?', user.id)?.id;
  if (user.role === 'student') user.studentId = db.get('SELECT id FROM students WHERE user_id = ?', user.id)?.id;
  // Read on every request, so a permission change takes effect immediately.
  user.canEditStudents = user.role === 'admin' || (user.role === 'staff'
    && !!db.get('SELECT can_edit_students FROM staff WHERE user_id = ?', user.id)?.can_edit_students);
  req.user = user;
  next();
}

const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : fail(403, 'You do not have permission to do that');

module.exports = { fail, text, optional, hashPassword, signToken, authenticate, allow, signApplicant, authenticateApplicant };
