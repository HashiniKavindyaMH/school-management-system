import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

// Loads data from the API; pass null to skip.
export function useLoad(path) {
  const [state, setState] = useState({ path: null, data: null, error: '' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let current = true;
    api(path)
      .then((data) => current && setState({ path, data, error: '' }))
      .catch((e) => current && setState({ path, data: null, error: e.message }));
    return () => { current = false; };
  }, [path, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // Never show data that belongs to a previous selection.
  const fresh = state.path === path;
  return { data: fresh ? state.data : null, error: fresh ? state.error : '', reload };
}

export const Message = ({ error, ok }) => (
  <>
    {error && <p className="msg error" role="alert">{error}</p>}
    {ok && <p className="msg ok" role="status">{ok}</p>}
  </>
);

// All the searchable text in a row. Internal ids and raw cent amounts are left out.
const textOf = (value) => (value && typeof value === 'object'
  ? Object.entries(value).filter(([key]) => !/(^id|_id|_cents)$/.test(key)).map(([, v]) => textOf(v)).join(' ')
  : String(value ?? '').toLowerCase());

export function Table({ columns, rows: allRows, empty = 'Nothing here yet.', search }) {
  const [query, setQuery] = useState('');
  // Every word typed must appear somewhere in the row, in any order.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = allRows?.filter((row) => {
    const text = textOf(row);
    return words.every((w) => text.includes(w));
  });
  const box = search && allRows?.length > 0 && (
    <input type="search" className="search no-print" placeholder={`Search ${search}…`} aria-label={`Search ${search}`}
      value={query} onChange={(e) => setQuery(e.target.value)} />
  );
  if (!rows) return <p className="muted">Loading…</p>;
  if (!allRows.length) return <p className="muted">{empty}</p>;
  if (!rows.length) return <>{box}<p className="muted">No matches for “{query}”.</p></>;
  return (
    <>
    {box}
    <div className="scroll">
      <table>
        <thead><tr>{columns.map((c) => <th key={c.label}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? row.student_id ?? i}>
              {columns.map((c) => <td key={c.label}>{c.render ? c.render(row) : row[c.key] ?? '—'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

export function Field({ label, options, value, onChange, ...props }) {
  return (
    <label>
      {label}
      {options ? (
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props}>
          <option value="">Select…</option>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      ) : (
        <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />
      )}
    </label>
  );
}

export const money = (cents) =>
  `Rs. ${(cents / 100).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
