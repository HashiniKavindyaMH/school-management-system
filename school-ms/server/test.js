// API tests against a throwaway in-memory database. Run with: npm test
process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert');
const app = require('./app');
require('./seed')();

let server, base;
const tokens = {};
async function call(who, method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${tokens[who]}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
  for (const [name, password] of [['admin', 'Admin@123'], ['teacher', 'Teacher@123'], ['student', 'Student@123'], ['staff', 'Staff@123']]) {
    tokens[name] = (await call(null, 'POST', '/login', { username: name, password })).body.token;
  }
});
test.after(() => server.close());

test('sign-in is required and passwords are checked', async () => {
  assert.equal((await call(null, 'GET', '/students')).status, 401);
  assert.equal((await call(null, 'POST', '/login', { username: 'admin', password: 'nope' })).status, 401);
});

test('roles are enforced', async () => {
  assert.equal((await call('student', 'GET', '/students')).status, 403);
  assert.equal((await call('teacher', 'POST', '/classes', { name: 'X' })).status, 403);
  // Teacher does not teach subject 2 (Science).
  assert.equal((await call('teacher', 'GET', '/marks?exam_id=1&subject_id=2')).status, 403);
});

test('admin can add, edit and remove a student', async () => {
  const student = { username: 'new1', password: 'Password1', admission_no: 'S100', name: 'New Pupil', class_id: 1 };
  const created = await call('admin', 'POST', '/students', student);
  assert.equal(created.status, 201);
  assert.equal((await call('admin', 'POST', '/students', student)).status, 409);
  assert.equal((await call('admin', 'PUT', `/students/${created.body.id}`, { ...student, name: 'Renamed', password: '' })).status, 200);
  assert.equal((await call('admin', 'DELETE', `/students/${created.body.id}`)).status, 200);
});

test('records with history cannot be deleted', async () => {
  assert.equal((await call('admin', 'DELETE', '/students/1')).status, 409);
});

test('report card totals, grades and rank', async () => {
  const { body } = await call('student', 'GET', '/report-card?exam_id=1&student_id=3');
  assert.equal(body.student.admission_no, 'S001', 'a student only ever gets their own card');
  assert.equal(body.total, 224);
  assert.equal(body.average, 74.7);
  assert.equal(body.rank, 2);
  assert.deepEqual(body.subjects.map((s) => s.grade), ['B', 'A', 'B']);
});

test('marks are validated and locked once published', async () => {
  const send = (who, score) => call(who, 'PUT', '/marks', { exam_id: 1, subject_id: 1, marks: [{ student_id: 1, score }] });
  assert.equal((await send('teacher', 90)).status, 403);
  assert.equal((await send('admin', 101)).status, 400);
});

test('payments cannot exceed the balance', async () => {
  const pay = (amount) => call('admin', 'POST', '/invoices/1/payments', { amount, method: 'Cash', paid_on: '2026-12-27' });
  assert.equal((await pay(3000.01)).status, 400);
  assert.equal((await pay(3000)).status, 201);
  assert.equal((await pay(1)).status, 400);
});

test('billing a class twice does not duplicate invoices', async () => {
  const fee = { class_id: 1, title: 'Sports fee', amount: 1000, due_date: '2027-02-15' };
  assert.equal((await call('admin', 'POST', '/invoices', fee)).body.created, 3);
  assert.equal((await call('admin', 'POST', '/invoices', fee)).body.created, 0);
});

test('student details are visible to staff, and students see only their own', async () => {
  assert.equal((await call('staff', 'GET', '/students')).body.length, 4);
  assert.equal((await call('staff', 'DELETE', '/students/1')).status, 403);
  assert.equal((await call('staff', 'GET', '/invoices')).status, 403);
  assert.equal((await call('staff', 'GET', '/report-card?exam_id=1&student_id=1')).status, 403);
  assert.equal((await call('student', 'GET', '/me')).body.admission_no, 'S001');
  assert.equal((await call('student', 'GET', '/students')).status, 403);
});

test('admin can create a staff login', async () => {
  const body = { username: 'clerk2', password: 'Password1', name: 'Second Clerk' };
  assert.equal((await call('staff', 'POST', '/staff', body)).status, 403);
  assert.equal((await call('admin', 'POST', '/staff', body)).status, 201);
  assert.equal((await call(null, 'POST', '/login', { username: 'clerk2', password: 'Password1' })).body.user.role, 'staff');
});

