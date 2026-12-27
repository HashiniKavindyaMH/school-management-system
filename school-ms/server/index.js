const app = require('./app');
const db = require('./db');
const { hashPassword } = require('./util');

// First start on a hosting service: SEED_DEMO=true loads the demo data (public passwords!).
// Otherwise ADMIN_PASSWORD creates just the admin account.
if (!db.get('SELECT 1 FROM users')) {
  if (process.env.SEED_DEMO === 'true') require('./seed')();
  else if (process.env.ADMIN_PASSWORD) {
    db.run("INSERT INTO users (username, password_hash, role) VALUES ('admin', ?, 'admin')",
      hashPassword(process.env.ADMIN_PASSWORD));
  }
}

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`School system running on port ${port}`));
