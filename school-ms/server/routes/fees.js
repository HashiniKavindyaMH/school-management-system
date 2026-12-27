// Invoices and payments.
const router = require('express').Router();
const db = require('../db');
const { fail, text, allow } = require('../util');

const METHODS = ['Cash', 'Bank transfer', 'Card', 'Cheque'];

function toCents(value) {
  const cents = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) fail(400, 'Enter an amount greater than zero');
  return cents;
}
function isoDate(value, label) {
  const s = String(value ?? '');
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    fail(400, `${label} must be a valid date`);
  }
  return s;
}

router.get('/invoices', allow('admin', 'student'), (req, res) => {
  const own = req.user.role === 'student';
  res.json(db.all(
    `SELECT i.id, i.title, i.amount_cents, i.due_date, s.name AS student_name, s.admission_no,
            COALESCE((SELECT SUM(amount_cents) FROM payments p WHERE p.invoice_id = i.id), 0) AS paid_cents
     FROM invoices i JOIN students s ON s.id = i.student_id
     ${own ? 'WHERE s.id = ?' : ''} ORDER BY i.due_date DESC, i.id DESC`,
    ...(own ? [req.user.studentId] : [])));
});

// Creates one invoice per student in the chosen class.
router.post('/invoices', allow('admin'), (req, res) => {
  const title = text(req.body.title, 'Title');
  const cents = toCents(req.body.amount);
  const due = isoDate(req.body.due_date, 'Due date');
  const students = db.all('SELECT id FROM students WHERE class_id = ?', text(req.body.class_id, 'Class'));
  if (!students.length) fail(400, 'That class has no students');

  const created = db.transaction(() => students.filter((s) => {
    // Skip duplicates so a double click does not bill a family twice.
    if (db.get('SELECT 1 FROM invoices WHERE student_id = ? AND title = ? AND due_date = ?', s.id, title, due)) return false;
    db.run('INSERT INTO invoices (student_id, title, amount_cents, due_date) VALUES (?, ?, ?, ?)', s.id, title, cents, due);
    return true;
  }).length);
  res.status(201).json({ created });
});

router.get('/invoices/:id/payments', allow('admin', 'student'), (req, res) => {
  const invoice = db.get('SELECT student_id FROM invoices WHERE id = ?', req.params.id) || fail(404, 'Invoice not found');
  if (req.user.role === 'student' && invoice.student_id !== req.user.studentId) fail(404, 'Invoice not found');
  res.json(db.all('SELECT * FROM payments WHERE invoice_id = ? ORDER BY id', req.params.id));
});

router.post('/invoices/:id/payments', allow('admin'), (req, res) => {
  const cents = toCents(req.body.amount);
  const paidOn = isoDate(req.body.paid_on, 'Payment date');
  if (!METHODS.includes(req.body.method)) fail(400, 'Choose a payment method');
  const id = db.transaction(() => {
    const invoice = db.get(
      `SELECT amount_cents - COALESCE((SELECT SUM(amount_cents) FROM payments WHERE invoice_id = invoices.id), 0) AS balance
       FROM invoices WHERE id = ?`, req.params.id) || fail(404, 'Invoice not found');
    if (cents > invoice.balance) fail(400, 'Payment is more than the balance due');
    return db.run('INSERT INTO payments (invoice_id, amount_cents, method, paid_on) VALUES (?, ?, ?, ?)',
      req.params.id, cents, req.body.method, paidOn).lastInsertRowid;
  });
  res.status(201).json({ id });
});

module.exports = router;