test('staff can edit students only with permission', async () => {
  const student = { admission_no: 'S001', name: 'Amaya Fernando', guardian_name: 'Mrs Fernando', class_id: 1, password: 'Hijacked1' };
  const clerk = (await call('admin', 'GET', '/staff')).body.find((s) => s.username === 'staff');
  const grant = (value) => call('admin', 'PUT', `/staff/${clerk.id}`, { ...clerk, can_edit_students: value });

  assert.equal((await call('staff', 'PUT', '/students/1', student)).status, 403);
  await grant(1);
  assert.equal((await call('staff', 'PUT', '/students/1', student)).status, 200);
  assert.equal((await call('staff', 'DELETE', '/students/1')).status, 403);
  assert.equal((await call('staff', 'POST', '/students', student)).status, 403);
  assert.equal((await call(null, 'POST', '/login', { username: 'student', password: 'Student@123' })).status, 200,
    'staff cannot change a student password');
  await grant(0);
  assert.equal((await call('staff', 'PUT', '/students/1', student)).status, 403);
});

test('notifications reach the right people and track reading', async () => {
  const note = { audience: 'class:1', title: 'Holiday', message: 'School is closed on Monday' };
  assert.equal((await call('student', 'POST', '/notifications', note)).status, 403);
  assert.equal((await call('teacher', 'POST', '/notifications', { ...note, audience: 'all' })).status, 403);
  assert.equal((await call('teacher', 'POST', '/notifications', note)).body.sent, 3);
  assert.equal((await call('student', 'GET', '/notifications/unread')).body.count, 1);
  assert.equal((await call('staff', 'GET', '/notifications')).body.length, 0);
  const [item] = (await call('student', 'GET', '/notifications')).body;
  assert.equal((await call('staff', 'PUT', `/notifications/${item.id}/read`)).status, 404);
  await call('student', 'PUT', `/notifications/${item.id}/read`);
  assert.equal((await call('student', 'GET', '/notifications/unread')).body.count, 0);
  assert.equal((await call('teacher', 'GET', '/notifications/sent')).body[0].read_count, 1);
  assert.equal((await call('admin', 'DELETE', `/notifications/${item.id}`)).status, 200);
  assert.equal((await call('student', 'GET', '/notifications')).body.length, 0);
});

test('students message only teachers and support, or reply', async () => {
  const contacts = (await call('student', 'GET', '/messages/contacts')).body;
  assert.ok(contacts.length && contacts.every((c) => c.role === 'teacher' || c.role === 'staff'));
  const all = (await call('staff', 'GET', '/messages/contacts')).body;
  const other = all.find((c) => c.role === 'student');
  const msg = { subject: 'Help', body: 'Hello' };
  assert.equal((await call('student', 'POST', '/messages', { ...msg, recipient_id: other.id })).status, 403);
  assert.equal((await call('student', 'POST', '/messages', { ...msg, recipient_id: contacts[0].id })).status, 201);
  assert.equal((await call('teacher', 'POST', '/messages', { ...msg, recipient_id: other.id })).status, 201);
  assert.equal((await call('admin', 'GET', '/messages')).body.length, 0, 'messages are private');
});

test('enrolment is limited to present and past subjects', async () => {
  const mine = (await call('student', 'GET', '/my-subjects')).body;
  assert.deepEqual([...new Set(mine.map((s) => s.period))].sort(), ['Past', 'Present']);
  assert.ok(mine.every((s) => s.teacher_email));
  assert.equal((await call('student', 'POST', `/my-subjects/${mine[0].id}`)).status, 201);
  const future = await call('admin', 'POST', '/classes', { name: 'Grade 11-A', grade: 11 });
  const subject = await call('admin', 'POST', '/subjects', { name: 'Commerce', class_id: future.body.id });
  assert.equal((await call('student', 'POST', `/my-subjects/${subject.body.id}`)).status, 403);
});

test('timetable prevents a teacher being in two classes at once', async () => {
  // Monday period 1 is already Mathematics for Grade 10-A, taught by the same teacher.
  const past = (await call('admin', 'GET', '/subjects')).body.find((s) => s.class_name === 'Grade 9-A' && s.name === 'Mathematics');
  const slot = { class_id: past.class_id, day: 1, period: 1, subject_id: past.id };
  assert.equal((await call('admin', 'PUT', '/timetable', slot)).status, 409);
  assert.equal((await call('admin', 'PUT', '/timetable', { ...slot, period: 8 })).status, 200);
  assert.equal((await call('teacher', 'PUT', '/timetable', slot)).status, 403);
});

