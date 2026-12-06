# TODO list API

A small REST API for a TODO list, with real accounts. Node 20, Express 4 and Postgres, deployed as one Vercel serverless function.

Every user has their own list. Passwords are hashed with bcrypt, and the API hands out a JWT that the client sends on every request.

## What is in the box

```
api/index.js          the Vercel function: it loads the Express app
lib/app.js            all the routes and middleware
lib/auth.js           bcrypt hashing, JWT signing and checking
lib/validate.js       input checks with readable 400 messages
lib/store.js          picks Postgres or the in-memory store
lib/store-postgres.js the Postgres queries (used on Vercel)
lib/store-memory.js   a Map in memory (used when DATABASE_URL is missing)
lib/errors.js         HttpError, so a route can throw a 400 or a 404
public/index.html     a small tester page, no build step
scripts/local.js      local entry point for npm start
test/api.test.js      the tests
vercel.json           sends every path to the function
```

## Run it locally

```bash
npm install
npm start
```

Open http://localhost:3000 for the tester page, or http://localhost:3000/api/health.

**Without `DATABASE_URL` everything is kept in memory.** The data is gone when the process stops, and on Vercel every cold start would start with an empty list. Use it to try the API, not to keep anything.

To run against a real Postgres:

```bash
DATABASE_URL="postgresql://user:password@host/db?sslmode=require" \
JWT_SECRET="a-long-random-string-at-least-16-chars" \
npm start
```

The tables are created on the first request, so you do not need to run any SQL yourself.

## Environment variables

| Name | Required | What it does |
| --- | --- | --- |
| `DATABASE_URL` | on Vercel, yes | Postgres connection string. Without it the API uses memory. |
| `JWT_SECRET` | on Vercel, yes | Signs the login tokens. At least 16 characters. Changing it logs everyone out. |

On Vercel `NODE_ENV` is `production`, so a missing `JWT_SECRET` is a hard error with a clear message instead of a guessable default. Locally, a fixed development secret is used and a warning is printed.

## Endpoints

Public:

| Method | Path | Body | Answer |
| --- | --- | --- | --- |
| GET | `/api/health` | | `{ ok, storage, time }` |
| POST | `/api/auth/register` | `{ email, password }` | `201 { token, user }` |
| POST | `/api/auth/login` | `{ email, password }` | `200 { token, user }` |

Private, with `Authorization: Bearer <token>`:

| Method | Path | Body | Answer |
| --- | --- | --- | --- |
| GET | `/api/auth/me` | | `{ user }` |
| GET | `/api/todos` | | array of todos |
| POST | `/api/todos` | `{ title, notes?, due_date? }` | `201` todo |
| GET | `/api/todos/:id` | | todo |
| PATCH | `/api/todos/:id` | any of `title, notes, done, due_date` | todo |
| DELETE | `/api/todos/:id` | | `204`, no body |

`GET /api/todos` accepts `?done=true|false` and `?q=text` (searches the title and the notes, newest first).

Rules: `title` is required and 1 to 200 characters. `notes` up to 2000. `due_date` is `YYYY-MM-DD`. `email` must look like an email. `password` is 8 to 72 characters.

Errors always look the same: `{ "error": "a message you can read" }` with 400 for bad input, 401 for a missing or wrong token, 404 for an id that is not yours or does not exist, 409 for an email that is already registered.

A todo that belongs to another user answers 404, not 403, so the API does not tell anyone that the id exists.

## Example

```bash
BASE=http://localhost:3000

curl -s -X POST $BASE/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"password123"}'

TOKEN=... # the token from the answer above

curl -s -X POST $BASE/api/todos \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Buy milk","due_date":"2026-12-20"}'

curl -s $BASE/api/todos -H "Authorization: Bearer $TOKEN"
```

## Tests

```bash
npm test
```

31 tests with `node:test` and `supertest`, all against the in-memory store, so they need no database and no internet. They cover register, duplicate email, login, wrong password, a missing or forged token, the full CRUD flow, validation errors, and that one user cannot read, change or delete another user's todo.

## Deploy

See `DEPLOY.md` for the step by step in Egyptian Arabic, or the short version:

1. Create a free Postgres database on Neon and copy the connection string.
2. Push this folder to GitHub.
3. Import the repo on Vercel.
4. Add `DATABASE_URL` and `JWT_SECRET` as environment variables.
5. Deploy, then open `/api/health`.

## What this project does not do

It is meant to be read and learned from, so some things are deliberately missing: no email confirmation, no password reset, no refresh tokens (the token just lasts 7 days), no rate limiting, and no admin role. Add them when you need them.
