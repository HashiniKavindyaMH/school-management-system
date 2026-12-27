import { useState } from 'react';
import { api } from '../api';
import { Message, Table, money, useLoad } from '../ui';
import Crud from './Crud';

const base = [
  { label: 'Route', key: 'name' }, { label: 'Stops', key: 'stops' },
  { label: 'Pickup', key: 'pickup_time' }, { label: 'Drop-off', key: 'dropoff_time' },
  { label: 'Monthly fee', render: (r) => money(r.monthly_fee * 100) },
  { label: 'Seats used', render: (r) => `${r.riders} of ${r.seats}` },
  { label: 'Driver', render: (r) => (r.driver_name ? `${r.driver_name} ${r.driver_phone ?? ''}` : '—') },
];

function Riders() {
  const riders = useLoad('/bus-riders');
  return (
    <>
      <h2>Students using the bus</h2>
      <Message error={riders.error} />
      <Table rows={riders.data} empty="No students have joined a route." search="riders"
        columns={[
          { label: 'Admission no.', key: 'admission_no' }, { label: 'Name', key: 'name' },
          { label: 'Route', key: 'route' }, { label: 'Guardian phone', key: 'guardian_phone' },
        ]} />
    </>
  );
}

function MyBus() {
  const routes = useLoad('/bus');
  const [failure, setFailure] = useState('');
  async function act(path) {
    setFailure('');
    try { await api(path, 'POST'); routes.reload(); } catch (e) { setFailure(e.message); }
  }
  return (
    <>
      <header><h1>School bus</h1></header>
      <p className="muted">Join one route. The driver’s phone number appears after you join.</p>
      <Message error={routes.error || failure} />
      <Table rows={routes.data} empty="No bus routes yet." search="routes or stops"
        columns={[...base, {
          label: 'My route',
          render: (r) => (r.joined
            ? <button className="link danger" onClick={() => act('/bus/leave')}>Leave</button>
            : <button className="link" onClick={() => act(`/bus/${r.id}/join`)}>Join</button>),
        }]} />
    </>
  );
}

export default function Bus({ role }) {
  if (role === 'student') return <MyBus />;
  if (role === 'teacher') {
    return <Crud title="School bus" path="/bus" columns={base} fields={[]} />;
  }
  return (
    <>
      <Crud title="School bus" path="/bus" canEdit columns={base}
        fields={[
          { name: 'name', label: 'Route name', required: true },
          { name: 'stops', label: 'Stops', required: true },
          { name: 'pickup_time', label: 'Pickup time', type: 'time', required: true },
          { name: 'dropoff_time', label: 'Drop-off time', type: 'time', required: true },
          { name: 'monthly_fee', label: 'Monthly fee (Rs.)', type: 'number', min: 0, required: true },
          { name: 'seats', label: 'Seats', type: 'number', min: 1, required: true },
          { name: 'driver_name', label: 'Driver name' },
          { name: 'driver_phone', label: 'Driver phone' },
        ]} />
      <Riders />
    </>
  );
}
