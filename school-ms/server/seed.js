// Loads demo data into an empty database. Demo passwords are for testing only.
const db = require('./db');
const { hashPassword } = require('./util');

// Also adds the demo staff login to a database created by an earlier version.
function seedStaff() {
  if (db.get("SELECT 1 FROM users WHERE role = 'staff' OR username = 'staff'")) return;
  db.transaction(() => {
    const id = db.run("INSERT INTO users (username, password_hash, role) VALUES ('staff', ?, 'staff')",
      hashPassword('Staff@123')).lastInsertRowid;
    db.run("INSERT INTO staff (user_id, name, job_title) VALUES (?, 'Sunil Bandara', 'Office clerk')", id);
  });
}

// Demo data for grades, past subjects, timetable and library. Runs once, on demo databases only.
function seedSchool() {
  if (db.get('SELECT 1 FROM books')) return;
  const current = db.get("SELECT id FROM classes WHERE name = 'Grade 10-A'");
  if (!current || !db.get("SELECT 1 FROM students WHERE admission_no = 'S001'")) return;
  db.transaction(() => {
    db.run("INSERT OR IGNORE INTO classes (name, grade) VALUES ('Grade 9-A', 9)");
    const past = db.get("SELECT id FROM classes WHERE name = 'Grade 9-A'").id;
    for (const name of ['Mathematics', 'Science']) {
      db.run(`INSERT OR IGNORE INTO subjects (name, class_id, teacher_id)
              SELECT name, ?, teacher_id FROM subjects WHERE class_id = ? AND name = ?`, past, current.id, name);
    }
    db.run('INSERT OR IGNORE INTO student_classes SELECT id, ? FROM students WHERE class_id = ?', past, current.id);
    const subjects = db.all('SELECT id FROM subjects WHERE class_id = ? ORDER BY id', current.id);
    for (let day = 1; day <= 5; day++) {
      subjects.forEach((_, i) => db.run('INSERT OR IGNORE INTO timetable (class_id, day, period, subject_id) VALUES (?, ?, ?, ?)',
        current.id, day, i + 1, subjects[(i + day - 1) % subjects.length].id));
    }
    for (const book of [['Mathematics Grade 10', 'Educational Publications Department', 'Textbooks', 20],
      ['Madol Doova', 'Martin Wickramasinghe', 'Fiction', 5], ['A Brief History of Time', 'Stephen Hawking', 'Science', 2]]) {
      db.run('INSERT INTO books (title, author, category, copies) VALUES (?, ?, ?, ?)', ...book);
    }
  });
}

// A Grade 1 demo student with subjects, exam marks and an assignment. Demo databases only.
function seedGradeOne() {
  if (!db.get("SELECT 1 FROM students WHERE admission_no = 'S001'")) return;
  if (db.get("SELECT 1 FROM classes WHERE name = 'Grade 1-A'") || db.get("SELECT 1 FROM users WHERE username = 'grade1'")) return;
  if (db.get("SELECT 1 FROM students WHERE admission_no = 'S101'")) return;
  const teacher = db.get("SELECT t.id FROM teachers t JOIN users u ON u.id = t.user_id WHERE u.username = 'teacher'")?.id ?? null;
  const exam = db.get("SELECT id FROM exams WHERE name = 'Third Term Test' AND year = 2026")?.id;
  db.transaction(() => {
    const insert = (sql, ...p) => db.run(sql, ...p).lastInsertRowid;
    const classId = insert("INSERT INTO classes (name, grade, class_teacher_id) VALUES ('Grade 1-A', 1, ?)", teacher);
    const userId = insert("INSERT INTO users (username, password_hash, role) VALUES ('grade1', ?, 'student')", hashPassword('Student@123'));
    const id = insert("INSERT INTO students (user_id, admission_no, name, class_id) VALUES (?, 'S101', 'Sahan Kumara', ?)", userId, classId);
    ['English', 'Environment', 'Mathematics', 'Sinhala'].forEach((name, i) => {
      const subject = insert('INSERT INTO subjects (name, class_id, teacher_id) VALUES (?, ?, ?)', name, classId, teacher);
      if (exam) db.run('INSERT INTO marks (exam_id, student_id, subject_id, score) VALUES (?, ?, ?, ?)', exam, id, subject, [78, 85, 92, 70][i]);
      if (name === 'English') db.run('INSERT INTO homework (subject_id, title, details, due_date) VALUES (?, ?, ?, ?)',
        subject, 'My family', 'Write three sentences about your family.', '2027-01-15');
    });
  });
}

