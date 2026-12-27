import { useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

const email = (address) => (address ? <a href={`mailto:${address}`}>{address}</a> : '—');

export function MySubjects() {
  const { data, error, reload } = useLoad('/my-subjects');
  const [failure, setFailure] = useState('');
  async function toggle(s) {
    setFailure('');
    try { await api(`/my-subjects/${s.id}`, s.enrolled ? 'DELETE' : 'POST'); reload(); } catch (e) { setFailure(e.message); }
  }
  return (
    <>
      <header><h1>My subjects</h1></header>
      <p className="muted">You can enrol in subjects from your present class and classes you attended before.</p>
      <Message error={error || failure} />
      <Table
        rows={data}
        empty="No subjects are available. Ask the office to check your class."
        columns={[
          { label: 'Subject', key: 'name' },
          { label: 'Class', key: 'class_name' },
          { label: 'Type', key: 'period' },
          { label: 'Teacher', key: 'teacher_name' },
          { label: 'Teacher email', render: (s) => email(s.teacher_email) },
          {
            label: 'Enrolment',
            render: (s) => (
              <button className={s.enrolled ? 'link danger' : 'link'} onClick={() => toggle(s)}>
                {s.enrolled ? 'Leave' : 'Enrol'}
              </button>
            ),
          },
        ]}
      />
    </>
  );
}

export function Assignments() {
  const { data, error } = useLoad('/assignments');
  const list = (items) => (items.length ? items.map((x) => <div key={x}>{x}</div>) : '—');
  return (
    <>
      <header><h1>Teacher assignments</h1></header>
      <Message error={error} />
      <Table
        rows={data}
        search="teachers, classes or subjects"
        columns={[
          { label: 'Teacher', key: 'name' },
          { label: 'Email', render: (t) => email(t.email) },
          { label: 'Class teacher of', render: (t) => list(t.class_teacher_of) },
          { label: 'Teaches (students enrolled)', render: (t) => list(t.subjects.map((s) => `${s.class_name} · ${s.name} (${s.enrolled})`)) },
        ]}
      />
    </>
  );
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

export function Timetable({ role }) {
  const isStudent = role === 'student';
  const classes = useLoad(isStudent ? null : '/timetable/classes');
  const subjects = useLoad(role === 'admin' ? '/subjects' : null);
  const [classId, setClassId] = useState('');
  const slots = useLoad(isStudent ? '/timetable' : classId ? `/timetable?class_id=${classId}` : null);
  const [failure, setFailure] = useState('');
  const options = (subjects.data || []).filter((s) => String(s.class_id) === classId);

  async function change(day, period, subject_id) {
    setFailure('');
    try {
      await api('/timetable', 'PUT', { class_id: classId, day, period, subject_id });
      slots.reload();
    } catch (e) {
      setFailure(e.message);
    }
  }
  const cell = (day, period) => {
    const slot = slots.data.find((s) => s.day === day && s.period === period);
    if (role === 'admin') {
      return (
        <select aria-label={`${DAYS[day - 1]} period ${period}`} value={slot?.subject_id ?? ''}
          onChange={(e) => change(day, period, e.target.value)}>
          <option value="">—</option>
          {options.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      );
    }
    return slot ? <>{slot.subject}<div className="muted">{slot.teacher}</div></> : '—';
  };

  return (
    <>
      <header>
        <h1>Timetable</h1>
        <button onClick={() => window.print()}>Print</button>
      </header>
      {!isStudent && (
        <div className="card grid">
          <Field label="Class" value={classId} onChange={(v) => { setFailure(''); setClassId(v); }}
            options={(classes.data || []).map((c) => [c.id, c.name])} />
        </div>
      )}
      <Message error={classes.error || subjects.error || slots.error || failure} />
      {slots.data && (
        <div className="scroll">
          <table>
            <thead><tr><th>Period</th>{DAYS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
            <tbody>
              {PERIODS.map((p) => (
                <tr key={p}><td>{p}</td>{DAYS.map((d, i) => <td key={d}>{cell(i + 1, p)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
