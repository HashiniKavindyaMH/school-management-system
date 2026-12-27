// Online admission. Applicants register by email; admin or staff approve them into students.
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { fail, text, optional, hashPassword, signApplicant, authenticateApplicant, allow } = require('../util');

const open = express.Router(); // public and applicant routes
const office = express.Router(); // signed-in admin and staff

const emailOf = (value) => {
  const email = String(value ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) fail(400, 'Enter a valid email address');
  return email;
};
const view = (a) => {
  const { password_hash, ...rest } = a;
  return rest;
};

open.post('/admission/register', (req, res) => {
  const email = emailOf(req.body.email);
  if (db.get('SELECT 1 FROM users WHERE username = ?', email) || db.get('SELECT 1 FROM applicants WHERE email = ?', email)) {
    fail(409, 'That email is already registered. Sign in instead');
  }
  const id = db.run('INSERT INTO applicants (email, password_hash) VALUES (?, ?)', email, hashPassword(req.body.password)).lastInsertRowid;
  res.status(201).json({ token: signApplicant(id) });
});

open.post('/admission/login', (req, res) => {
  const a = db.get('SELECT * FROM applicants WHERE email = ?', String(req.body.email ?? '').trim());
  if (!a || !bcrypt.compareSync(String(req.body.password ?? ''), a.password_hash)) fail(401, 'Wrong email or password');
  res.json({ token: signApplicant(a.id) });
});

open.get('/admission/application', authenticateApplicant, (req, res) => res.json(view(req.applicant)));

open.put('/admission/application', authenticateApplicant, (req, res) => {
  if (['pending', 'approved'].includes(req.applicant.status)) fail(409, 'This application has already been sent');
  const b = req.body;
  const dob = String(b.date_of_birth ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > new Date().toISOString().slice(0, 10)) fail(400, 'Enter a valid date of birth');
  const grade = Number(b.grade);
  if (!Number.isInteger(grade) || grade < 1 || grade > 13) fail(400, 'Choose a grade from 1 to 13');
  if (!['Female', 'Male'].includes(b.gender)) fail(400, 'Choose a gender');
  db.run(
    `UPDATE applicants SET student_name = ?, date_of_birth = ?, gender = ?, grade = ?, guardian_name = ?, guardian_phone = ?,
     address = ?, previous_school = ?, status = 'pending', note = NULL, submitted_at = datetime('now') WHERE id = ?`,
    text(b.student_name, 'Student name'), dob, b.gender, grade, text(b.guardian_name, 'Parent or guardian name'),
    text(b.guardian_phone, 'Phone number'), text(b.address, 'Address'), optional(b.previous_school), req.applicant.id);
  res.json({ ok: true });
});

const officers = allow('admin', 'staff');

office.get('/admissions', officers, (req, res) => res.json(db.all(
  `SELECT * FROM applicants WHERE status <> 'draft' ORDER BY status <> 'pending', submitted_at DESC`).map(view)));

office.get('/admissions/pending', officers, (req, res) =>
  res.json(db.get("SELECT COUNT(*) AS count FROM applicants WHERE status = 'pending'")));

const pending = (id) => db.get("SELECT * FROM applicants WHERE id = ? AND status = 'pending'", id)
  || fail(404, 'This application is not waiting for a decision');

// The student signs in with the application email and the password chosen at registration.
office.post('/admissions/:id/approve', officers, (req, res) => {
  db.transaction(() => {
    const a = pending(req.params.id);
    const cls = db.get('SELECT id FROM classes WHERE id = ? AND grade = ?', req.body.class_id, a.grade)
      || fail(400, `Choose a Grade ${a.grade} class`);
    const userId = db.run("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'student')",
      a.email, a.password_hash).lastInsertRowid;
    const studentId = db.run(
      `INSERT INTO students (user_id, admission_no, name, guardian_name, guardian_phone, class_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      userId, text(req.body.admission_no, 'Admission number'), a.student_name, a.guardian_name, a.guardian_phone, cls.id,
    ).lastInsertRowid;
    db.run("UPDATE applicants SET status = 'approved', student_id = ?, decided_by = ? WHERE id = ?", studentId, req.user.id, a.id);
  });
  res.json({ ok: true });
});

office.post('/admissions/:id/reject', officers, (req, res) => {
  const note = text(req.body.note, 'Reason').slice(0, 500);
  const a = pending(req.params.id);
  db.run("UPDATE applicants SET status = 'rejected', note = ?, decided_by = ? WHERE id = ?", note, req.user.id, a.id);
  res.json({ ok: true });
});

module.exports = { open, office };
