// Teachers, staff, students, classes and subjects.
const router = require('express').Router();
const db = require('../db');
const { fail, text, optional, hashPassword, allow } = require('../util');

const admin = allow('admin');
const teaching = allow('admin', 'teacher');
// Who may see student details. A student uses /me and gets only their own record.
const studentViewers = allow('admin', 'teacher', 'staff');
const createUser = (username, password, role) => db.run(
  'INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)',
  text(username, 'Username'), hashPassword(password), role,
).lastInsertRowid;

const found = (result) => (result.changes ? { ok: true } : fail(404, 'Record not found'));
const resetPassword = (table, id, password) => {
  if (password) db.run(`UPDATE users SET password_hash = ? WHERE id = (SELECT user_id FROM ${table} WHERE id = ?)`,
    hashPassword(password), id);
};

const studentEditor = (req, res, next) =>
  req.user.canEditStudents ? next() : fail(403, 'You do not have permission to edit student details');
router.get('/permissions', (req, res) => res.json({ editStudents: req.user.canEditStudents }));

// ---- Teachers ----
router.get('/teachers', admin, (req, res) => res.json(db.all(
  `SELECT t.id, t.name, t.email, t.phone, u.username
   FROM teachers t JOIN users u ON u.id = t.user_id ORDER BY t.name`)));

router.post('/teachers', admin, (req, res) => {
  const b = req.body;
  const id = db.transaction(() => db.run(
    'INSERT INTO teachers (user_id, name, email, phone) VALUES (?, ?, ?, ?)',
    createUser(b.username, b.password, 'teacher'), text(b.name, 'Name'), optional(b.email), optional(b.phone),
  ).lastInsertRowid);
  res.status(201).json({ id });
});

router.put('/teachers/:id', admin, (req, res) => {
  const b = req.body;
  res.json(db.transaction(() => {
    resetPassword('teachers', req.params.id, b.password);
    return found(db.run('UPDATE teachers SET name = ?, email = ?, phone = ? WHERE id = ?',
      text(b.name, 'Name'), optional(b.email), optional(b.phone), req.params.id));
  }));
});

router.delete('/teachers/:id', admin, (req, res) => {
  const row = db.get('SELECT user_id FROM teachers WHERE id = ?', req.params.id) || fail(404, 'Record not found');
  db.transaction(() => {
    db.run('DELETE FROM teachers WHERE id = ?', req.params.id);
    db.run('DELETE FROM users WHERE id = ?', row.user_id);
  });
  res.json({ ok: true });
});

// ---- Office and support staff ----
const flag = (value) => (Number(value) === 1 ? 1 : 0);
router.get('/staff', admin, (req, res) => res.json(db.all(
  `SELECT s.id, s.name, s.job_title, s.phone, s.can_edit_students, u.username
   FROM staff s JOIN users u ON u.id = s.user_id ORDER BY s.name`)));

router.post('/staff', admin, (req, res) => {
  const b = req.body;
  const id = db.transaction(() => db.run(
    'INSERT INTO staff (user_id, name, job_title, phone, can_edit_students) VALUES (?, ?, ?, ?, ?)',
    createUser(b.username, b.password, 'staff'), text(b.name, 'Name'), optional(b.job_title), optional(b.phone), flag(b.can_edit_students),
  ).lastInsertRowid);
  res.status(201).json({ id });
});

router.put('/staff/:id', admin, (req, res) => {
  const b = req.body;
  res.json(db.transaction(() => {
    resetPassword('staff', req.params.id, b.password);
    return found(db.run('UPDATE staff SET name = ?, job_title = ?, phone = ?, can_edit_students = ? WHERE id = ?',
      text(b.name, 'Name'), optional(b.job_title), optional(b.phone), flag(b.can_edit_students), req.params.id));
  }));
});

router.delete('/staff/:id', admin, (req, res) => {
  const row = db.get('SELECT user_id FROM staff WHERE id = ?', req.params.id) || fail(404, 'Record not found');
  db.transaction(() => {
    db.run('DELETE FROM staff WHERE id = ?', req.params.id);
    db.run('DELETE FROM users WHERE id = ?', row.user_id);
  });
  res.json({ ok: true });
});

// ---- Students ----
router.get('/me', allow('student'), (req, res) => res.json(db.get(
  `SELECT s.admission_no, s.name, s.guardian_name, s.guardian_phone, c.name AS class_name
   FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`, req.user.studentId)));

// Teachers only see students of classes they lead or teach in.
const TEACHES = `(c.class_teacher_id = ? OR c.id IN (SELECT class_id FROM subjects WHERE teacher_id = ?))`;

router.get('/students', studentViewers, (req, res) => {
  const mine = req.user.role === 'teacher';
  res.json(db.all(
    `SELECT s.id, s.admission_no, s.name, s.guardian_name, s.guardian_phone, s.class_id,
            c.name AS class_name, c.grade, u.username
     FROM students s JOIN users u ON u.id = s.user_id LEFT JOIN classes c ON c.id = s.class_id
     ${mine ? `WHERE ${TEACHES}` : ''} ORDER BY c.grade, c.name, s.name`,
    ...(mine ? [req.user.teacherId, req.user.teacherId] : [])));
});

