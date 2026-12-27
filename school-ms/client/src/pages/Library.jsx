import { useState } from 'react';
import { api } from '../api';
import { Field, Message, Table, useLoad } from '../ui';

const EMPTY = { title: '', author: '', category: '', copies: 1 };

export default function Library({ role }) {
  const manage = role === 'admin' || role === 'staff';
  const seesLoans = manage || role === 'student';
  const books = useLoad('/library/books');
  const categories = useLoad('/library/categories');
  const loans = useLoad(seesLoans ? '/library/loans' : null);
  const students = useLoad(manage ? '/students' : null);
  const [category, setCategory] = useState('');
  const [book, setBook] = useState(EMPTY);
  const [loan, setLoan] = useState({ book_id: '', student_id: '', due_on: '' });
  const [status, setStatus] = useState({});

  async function act(request, ok) {
    setStatus({});
    try {
      await request();
      setStatus({ ok });
      books.reload();
      loans.reload();
    } catch (e) {
      setStatus({ error: e.message });
    }
  }
  const saveBook = (e) => {
    e.preventDefault();
    act(async () => {
      await api(book.id ? `/library/books/${book.id}` : '/library/books', book.id ? 'PUT' : 'POST', book);
      setBook(EMPTY);
    }, 'Book saved.');
  };
  const issue = (e) => {
    e.preventDefault();
    act(async () => {
      await api('/library/loans', 'POST', loan);
      setLoan({ book_id: '', student_id: '', due_on: '' });
    }, 'Book issued.');
  };
  const setB = (key) => (value) => setBook({ ...book, [key]: value });
  const setL = (key) => (value) => setLoan({ ...loan, [key]: value });
  const remove = (b) => window.confirm(`Delete ${b.title}?`) && act(() => api(`/library/books/${b.id}`, 'DELETE'), 'Book deleted.');

  return (
    <>
      <header><h1>Library</h1></header>
      <Message error={books.error || loans.error || status.error} ok={status.ok} />
      {manage && (
        <>
          <h2>{book.id ? 'Edit book' : 'Add a book'}</h2>
          <form className="card grid" onSubmit={saveBook}>
            <Field label="Title" required value={book.title} onChange={setB('title')} />
            <Field label="Author" required value={book.author} onChange={setB('author')} />
            <Field label="Category" required value={book.category} onChange={setB('category')}
              options={(categories.data || []).map((c) => [c, c])} />
            <Field label="Copies" type="number" min="0" required value={book.copies} onChange={setB('copies')} />
            <div className="actions">
              <button>Save book</button>
              {book.id && <button type="button" className="secondary" onClick={() => setBook(EMPTY)}>Cancel</button>}
            </div>
          </form>
          <h2>Issue a book</h2>
          <form className="card grid" onSubmit={issue}>
            <Field label="Book" required value={loan.book_id} onChange={setL('book_id')}
              options={(books.data || []).filter((b) => b.available > 0).map((b) => [b.id, b.title])} />
            <Field label="Student" required value={loan.student_id} onChange={setL('student_id')}
              options={(students.data || []).map((s) => [s.id, `${s.admission_no} · ${s.name}`])} />
            <Field label="Due date" type="date" required value={loan.due_on} onChange={setL('due_on')} />
            <div className="actions"><button>Issue book</button></div>
          </form>
        </>
      )}
      <h2>Catalogue</h2>
      <div className="grid filter">
        <Field label="Category" value={category} onChange={setCategory} options={(categories.data || []).map((c) => [c, c])} />
      </div>
      <Table
        rows={books.data?.filter((b) => !category || b.category === category)}
        empty="No books in this category."
        search="books by title, author or category"
        columns={[
          { label: 'Title', key: 'title' },
          { label: 'Author', key: 'author' },
          { label: 'Category', key: 'category' },
          { label: 'Available', render: (b) => `${b.available} of ${b.copies}` },
          ...(manage ? [{
            label: 'Actions',
            render: (b) => (
              <span className="actions">
                <button className="link" onClick={() => { setBook(b); window.scrollTo(0, 0); }}>Edit</button>
                <button className="link danger" onClick={() => remove(b)}>Delete</button>
              </span>
            ),
          }] : []),
        ]}
      />
      {seesLoans && (
        <>
          <h2>{manage ? 'Loans' : 'My loans'}</h2>
          <Table
            rows={loans.data}
            empty="No loans."
            search="loans"
            columns={[
              { label: 'Book', key: 'title' },
              ...(manage ? [{ label: 'Student', render: (l) => `${l.admission_no} · ${l.student_name}` }] : []),
              { label: 'Issued', key: 'issued_on' },
              { label: 'Due', key: 'due_on' },
              {
                label: 'Returned',
                render: (l) => l.returned_on ?? (manage
                  ? <button className="link" onClick={() => act(() => api(`/library/loans/${l.id}/return`, 'PUT'), 'Book returned.')}>Mark returned</button>
                  : 'Not yet'),
              },
            ]}
          />
        </>
      )}
    </>
  );
}
