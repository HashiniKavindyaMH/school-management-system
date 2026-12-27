# Web-based School Management System

React (Vite) frontend, Node.js and Express REST API, SQLite database.

## Run it

You need **Node.js 22.13 or newer** (check with `node -v`). In the project folder:

```bash
npm run setup   # install, build the frontend, load demo data
npm start       # open http://localhost:4000
npm test        # API tests
```

An "ExperimentalWarning: SQLite" message from Node is expected.

For development with live reload, run `npm start` in one terminal and
`npm run dev --prefix client` in another, then open the address Vite prints.

## Deploy: Railway (backend) and Vercel (frontend)

**Railway:** new project from the GitHub repo. Set Root Directory to `/server`,
add a volume mounted at `/data`, and set these variables:
`DB_FILE=/data/school.db`, `JWT_SECRET=<long random text>`, and either
`ADMIN_PASSWORD=<strong password>` (empty system) or `SEED_DEMO=true` (demo data
with the public passwords below). Generate a domain under Networking.

**Vercel:** put the Railway domain into `client/vercel.json`, commit and push.
Import the repo, set Root Directory to `client`, and deploy.

## Demo accounts

| Role    | Username | Password    |
|---------|----------|-------------|
| Admin   | admin    | Admin@123   |
| Teacher | teacher  | Teacher@123 |
| Staff   | staff    | Staff@123   |
| Student | student  | Student@123 |

Also `teacher2`, `student2` and `student3`. These are for testing only.
To start again with fresh data, stop the server, delete `server/school.db`
and run `npm run seed --prefix server`.

## Notifications

Admins send to everyone, one role or one class. Teachers send to the students of
their own classes. Everyone has an inbox with an unread count (checked every 30
seconds). The sender sees how many have read each message and can delete it.
Messages appear inside the app only; no email or SMS is sent.

## Messages

Admin, teachers and staff can message any user. Students can message teachers and
student support (staff), and reply to anyone who has written to them. Messages
stay inside the app; subject pages also show each teacher's email address.

## Grades, subjects and timetable

- Each class has a grade from 1 to 13; the Students page can be filtered by grade.
- Students enrol in subjects of their present class and classes they attended
  before. The system records each class a student is placed in.
- **Teacher assignments** shows each teacher's classes, subjects and enrolments.
- Timetables run Monday to Friday, 8 periods. A teacher cannot be double-booked.
- Enrolment does not change mark sheets or report cards, which follow the class.

## Home page and school bus

The front page shows the school banner, pictures, bus routes, contact details and
a map. **Put your real school name, address, phone and map location in
`client/src/site.js`**, then run `npm run setup` again. The values shipped are
samples. To use photos, copy them into `client/public/images` and update the file
names in the same file. Admin and staff manage routes on **School bus**; students
join one route. Fees shown for the bus are information only (bill them in **Fees**).

## Online admission

1. On the sign-in page, a parent or new student clicks **Apply for admission**,
   registers with an email and password, and sends the form.
2. Admin or staff open **Admissions**, check it, then approve (choosing a class
   and admission number) or reject with a reason.
3. After approval, the same email and password work on the sign-in page.

One email is one student. No email is sent and addresses are not verified:
applicants sign in to the admission page to check the result.

## Grade view and assignments

The view is arranged as Student → Grade → Subject → Exams and Assignments.
Students open **My grade**; admin and teachers open **Grade view**. Teachers add
homework on **Set assignments**, and students type and submit their answers.
The Grade 1 demo login is `grade1` / `Student@123`.

## Library

Books are grouped into categories. Admin and staff add books, issue them to
students and record returns. Students see the catalogue and their own loans.

## Who can see student details

Admin (manage), staff (view all; edit only with permission), teachers (view their own classes). A student
sees only their own, on **My details**. Staff cannot see fees or report cards.
Admin creates staff logins on the **Staff** page and can set **Can edit student
details** to Yes for each person. That allows editing names, admission numbers,
class and guardian details, but not adding, deleting or changing passwords.

## Features and permissions

| Feature | Admin | Teacher | Student |
|---|---|---|---|
| Teachers, classes, subjects | Manage | View classes and own subjects | – |
| Students | Manage | View own classes | – |
| Exams | Create, publish | – | See published |
| Marks | All subjects | Own subjects, until published | – |
| Report cards | All | Own class (class teacher) | Own, once published |
| Fees | Invoice, record payments | – | View own |

## Structure

```
server/  app.js (login, errors)  db.js (schema)  util.js (auth, validation)
         routes/people.js  routes/exams.js  routes/fees.js
client/  src/main.jsx (routing, login)  src/pages/  src/styles.css
```

## Database

```mermaid
erDiagram
  users ||--o| teachers : "signs in as"
  users ||--o| students : "signs in as"
  users ||--o| staff : "signs in as"
  teachers |o--o{ classes : "class teacher"
  teachers |o--o{ subjects : teaches
  classes |o--o{ students : contains
  classes ||--o{ subjects : has
  exams ||--o{ marks : has
  students ||--o{ marks : earns
  subjects ||--o{ marks : for
  students ||--o{ invoices : billed
  invoices ||--o{ payments : "paid by"
  users |o--o{ notifications : sends
  notifications ||--o{ notification_recipients : "delivered as"
  users ||--o{ notification_recipients : receives
  users |o--o{ messages : sends
  users ||--o{ messages : receives
  students ||--o{ student_classes : attended
  students ||--o{ enrollments : has
  subjects ||--o{ enrollments : for
  classes ||--o{ timetable : has
  subjects ||--o{ timetable : scheduled
  books ||--o{ loans : lent
  students ||--o{ loans : borrows
  subjects ||--o{ homework : has
  homework ||--o{ submissions : receives
  students ||--o{ submissions : sends
  students |o--o| applicants : "admitted from"
  bus_routes ||--o{ bus_riders : carries
  students ||--o| bus_riders : rides
```

## Design decisions

- Passwords are hashed with bcrypt; sign-in uses 8-hour JSON Web Tokens.
- Permissions are checked on the server, not only hidden in the menu.
- Money is stored as whole cents.
- Records with marks or fees cannot be deleted, so history is kept.
- Class rank only includes students with marks in every subject.
- Grades: A 75+, B 65+, C 55+, S 35+, W below 35 (edit in `routes/exams.js`).

## Limits and future work

Not included: attendance, archiving of leavers, editing or reversing
payments and invoices, year-end promotion history, and login rate limiting.
Before using it with real student data, add HTTPS, rate limiting and backups,
and do not load the demo accounts.
