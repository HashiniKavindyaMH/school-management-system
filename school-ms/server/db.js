// SQLite through Node's built-in driver, so there is no database server to install.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, 'school.db'));

db.exec(`
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','teacher','student','staff'))
);
CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT
);
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  name TEXT NOT NULL,
  job_title TEXT,
  phone TEXT,
  can_edit_students INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  grade INTEGER,
  class_teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  admission_no TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  guardian_name TEXT,
  guardian_phone TEXT,
  class_id INTEGER REFERENCES classes(id)
);
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  class_id INTEGER NOT NULL REFERENCES classes(id),
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  UNIQUE (class_id, name)
);
CREATE TABLE IF NOT EXISTS exams (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  year INTEGER NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  UNIQUE (name, year)
);
CREATE TABLE IF NOT EXISTS marks (
  exam_id INTEGER NOT NULL REFERENCES exams(id),
  student_id INTEGER NOT NULL REFERENCES students(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  score REAL NOT NULL CHECK (score BETWEEN 0 AND 100),
  PRIMARY KEY (exam_id, student_id, subject_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  audience TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS notification_recipients (
  notification_id INTEGER NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT,
  PRIMARY KEY (notification_id, user_id)
);
CREATE TABLE IF NOT EXISTS student_classes (
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  PRIMARY KEY (student_id, class_id)
);
CREATE TABLE IF NOT EXISTS enrollments (
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  PRIMARY KEY (student_id, subject_id)
);
CREATE TABLE IF NOT EXISTS timetable (
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day INTEGER NOT NULL CHECK (day BETWEEN 1 AND 5),
  period INTEGER NOT NULL CHECK (period BETWEEN 1 AND 8),
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  PRIMARY KEY (class_id, day, period)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
);
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  category TEXT NOT NULL,
  copies INTEGER NOT NULL CHECK (copies >= 0),
  UNIQUE (title, author)
);
CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id),
  student_id INTEGER NOT NULL REFERENCES students(id),
  issued_on TEXT NOT NULL,
  due_on TEXT NOT NULL,
  returned_on TEXT
);
CREATE TABLE IF NOT EXISTS homework (
  id INTEGER PRIMARY KEY,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  due_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS submissions (
  homework_id INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  answer TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (homework_id, student_id)
);
CREATE TABLE IF NOT EXISTS applicants (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','approved','rejected')),
  student_name TEXT,
  date_of_birth TEXT,
  gender TEXT,
  grade INTEGER,
  guardian_name TEXT,
  guardian_phone TEXT,
  address TEXT,
  previous_school TEXT,
  note TEXT,
  submitted_at TEXT,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS bus_routes (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  stops TEXT NOT NULL,
  pickup_time TEXT NOT NULL,
  dropoff_time TEXT NOT NULL,
  monthly_fee REAL NOT NULL CHECK (monthly_fee >= 0),
  seats INTEGER NOT NULL CHECK (seats > 0),
  driver_name TEXT,
  driver_phone TEXT
);
CREATE TABLE IF NOT EXISTS bus_riders (
  student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  route_id INTEGER NOT NULL REFERENCES bus_routes(id) ON DELETE CASCADE
);
-- Money is stored in cents to avoid floating point errors.
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id),
  title TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  due_date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  method TEXT NOT NULL,
  paid_on TEXT NOT NULL
);
`);

// Upgrade databases made before the staff role existed, keeping all data.
if (!db.prepare("SELECT sql FROM sqlite_master WHERE name = 'users'").get().sql.includes("'staff'")) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN;
    CREATE TABLE users_new (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','teacher','student','staff'))
    );
    INSERT INTO users_new SELECT * FROM users;
    DROP TABLE users;
    ALTER TABLE users_new RENAME TO users;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

// Add the staff permission column to databases made before it existed.
if (!db.prepare('PRAGMA table_info(staff)').all().some((c) => c.name === 'can_edit_students')) {
  db.exec('ALTER TABLE staff ADD COLUMN can_edit_students INTEGER NOT NULL DEFAULT 0');
}

// Add grades to classes made before they existed, reading the number from names like "Grade 10-A".
if (!db.prepare('PRAGMA table_info(classes)').all().some((c) => c.name === 'grade')) {
  db.exec('ALTER TABLE classes ADD COLUMN grade INTEGER');
  for (const c of db.prepare('SELECT id, name FROM classes').all()) {
    const n = Number(c.name.match(/\d+/)?.[0]);
    if (n >= 1 && n <= 13) db.prepare('UPDATE classes SET grade = ? WHERE id = ?').run(n, c.id);
  }
}
// Keep a history of the classes each student has attended.
db.exec(`
  INSERT OR IGNORE INTO student_classes SELECT id, class_id FROM students WHERE class_id IS NOT NULL;
  CREATE TRIGGER IF NOT EXISTS student_class_added AFTER INSERT ON students WHEN NEW.class_id IS NOT NULL
    BEGIN INSERT OR IGNORE INTO student_classes VALUES (NEW.id, NEW.class_id); END;
  CREATE TRIGGER IF NOT EXISTS student_class_moved AFTER UPDATE OF class_id ON students WHEN NEW.class_id IS NOT NULL
    BEGIN INSERT OR IGNORE INTO student_classes VALUES (NEW.id, NEW.class_id); END;
`);

function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

module.exports = {
  transaction,
  all: (sql, ...p) => db.prepare(sql).all(...p),
  get: (sql, ...p) => db.prepare(sql).get(...p),
  run: (sql, ...p) => db.prepare(sql).run(...p),
};
