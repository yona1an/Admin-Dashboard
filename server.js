require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { pool, initializeDatabase } = require('./server/db');
const PostgresSessionStore = require('./server/session-store');
const { ROLE_PERMISSIONS, requirePermission } = require('./server/permissions');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) throw new Error('SESSION_SECRET must be set to a random value of at least 32 characters in production.');
app.disable('x-powered-by');
if (isProduction) app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '100kb' }));
app.use(session({
  store: new PostgresSessionStore(), name: 'stockroom.sid',
  secret: process.env.SESSION_SECRET || 'development-only-change-this-secret-before-deployment',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: isProduction, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }
}));

const publicUser = row => row && ({ id: row.id, name: row.name, email: row.email, role: row.role, active: Boolean(row.active), createdAt: row.created_at });
app.use('/api', async (req, res, next) => {
  try {
    if (req.session.userId) {
      const { rows } = await pool.query('SELECT id,name,email,role,active,created_at FROM users WHERE id=$1', [req.session.userId]);
      const user = rows[0];
      if (user && user.active) req.user = user;
      else req.session.destroy(() => {});
    }
    next();
  } catch (error) { next(error); }
});

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many login attempts. Please wait and try again.' } });
app.get('/api/auth/me', (req, res) => {
  if (!req.user) return res.json({ authenticated: false });
  res.json({ authenticated: true, user: publicUser(req.user), permissions: ROLE_PERMISSIONS[req.user.role] || [] });
});
app.post('/api/auth/login', loginLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password || email.length > 254 || password.length > 200) return res.status(400).json({ error: 'Enter your email and password.' });
    const { rows } = await pool.query('SELECT * FROM users WHERE LOWER(email)=LOWER($1)', [email]);
    const row = rows[0];
    const valid = row && row.active && await bcrypt.compare(password, row.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password.' });
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.userId = row.id;
      req.session.save(saveErr => {
        if (saveErr) return next(saveErr);
        res.json({ authenticated: true, user: publicUser(row), permissions: ROLE_PERMISSIONS[row.role] || [] });
      });
    });
  } catch (err) { next(err); }
});
app.get('/api/support-contacts', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    if (req.user.role === 'administrator') return res.json({ contacts: [] });
    const { rows: admins } = await pool.query(
      "SELECT name,email FROM users WHERE role='administrator' AND active=TRUE ORDER BY id LIMIT 1"
    );
    const admin = admins[0] ? { label: 'Admin', name: 'Admin', email: admins[0].email, role: 'administrator' } : null;
    if (req.user.role === 'warehouse_manager') {
      return res.json({ contacts: admin ? [admin] : [] });
    }
    if (req.user.role === 'warehouse_staff' || req.user.role === 'viewer') {
      const { rows: managers } = await pool.query(
        "SELECT name,email FROM users WHERE role='warehouse_manager' AND active=TRUE ORDER BY name"
      );
      const contacts = managers.map(user => ({ label: user.name, name: user.name, email: user.email, role: 'warehouse_manager' }));
      if (admin) contacts.push(admin);
      return res.json({ contacts });
    }
    return res.status(403).json({ error: 'You do not have permission to access support contacts.' });
  } catch (error) { next(error); }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'Could not end the session.' });
    res.clearCookie('stockroom.sid', { httpOnly: true, sameSite: 'lax', secure: isProduction });
    res.json({ success: true });
  });
});

app.patch('/api/auth/profile', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    const name = req.body.name === undefined ? req.user.name : String(req.body.name).trim();
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must contain 2–80 characters.' });
    let passwordHash;
    if (req.body.newPassword !== undefined && String(req.body.newPassword).length) {
      const currentPassword = String(req.body.currentPassword || '');
      const newPassword = String(req.body.newPassword);
      if (newPassword.length < 10 || newPassword.length > 200) return res.status(400).json({ error: 'New password must be 10–200 characters.' });
      const { rows } = await pool.query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
      if (!currentPassword || !await bcrypt.compare(currentPassword, rows[0].password_hash)) {
        return res.status(400).json({ error: 'Your current password is incorrect.' });
      }
      passwordHash = await bcrypt.hash(newPassword, 12);
    }
    const result = passwordHash
      ? await pool.query('UPDATE users SET name=$1,password_hash=$2,updated_at=NOW() WHERE id=$3 RETURNING id,name,email,role,active,created_at', [name,passwordHash,req.user.id])
      : await pool.query('UPDATE users SET name=$1,updated_at=NOW() WHERE id=$2 RETURNING id,name,email,role,active,created_at', [name,req.user.id]);
    req.user = result.rows[0];
    res.json({ user: publicUser(result.rows[0]) });
  } catch (error) { next(error); }
});

app.get('/api/users', requirePermission('users:manage'), async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT id,name,email,role,active,created_at FROM users ORDER BY name');
    res.json({ users: rows.map(publicUser), roles: Object.keys(ROLE_PERMISSIONS) });
  } catch (error) { next(error); }
});
app.post('/api/users', requirePermission('users:manage'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = String(req.body.role || '');
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must contain 2–80 characters.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < 10 || password.length > 200) return res.status(400).json({ error: 'Password must be at least 10 characters.' });
    if (!ROLE_PERMISSIONS[role]) return res.status(400).json({ error: 'Select a valid role.' });
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(`INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4)
      RETURNING id,name,email,role,active,created_at`, [name,email,hash,role]);
    res.status(201).json({ user: publicUser(rows[0]) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' });
    next(err);
  }
});
app.patch('/api/users/:id', requirePermission('users:manage'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid user ID.' });
    const found = await pool.query('SELECT * FROM users WHERE id=$1', [id]);
    const current = found.rows[0];
    if (!current) return res.status(404).json({ error: 'User not found.' });
    const name = req.body.name === undefined ? current.name : String(req.body.name).trim();
    const email = req.body.email === undefined ? current.email : String(req.body.email).trim().toLowerCase();
    const role = req.body.role === undefined ? current.role : String(req.body.role);
    const active = req.body.active === undefined ? current.active : Boolean(req.body.active);
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must contain 2–80 characters.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!ROLE_PERMISSIONS[role]) return res.status(400).json({ error: 'Select a valid role.' });
    if (id === Number(req.user.id) && (!active || role !== 'administrator')) return res.status(400).json({ error: 'You cannot deactivate yourself or remove your administrator role.' });
    let hash = current.password_hash;
    if (req.body.password) {
      const password = String(req.body.password);
      if (password.length < 10 || password.length > 200) return res.status(400).json({ error: 'New password must be at least 10 characters.' });
      hash = await bcrypt.hash(password, 12);
    }
    const { rows } = await pool.query(`UPDATE users SET name=$1,email=$2,role=$3,active=$4,password_hash=$5,updated_at=NOW()
      WHERE id=$6 RETURNING id,name,email,role,active,created_at`, [name,email,role,active,hash,id]);
    res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' });
    next(err);
  }
});

app.use('/api', require('./server/inventory'));

app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ error: err.status ? err.message : 'An unexpected server error occurred.' }); });

initializeDatabase().then(() => {
  app.listen(PORT, () => console.log(`Stockroom is running at http://localhost:${PORT}`));
}).catch(error => {
  console.error('Could not initialize PostgreSQL:', error);
  process.exit(1);
});
