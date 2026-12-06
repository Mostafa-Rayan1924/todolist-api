'use strict';

// The Express app. Everything the API does lives here.
const path = require('node:path');
const express = require('express');

const store = require('./store');
const { HttpError } = require('./errors');
const { readRegister, readLogin, readCreate, readPatch } = require('./validate');
const { hashPassword, checkPassword, signToken, readToken } = require('./auth');

const app = express();

// On Vercel every path is rewritten to this one function, and the rewrite keeps
// the original path (/api/todos). If a request ever arrives without the /api
// prefix we put it back, so Express always sees the same URLs. Locally this is
// skipped, so the files in public/ are served normally.
if (process.env.VERCEL) {
  app.use((req, res, next) => {
    if (!req.url.startsWith('/api')) {
      req.url = '/api' + (req.url.startsWith('/') ? req.url : '/' + req.url);
    }
    next();
  });
}

// --- small helpers ---------------------------------------------------------

// Express 4 does not catch errors thrown inside async handlers, so we wrap
// them and pass the error to next().
function wrap(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// An id that is not a uuid can never exist, so it is a 404 and not a 500.
function readId(req) {
  const { id } = req.params;
  if (!UUID_SHAPE.test(id)) throw new HttpError(404, 'todo not found');
  return id;
}

function readDoneFilter(value) {
  if (value === undefined) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new HttpError(400, 'done must be true or false');
}

function readSearchFilter(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new HttpError(400, 'q must be a single text value');

  const q = value.trim();
  return q === '' ? undefined : q;
}

// The user we are allowed to show. The password hash never leaves the server.
function publicUser(user) {
  return { id: user.id, email: user.email, created_at: user.created_at };
}

// --- middleware ------------------------------------------------------------

// CORS: the tester page, and any other site, may call this API from a browser.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '100kb' }));

// Only used when running locally. On Vercel the files in public/ are served by
// Vercel itself, before a request ever reaches this function.
app.use(express.static(path.join(__dirname, '..', 'public')));

// Every todo route needs a valid token: "Authorization: Bearer <token>".
// A missing, expired or made-up token all get the same 401 answer.
const requireUser = wrap(async (req, res, next) => {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'send an Authorization: Bearer <token> header');
  }

  const userId = readToken(token);
  const user = userId ? await store.findUserById(userId) : null;
  if (!user) throw new HttpError(401, 'token is invalid or has expired');

  req.user = user;
  next();
});

// --- routes ----------------------------------------------------------------

const api = express.Router();

// Public: a quick way to see whether the API is up.
api.get('/health', (req, res) => {
  res.json({ ok: true, storage: store.kind, time: new Date().toISOString() });
});

// Public: create an account and log in for the first time in one call.
api.post('/auth/register', wrap(async (req, res) => {
  const { email, password } = readRegister(req.body);

  const user = await store.createUser({
    email,
    password_hash: await hashPassword(password),
  });

  // null means the database already had that email.
  if (!user) throw new HttpError(409, 'this email is already registered');

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

// Public: swap email + password for a token.
api.post('/auth/login', wrap(async (req, res) => {
  const { email, password } = readLogin(req.body);

  const user = await store.findUserByEmail(email);
  const passwordIsRight = user ? await checkPassword(password, user.password_hash) : false;

  // The same message for "no such email" and "wrong password", so nobody can
  // use this route to find out which emails have accounts.
  if (!passwordIsRight) throw new HttpError(401, 'wrong email or password');

  res.json({ token: signToken(user), user: publicUser(user) });
}));

// Private: who is this token?
api.get('/auth/me', requireUser, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// --- todos (all of them private) ------------------------------------------

const todos = express.Router();
todos.use(requireUser);

todos.get('/', wrap(async (req, res) => {
  const items = await store.list(req.user.id, {
    done: readDoneFilter(req.query.done),
    q: readSearchFilter(req.query.q),
  });

  res.json(items);
}));

todos.post('/', wrap(async (req, res) => {
  const todo = await store.create(req.user.id, readCreate(req.body));
  res.status(201).json(todo);
}));

todos.get('/:id', wrap(async (req, res) => {
  const todo = await store.get(req.user.id, readId(req));
  if (!todo) throw new HttpError(404, 'todo not found');

  res.json(todo);
}));

todos.patch('/:id', wrap(async (req, res) => {
  const todo = await store.update(req.user.id, readId(req), readPatch(req.body));
  if (!todo) throw new HttpError(404, 'todo not found');

  res.json(todo);
}));

todos.delete('/:id', wrap(async (req, res) => {
  const removed = await store.remove(req.user.id, readId(req));
  if (!removed) throw new HttpError(404, 'todo not found');

  res.status(204).end();
}));

api.use('/todos', todos);

app.use('/api', api);

// Anything that is not an API route: the tester page is served before this
// point when running locally, so here it is a real 404.
app.use((req, res) => {
  res.status(404).json({ error: `no route for ${req.method} ${req.path}` });
});

// One place that turns every error into the same JSON shape.
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  let status = error.status || 500;
  let message = error.message || 'bad request';

  // A body that is not valid JSON comes from express.json().
  if (error.type === 'entity.parse.failed') {
    status = 400;
    message = 'request body must be valid JSON';
  }

  if (status >= 500) {
    console.error(error);
    if (!error.expose) message = 'something went wrong on the server';
  }

  res.status(status).json({ error: message });
});

module.exports = app;
