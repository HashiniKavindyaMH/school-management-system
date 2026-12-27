import { useEffect, useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

const examOptions = (exams) => (exams || []).map((e) => [e.id, `${e.name} ${e.year}`]);

export function ExamList() {
  const { data, error, reload } = useLoad('/exams');
  const [form, setForm] = useState({ name: '', year: new Date().getFullYear() });
  const [failure, setFailure] = useState('');

  async function act(request) {
    setFailure('');
    try { await request(); reload(); } catch (e) { setFailure(e.message); }
  }
  const add = (e) => {
    e.preventDefault();
    act(async () => { await api('/exams', 'POST', form); setForm({ ...form, name: '' }); });
  };

  return (
    <>
      <header><h1>Exams</h1></header>
      <Message error={error || failure} />
      <form className="card grid" onSubmit={add}>
        <Field label="Exam name" value={form.name} required onChange={(name) => setForm({ ...form, name })} />
        <Field label="Year" type="number" value={form.year} required onChange={(year) => setForm({ ...form, year })} />
        <div className="actions"><button>Add exam</button></div>
      </form>
      <Table
        rows={data}
        search="exams"
        columns={[
          { label: 'Exam', key: 'name' },
          { label: 'Year', key: 'year' },
          { label: 'Results', render: (x) => <span className={x.published ? 'tag good' : 'tag'}>{x.published ? 'Published' : 'Draft'}</span> },
          {
            label: 'Actions',
            render: (x) => (
              <button className="link" onClick={() => act(() => api(`/exams/${x.id}/publish`, 'PUT', { published: !x.published }))}>
                {x.published ? 'Unpublish' : 'Publish'}
              </button>
            ),
          },
        ]}
      />
    </>
  );
}

export function Marks() {
  const exams = useLoad('/exams');
  const subjects = useLoad('/subjects');
  const [examId, setExamId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const marks = useLoad(examId && subjectId ? `/marks?exam_id=${examId}&subject_id=${subjectId}` : null);
  const [scores, setScores] = useState({});
  const [status, setStatus] = useState({});

  useEffect(() => {
    setScores(Object.fromEntries((marks.data || []).map((r) => [r.student_id, r.score ?? ''])));
  }, [marks.data]);
  useEffect(() => setStatus({}), [examId, subjectId]);

  async function save(e) {
    e.preventDefault();
    try {
      await api('/marks', 'PUT', {
        exam_id: examId,
        subject_id: subjectId,
        marks: marks.data.map((r) => ({ student_id: r.student_id, score: scores[r.student_id] })),
      });
      setStatus({ ok: 'Marks saved.' });
    } catch (err) {
      setStatus({ error: err.message });
    }
  }

  return (
    <>
      <header><h1>Enter marks</h1></header>
      <div className="card grid">
        <Field label="Exam" options={examOptions(exams.data)} value={examId} onChange={setExamId} />
        <Field label="Subject" value={subjectId} onChange={setSubjectId}
          options={(subjects.data || []).map((s) => [s.id, `${s.class_name} · ${s.name}`])} />
      </div>
      <Message error={exams.error || subjects.error || marks.error || status.error} ok={status.ok} />
      {examId && subjectId && (
        <form onSubmit={save}>
          <Table
            rows={marks.data}
            empty="No students in this class."
            columns={[
              { label: 'Admission no.', key: 'admission_no' },
              { label: 'Name', key: 'name' },
              {
                label: 'Mark (0–100)',
                render: (r) => (
                  <input type="number" min="0" max="100" step="0.5" className="score" aria-label={`Mark for ${r.name}`}
                    value={scores[r.student_id] ?? ''}
                    onChange={(e) => { setStatus({}); setScores({ ...scores, [r.student_id]: e.target.value }); }} />
                ),
              },
            ]}
          />
          {marks.data?.length > 0 && <p><button>Save marks</button></p>}
        </form>
      )}
    </>
  );
}

export function ReportCard({ role }) {
  const exams = useLoad('/exams');
  const students = useLoad(role === 'student' ? null : '/students');
  const [examId, setExamId] = useState('');
  const [studentId, setStudentId] = useState('');
  const ready = examId && (role === 'student' || studentId);
  const card = useLoad(ready ? `/report-card?exam_id=${examId}&student_id=${studentId}` : null);
  const r = card.data;

  return (
    <>
      <header>
        <h1>Report card</h1>
        {r && <button onClick={() => window.print()}>Print or save as PDF</button>}
      </header>
      <div className="card grid no-print">
        <Field label="Exam" options={examOptions(exams.data)} value={examId} onChange={setExamId} />
        {role !== 'student' && (
          <Field label="Student" value={studentId} onChange={setStudentId}
            options={(students.data || []).map((s) => [s.id, `${s.admission_no} · ${s.name}`])} />
        )}
      </div>
      <Message error={exams.error || students.error || card.error} />
      {exams.data?.length === 0 && <p className="muted">No results have been published yet.</p>}
      {r && (
        <section className="card">
          <h2>{r.student.name}</h2>
          <p className="muted">
            {r.student.admission_no} · {r.class_name ?? 'No class'} · {r.exam.name} {r.exam.year}
          </p>
          <Table
            rows={r.subjects}
            empty="No subjects for this class."
            columns={[{ label: 'Subject', key: 'name' }, { label: 'Mark', key: 'score' }, { label: 'Grade', key: 'grade' }]}
          />
          <p className="summary">
            <span>Total <strong>{r.total}</strong></span>
            <span>Average <strong>{r.average ?? '—'}</strong></span>
            <span>Class rank <strong>{r.rank ? `${r.rank} of ${r.ranked_students}` : '—'}</strong></span>
          </p>
        </section>
      )}
    </>
  );
}
