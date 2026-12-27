# Web-based School Management System: project report

Dec 27, 2026

## Introduction and objectives

The School Management System is a web application that keeps a school’s people, classes, exams, fees and daily communication in one place. It was built as a course project and is deployed online.

The objectives are to:

- Manage student, teacher, staff, class and subject records.
- Record exam marks and produce report cards.
- Track fees and payments.
- Give each user only the access their role needs.
- Support school life online: admission, messages, timetable, library, homework and school bus.

## Users and requirements

Four roles sign in; applicants use a separate email account until they are approved.

| User | Main tasks |
| --- | --- |
| Admin | Manage all records, publish exams, bill fees, record payments, set timetables, approve admissions |
| Teacher | Enter marks, set homework, see their own students, send notifications and messages |
| Staff | View student details (edit only with permission), run the library and bus service, approve admissions |
| Student | View own details, report cards and fees, enrol in subjects, submit homework, message teachers and staff, join a bus |
| Applicant | Register by email, fill in the admission form, follow its status |

### Functional requirements

1. People and classes: student, teacher, staff, class (grades 1–13) and subject records, with search.
2. Exams: mark entry, publishing and report cards with totals, grades and rank.
3. Fees: invoices per student or class, and payments that cannot exceed the balance.
4. Communication: notifications with read tracking, and direct messages.
5. Study: subject enrolment, timetable, homework and a grade-by-grade view.
6. Services: library loans, school bus routes and online admission.
7. A public home page with school details and bus routes.

### Non-functional requirements

- Passwords are stored as bcrypt hashes; sign-in tokens expire after 8 hours.
- Every API route checks the user’s role on the server.
- 10 wrong passwords block an account for 15 minutes.
- A timetable cannot place one teacher in two classes at once.

## System design and database

The system has three layers: a React web client, a Node.js and Express REST API, and a SQLite database. The client calls the API under `/api`, and the API checks the sign-in token and role before reading or writing data.

```mermaid
erDiagram
    users ||--o| teachers : "signs in as"
    users ||--o| staff : "signs in as"
    users ||--o| students : "signs in as"
    teachers ||--o{ subjects : teaches
    classes ||--o{ subjects : has
    classes ||--o{ students : contains
    students }o--o{ subjects : "enrolled in"
    students ||--o{ marks : gets
    exams ||--o{ marks : includes
    students ||--o{ invoices : billed
    invoices ||--o{ payments : "paid by"
```

The diagram shows the main tables. The rest support these features:

| Feature | Tables |
| --- | --- |
| Enrolment and class history | enrollments, student\_classes |
| Timetable and homework | timetable, homework, submissions |
| Notifications and messages | notifications, notification\_recipients, messages |
| Library | books, loans |
| School bus | bus\_routes, bus\_riders |
| Online admission | applicants |

## Implementation

| Part | Technology |
| --- | --- |
| Frontend | React 19, React Router, built with Vite |
| Backend | Node.js 22.13 or newer, Express 5 |
| Database | SQLite through Node’s built-in `node:sqlite` module |
| Sign-in | JSON Web Tokens and bcrypt password hashing |

- The server code is split by feature: people, exams, fees, messages, notifications, school, study, library, admissions and bus.
- Money is stored in cents to avoid rounding errors.
- Report card grades are A (75 and above), B (65+), C (55+), S (35+) and W (below 35).
- The database upgrades older versions on start without losing data.

## Testing

All 20 automated API tests passed on the final version. Run them with `npm test`.

| No. | Test case (expected behaviour) | Result |
| --- | --- | --- |
| 1 | Sign-in is required and passwords are checked | Pass |
| 2 | Roles are enforced | Pass |
| 3 | Admin can add, edit and remove a student | Pass |
| 4 | Records with history cannot be deleted | Pass |
| 5 | Report card shows totals, grades and rank | Pass |
| 6 | Marks are validated and locked once published | Pass |
| 7 | Payments cannot exceed the balance | Pass |
| 8 | Billing a class twice does not duplicate invoices | Pass |
| 9 | Staff see student details; students see only their own | Pass |
| 10 | Admin can create a staff login | Pass |
| 11 | Staff can edit students only with permission | Pass |
| 12 | Notifications reach the right people and track reading | Pass |
| 13 | Students message only teachers and support, or reply | Pass |
| 14 | Enrolment is limited to present and past subjects | Pass |
| 15 | Timetable stops a teacher being in two classes at once | Pass |
| 16 | Library cannot issue more copies than it has | Pass |
| 17 | Grade view groups subjects, exams and assignments per student | Pass |
| 18 | Admission: apply by email, staff approve, sign in as student | Pass |
| 19 | Bus: public list, joining and seat limit | Pass |
| 20 | Repeated wrong passwords are blocked; API replies are not cached | Pass |

The main screens, including admission, search and bus joining, were also checked in a browser during development.

## Deployment and links

The code is on GitHub, the backend runs on Render and the frontend on Vercel. Vercel forwards `/api` requests to the Render server.

| Item | Link |
| --- | --- |
| Source code | [github.com/HashiniKavindyaMH/school-management-system](https://github.com/HashiniKavindyaMH/school-management-system) |
| Backend API | [school-management-system-dhvs.onrender.com](https://school-management-system-dhvs.onrender.com) |
| Website | [https://school-management-system-zeta-ivory.vercel.app](https://school-management-system-zeta-ivory.vercel.app) |

### Demo accounts

| Role | Username | Password |
| --- | --- | --- |
| Admin | admin | Admin@123 |
| Teacher | teacher | Teacher@123 |
| Staff | staff | Staff@123 |
| Student | student | Student@123 |

On Render’s free plan the server sleeps after 15 minutes without visits. The first visit afterwards is slow, and the data returns to the demo set.

## Limitations and future work

**Current limitations**

- There is no attendance recording.
- Demo passwords are public, so the live site must not hold real student data.
- Data is not kept permanently on the free hosting plan.
- The system sends no email or SMS, and applicant email addresses are not verified.
- Applicants cannot reset a forgotten password.
- Homework answers are text only.
- The school name and contact details on the home page are sample values.

**Future work**

- Add attendance and attendance reports.
- Move to a hosted database with backups.
- Add email verification, password reset and notification emails.
- Allow file uploads for homework.
