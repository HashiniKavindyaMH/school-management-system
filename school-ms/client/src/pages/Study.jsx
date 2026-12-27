import { useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

function Assignment({ item, canSubmit, onSaved }) {
  const [answer, setAnswer] = useState(item.answer ?? '');
  const [status, setStatus] = useState({});
  async function submit(e) {
    e.preventDefault();
    try {
      await api(`/homework/${item.id}/submit`, 'PUT', { answer });
      setStatus({ ok: 'Answer submitted.' });
      onSaved();
    } catch (err) {
      setStatus({ error: err.message });
    }
  }
  return (
    <div className="item">
      <strong>{item.title}</strong> <span className="muted">· due {item.due_date}</span>{' '}
      <span className={item.submitted_at ? 'tag good' : 'tag'}>{item.submitted_at ? 'Submitted' : 'Not submitted'}</span>
      <p className="body">{item.details}</p>
      {canSubmit ? (
        <form onSubmit={submit}>
          <textarea rows="2" required maxLength={4000} aria-label={`Answer for ${item.title}`} value={answer}
            onChange={(e) => { setStatus({}); setAnswer(e.target.value); }} />
          <p><button>{item.submitted_at ? 'Update answer' : 'Submit answer'}</button></p>
        </form>
      ) : item.answer && <p className="body muted">Answer: {item.answer}</p>}
      <Message error={status.error} ok={status.ok} />
    </div>
  );
}

export function GradeView({ role }) {
  const isStudent = role === 'student';
  const students = useLoad(isStudent ? null : '/study/students');
  const [grade, setGrade] = useState('');
  const [studentId, setStudentId] = useState('');
  const study = useLoad(isStudent ? '/study' : studentId ? `/study?student_id=${studentId}` : null);
  // Keep showing the page while an answer is being saved and reloaded.
  const data = study.data;
  const grades = [...new Set((students.data || []).map((s) => s.grade))];

  return (
    <>
      <header><h1>{isStudent ? 'My grade' : 'Grade view'}</h1></header>
      {!isStudent && (
        <div className="card grid">
          <Field label="Grade" value={grade} onChange={(v) => { setGrade(v); setStudentId(''); }}
            options={grades.map((g) => [g, `Grade ${g}`])} />
          <Field label="Student" value={studentId} onChange={setStudentId}
            options={(students.data || []).filter((s) => String(s.grade) === grade)
              .map((s) => [s.id, `${s.admission_no} · ${s.name}`])} />
        </div>
      )}
      <Message error={students.error || study.error} />
      {data && <h2>{data.student.name} <span className="muted">· {data.student.admission_no}</span></h2>}
      {data?.grades.length === 0 && <p className="muted">No subjects yet.</p>}
      {data?.grades.map((g) => (
        <details key={`${data.student.admission_no}-${g.class_id}`} className="card" open={g.present}>
          <summary><strong>Grade {g.grade}</strong> · {g.class_name} {g.present ? '(present)' : '(past)'}</summary>
          {g.subjects.map((s) => (
            <details key={s.id} className="subject">
              <summary>
                <strong>{s.name}</strong>
                <span className="muted"> · {s.teacher ?? 'No teacher'} · {s.exams.length} exam(s), {s.assignments.length} assignment(s)</span>
              </summary>
              <h3>Exams</h3>
              <Table rows={s.exams} empty="No exam marks yet."
                columns={[{ label: 'Exam', key: 'name' }, { label: 'Year', key: 'year' }, { label: 'Mark', key: 'score' }]} />
              <h3>Assignments</h3>
              {s.assignments.length === 0 && <p className="muted">No assignments yet.</p>}
              {s.assignments.map((a) => (
                <Assignment key={a.id} item={a} canSubmit={isStudent && g.present} onSaved={study.reload} />
              ))}
            </details>
          ))}
        </details>
      ))}
    </>
  );
}

export function SetAssignments() {
  const subjects = useLoad('/subjects');
  const [subjectId, setSubjectId] = useState('');
  const list = useLoad(subjectId ? `/homework?subject_id=${subjectId}` : null);
  const [form, setForm] = useState({ title: '', details: '', due_date: '' });
  const [status, setStatus] = useState({});
  const set = (key) => (value) => { setStatus({}); setForm({ ...form, [key]: value }); };

  async function act(request, ok) {
    try {
      await request();
      setStatus({ ok });
      list.reload();
    } catch (e) {
      setStatus({ error: e.message });
    }
  }
  const add = (e) => {
    e.preventDefault();
    act(async () => {
      await api('/homework', 'POST', { ...form, subject_id: subjectId });
      setForm({ title: '', details: '', due_date: '' });
    }, 'Assignment added.');
  };

  return (
    <>
      <header><h1>Set assignments</h1></header>
      <div className="card grid">
        <Field label="Subject" value={subjectId} onChange={(v) => { setStatus({}); setSubjectId(v); }}
          options={(subjects.data || []).map((s) => [s.id, `${s.class_name} · ${s.name}`])} />
      </div>
      <Message error={subjects.error || list.error || status.error} ok={status.ok} />
      {subjectId && (
        <form className="card grid" onSubmit={add}>
          <Field label="Title" required maxLength={100} value={form.title} onChange={set('title')} />
          <Field label="Due date" type="date" required value={form.due_date} onChange={set('due_date')} />
          <label className="wide">
            Details
            <textarea rows="3" required maxLength={2000} value={form.details} onChange={(e) => set('details')(e.target.value)} />
          </label>
          <div className="actions"><button>Add assignment</button></div>
        </form>
      )}
      {list.data?.map((h) => (
        <article key={h.id} className="card">
          <header>
            <h2>{h.title}</h2>
            <button className="link danger" onClick={() => window.confirm(`Delete ${h.title} and its answers?`)
              && act(() => api(`/homework/${h.id}`, 'DELETE'), 'Assignment deleted.')}>Delete</button>
          </header>
          <p className="muted">Due {h.due_date} · {h.submissions.length} submitted</p>
          <p className="body">{h.details}</p>
          {h.submissions.map((a) => <p key={a.admission_no} className="body item"><strong>{a.name}:</strong> {a.answer}</p>)}
        </article>
      ))}
    </>
  );
}