test('library cannot issue more copies than it has', async () => {
  const book = (await call('staff', 'GET', '/library/books')).body.find((b) => b.copies === 2);
  const issue = () => call('staff', 'POST', '/library/loans', { book_id: book.id, student_id: 1, due_on: '2027-01-15' });
  assert.equal((await issue()).status, 201);
  assert.equal((await issue()).status, 201);
  assert.equal((await issue()).status, 400);
  assert.equal((await call('student', 'GET', '/library/loans')).body.length, 2);
  assert.equal((await call('teacher', 'GET', '/library/loans')).status, 403);
});

test('grade view groups subjects, exams and assignments for each student', async () => {
  tokens.grade1 = (await call(null, 'POST', '/login', { username: 'grade1', password: 'Student@123' })).body.token;
  const view = (await call('grade1', 'GET', '/study?student_id=1')).body;
  assert.equal(view.student.admission_no, 'S101', 'students only see themselves');
  assert.equal(view.grades[0].grade, 1);
  assert.equal(view.grades[0].subjects.length, 4);
  const english = view.grades[0].subjects.find((s) => s.name === 'English');
  assert.equal(english.exams[0].score, 78);
  const [work] = english.assignments;
  assert.equal((await call('student', 'PUT', `/homework/${work.id}/submit`, { answer: 'x' })).status, 404);
  assert.equal((await call('grade1', 'PUT', `/homework/${work.id}/submit`, { answer: 'I have a sister.' })).status, 200);
  assert.equal((await call('teacher', 'GET', `/homework?subject_id=${english.id}`)).body[0].submissions.length, 1);
  assert.equal((await call('staff', 'GET', '/study?student_id=1')).status, 403);
});

test('admission: apply by email, staff approve, then sign in as a student', async () => {
  const account = { email: 'parent@example.com', password: 'Parent@123' };
  tokens.parent = (await call(null, 'POST', '/admission/register', account)).body.token;
  assert.equal((await call('parent', 'GET', '/students')).status, 401, 'applicants cannot use the school system');
  assert.equal((await call('student', 'GET', '/admission/application')).status, 401);
  const form = { student_name: 'New Child', date_of_birth: '2020-03-01', gender: 'Female', grade: 1,
    guardian_name: 'A Parent', guardian_phone: '0770000000', address: 'Kandy' };
  assert.equal((await call('parent', 'PUT', '/admission/application', form)).status, 200);
  assert.equal((await call('parent', 'PUT', '/admission/application', form)).status, 409);
  assert.equal((await call('teacher', 'GET', '/admissions')).status, 403);
  const [item] = (await call('staff', 'GET', '/admissions')).body;
  assert.equal(item.password_hash, undefined);
  assert.equal((await call(null, 'POST', '/login', { username: account.email, password: account.password })).status, 401);
  const classes = (await call('staff', 'GET', '/timetable/classes')).body;
  const approve = (grade) => call('staff', 'POST', `/admissions/${item.id}/approve`,
    { admission_no: 'A-1', class_id: classes.find((c) => c.grade === grade).id });
  assert.equal((await approve(10)).status, 400);
  assert.equal((await approve(1)).status, 200);
  const signedIn = await call(null, 'POST', '/login', { username: account.email, password: account.password });
  assert.equal(signedIn.body.user.role, 'student');
});

test('bus service: public list, joining and seat limit', async () => {
  const list = (await call(null, 'GET', '/public/bus')).body;
  assert.equal(list.length, 3);
  assert.equal(list[0].driver_phone, undefined);
  const route = { name: 'Tiny', stops: 'A, B', pickup_time: '06:30', dropoff_time: '14:00', monthly_fee: 1000, seats: 1, driver_phone: '0771111111' };
  assert.equal((await call('teacher', 'POST', '/bus', route)).status, 403);
  assert.equal((await call('staff', 'POST', '/bus', route)).status, 201);
  const { id } = (await call('student', 'GET', '/bus')).body.find((r) => r.name === 'Tiny');
  assert.equal((await call('student', 'POST', `/bus/${id}/join`)).status, 200);
  assert.equal((await call('grade1', 'POST', `/bus/${id}/join`)).status, 400);
  assert.equal((await call('student', 'GET', '/bus')).body.find((r) => r.id === id).driver_phone, '0771111111');
  assert.equal((await call('grade1', 'GET', '/bus')).body.find((r) => r.id === id).driver_phone, null);
});

test('repeated wrong passwords are blocked and API replies are not cached', async () => {
  const attempt = () => call(null, 'POST', '/login', { username: 'teacher2', password: 'wrong' });
  for (let i = 0; i < 10; i++) assert.equal((await attempt()).status, 401);
  assert.equal((await attempt()).status, 429);
  assert.equal((await fetch(`${base}/health`)).headers.get('cache-control'), 'no-store');
});
