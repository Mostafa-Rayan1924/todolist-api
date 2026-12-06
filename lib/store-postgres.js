'use strict';

// Postgres store. Used when DATABASE_URL is set, which is what runs on Vercel.
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;
const isLocalHost = /localhost|127\.0\.0\.1/.test(connectionString);

const pool = new Pool({
  connectionString,
  // Neon (and most hosted Postgres) need SSL. If the connection string already
  // contains sslmode=..., pg reads it from there, so we only set it when it is
  // missing and the database is not on this machine.
  ssl: isLocalHost || /sslmode=/.test(connectionString) ? undefined : { rejectUnauthorized: false },
  // Serverless: many small instances, so keep each pool tiny.
  max: 1,
});

// --- table setup -----------------------------------------------------------

let ready = null;

// Runs once per process, however many requests arrive at the same time.
function init() {
  if (!ready) {
    ready = createTables().catch((error) => {
      ready = null; // let the next request try again instead of caching the failure
      throw error;
    });
  }
  return ready;
}

async function createTables() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    // Advisory lock: if two cold starts run this at the same moment, one waits
    // for the other. The lock is released automatically when we COMMIT.
    await client.query('SELECT pg_advisory_xact_lock(727001)');

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id            uuid PRIMARY KEY,
        email         text NOT NULL UNIQUE,
        password_hash text NOT NULL,
        created_at    timestamptz NOT NULL DEFAULT now()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS todos (
        id         uuid PRIMARY KEY,
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title      text NOT NULL,
        notes      text,
        done       boolean NOT NULL DEFAULT false,
        due_date   date,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await client.query('CREATE INDEX IF NOT EXISTS todos_user_created_idx ON todos (user_id, created_at DESC)');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// --- users -----------------------------------------------------------------

// Returns the new user, or null when the email is already taken.
// The UNIQUE constraint on email is the referee, so two people registering the
// same email at the same moment cannot both succeed.
async function createUser({ email, password_hash }) {
  await init();

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (id, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [randomUUID(), email, password_hash],
    );

    return rows[0];
  } catch (error) {
    // 23505 is Postgres for "unique constraint violated": the email is taken.
    if (error.code === '23505') return null;
    throw error;
  }
}

async function findUserByEmail(email) {
  await init();

  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  return rows[0] || null;
}

async function findUserById(id) {
  await init();

  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0] || null;
}

// --- todos -----------------------------------------------------------------

// Every query carries user_id in the WHERE clause, so one user can never read
// or change another user's rows by guessing an id.
function escapeLike(text) {
  // Keep % and _ typed into ?q= from acting as LIKE wildcards.
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// The columns we send back. due_date is a real date column, but node-postgres
// would turn it into a JS Date object, and the API speaks YYYY-MM-DD, so we ask
// Postgres for its text form.
const FIELDS = 'id, user_id, title, notes, done, due_date::text AS due_date, created_at, updated_at';

async function list(userId, { done, q } = {}) {
  await init();

  const where = ['user_id = $1'];
  const values = [userId];

  if (done !== undefined) {
    values.push(done);
    where.push(`done = $${values.length}`);
  }

  if (q) {
    values.push(`%${escapeLike(q)}%`);
    where.push(`(title ILIKE $${values.length} OR notes ILIKE $${values.length})`);
  }

  const { rows } = await pool.query(
    `SELECT ${FIELDS} FROM todos
      WHERE ${where.join(' AND ')}
      ORDER BY created_at DESC`,
    values,
  );

  return rows;
}

async function create(userId, input) {
  await init();

  const { rows } = await pool.query(
    `INSERT INTO todos (id, user_id, title, notes, due_date)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${FIELDS}`,
    [randomUUID(), userId, input.title, input.notes ?? null, input.due_date ?? null],
  );

  return rows[0];
}

async function get(userId, id) {
  await init();

  const { rows } = await pool.query(`SELECT ${FIELDS} FROM todos WHERE id = $1 AND user_id = $2`, [id, userId]);
  return rows[0] || null;
}

async function update(userId, id, patch) {
  await init();

  const sets = [];
  const values = [];

  for (const column of ['title', 'notes', 'done', 'due_date']) {
    if (patch[column] === undefined) continue;
    values.push(patch[column]);
    sets.push(`${column} = $${values.length}`);
  }

  if (sets.length === 0) return get(userId, id); // nothing to change

  values.push(id, userId);
  const { rows } = await pool.query(
    `UPDATE todos
        SET ${sets.join(', ')}, updated_at = now()
      WHERE id = $${values.length - 1} AND user_id = $${values.length}
      RETURNING ${FIELDS}`,
    values,
  );

  return rows[0] || null;
}

async function remove(userId, id) {
  await init();

  const result = await pool.query('DELETE FROM todos WHERE id = $1 AND user_id = $2', [id, userId]);
  return result.rowCount > 0;
}

module.exports = {
  createUser,
  findUserByEmail,
  findUserById,
  list,
  create,
  get,
  update,
  remove,
};
