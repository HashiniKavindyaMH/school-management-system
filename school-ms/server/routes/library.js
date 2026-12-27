// Library: books by category, issued to students and returned.
const router = require('express').Router();
const db = require('../db');
const { fail, text, allow } = require('../util');

const librarian = allow('admin', 'staff');
const CATEGORIES = ['Textbooks', 'Fiction', 'Science', 'Mathematics', 'History', 'Languages', 'Reference'];
const OUT = '(SELECT COUNT(*) FROM loans l WHERE l.book_id = b.id AND l.returned_on IS NULL)';

router.get('/library/categories', (req, res) => res.json(CATEGORIES));

router.get('/library/books', (req, res) => res.json(db.all(
  `SELECT b.id, b.title, b.author, b.category, b.copies, b.copies - ${OUT} AS available
   FROM books b ORDER BY b.category, b.title`)));

function bookFields(b) {
  const copies = Number(b.copies);
  if (!CATEGORIES.includes(b.category)) fail(400, 'Choose a category');
  if (!Number.isInteger(copies) || copies < 0) fail(400, 'Enter the number of copies');
  return [text(b.title, 'Title'), text(b.author, 'Author'), b.category, copies];
}

router.post('/library/books', librarian, (req, res) => {
  db.run('INSERT INTO books (title, author, category, copies) VALUES (?, ?, ?, ?)', ...bookFields(req.body));
  res.status(201).json({ ok: true });
});

router.put('/library/books/:id', librarian, (req, res) => {
  const fields = bookFields(req.body);
  const book = db.get(`SELECT ${OUT} AS issued FROM books b WHERE b.id = ?`, req.params.id) || fail(404, 'Book not found');
  if (fields[3] < book.issued) fail(400, `${book.issued} copies are currently issued`);
  db.run('UPDATE books SET title = ?, author = ?, category = ?, copies = ? WHERE id = ?', ...fields, req.params.id);
  res.json({ ok: true });
});

// Books with a loan history cannot be deleted (foreign key).
router.delete('/library/books/:id', librarian, (req, res) => {
  if (!db.run('DELETE FROM books WHERE id = ?', req.params.id).changes) fail(404, 'Book not found');
  res.json({ ok: true });
});

router.get('/library/loans', allow('admin', 'staff', 'student'), (req, res) => {
  const own = req.user.role === 'student';
  res.json(db.all(
    `SELECT l.id, b.title, s.name AS student_name, s.admission_no, l.issued_on, l.due_on, l.returned_on
     FROM loans l JOIN books b ON b.id = l.book_id JOIN students s ON s.id = l.student_id
     ${own ? 'WHERE s.id = ?' : ''} ORDER BY l.returned_on IS NOT NULL, l.due_on`,
    ...(own ? [req.user.studentId] : [])));
});

router.post('/library/loans', librarian, (req, res) => {
  const { book_id, student_id } = req.body;
  const due = String(req.body.due_on ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) fail(400, 'Choose a due date');
  db.transaction(() => {
    const book = db.get(`SELECT b.copies - ${OUT} AS available FROM books b WHERE b.id = ?`, book_id) || fail(404, 'Book not found');
    if (book.available < 1) fail(400, 'No copies are available');
    if (!db.get('SELECT 1 FROM students WHERE id = ?', student_id)) fail(404, 'Student not found');
    // Sri Lanka local date.
    db.run(`INSERT INTO loans (book_id, student_id, issued_on, due_on) VALUES (?, ?, date('now', '+330 minutes'), ?)`,
      book_id, student_id, due);
  });
  res.status(201).json({ ok: true });
});

router.put('/library/loans/:id/return', librarian, (req, res) => {
  const r = db.run(`UPDATE loans SET returned_on = date('now', '+330 minutes') WHERE id = ? AND returned_on IS NULL`, req.params.id);
  if (!r.changes) fail(404, 'Loan not found');
  res.json({ ok: true });
});

module.exports = router;
