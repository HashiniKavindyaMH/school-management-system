// School bus routes and which students ride them.
const express = require('express');
const db = require('../db');
const { fail, text, optional, allow } = require('../util');

const open = express.Router();
const signedIn = express.Router();
const managers = allow('admin', 'staff');
const student = allow('student');
const RIDERS = '(SELECT COUNT(*) FROM bus_riders r WHERE r.route_id = b.id)';

// Public: no driver details.
open.get('/public/bus', (req, res) => res.json(db.all(
  `SELECT b.id, b.name, b.stops, b.pickup_time, b.dropoff_time, b.monthly_fee, b.seats - ${RIDERS} AS seats_left
   FROM bus_routes b ORDER BY b.name`)));

signedIn.get('/bus', (req, res) => {
  const routes = db.all(`SELECT b.*, ${RIDERS} AS riders FROM bus_routes b ORDER BY b.name`);
  if (req.user.role !== 'student') return res.json(routes);
  const mine = db.get('SELECT route_id FROM bus_riders WHERE student_id = ?', req.user.studentId)?.route_id;
  // Students see the driver's phone only for the route they ride.
  res.json(routes.map((r) => (r.id === mine ? { ...r, joined: 1 } : { ...r, driver_name: null, driver_phone: null })));
});

function fields(b) {
  const seats = Number(b.seats);
  const fee = Number(b.monthly_fee);
  if (!Number.isInteger(seats) || seats < 1) fail(400, 'Enter the number of seats');
  if (!(fee >= 0)) fail(400, 'Enter the monthly fee');
  return [text(b.name, 'Route name'), text(b.stops, 'Stops'), text(b.pickup_time, 'Pickup time'),
    text(b.dropoff_time, 'Drop-off time'), fee, seats, optional(b.driver_name), optional(b.driver_phone)];
}

signedIn.post('/bus', managers, (req, res) => {
  db.run(`INSERT INTO bus_routes (name, stops, pickup_time, dropoff_time, monthly_fee, seats, driver_name, driver_phone)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, ...fields(req.body));
  res.status(201).json({ ok: true });
});

signedIn.put('/bus/:id', managers, (req, res) => {
  const values = fields(req.body);
  const taken = db.get('SELECT COUNT(*) AS n FROM bus_riders WHERE route_id = ?', req.params.id).n;
  if (values[5] < taken) fail(400, `${taken} students already use this route`);
  const r = db.run(`UPDATE bus_routes SET name = ?, stops = ?, pickup_time = ?, dropoff_time = ?, monthly_fee = ?, seats = ?,
                    driver_name = ?, driver_phone = ? WHERE id = ?`, ...values, req.params.id);
  if (!r.changes) fail(404, 'Route not found');
  res.json({ ok: true });
});

signedIn.delete('/bus/:id', managers, (req, res) => {
  if (!db.run('DELETE FROM bus_routes WHERE id = ?', req.params.id).changes) fail(404, 'Route not found');
  res.json({ ok: true });
});

signedIn.get('/bus-riders', managers, (req, res) => res.json(db.all(
  `SELECT s.id, s.admission_no, s.name, s.guardian_phone, b.name AS route FROM bus_riders r
   JOIN students s ON s.id = r.student_id JOIN bus_routes b ON b.id = r.route_id ORDER BY b.name, s.name`)));

// A student rides one route at a time; joining another moves them.
signedIn.post('/bus/:id/join', student, (req, res) => {
  db.transaction(() => {
    const route = db.get(`SELECT b.seats - ${RIDERS} AS free FROM bus_routes b WHERE b.id = ?`, req.params.id)
      || fail(404, 'Route not found');
    const already = db.get('SELECT 1 FROM bus_riders WHERE student_id = ? AND route_id = ?', req.user.studentId, req.params.id);
    if (!already && route.free < 1) fail(400, 'This bus is full');
    db.run(`INSERT INTO bus_riders (student_id, route_id) VALUES (?, ?)
            ON CONFLICT (student_id) DO UPDATE SET route_id = excluded.route_id`, req.user.studentId, req.params.id);
  });
  res.json({ ok: true });
});

signedIn.post('/bus/leave', student, (req, res) => {
  db.run('DELETE FROM bus_riders WHERE student_id = ?', req.user.studentId);
  res.json({ ok: true });
});

module.exports = { open, signedIn };
