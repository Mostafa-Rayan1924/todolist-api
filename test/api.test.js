'use strict';

// Run with: npm test
// These tests use the in-memory store (DATABASE_URL is not set), so they need
// no database and no internet.

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const app = require('../lib/app');

let counter = 0;

function uniqueEmail() {
  counter += 1;
  return `user${Date.now()}x${counter}@example.com`;
}

// Registers a user and returns their token, ready for the todo routes.
async function registerUser(email = uniqueEmail(), password = 'password123') {
  const response = await request(app).post('/api/auth/register').send({ email, password });
  assert.equal(response.status, 201, JSON.stringify(response.body));

  return { email, password, token: response.body.token, user: response.body.user };
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

// --- health ---------------------------------------------------------------

test('GET /api/health says the API is up and which store it uses', async () => {
  const response = await request(app).get('/api/health');

  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
  assert.equal(response.body.storage, 'memory');
  assert.ok(Date.parse(response.body.time));
});

// --- accounts -------------------------------------------------------------

test('POST /api/auth/register creates an account and returns a token', async () => {
  const email = uniqueEmail();
  const response = await request(app).post('/api/auth/register').send({ email, password: 'password123' });

  assert.equal(response.status, 201);
  assert.equal(typeof response.body.token, 'string');
  assert.equal(response.body.token.split('.').length, 3, 'a token has three parts');
  assert.equal(response.body.user.email, email);
  assert.match(response.body.user.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.ok(Date.parse(response.body.user.created_at));
});

test('register never returns the password or the password hash', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email: uniqueEmail(), password: 'password123' });

  const body = JSON.stringify(response.body);
  assert.equal(body.includes('password'), false, body);
  assert.equal(body.includes('password123'), false, body);
});

test('POST /api/auth/register rejects an email that is already used', async () => {
  const email = uniqueEmail();
  await registerUser(email);

  const response = await request(app).post('/api/auth/register').send({ email, password: 'another-one-1' });

  assert.equal(response.status, 409);
  assert.match(response.body.error, /already registered/i);
});

test('POST /api/auth/register rejects a weak password and a bad email', async () => {
  const shortPassword = await request(app)
    .post('/api/auth/register')
    .send({ email: uniqueEmail(), password: 'short' });
  const badEmail = await request(app)
    .post('/api/auth/register')
    .send({ email: 'not-an-email', password: 'password123' });
  const missing = await request(app).post('/api/auth/register').send({});

  assert.equal(shortPassword.status, 400);
  assert.equal(badEmail.status, 400);
  assert.equal(missing.status, 400);
});

test('POST /api/auth/login returns a token for the right password', async () => {
  const { email, password, user } = await registerUser();

  const response = await request(app).post('/api/auth/login').send({ email, password });

  assert.equal(response.status, 200);
  assert.equal(typeof response.body.token, 'string');
  assert.equal(response.body.user.id, user.id);
  assert.equal(JSON.stringify(response.body).includes('password'), false);
});

test('POST /api/auth/login rejects a wrong password and an unknown email', async () => {
  const { email } = await registerUser();

  const wrongPassword = await request(app).post('/api/auth/login').send({ email, password: 'wrong-password' });
  const unknownEmail = await request(app)
    .post('/api/auth/login')
    .send({ email: uniqueEmail(), password: 'password123' });

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  // Same message for both, so the route cannot be used to find real emails.
  assert.equal(wrongPassword.body.error, unknownEmail.body.error);
});

test('GET /api/auth/me returns the logged-in user', async () => {
  const { email, token, user } = await registerUser();

  const response = await request(app).get('/api/auth/me').set(bearer(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.user.id, user.id);
  assert.equal(response.body.user.email, email);
  assert.equal(JSON.stringify(response.body).includes('password'), false);
});

test('a missing or broken token gets 401 on every private route', async () => {
  const noToken = await request(app).get('/api/todos');
  const junkToken = await request(app).get('/api/todos').set('Authorization', 'Bearer not-a-real-token');
  const wrongScheme = await request(app).get('/api/auth/me').set('Authorization', 'Basic abc');

  assert.equal(noToken.status, 401);
  assert.equal(junkToken.status, 401);
  assert.equal(wrongScheme.status, 401);
  assert.equal(typeof noToken.body.error, 'string');
});

test('a token signed with another secret is rejected', async () => {
  const jwt = require('jsonwebtoken');
  const forged = jwt.sign({ sub: '00000000-0000-4000-8000-000000000000' }, 'some-other-secret-value');

  const response = await request(app).get('/api/todos').set(bearer(forged));

  assert.equal(response.status, 401);
});

// --- todos ----------------------------------------------------------------

test('POST /api/todos creates a todo for the logged-in user', async () => {
  const { token, user } = await registerUser();

  const response = await request(app).post('/api/todos').set(bearer(token)).send({ title: '  Buy milk  ' });

  assert.equal(response.status, 201);
  assert.equal(response.body.title, 'Buy milk'); // trimmed
  assert.equal(response.body.done, false);
  assert.equal(response.body.notes, null);
  assert.equal(response.body.due_date, null);
  assert.equal(response.body.user_id, user.id);
  assert.ok(Date.parse(response.body.created_at));
  assert.ok(Date.parse(response.body.updated_at));
});

test('POST /api/todos keeps notes and a valid due_date', async () => {
  const { token } = await registerUser();

  const response = await request(app)
    .post('/api/todos')
    .set(bearer(token))
    .send({ title: 'with extras', notes: 'from the test', due_date: '2026-12-20' });

  assert.equal(response.status, 201);
  assert.equal(response.body.notes, 'from the test');
  assert.equal(response.body.due_date, '2026-12-20');
});

test('GET /api/todos lists only my todos, newest first', async () => {
  const { token } = await registerUser();

  const first = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'older' });
  const second = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'newer' });

  const response = await request(app).get('/api/todos').set(bearer(token));

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map((todo) => todo.id), [second.body.id, first.body.id]);
});

