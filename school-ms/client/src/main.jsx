import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, session } from './api';
import { Field, Message } from './ui';
import { Classes, MyDetails, Staff, Students, Subjects, Teachers } from './pages/People';
import { ExamList, Marks, ReportCard } from './pages/Exams';
import Fees from './pages/Fees';
import Notifications from './pages/Notifications';
import Messages from './pages/Messages';
import { Admissions, Apply } from './pages/Admissions';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import Bus from './pages/Bus';
import { SCHOOL } from './site';
import Library from './pages/Library';
import { GradeView, SetAssignments } from './pages/Study';
import { Assignments, MySubjects, Timetable } from './pages/School';
import './styles.css';

// The menu and routes each role gets. The server enforces the same permissions.
const PAGES = [
  ['/dashboard', 'Dashboard', ['admin', 'teacher', 'staff', 'student'], Dashboard],
  ['/me', 'My details', ['student'], MyDetails],
  ['/my-grade', 'My grade', ['student'], GradeView],
  ['/my-subjects', 'My subjects', ['student'], MySubjects],
  ['/admissions', 'Admissions', ['admin', 'staff'], Admissions],
  ['/students', 'Students', ['admin', 'teacher', 'staff'], Students],
  ['/teachers', 'Teachers', ['admin'], Teachers],
  ['/staff', 'Staff', ['admin'], Staff],
  ['/classes', 'Classes', ['admin'], Classes],
  ['/subjects', 'Subjects', ['admin'], Subjects],
  ['/grade-view', 'Grade view', ['admin', 'teacher'], GradeView],
  ['/set-assignments', 'Set assignments', ['admin', 'teacher'], SetAssignments],
  ['/assignments', 'Teacher assignments', ['admin', 'teacher', 'staff'], Assignments],
  ['/timetable', 'Timetable', ['admin', 'teacher', 'staff', 'student'], Timetable],
  ['/library', 'Library', ['admin', 'teacher', 'staff', 'student'], Library],
  ['/bus', 'School bus', ['admin', 'teacher', 'staff', 'student'], Bus],
  ['/exams', 'Exams', ['admin'], ExamList],
  ['/marks', 'Enter marks', ['admin', 'teacher'], Marks],
  ['/reports', 'Report cards', ['admin', 'teacher', 'student'], ReportCard],
  ['/fees', 'Fees', ['admin', 'student'], Fees],
  ['/messages', 'Messages', ['admin', 'teacher', 'staff', 'student'], Messages],
  ['/notifications', 'Notifications', ['admin', 'teacher', 'staff', 'student'], Notifications],
];

function Login({ onLogin, onApply }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setError('');
    try { onLogin(await api('/login', 'POST', form)); } catch (err) { setError(err.message); }
  }
  return (
    <form className="card login" onSubmit={submit}>
      <h1>{SCHOOL.name}</h1>
      <p className="muted">School Management System</p>
      <Field label="Username or email" required autoFocus autoComplete="username"
        value={form.username} onChange={(username) => setForm({ ...form, username })} />
      <Field label="Password" type="password" required autoComplete="current-password"
        value={form.password} onChange={(password) => setForm({ ...form, password })} />
      <Message error={error} />
      <button>Sign in</button>
      <button type="button" className="link" onClick={onApply}>New student? Apply for admission</button>
      <a href="/">← Back to home page</a>
    </form>
  );
}

function ChangePassword() {
  const [form, setForm] = useState({ current: '', next: '' });
  const [status, setStatus] = useState({});
  async function submit(e) {
    e.preventDefault();
    try {
      await api('/password', 'PUT', form);
      setForm({ current: '', next: '' });
      setStatus({ ok: 'Password changed.' });
    } catch (err) {
      setStatus({ error: err.message });
    }
  }
  return (
    <>
      <header><h1>Change password</h1></header>
      <form className="card grid" onSubmit={submit}>
        <Field label="Current password" type="password" required value={form.current}
          onChange={(current) => setForm({ ...form, current })} />
        <Field label="New password" type="password" required minLength={8} value={form.next}
          onChange={(next) => setForm({ ...form, next })} />
        <div className="actions"><button>Change password</button></div>
      </form>
      <Message error={status.error} ok={status.ok} />
    </>
  );
}

function App() {
  const [auth, setAuth] = useState(session.get());
  const login = (value) => { session.set(value); setAuth(value); };
  const [unread, setUnread] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const { pathname } = useLocation();
  const go = useNavigate();
  const [waiting, setWaiting] = useState(0);
  const refreshUnread = () => {
    if (['admin', 'staff'].includes(session.get()?.user.role)) {
      api('/admissions/pending').then((r) => setWaiting(r.count)).catch(() => {});
    }
    api('/notifications/unread').then((r) => setUnread(r.count)).catch(() => {});
    api('/messages/unread').then((r) => setUnreadMessages(r.count)).catch(() => {});
  };
  // Check for new notifications every 30 seconds while signed in.
  useEffect(() => {
    if (!auth) return;
    refreshUnread();
    const timer = setInterval(refreshUnread, 30000);
    return () => clearInterval(timer);
  }, [auth]);
  if (!auth) {
    const toLogin = () => go('/login');
    const toApply = () => go('/apply');
    if (pathname === '/apply') return <Apply onBack={toLogin} />;
    if (pathname === '/login') return <Login onLogin={login} onApply={toApply} />;
    return <Home onLogin={toLogin} onApply={toApply} />;
  }

  const { username, role } = auth.user;
  const pages = PAGES.filter(([, , roles]) => roles.includes(role));
  const signOut = () => { session.clear(); window.location.assign('/'); };

  return (
    <div className="shell">
      <nav>
        <strong>{SCHOOL.name}</strong>
        {pages.map(([path, label]) => (
          <NavLink key={path} to={path}>
            {label}
            {path === '/notifications' && unread > 0 && <span className="badge">{unread}</span>}
            {path === '/admissions' && waiting > 0 && <span className="badge">{waiting}</span>}
            {path === '/messages' && unreadMessages > 0 && <span className="badge">{unreadMessages}</span>}
          </NavLink>
        ))}
        <NavLink to="/password">Change password</NavLink>
        <div className="who">
          <span>{username} ({role})</span>
          <button className="secondary" onClick={signOut}>Sign out</button>
        </div>
      </nav>
      <main>
        <Routes>
          {pages.map(([path, , , Page]) => <Route key={path} path={path} element={<Page role={role} onRead={refreshUnread} />} />)}
          <Route path="/password" element={<ChangePassword />} />
          <Route path="*" element={<Navigate to={pages[0][0]} replace />} />
        </Routes>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
