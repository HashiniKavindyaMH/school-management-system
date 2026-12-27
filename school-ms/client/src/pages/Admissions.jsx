import { useEffect, useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

const GRADES = Array.from({ length: 13 }, (_, i) => [i + 1, `Grade ${i + 1}`]);
const DETAILS = [
  ['Student name', 'student_name'], ['Date of birth', 'date_of_birth'], ['Gender', 'gender'], ['Grade applied for', 'grade'],
  ['Parent or guardian', 'guardian_name'], ['Phone', 'guardian_phone'], ['Email', 'email'], ['Address', 'address'],
  ['Previous school', 'previous_school'],
];

const Details = ({ a }) => (
  <dl className="details">
    {DETAILS.map(([label, key]) => [<dt key={label}>{label}</dt>, <dd key={key}>{a[key] ?? '—'}</dd>])}
  </dl>
);

// Public page for a parent or new student.
export function Apply({ onBack }) {
  const [token, setToken] = useState('');
  const [mode, setMode] = useState('register');
  const [account, setAccount] = useState({ email: '', password: '' });
  const [application, setApplication] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const set = (key) => (value) => setForm({ ...form, [key]: value });

  async function run(action) {
    setError('');
    try { await action(); } catch (e) { setError(e.message); }
  }
  async function load(t) {
    const a = await api('/admission/application', 'GET', undefined, t);
    setApplication(a);
    setForm(Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v ?? ''])));
  }
  const signIn = (e) => {
    e.preventDefault();
    run(async () => {
      const { token: t } = await api(`/admission/${mode === 'register' ? 'register' : 'login'}`, 'POST', account);
      setToken(t);
      await load(t);
    });
  };
  const send = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/admission/application', 'PUT', form, token);
      await load(token);
    });
  };
  const status = application?.status;

  return (
    <div className="apply">
      <header>
        <h1>Student admission</h1>
        <button className="secondary" onClick={onBack}>Back to sign in</button>
      </header>
      <Message error={error} />
      {!application && (
        <form className="card grid" onSubmit={signIn}>
          <p className="wide">
            {mode === 'register' ? 'Create an account with your email to apply.' : 'Sign in to see or continue your application.'}
          </p>
          <Field label="Email" type="email" required value={account.email} onChange={(email) => setAccount({ ...account, email })} />
          <Field label="Password" type="password" required minLength={8} value={account.password}
            onChange={(password) => setAccount({ ...account, password })} />
          <div className="actions"><button>{mode === 'register' ? 'Create account' : 'Sign in'}</button></div>
          <button type="button" className="link wide" onClick={() => { setError(''); setMode(mode === 'register' ? 'login' : 'register'); }}>
            {mode === 'register' ? 'Already registered? Sign in' : 'New here? Create an account'}
          </button>
        </form>
      )}
      {status === 'approved' && (
        <p className="msg ok">Your application is approved. Go back to sign in and use this email and password to enter the school website.</p>
      )}
      {status === 'pending' && <p className="msg ok">Your application was sent. Sign in here later to check the result.</p>}
      {status === 'rejected' && <p className="msg error">Not approved: {application.note} You can correct the form and send it again.</p>}
      {(status === 'pending' || status === 'approved') && <section className="card"><Details a={application} /></section>}
      {(status === 'draft' || status === 'rejected') && (
        <form className="card grid" onSubmit={send}>
          <Field label="Student's full name" required value={form.student_name} onChange={set('student_name')} />
          <Field label="Date of birth" type="date" required value={form.date_of_birth} onChange={set('date_of_birth')} />
          <Field label="Gender" required options={[['Female', 'Female'], ['Male', 'Male']]} value={form.gender} onChange={set('gender')} />
          <Field label="Grade applying for" required options={GRADES} value={form.grade} onChange={set('grade')} />
          <Field label="Parent or guardian name" required value={form.guardian_name} onChange={set('guardian_name')} />
          <Field label="Phone number" type="tel" required value={form.guardian_phone} onChange={set('guardian_phone')} />
          <label className="wide">
            Home address
            <textarea rows="2" required value={form.address ?? ''} onChange={(e) => set('address')(e.target.value)} />
          </label>
          <Field label="Previous school (optional)" value={form.previous_school} onChange={set('previous_school')} />
          <div className="actions"><button>Send application</button></div>
        </form>
      )}
    </div>
  );
}

function Review({ a, classes, onDone }) {
  const [classId, setClassId] = useState('');
  const [number, setNumber] = useState(`A${new Date().getFullYear()}-${a.id}`);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const matching = classes.filter((c) => c.grade === a.grade);

  async function decide(path, body) {
    setError('');
    try { await api(`/admissions/${a.id}/${path}`, 'POST', body); onDone(); } catch (e) { setError(e.message); }
  }

  return (
    <article className="card unread">
      <h2>{a.student_name}</h2>
      <Details a={a} />
      <Message error={error} />
      {matching.length === 0 && <p className="msg error">There is no Grade {a.grade} class yet. Ask the admin to add one.</p>}
      <form className="grid" onSubmit={(e) => { e.preventDefault(); decide('approve', { class_id: classId, admission_no: number }); }}>
        <Field label="Class" required value={classId} onChange={setClassId} options={matching.map((c) => [c.id, c.name])} />
        <Field label="Admission number" required value={number} onChange={setNumber} />
        <div className="actions"><button>Approve and enrol</button></div>
      </form>
      <form className="grid" onSubmit={(e) => { e.preventDefault(); decide('reject', { note }); }}>
        <Field label="Reason for not approving" required value={note} onChange={setNote} />
        <div className="actions"><button className="secondary">Reject</button></div>
      </form>
    </article>
  );
}

export function Admissions({ onRead }) {
  const list = useLoad('/admissions');
  const classes = useLoad('/timetable/classes');
  useEffect(() => { onRead(); }, [list.data]);
  const waiting = (list.data || []).filter((a) => a.status === 'pending');
  const decided = (list.data || []).filter((a) => a.status !== 'pending');

  return (
    <>
      <header><h1>Admissions</h1></header>
      <Message error={list.error || classes.error} />
      {list.data && waiting.length === 0 && <p className="muted">No applications are waiting.</p>}
      {classes.data && waiting.map((a) => <Review key={a.id} a={a} classes={classes.data} onDone={list.reload} />)}
      <h2>Decided</h2>
      <Table rows={list.data && decided} empty="None yet."
        columns={[
          { label: 'Student', key: 'student_name' }, { label: 'Email', key: 'email' },
          { label: 'Grade', key: 'grade' },
          { label: 'Result', render: (a) => <span className={a.status === 'approved' ? 'tag good' : 'tag bad'}>{a.status}</span> },
          { label: 'Reason', key: 'note' },
        ]} />
    </>
  );
}
