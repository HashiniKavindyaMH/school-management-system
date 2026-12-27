import { useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, money, useLoad } from '../ui';

const METHODS = ['Cash', 'Bank transfer', 'Card', 'Cheque'].map((m) => [m, m]);
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time

function NewInvoices({ onDone }) {
  const classes = useLoad('/classes');
  const [form, setForm] = useState({ class_id: '', title: '', amount: '', due_date: '' });
  const [status, setStatus] = useState({});
  const set = (key) => (value) => setForm({ ...form, [key]: value });

  async function submit(e) {
    e.preventDefault();
    try {
      const { created } = await api('/invoices', 'POST', form);
      setStatus({ ok: `${created} invoice(s) created.` });
      onDone();
    } catch (err) {
      setStatus({ error: err.message });
    }
  }

  return (
    <>
      <form className="card grid" onSubmit={submit}>
        <Field label="Bill this class" required value={form.class_id} onChange={set('class_id')}
          options={(classes.data || []).map((c) => [c.id, c.name])} />
        <Field label="Fee title" required value={form.title} onChange={set('title')} />
        <Field label="Amount (Rs.)" type="number" min="0.01" step="0.01" required value={form.amount} onChange={set('amount')} />
        <Field label="Due date" type="date" required value={form.due_date} onChange={set('due_date')} />
        <div className="actions"><button>Create invoices</button></div>
      </form>
      <Message error={status.error} ok={status.ok} />
    </>
  );
}

function Payments({ invoice, admin, onPaid, onClose }) {
  const history = useLoad(`/invoices/${invoice.id}/payments`);
  const balance = invoice.amount_cents - invoice.paid_cents;
  const [form, setForm] = useState({ amount: '', method: 'Cash', paid_on: today() });
  const [failure, setFailure] = useState('');
  const set = (key) => (value) => setForm({ ...form, [key]: value });

  async function submit(e) {
    e.preventDefault();
    setFailure('');
    try {
      await api(`/invoices/${invoice.id}/payments`, 'POST', form);
      setForm({ ...form, amount: '' });
      history.reload();
      onPaid();
    } catch (err) {
      setFailure(err.message);
    }
  }

  return (
    <section className="card">
      <header>
        <h2>{invoice.title} · {invoice.student_name}</h2>
        <button className="secondary" onClick={onClose}>Close</button>
      </header>
      <p>Balance due: <strong>{money(balance)}</strong></p>
      <Message error={history.error || failure} />
      <Table
        rows={history.data}
        empty="No payments yet."
        columns={[
          { label: 'Receipt no.', key: 'id' },
          { label: 'Date', key: 'paid_on' },
          { label: 'Method', key: 'method' },
          { label: 'Amount', render: (p) => money(p.amount_cents) },
        ]}
      />
      {admin && balance > 0 && (
        <form className="grid" onSubmit={submit}>
          <Field label="Amount (Rs.)" type="number" min="0.01" step="0.01" max={balance / 100} required
            value={form.amount} onChange={set('amount')} />
          <Field label="Method" options={METHODS} required value={form.method} onChange={set('method')} />
          <Field label="Date" type="date" required value={form.paid_on} onChange={set('paid_on')} />
          <div className="actions"><button>Record payment</button></div>
        </form>
      )}
    </section>
  );
}

export default function Fees({ role }) {
  const admin = role === 'admin';
  const invoices = useLoad('/invoices');
  const [selected, setSelected] = useState(null);
  const invoice = invoices.data?.find((i) => i.id === selected);
  const outstanding = (invoices.data || []).reduce((sum, i) => sum + i.amount_cents - i.paid_cents, 0);

  return (
    <>
      <header>
        <h1>Fees</h1>
        <p>Outstanding: <strong>{money(outstanding)}</strong></p>
      </header>
      {admin && <NewInvoices onDone={invoices.reload} />}
      <Message error={invoices.error} />
      {invoice && (
        <Payments key={invoice.id} invoice={invoice} admin={admin} onPaid={invoices.reload} onClose={() => setSelected(null)} />
      )}
      <Table
        rows={invoices.data}
        empty="No invoices yet."
        search="invoices"
        columns={[
          ...(admin ? [{ label: 'Student', render: (i) => `${i.admission_no} · ${i.student_name}` }] : []),
          { label: 'Fee', key: 'title' },
          { label: 'Due', key: 'due_date' },
          { label: 'Amount', render: (i) => money(i.amount_cents) },
          { label: 'Paid', render: (i) => money(i.paid_cents) },
          {
            label: 'Status',
            render: (i) => {
              if (i.paid_cents >= i.amount_cents) return <span className="tag good">Paid</span>;
              if (i.due_date < today()) return <span className="tag bad">Overdue</span>;
              return <span className="tag">{i.paid_cents ? 'Part paid' : 'Unpaid'}</span>;
            },
          },
          { label: 'Actions', render: (i) => <button className="link" onClick={() => setSelected(i.id)}>Payments</button> },
        ]}
      />
    </>
  );
}
