const session = require('express-session');
const { pool } = require('./db');

class PostgresSessionStore extends session.Store {
  get(sid, callback) {
    pool.query('SELECT sess FROM sessions WHERE sid=$1 AND expire > NOW()', [sid])
      .then(({ rows }) => callback(null, rows[0] ? rows[0].sess : null))
      .catch(callback);
  }
  set(sid, sess, callback = () => {}) {
    const expiry = sess.cookie?.expires ? new Date(sess.cookie.expires) : new Date(Date.now() + Number(sess.cookie?.maxAge || 8 * 60 * 60 * 1000));
    pool.query(`INSERT INTO sessions(sid,sess,expire) VALUES($1,$2,$3)
      ON CONFLICT(sid) DO UPDATE SET sess=EXCLUDED.sess, expire=EXCLUDED.expire`, [sid, sess, expiry])
      .then(() => callback(null)).catch(callback);
  }
  destroy(sid, callback = () => {}) {
    pool.query('DELETE FROM sessions WHERE sid=$1', [sid]).then(() => callback(null)).catch(callback);
  }
  touch(sid, sess, callback = () => {}) {
    const expiry = sess.cookie?.expires ? new Date(sess.cookie.expires) : new Date(Date.now() + Number(sess.cookie?.maxAge || 8 * 60 * 60 * 1000));
    pool.query('UPDATE sessions SET expire=$1 WHERE sid=$2', [expiry, sid]).then(() => callback(null)).catch(callback);
  }
}
module.exports = PostgresSessionStore;
