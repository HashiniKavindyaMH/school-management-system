import { useState } from 'react';
import { api } from '../api';
import { Field, Message, useLoad } from '../ui';

const when = (utc) => new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString();
const ROLE = { admin: 'Admin', teacher: 'Teacher', staff: 'Student support', student: 'Student' };
const EMPTY = { recipient_id: '', subject: '', body: '' };

export default function Messages({ onRead }) {
  const contacts = useLoad('/messages/contacts');
  const messages = useLoad('/messages');
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState({});
  const set = (key) => (value) => { setStatus({}); setForm({ ...form, [key]: value }); };

  async function act(request, ok) {
    try {
      await request();
      if (ok) setStatus({ ok });
      messages.reload();
      contacts.reload();
      onRead();
    } catch (e) {
      setStatus({ error: e.message });
    }
  }
  const send = (e) => {
    e.preventDefault();
    act(async () => { await api('/messages', 'POST', form); setForm(EMPTY); }, 'Message sent.');
  };
  const reply = (m) => {
    setForm({ recipient_id: String(m.sender_id), subject: `Re: ${m.subject}`.slice(0, 100), body: '' });
    window.scrollTo(0, 0);
  };

  return (
    <>
      <header><h1>Messages</h1></header>
      <form className="card grid" onSubmit={send}>
        <Field label="To" required value={form.recipient_id} onChange={set('recipient_id')}
          options={(contacts.data || []).map((c) => [c.id, `${ROLE[c.role]} · ${c.name}`])} />
        <Field label="Subject" required maxLength={100} value={form.subject} onChange={set('subject')} />
        <label className="wide">
          Message
          <textarea rows="3" required maxLength={2000} value={form.body} onChange={(e) => set('body')(e.target.value)} />
        </label>
        <div className="actions"><button>Send message</button></div>
      </form>
      <Message error={contacts.error || messages.error || status.error} ok={status.ok} />
      {messages.data?.length === 0 && <p className="muted">No messages yet.</p>}
      {messages.data?.map((m) => {
        const incoming = m.incoming === 1;
        return (
          <article key={m.id} className={incoming && !m.read_at ? 'card unread' : 'card'}>
            <header>
              <h2>{m.subject}</h2>
              <span className="actions">
                {incoming && !m.read_at && (
                  <button className="secondary" onClick={() => act(() => api(`/messages/${m.id}/read`, 'PUT'))}>Mark as read</button>
                )}
                {incoming && m.sender_id && <button onClick={() => reply(m)}>Reply</button>}
              </span>
            </header>
            <p className="body">{m.body}</p>
            <p className="muted">{incoming ? `From ${m.sender}` : `To ${m.recipient}`} · {when(m.created_at)}</p>
          </article>
        );
      })}
    </>
  );
}
