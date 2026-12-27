import { useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

// The database stores UTC; show it in the viewer's local time.
const when = (utc) => new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString();

function Send({ onSent }) {
  const audiences = useLoad('/notifications/audiences');
  const sent = useLoad('/notifications/sent');
  const [form, setForm] = useState({ audience: '', title: '', message: '' });
  const [status, setStatus] = useState({});
  const set = (key) => (value) => { setStatus({}); setForm({ ...form, [key]: value }); };

  async function act(request) {
    try {
      const ok = await request();
      setStatus({ ok });
      sent.reload();
      onSent();
    } catch (e) {
      setStatus({ error: e.message });
    }
  }
  const submit = (e) => {
    e.preventDefault();
    act(async () => {
      const result = await api('/notifications', 'POST', form);
      setForm({ audience: '', title: '', message: '' });
      return `Sent to ${result.sent} user(s).`;
    });
  };
  const remove = (n) => window.confirm(`Delete "${n.title}" for everyone?`)
    && act(async () => { await api(`/notifications/${n.id}`, 'DELETE'); return 'Notification deleted.'; });

  return (
    <>
      <form className="card grid" onSubmit={submit}>
        <Field label="Send to" required value={form.audience} onChange={set('audience')}
          options={(audiences.data || []).map((a) => [a.value, a.label])} />
        <Field label="Title" required maxLength={100} value={form.title} onChange={set('title')} />
        <label className="wide">
          Message
          <textarea rows="3" required maxLength={2000} value={form.message} onChange={(e) => set('message')(e.target.value)} />
        </label>
        <div className="actions"><button>Send notification</button></div>
      </form>
      <Message error={audiences.error || sent.error || status.error} ok={status.ok} />
      <h2>Sent by you</h2>
      <Table
        rows={sent.data}
        empty="You have not sent any notifications."
        columns={[
          { label: 'Title', key: 'title' },
          { label: 'Sent to', key: 'audience' },
          { label: 'Date', render: (n) => when(n.created_at) },
          { label: 'Read', render: (n) => `${n.read_count} of ${n.total}` },
          { label: 'Actions', render: (n) => <button className="link danger" onClick={() => remove(n)}>Delete</button> },
        ]}
      />
    </>
  );
}

export default function Notifications({ role, onRead }) {
  const inbox = useLoad('/notifications');
  const [failure, setFailure] = useState('');
  const canSend = role === 'admin' || role === 'teacher';

  async function markRead(id) {
    try {
      await api(`/notifications/${id}/read`, 'PUT');
      inbox.reload();
      onRead();
    } catch (e) {
      setFailure(e.message);
    }
  }

  return (
    <>
      <header><h1>Notifications</h1></header>
      {canSend && <Send onSent={inbox.reload} />}
      <h2>Inbox</h2>
      <Message error={inbox.error || failure} />
      {inbox.data?.length === 0 && <p className="muted">No notifications yet.</p>}
      {inbox.data?.map((n) => (
        <article key={n.id} className={n.read_at ? 'card' : 'card unread'}>
          <header>
            <h2>{n.title}</h2>
            {!n.read_at && <button className="secondary" onClick={() => markRead(n.id)}>Mark as read</button>}
          </header>
          <p className="body">{n.message}</p>
          <p className="muted">From {n.sender} · {when(n.created_at)}</p>
        </article>
      ))}
    </>
  );
}
