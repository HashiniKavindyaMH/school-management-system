// One list-and-form screen, configured for teachers, students, classes and subjects.
import { useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

export default function Crud({ title, path, columns, fields, canEdit, canAdd = canEdit, canDelete = canEdit, filter }) {
  const { data, error, reload } = useLoad(path);
  const [form, setForm] = useState(null);
  const [failure, setFailure] = useState('');
  const [chosen, setChosen] = useState('');
  const rows = filter && chosen ? data?.filter((r) => String(r[filter.key]) === chosen) : data;

  const open = (row) => { setFailure(''); setForm(row ? { ...row, password: '' } : {}); };

  async function act(request) {
    setFailure('');
    try {
      await request();
      setForm(null);
      reload();
    } catch (e) {
      setFailure(e.message);
    }
  }
  const save = (e) => {
    e.preventDefault();
    act(() => api(form.id ? `${path}/${form.id}` : path, form.id ? 'PUT' : 'POST', form));
  };
  const remove = (row) => window.confirm(`Delete ${row.name}?`) && act(() => api(`${path}/${row.id}`, 'DELETE'));

  const actions = {
    label: 'Actions',
    render: (row) => (
      <span className="actions">
        <button className="link" onClick={() => open(row)}>Edit</button>
        {canDelete && <button className="link danger" onClick={() => remove(row)}>Delete</button>}
      </span>
    ),
  };

  return (
    <>
      <header>
        <h1>{title}</h1>
        {canAdd && !form && <button onClick={() => open()}>Add new</button>}
      </header>
      <Message error={error || failure} />
      {form && (
        <form className="card grid" onSubmit={save} key={form.id ?? 'new'}>
          {fields
            // Usernames are fixed once created; some fields can only be set at creation.
            .filter((f) => !(form.id && f.createOnly))
            .map(({ name, createOnly, required, ...f }) => (
              <Field
                key={name}
                {...f}
                required={required || (name === 'password' && !form.id)}
                label={name === 'password' && form.id ? 'New password (blank keeps current)' : f.label}
                value={form[name]}
                onChange={(v) => setForm({ ...form, [name]: v })}
              />
            ))}
          <div className="actions">
            <button>Save</button>
            <button type="button" className="secondary" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}
      {filter && (
        <div className="grid filter">
          <Field label={filter.label} options={filter.options} value={chosen} onChange={setChosen} />
        </div>
      )}
      <Table columns={canEdit ? [...columns, actions] : columns} rows={rows} search={title.toLowerCase()} />
    </>
  );
}
