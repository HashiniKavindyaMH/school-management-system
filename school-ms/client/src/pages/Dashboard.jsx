import { Link } from 'react-router-dom';
import { SCHOOL } from '../site';
import { Message, useLoad } from '../ui';
import { session } from '../api';

const TILES = {
  admin: [['/admissions', 'Admissions', 'classroom'], ['/students', 'Students', 'sports'], ['/library', 'Library', 'library'], ['/bus', 'School bus', 'bus']],
  teacher: [['/grade-view', 'Grade view', 'classroom'], ['/timetable', 'Timetable', 'sports'], ['/library', 'Library', 'library'], ['/bus', 'School bus', 'bus']],
  staff: [['/admissions', 'Admissions', 'classroom'], ['/students', 'Students', 'sports'], ['/library', 'Library', 'library'], ['/bus', 'School bus', 'bus']],
  student: [['/my-grade', 'My grade', 'classroom'], ['/timetable', 'Timetable', 'sports'], ['/library', 'Library', 'library'], ['/bus', 'School bus', 'bus']],
};

export default function Dashboard({ role }) {
  const notices = useLoad('/notifications');
  return (
    <>
      <header><h1>Dashboard</h1></header>
      <p className="hello">Hi, {session.get()?.user.username}! 👋</p>
      <img className="strip" src={SCHOOL.banner} alt="" />
      <div className="tiles">
        {TILES[role].map(([to, title, image]) => (
          <Link key={to} to={to} className="tile">
            <img src={`/images/${image}.svg`} alt="" />
            <strong>{title}</strong>
          </Link>
        ))}
      </div>
      <h2>Announcements</h2>
      <Message error={notices.error} />
      {notices.data?.length === 0 && <p className="muted">No announcements yet.</p>}
      {notices.data?.slice(0, 5).map((n) => (
        <article key={n.id} className="card">
          <h2>{n.title}</h2>
          <p className="body">{n.message}</p>
          <p className="muted">{new Date(`${n.created_at.replace(' ', 'T')}Z`).toLocaleDateString()} · {n.sender}</p>
        </article>
      ))}
    </>
  );
}