// Sample bus routes for demo databases.
function seedBus() {
  if (db.get('SELECT 1 FROM bus_routes') || !db.get("SELECT 1 FROM students WHERE admission_no = 'S001'")) return;
  for (const route of [
    ['Route 1 - Peradeniya', 'Peradeniya, Getambe, School', '06:45', '14:15', 3500, 40],
    ['Route 2 - Katugastota', 'Katugastota, Mahaiyawa, School', '06:40', '14:15', 3500, 40],
    ['Route 3 - Tennekumbura', 'Tennekumbura, Lewella, School', '06:50', '14:15', 3000, 30],
  ]) db.run('INSERT INTO bus_routes (name, stops, pickup_time, dropoff_time, monthly_fee, seats) VALUES (?, ?, ?, ?, ?, ?)', ...route);
}

function seed() {
  if (db.get('SELECT 1 FROM users')) {
    seedStaff();
    seedSchool();
    seedGradeOne();
    seedBus();
    return false;
  }
  const user = (name, pass, role) =>
    db.run('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)', name, hashPassword(pass), role).lastInsertRowid;
  const insert = (sql, ...p) => db.run(sql, ...p).lastInsertRowid;

  db.transaction(() => {
    user('admin', 'Admin@123', 'admin');
    const [nimal, kumari] = [
      ['teacher', 'Nimal Perera', 'nimal@example.com'],
      ['teacher2', 'Kumari Silva', 'kumari@example.com'],
    ].map(([u, name, email]) => insert('INSERT INTO teachers (user_id, name, email) VALUES (?, ?, ?)',
      user(u, 'Teacher@123', 'teacher'), name, email));

    const classId = insert('INSERT INTO classes (name, grade, class_teacher_id) VALUES (?, ?, ?)', 'Grade 10-A', 10, nimal);
    const subjects = [['Mathematics', nimal], ['Science', kumari], ['English', kumari]].map(([name, t]) =>
      insert('INSERT INTO subjects (name, class_id, teacher_id) VALUES (?, ?, ?)', name, classId, t));
    const examId = insert('INSERT INTO exams (name, year, published) VALUES (?, ?, 1)', 'Third Term Test', 2026);

    [['student', 'S001', 'Amaya Fernando', [82, 74, 68]],
     ['student2', 'S002', 'Kasun Jayasuriya', [61, 88, 55]],
     ['student3', 'S003', 'Dilini Wickramasinghe', [91, 79, 85]]].forEach(([u, adm, name, scores], i) => {
      const id = insert('INSERT INTO students (user_id, admission_no, name, class_id) VALUES (?, ?, ?, ?)',
        user(u, 'Student@123', 'student'), adm, name, classId);
      scores.forEach((score, j) =>
        db.run('INSERT INTO marks (exam_id, student_id, subject_id, score) VALUES (?, ?, ?, ?)', examId, id, subjects[j], score));
      const invoice = insert('INSERT INTO invoices (student_id, title, amount_cents, due_date) VALUES (?, ?, ?, ?)',
        id, 'Facilities fee 2027', 500000, '2027-01-31');
      if (i === 0) insert('INSERT INTO payments (invoice_id, amount_cents, method, paid_on) VALUES (?, ?, ?, ?)',
        invoice, 200000, 'Cash', '2026-12-20');
    });
  });
  seedStaff();
  seedSchool();
  seedGradeOne();
  seedBus();
  return true;
}

if (require.main === module) console.log(seed() ? 'Demo data loaded.' : 'Database already has data; kept it.');
module.exports = seed;