test('GET /api/todos?done=false hides the todos that are done', async () => {
  const { token } = await registerUser();

  const open = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'open one' });
  const closed = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'closed one' });
  await request(app).patch(`/api/todos/${closed.body.id}`).set(bearer(token)).send({ done: true });

  const done = await request(app).get('/api/todos').set(bearer(token)).query({ done: 'true' });
  const notDone = await request(app).get('/api/todos').set(bearer(token)).query({ done: 'false' });

  assert.deepEqual(done.body.map((todo) => todo.id), [closed.body.id]);
  assert.deepEqual(notDone.body.map((todo) => todo.id), [open.body.id]);
});

test('GET /api/todos?q= searches the title and the notes', async () => {
  const { token } = await registerUser();

  const inTitle = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'shopping list' });
  const inNotes = await request(app)
    .post('/api/todos')
    .set(bearer(token))
    .send({ title: 'other thing', notes: 'remember the shopping bags' });
  await request(app).post('/api/todos').set(bearer(token)).send({ title: 'unrelated' });

  const response = await request(app).get('/api/todos').set(bearer(token)).query({ q: 'shopping' });

  assert.equal(response.status, 200);
  assert.deepEqual(
    response.body.map((todo) => todo.id).sort(),
    [inTitle.body.id, inNotes.body.id].sort(),
  );
});

test('GET /api/todos?q= treats % and _ as normal characters', async () => {
  const { token } = await registerUser();
  await request(app).post('/api/todos').set(bearer(token)).send({ title: '100% done' });

  const response = await request(app).get('/api/todos').set(bearer(token)).query({ q: '100%_' });

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, []);
});

test('GET /api/todos/:id returns one todo', async () => {
  const { token } = await registerUser();
  const created = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'single' });

  const response = await request(app).get(`/api/todos/${created.body.id}`).set(bearer(token));

  assert.equal(response.status, 200);
  assert.equal(response.body.id, created.body.id);
  assert.equal(response.body.title, 'single');
});

test('GET /api/todos/:id is 404 for a missing id and for an id that is not a uuid', async () => {
  const { token } = await registerUser();

  const missing = await request(app).get('/api/todos/00000000-0000-4000-8000-000000000000').set(bearer(token));
  const notAUuid = await request(app).get('/api/todos/not-a-uuid').set(bearer(token));

  assert.equal(missing.status, 404);
  assert.equal(notAUuid.status, 404);
  assert.equal(typeof missing.body.error, 'string');
});

test('PATCH /api/todos/:id changes the title and marks it done', async () => {
  const { token } = await registerUser();
  const created = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'before' });

  const response = await request(app)
    .patch(`/api/todos/${created.body.id}`)
    .set(bearer(token))
    .send({ title: 'after', done: true });

  assert.equal(response.status, 200);
  assert.equal(response.body.title, 'after');
  assert.equal(response.body.done, true);

  const reread = await request(app).get(`/api/todos/${created.body.id}`).set(bearer(token));
  assert.equal(reread.body.title, 'after');
  assert.equal(reread.body.done, true);
});

test('PATCH /api/todos/:id with an empty body changes nothing and still answers 200', async () => {
  const { token } = await registerUser();
  const created = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'unchanged' });

  const response = await request(app).patch(`/api/todos/${created.body.id}`).set(bearer(token)).send({});

  assert.equal(response.status, 200);
  assert.equal(response.body.title, 'unchanged');
});

test('PATCH /api/todos/:id is 404 for an id that does not exist', async () => {
  const { token } = await registerUser();

  const response = await request(app)
    .patch('/api/todos/00000000-0000-4000-8000-000000000000')
    .set(bearer(token))
    .send({ done: true });

  assert.equal(response.status, 404);
});

test('DELETE /api/todos/:id removes it, and the second delete is a 404', async () => {
  const { token } = await registerUser();
  const created = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'delete me' });

  await request(app).delete(`/api/todos/${created.body.id}`).set(bearer(token)).expect(204);

  const gone = await request(app).get(`/api/todos/${created.body.id}`).set(bearer(token));
  assert.equal(gone.status, 404);

  const again = await request(app).delete(`/api/todos/${created.body.id}`).set(bearer(token));
  assert.equal(again.status, 404);
});