const studentFields = (b) => [
  text(b.admission_no, 'Admission number'), text(b.name, 'Name'),
  optional(b.guardian_name), optional(b.guardian_phone), b.class_id || null,
];

router.post('/students', admin, (req, res) => {
  const b = req.body;
  const id = db.transaction(() => db.run(
    `INSERT INTO students (admission_no, name, guardian_name, guardian_phone, class_id, user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    ...studentFields(b), createUser(b.username, b.password, 'student'),
  ).lastInsertRowid);
  res.status(201).json({ id });
});

router.put('/students/:id', studentEditor, (req, res) => {
  res.json(db.transaction(() => {
    // Only an admin may reset passwords, so staff cannot take over a student's login.
    if (req.user.role === 'admin') resetPassword('students', req.params.id, req.body.password);
    return found(db.run(
      `UPDATE students SET admission_no = ?, name = ?, guardian_name = ?, guardian_phone = ?, class_id = ?
       WHERE id = ?`, ...studentFields(req.body), req.params.id));
  }));
});

router.delete('/students/:id', admin, (req, res) => {
  const row = db.get('SELECT user_id FROM students WHERE id = ?', req.params.id) || fail(404, 'Record not found');
  // Foreign keys block this if the student has marks or invoices, which protects the history.
  db.transaction(() => {
    db.run('DELETE FROM students WHERE id = ?', req.params.id);
    db.run('DELETE FROM users WHERE id = ?', row.user_id);
  });
  res.json({ ok: true });
});

// ---- Classes ----
const classViewers = (req, res, next) =>
  req.user.role === 'teacher' || req.user.canEditStudents ? next() : fail(403, 'You do not have permission to do that');
router.get('/classes', classViewers, (req, res) => res.json(db.all(
  `SELECT c.id, c.name, c.grade, c.class_teacher_id, t.name AS teacher_name,
          (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS students
   FROM classes c LEFT JOIN teachers t ON t.id = c.class_teacher_id ORDER BY c.grade, c.name`)));

function classFields(b) {
  const grade = Number(b.grade);
  if (!Number.isInteger(grade) || grade < 1 || grade > 13) fail(400, 'Choose a grade from 1 to 13');
  return [text(b.name, 'Class name'), grade, b.class_teacher_id || null];
}
router.post('/classes', admin, (req, res) => {
  const r = db.run('INSERT INTO classes (name, grade, class_teacher_id) VALUES (?, ?, ?)', ...classFields(req.body));
  res.status(201).json({ id: r.lastInsertRowid });
});
router.put('/classes/:id', admin, (req, res) => res.json(found(db.run(
  'UPDATE classes SET name = ?, grade = ?, class_teacher_id = ? WHERE id = ?', ...classFields(req.body), req.params.id))));
router.delete('/classes/:id', admin, (req, res) =>
  res.json(found(db.run('DELETE FROM classes WHERE id = ?', req.params.id))));

// ---- Subjects ----
router.get('/subjects', teaching, (req, res) => {
  const mine = req.user.role === 'teacher';
  res.json(db.all(
    `SELECT s.id, s.name, s.class_id, s.teacher_id, c.name AS class_name, t.name AS teacher_name, t.email AS teacher_email
     FROM subjects s JOIN classes c ON c.id = s.class_id LEFT JOIN teachers t ON t.id = s.teacher_id
     ${mine ? 'WHERE s.teacher_id = ?' : ''} ORDER BY c.name, s.name`,
    ...(mine ? [req.user.teacherId] : [])));
});

router.post('/subjects', admin, (req, res) => {
  const r = db.run('INSERT INTO subjects (name, class_id, teacher_id) VALUES (?, ?, ?)',
    text(req.body.name, 'Subject name'), text(req.body.class_id, 'Class'), req.body.teacher_id || null);
  res.status(201).json({ id: r.lastInsertRowid });
});
// A subject keeps its class once created, so old report cards stay correct.
router.put('/subjects/:id', admin, (req, res) => {
  const teacher = req.body.teacher_id || null;
  const clash = db.get(
    `SELECT 1 FROM timetable a JOIN timetable b ON b.day = a.day AND b.period = a.period AND b.class_id <> a.class_id
     JOIN subjects s ON s.id = b.subject_id WHERE a.subject_id = ? AND s.teacher_id = ?`, req.params.id, teacher);
  if (clash) fail(409, 'That teacher already has a class at one of these timetable periods');
  res.json(found(db.run('UPDATE subjects SET name = ?, teacher_id = ? WHERE id = ?',
    text(req.body.name, 'Subject name'), teacher, req.params.id)));
});
router.delete('/subjects/:id', admin, (req, res) =>
  res.json(found(db.run('DELETE FROM subjects WHERE id = ?', req.params.id))));

module.exports = router;
