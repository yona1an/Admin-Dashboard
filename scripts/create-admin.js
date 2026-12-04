require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { pool, initializeDatabase } = require('../server/db');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(resolve => rl.question(q, resolve));
(async () => {
  try {
    await initializeDatabase();
    const existing = await pool.query('SELECT COUNT(*)::int AS count FROM users');
    if (existing.rows[0].count > 0) {
      console.log('An account already exists. Sign in and create additional users from User management.');
      process.exitCode = 1; return;
    }
    const name = (await ask('Administrator name: ')).trim();
    const email = (await ask('Administrator email: ')).trim().toLowerCase();
    const password = await ask('Administrator password (minimum 10 characters): ');
    if (name.length < 2 || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 200) throw new Error('Invalid details. Enter a valid name, email, and password of 10–200 characters.');
    const hash = await bcrypt.hash(password, 12);
    await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'administrator')", [name,email,hash]);
    console.log('Administrator account created. Start the server with: npm start');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  finally { rl.close(); await pool.end(); }
})();
