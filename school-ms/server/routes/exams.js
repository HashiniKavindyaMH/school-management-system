// Exams, mark entry and report cards.
const router = require('express').Router();
const db = require('../db');
const { fail, text, allow } = require('../util');

// Sri Lankan O/L style grades. Change these to match your school.
const grade = (score) => (score >= 75 ? 'A' : score >= 65 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'S' : 'W');

router.get('/exams', (req, res) => {
  const where = req.user.role === 'student' ? 'WHERE published = 1' : '';
  res.json(db.all(`SELECT * FROM exams ${where} ORDER BY year DESC, id DESC`));
});

router.post('/exams', allow('admin'), (req, res) => {
  const year = Number(req.body.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) fail(400, 'Enter a valid year');
  const r = db.run('INSERT INTO exams (name, year) VALUES (?, ?)', text(req.body.name, 'Exam name'), year);
  res.status(201).json({ id: r.lastInsertRowid });
});

router.put('/exams/:id/publish', allow('admin'), (req, res) => {
  const r = db.run('UPDATE exams SET published = ? WHERE id = ?', req.body.published ? 1 : 0, req.params.id);
  if (!r.changes) fail(404, 'Exam not found');
  res.json({ ok: true });
});

function subjectFor(user, subjectId) {
  const subject = db.get('SELECT * FROM subjects WHERE id = ?', subjectId) || fail(404, 'Subject not found');
  if (user.role === 'teacher' && subject.teacher_id !== user.teacherId) fail(403, 'You do not teach this subject');
  return subject;
}

router.get('/marks', allow('admin', 'teacher'), (req, res) => {
  const subject = subjectFor(req.user, req.query.subject_id);
  res.json(db.all(
    `SELECT s.id AS student_id, s.admission_no, s.name, m.score
     FROM students s LEFT JOIN marks m ON m.student_id = s.id AND m.subject_id = ? AND m.exam_id = ?
     WHERE s.class_id = ? ORDER BY s.name`,
    subject.id, req.query.exam_id, subject.class_id));
});

router.put('/marks', allow('admin', 'teacher'), (req, res) => {
  const { exam_id, subject_id, marks } = req.body;
  const subject = subjectFor(req.user, subject_id);
  const exam = db.get('SELECT * FROM exams WHERE id = ?', exam_id) || fail(404, 'Exam not found');
  if (exam.published && req.user.role !== 'admin') fail(403, 'Results are published. Ask an admin to unpublish first');
  if (!Array.isArray(marks)) fail(400, 'No marks sent');

  db.transaction(() => {
    for (const { student_id, score } of marks) {
      if (!db.get('SELECT 1 FROM students WHERE id = ? AND class_id = ?', student_id, subject.class_id)) {
        fail(400, 'A student is not in this class');
      }
      if (score === '' || score === null) {
        db.run('DELETE FROM marks WHERE exam_id = ? AND student_id = ? AND subject_id = ?', exam.id, student_id, subject.id);
        continue;
      }
      const n = Number(score);
      if (!(n >= 0 && n <= 100)) fail(400, 'Marks must be between 0 and 100');
      db.run(
        `INSERT INTO marks (exam_id, student_id, subject_id, score) VALUES (?, ?, ?, ?)
         ON CONFLICT (exam_id, student_id, subject_id) DO UPDATE SET score = excluded.score`,
        exam.id, student_id, subject.id, n);
    }
  });
  res.json({ ok: true });
});

router.get('/report-card', allow('admin', 'teacher', 'student'), (req, res) => {
  const { user } = req;
  const studentId = user.role === 'student' ? user.studentId : Number(req.query.student_id);
  const student = db.get('SELECT id, name, admission_no, class_id FROM students WHERE id = ?', studentId)
    || fail(404, 'Student not found');
  const exam = db.get('SELECT * FROM exams WHERE id = ?', req.query.exam_id) || fail(404, 'Exam not found');
  if (user.role === 'student' && !exam.published) fail(403, 'Results are not published yet');

  // Use the class the marks were earned in, which may differ from the current class.
  const sat = db.get(
    `SELECT s.class_id FROM marks m JOIN subjects s ON s.id = m.subject_id
     WHERE m.exam_id = ? AND m.student_id = ? LIMIT 1`, exam.id, student.id);
  const classId = sat?.class_id ?? student.class_id;

  // A class teacher may view the whole report card; subject teachers enter marks only.
  if (user.role === 'teacher' && !db.get('SELECT 1 FROM classes WHERE id = ? AND class_teacher_id = ?', classId, user.teacherId)) {
    fail(403, 'Only the class teacher or an admin can view this report card');
  }

  const subjects = db.all(
    `SELECT s.name, m.score FROM subjects s
     LEFT JOIN marks m ON m.subject_id = s.id AND m.exam_id = ? AND m.student_id = ?
     WHERE s.class_id = ? ORDER BY s.name`, exam.id, student.id, classId)
    .map((r) => ({ ...r, grade: r.score === null ? null : grade(r.score) }));

  const scored = subjects.filter((s) => s.score !== null);
  const total = scored.reduce((sum, s) => sum + s.score, 0);
  const complete = subjects.length > 0 && scored.length === subjects.length;

  // Rank only students with a mark in every subject, so totals are comparable.
  const totals = db.all(
    `SELECT m.student_id, SUM(m.score) AS total FROM marks m JOIN subjects s ON s.id = m.subject_id
     WHERE m.exam_id = ? AND s.class_id = ? GROUP BY m.student_id HAVING COUNT(*) = ?`,
    exam.id, classId, subjects.length);

  res.json({
    student: { name: student.name, admission_no: student.admission_no },
    class_name: db.get('SELECT name FROM classes WHERE id = ?', classId)?.name ?? null,
    exam: { name: exam.name, year: exam.year },
    subjects,
    total,
    average: scored.length ? Math.round((total / scored.length) * 10) / 10 : null,
    rank: complete ? totals.filter((t) => t.total > total).length + 1 : null,
    ranked_students: totals.length,
  });
});

module.exports = router;
