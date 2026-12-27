// The public front page.
import { SCHOOL } from '../site';
import { Table, money, useLoad } from '../ui';

export default function Home({ onLogin, onApply }) {
  const bus = useLoad('/public/bus');
  const map = `https://maps.google.com/maps?q=${encodeURIComponent(SCHOOL.mapQuery)}`;
  return (
    <div className="home">
      <div className="topbar">
        <span>📞 <a href={`tel:${SCHOOL.phone.replace(/\s/g, '')}`}>{SCHOOL.phone}</a></span>
        <span>✉ <a href={`mailto:${SCHOOL.email}`}>{SCHOOL.email}</a></span>
        <span className="spacer" />
        <button className="plain" onClick={onLogin}>Student login →</button>
        <button className="cta" onClick={onApply}>Apply now →</button>
      </div>
      <div className="mainnav">
        <strong>{SCHOOL.name}</strong>
        <a href="#life">School life</a>
        <a href="#bus">Bus service</a>
        <a href="#contact">Contact &amp; location</a>
      </div>

      <div className="banner">
        <img src={SCHOOL.banner} alt={`${SCHOOL.name} building and school bus`} />
        <div>
          <h1>{SCHOOL.name}</h1>
          <p>{SCHOOL.motto}</p>
          <button className="cta" onClick={onApply}>Admissions open: apply now</button>
        </div>
      </div>

      <section id="life">
        <h2>School life</h2>
        <div className="tiles">
          {SCHOOL.gallery.map((g) => (
            <figure key={g.title}>
              <img src={g.image} alt={g.title} />
              <figcaption><strong>{g.title}</strong>{g.text}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="bus">
        <h2>School bus service</h2>
        <p>Students choose a route after signing in. Seats are limited.</p>
        <Table
          rows={bus.data}
          empty="Bus routes will be announced soon."
          columns={[
            { label: 'Route', key: 'name' }, { label: 'Stops', key: 'stops' },
            { label: 'Pickup', key: 'pickup_time' }, { label: 'Drop-off', key: 'dropoff_time' },
            { label: 'Monthly fee', render: (r) => money(r.monthly_fee * 100) },
            { label: 'Seats left', key: 'seats_left' },
          ]}
        />
      </section>

      <section id="contact">
        <h2>Contact and location</h2>
        <div className="contact">
          <dl className="card details">
            <dt>Address</dt><dd>{SCHOOL.address}</dd>
            <dt>Telephone</dt><dd>{SCHOOL.phone}</dd>
            <dt>Email</dt><dd>{SCHOOL.email}</dd>
            <dt>School hours</dt><dd>{SCHOOL.hours}</dd>
            <dt>Directions</dt><dd><a href={map} target="_blank" rel="noreferrer">Open in Google Maps</a></dd>
          </dl>
          <iframe title="School location map" src={`${map}&output=embed`} loading="lazy" />
        </div>
      </section>
      <footer>© {new Date().getFullYear()} {SCHOOL.name} · {SCHOOL.address} · {SCHOOL.phone}</footer>
    </div>
  );
}
