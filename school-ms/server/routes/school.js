// Subject enrolment, teaching assignments and timetables.
const router = require('express').Router();
const db = require('../db');
const { fail, allow } = require('../util');

const student = allow('student');
const notStudent = allow('admin', 'teacher', 'staff');

// Present subjects belong to the student's current class; past subjects to classes attended before.
const eligible = (studentId) => db.all(
  `SELECT sub.id, sub.name, c.name AS class_name, c.grade, t.name AS teacher_name, t.email AS teacher_email,
          CASE WHEN sub.class_id = st.class_id THEN 'Present' ELSE 'Past' END AS period,
          EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = st.id AND e.subject_id = sub.id) AS enrolled
   FROM students st
   JOIN student_classes h ON h.student_id = st.id
   JOIN subjects sub ON sub.class_id = h.class_id
   JOIN classes c ON c.id = sub.class_id
   LEFT JOIN teachers t ON t.id = sub.teacher_id
   WHERE st.id = ? ORDER BY c.grade DESC, sub.name`, studentId);

router.get('/my-subjects', student, (req, res) => res.json(eligible(req.user.studentId)));

router.post('/my-subjects/:id', student, (req, res) => {
  if (!eligible(req.user.studentId).some((s) => s.id === Number(req.params.id))) {
    fail(403, 'You can only enrol in your present and past subjects');
  }
  db.run('INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)', req.user.studentId, req.params.id);
  res.status(201).json({ ok: true });
});

router.delete('/my-subjects/:id', student, (req, res) => {
  db.run('DELETE FROM enrollments WHERE student_id = ? AND subject_id = ?', req.user.studentId, req.params.id);
  res.json({ ok: true });
});

router.get('/assignments', notStudent, (req, res) => {
  const subjects = db.all(
    `SELECT s.teacher_id, s.name, c.name AS class_name,
            (SELECT COUNT(*) FROM enrollments e WHERE e.subject_id = s.id) AS enrolled
     FROM subjects s JOIN classes c ON c.id = s.class_id ORDER BY c.grade, c.name, s.name`);
  const leads = db.all('SELECT class_teacher_id, name FROM classes ORDER BY grade, name');
  res.json(db.all('SELECT id, name, email FROM teachers ORDER BY name').map((t) => ({
    ...t,
    class_teacher_of: leads.filter((c) => c.class_teacher_id === t.id).map((c) => c.name),
    subjects: subjects.filter((s) => s.teacher_id === t.id),
  })));
});

// ---- Timetables: Monday to Friday, periods 1 to 8 ----
router.get('/timetable/classes', notStudent, (req, res) =>
  res.json(db.all('SELECT id, name, grade FROM classes ORDER BY grade, name')));

router.get('/timetable', (req, res) => {
  // A student always gets their own class, whatever is requested.
  const classId = req.user.role === 'student'
    ? db.get('SELECT class_id FROM students WHERE id = ?', req.user.studentId)?.class_id
    : req.query.class_id;
  res.json(db.all(
    `SELECT tt.day, tt.period, tt.subject_id, s.name AS subject, t.name AS teacher
     FROM timetable tt JOIN subjects s ON s.id = tt.subject_id LEFT JOIN teachers t ON t.id = s.teacher_id
     WHERE tt.class_id = ?`, classId ?? null));
});

router.put('/timetable', allow('admin'), (req, res) => {
  const [classId, day, period] = [req.body.class_id, req.body.day, req.body.period].map(Number);
  if (!(Number.isInteger(day) && day >= 1 && day <= 5 && Number.isInteger(period) && period >= 1 && period <= 8)) {
    fail(400, 'Choose a day and period');
  }
  if (!req.body.subject_id) {
    db.run('DELETE FROM timetable WHERE class_id = ? AND day = ? AND period = ?', classId, day, period);
    return res.json({ ok: true });
  }
  const subject = db.get('SELECT * FROM subjects WHERE id = ? AND class_id = ?', req.body.subject_id, classId)
    || fail(400, 'That subject is not taught in this class');
  const clash = db.get(
    `SELECT c.name FROM timetable tt JOIN subjects s ON s.id = tt.subject_id JOIN classes c ON c.id = tt.class_id
     WHERE s.teacher_id = ? AND tt.day = ? AND tt.period = ? AND tt.class_id <> ?`,
    subject.teacher_id, day, period, classId);
  if (clash) fail(409, `That teacher is already teaching ${clash.name} in this period`);
  db.run(`INSERT INTO timetable (class_id, day, period, subject_id) VALUES (?, ?, ?, ?)
          ON CONFLICT (class_id, day, period) DO UPDATE SET subject_id = excluded.subject_id`,
  classId, day, period, subject.id);
  res.json({ ok: true });
});

module.exports = router;
