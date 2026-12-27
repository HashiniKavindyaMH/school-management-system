import { Message, useLoad } from '../ui';
import Crud from './Crud';

const options = (rows) => (rows || []).map((r) => [r.id, r.name]);
const GRADES = Array.from({ length: 13 }, (_, i) => [i + 1, `Grade ${i + 1}`]);
const login = [
  { name: 'username', label: 'Username', createOnly: true, required: true, autoComplete: 'off' },
  { name: 'password', label: 'Password', type: 'password', minLength: 8, autoComplete: 'new-password' },
];

export function Teachers() {
  return (
    <Crud
      title="Teachers" path="/teachers" canEdit
      columns={[
        { label: 'Name', key: 'name' }, { label: 'Username', key: 'username' },
        { label: 'Email', key: 'email' }, { label: 'Phone', key: 'phone' },
      ]}
      fields={[
        { name: 'name', label: 'Full name', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'phone', label: 'Phone' },
        ...login,
      ]}
    />
  );
}

export function Students({ role }) {
  const admin = role === 'admin';
  const permissions = useLoad('/permissions');
  const canEdit = !!permissions.data?.editStudents;
  const classes = useLoad(canEdit ? '/classes' : null);
  return (
    <Crud
      title="Students" path="/students" canEdit={canEdit} canAdd={admin} canDelete={admin}
      filter={{ key: 'grade', label: 'Show grade', options: GRADES }}
      columns={[
        { label: 'Admission no.', key: 'admission_no' }, { label: 'Name', key: 'name' },
        { label: 'Class', key: 'class_name' }, { label: 'Guardian', key: 'guardian_name' },
        { label: 'Guardian phone', key: 'guardian_phone' },
      ]}
      fields={[
        { name: 'admission_no', label: 'Admission number', required: true },
        { name: 'name', label: 'Full name', required: true },
        { name: 'class_id', label: 'Class', options: options(classes.data) },
        { name: 'guardian_name', label: 'Guardian name' },
        { name: 'guardian_phone', label: 'Guardian phone' },
        // Usernames and passwords are managed by the admin only.
        ...(admin ? login : []),
      ]}
    />
  );
}

export function Classes() {
  const teachers = useLoad('/teachers');
  return (
    <Crud
      title="Classes" path="/classes" canEdit
      columns={[
        { label: 'Class', key: 'name' }, { label: 'Grade', key: 'grade' }, { label: 'Class teacher', key: 'teacher_name' },
        { label: 'Students', key: 'students' },
      ]}
      fields={[
        { name: 'name', label: 'Class name', required: true },
        { name: 'grade', label: 'Grade', options: GRADES, required: true },
        { name: 'class_teacher_id', label: 'Class teacher', options: options(teachers.data) },
      ]}
    />
  );
}

export function Subjects() {
  const classes = useLoad('/classes');
  const teachers = useLoad('/teachers');
  return (
    <Crud
      title="Subjects" path="/subjects" canEdit
      columns={[
        { label: 'Subject', key: 'name' }, { label: 'Class', key: 'class_name' },
        { label: 'Teacher', key: 'teacher_name' },
        { label: 'Teacher email', render: (s) => (s.teacher_email ? <a href={`mailto:${s.teacher_email}`}>{s.teacher_email}</a> : '—') },
      ]}
      fields={[
        { name: 'name', label: 'Subject name', required: true },
        { name: 'class_id', label: 'Class', options: options(classes.data), createOnly: true, required: true },
        { name: 'teacher_id', label: 'Teacher', options: options(teachers.data) },
      ]}
    />
  );
}

export function Staff() {
  return (
    <Crud
      title="Staff" path="/staff" canEdit
      columns={[
        { label: 'Name', key: 'name' }, { label: 'Username', key: 'username' },
        { label: 'Job title', key: 'job_title' }, { label: 'Phone', key: 'phone' },
        { label: 'Can edit students', render: (s) => (s.can_edit_students ? 'Yes' : 'No') },
      ]}
      fields={[
        { name: 'name', label: 'Full name', required: true },
        { name: 'job_title', label: 'Job title' },
        { name: 'phone', label: 'Phone' },
        { name: 'can_edit_students', label: 'Can edit student details', options: [[1, 'Yes'], [0, 'No']], required: true },
        ...login,
      ]}
    />
  );
}

export function MyDetails() {
  const { data, error } = useLoad('/me');
  const rows = [
    ['Admission number', 'admission_no'], ['Name', 'name'], ['Class', 'class_name'],
    ['Guardian name', 'guardian_name'], ['Guardian phone', 'guardian_phone'],
  ];
  return (
    <>
      <header><h1>My details</h1></header>
      <Message error={error} />
      {data && (
        <dl className="card details">
          {rows.map(([label, key]) => [<dt key={label}>{label}</dt>, <dd key={key}>{data[key] ?? '—'}</dd>])}
        </dl>
      )}
    </>
  );
}
