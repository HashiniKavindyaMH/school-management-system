// Student -> grade -> subject -> exams and assignments, and the homework behind it.
const router = require('express').Router();
const db = require('../db');
const { fail, text, allow } = require('../util');

const teaching = allow('admin', 'teacher');
const student = allow('student');

// Teachers see students in classes they lead or teach.
function visibleStudents(user) {
  const mine = user.role === 'teacher';
  return db.all(
    `SELECT s.id, s.name, s.admission_no, c.grade, c.name AS class_name
     FROM students s JOIN classes c ON c.id = s.class_id
     ${mine ? 'WHERE c.class_teacher_id = ? OR c.id IN (SELECT class_id FROM subjects WHERE teacher_id = ?)' : ''}
     ORDER BY c.grade, c.name, s.name`, ...(mine ? [user.teacherId, user.teacherId] : []));
}

router.get('/study/students', teaching, (req, res) => res.json(visibleStudents(req.user)));

router.get('/study', allow('admin', 'teacher', 'student'), (req, res) => {
  const { user } = req;
  const id = user.role === 'student' ? user.studentId : Number(req.query.student_id);
  if (user.role === 'teacher' && !visibleStudents(user).some((s) => s.id === id)) fail(403, 'This student is not in your classes');
  const who = db.get('SELECT id, name, admission_no, class_id FROM students WHERE id = ?', id) || fail(404, 'Student not found');
  const classes = db.all(
    `SELECT c.id, c.name, c.grade, c.class_teacher_id FROM student_classes h JOIN classes c ON c.id = h.class_id
     WHERE h.student_id = ? ORDER BY c.grade DESC, c.name`, id);

  const grades = classes.map((c) => {
    let subjects = db.all(
      `SELECT sub.id, sub.name, sub.teacher_id, t.name AS teacher FROM subjects sub
       LEFT JOIN teachers t ON t.id = sub.teacher_id WHERE sub.class_id = ? ORDER BY sub.name`, c.id);
    // A subject teacher sees their own subjects; the class teacher sees all of them.
    if (user.role === 'teacher' && c.class_teacher_id !== user.teacherId) {
      subjects = subjects.filter((s) => s.teacher_id === user.teacherId);
    }
    return {
      class_id: c.id, class_name: c.name, grade: c.grade, present: c.id === who.class_id,
      subjects: subjects.map((s) => ({
        id: s.id, name: s.name, teacher: s.teacher,
        exams: db.all(
          `SELECT e.id, e.name, e.year, m.score FROM marks m JOIN exams e ON e.id = m.exam_id
           WHERE m.student_id = ? AND m.subject_id = ? ${user.role === 'student' ? 'AND e.published = 1' : ''}
           ORDER BY e.year DESC, e.id DESC`, id, s.id),
        assignments: db.all(
          `SELECT h.id, h.title, h.details, h.due_date, a.answer, a.submitted_at FROM homework h
           LEFT JOIN submissions a ON a.homework_id = h.id AND a.student_id = ?
           WHERE h.subject_id = ? ORDER BY h.due_date DESC, h.id DESC`, id, s.id),
      })),
    };
  }).filter((g) => g.subjects.length);

  res.json({ student: { name: who.name, admission_no: who.admission_no }, grades });
});

function ownSubject(user, subjectId) {
  const subject = db.get('SELECT * FROM subjects WHERE id = ?', subjectId) || fail(404, 'Subject not found');
  if (user.role === 'teacher' && subject.teacher_id !== user.teacherId) fail(403, 'You do not teach this subject');
  return subject;
}

router.get('/homework', teaching, (req, res) => {
  const subject = ownSubject(req.user, req.query.subject_id);
  const answers = db.all(
    `SELECT a.homework_id, a.answer, a.submitted_at, s.name, s.admission_no FROM submissions a
     JOIN students s ON s.id = a.student_id JOIN homework h ON h.id = a.homework_id
     WHERE h.subject_id = ? ORDER BY s.name`, subject.id);
  res.json(db.all('SELECT * FROM homework WHERE subject_id = ? ORDER BY due_date DESC, id DESC', subject.id)
    .map((h) => ({ ...h, submissions: answers.filter((a) => a.homework_id === h.id) })));
});

router.post('/homework', teaching, (req, res) => {
  const subject = ownSubject(req.user, req.body.subject_id);
  const due = String(req.body.due_date ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) fail(400, 'Choose a due date');
  db.run('INSERT INTO homework (subject_id, title, details, due_date) VALUES (?, ?, ?, ?)',
    subject.id, text(req.body.title, 'Title').slice(0, 100), text(req.body.details, 'Details').slice(0, 2000), due);
  res.status(201).json({ ok: true });
});

router.delete('/homework/:id', teaching, (req, res) => {
  const row = db.get('SELECT subject_id FROM homework WHERE id = ?', req.params.id) || fail(404, 'Assignment not found');
  ownSubject(req.user, row.subject_id);
  db.run('DELETE FROM homework WHERE id = ?', req.params.id);
  res.json({ ok: true });
});

// Students answer assignments of their present class; sending again replaces the answer.
router.put('/homework/:id/submit', student, (req, res) => {
  const ok = db.get(
    `SELECT 1 FROM homework h JOIN subjects sub ON sub.id = h.subject_id
     JOIN students s ON s.class_id = sub.class_id WHERE h.id = ? AND s.id = ?`, req.params.id, req.user.studentId);
  if (!ok) fail(404, 'Assignment not found');
  db.run(`INSERT INTO submissions (homework_id, student_id, answer) VALUES (?, ?, ?)
          ON CONFLICT (homework_id, student_id) DO UPDATE SET answer = excluded.answer, submitted_at = datetime('now')`,
  req.params.id, req.user.studentId, text(req.body.answer, 'Answer').slice(0, 4000));
  res.json({ ok: true });
});

module.exports = router;