test('POST /api/todos rejects a missing, empty or oversized title', async () => {
  const { token } = await registerUser();

  const missing = await request(app).post('/api/todos').set(bearer(token)).send({});
  const empty = await request(app).post('/api/todos').set(bearer(token)).send({ title: '   ' });
  const wrongType = await request(app).post('/api/todos').set(bearer(token)).send({ title: 42 });
  const tooLong = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'a'.repeat(201) });
  const justRight = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'a'.repeat(200) });

  assert.equal(missing.status, 400);
  assert.equal(empty.status, 400);
  assert.equal(wrongType.status, 400);
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.body.error, /200/);
  assert.equal(justRight.status, 201);
});

test('POST /api/todos rejects a bad due_date', async () => {
  const { token } = await registerUser();

  const badShape = await request(app)
    .post('/api/todos')
    .set(bearer(token))
    .send({ title: 'x', due_date: '20-12-2026' });
  const badDate = await request(app)
    .post('/api/todos')
    .set(bearer(token))
    .send({ title: 'x', due_date: '2026-02-31' });

  assert.equal(badShape.status, 400);
  assert.equal(badDate.status, 400);
});

test('PATCH /api/todos/:id rejects done that is not true or false', async () => {
  const { token } = await registerUser();
  const created = await request(app).post('/api/todos').set(bearer(token)).send({ title: 'bad done' });

  const response = await request(app)
    .patch(`/api/todos/${created.body.id}`)
    .set(bearer(token))
    .send({ done: 'yes' });

  assert.equal(response.status, 400);
  assert.match(response.body.error, /true or false/);
});

test('GET /api/todos rejects a done filter that is not true or false', async () => {
  const { token } = await registerUser();

  const response = await request(app).get('/api/todos').set(bearer(token)).query({ done: 'maybe' });

  assert.equal(response.status, 400);
});

test('a body that is not valid JSON gets 400 with a readable message', async () => {
  const { token } = await registerUser();

  const response = await request(app)
    .post('/api/todos')
    .set(bearer(token))
    .set('Content-Type', 'application/json')
    .send('{"title": "broken"');

  assert.equal(response.status, 400);
  assert.match(response.body.error, /valid JSON/i);
});

test('an unknown route answers 404 as JSON', async () => {
  const response = await request(app).get('/api/nope');

  assert.equal(response.status, 404);
  assert.equal(typeof response.body.error, 'string');
});

// --- one user cannot touch another user's data ----------------------------

test('user B cannot read, change or delete a todo that belongs to user A', async () => {
  const alice = await registerUser();
  const bob = await registerUser();

  const todo = await request(app).post('/api/todos').set(bearer(alice.token)).send({ title: 'alice private' });

  const bobList = await request(app).get('/api/todos').set(bearer(bob.token));
  const bobRead = await request(app).get(`/api/todos/${todo.body.id}`).set(bearer(bob.token));
  const bobPatch = await request(app)
    .patch(`/api/todos/${todo.body.id}`)
    .set(bearer(bob.token))
    .send({ title: 'hijacked' });
  const bobDelete = await request(app).delete(`/api/todos/${todo.body.id}`).set(bearer(bob.token));

  assert.deepEqual(bobList.body, [], 'bob sees an empty list, not alice todos');
  assert.equal(bobRead.status, 404);
  assert.equal(bobPatch.status, 404);
  assert.equal(bobDelete.status, 404);

  // And alice's todo is still exactly as she left it.
  const aliceRead = await request(app).get(`/api/todos/${todo.body.id}`).set(bearer(alice.token));
  assert.equal(aliceRead.status, 200);
  assert.equal(aliceRead.body.title, 'alice private');
});

test('two users can use the same todo title without seeing each other', async () => {
  const alice = await registerUser();
  const bob = await registerUser();

  await request(app).post('/api/todos').set(bearer(alice.token)).send({ title: 'same title' });
  await request(app).post('/api/todos').set(bearer(bob.token)).send({ title: 'same title' });

  const aliceList = await request(app).get('/api/todos').set(bearer(alice.token));
  const bobList = await request(app).get('/api/todos').set(bearer(bob.token));

  assert.equal(aliceList.body.length, 1);
  assert.equal(bobList.body.length, 1);
  assert.notEqual(aliceList.body[0].id, bobList.body[0].id);
});

// --- production safety ----------------------------------------------------

test('in production a missing JWT_SECRET is reported clearly instead of using a known secret', async () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedSecret = process.env.JWT_SECRET;

  process.env.NODE_ENV = 'production';
  delete process.env.JWT_SECRET;

  try {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: uniqueEmail(), password: 'password123' });

    assert.equal(response.status, 500);
    assert.match(response.body.error, /JWT_SECRET/);
  } finally {
    process.env.NODE_ENV = savedNodeEnv;
    if (savedSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = savedSecret;
  }
});
