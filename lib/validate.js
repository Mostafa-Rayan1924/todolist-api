'use strict';

// Input checks. Each function either returns clean data or throws an
// HttpError(400, "...") with a message a human can read.
const { HttpError } = require('./errors');

const TITLE_MAX = 200;
const NOTES_MAX = 2000;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // bcrypt only uses the first 72 characters
const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function bodyOf(body) {
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

// --- account fields --------------------------------------------------------

function cleanEmail(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'email is required');
  }

  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_SHAPE.test(email)) {
    throw new HttpError(400, 'email does not look like an email address');
  }

  return email;
}

function cleanNewPassword(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'password is required');
  }
  if (value.length < PASSWORD_MIN) {
    throw new HttpError(400, `password must be at least ${PASSWORD_MIN} characters`);
  }
  if (value.length > PASSWORD_MAX) {
    throw new HttpError(400, `password must be ${PASSWORD_MAX} characters or fewer`);
  }

  return value;
}

function readRegister(body) {
  const data = bodyOf(body);
  return {
    email: cleanEmail(data.email),
    password: cleanNewPassword(data.password),
  };
}

// On login we only check that both fields were sent. A wrong password is a 401
// from the login route, not a 400 from here.
function readLogin(body) {
  const data = bodyOf(body);

  if (typeof data.email !== 'string' || data.email.trim() === '') {
    throw new HttpError(400, 'email is required');
  }
  if (typeof data.password !== 'string' || data.password === '') {
    throw new HttpError(400, 'password is required');
  }

  return {
    email: data.email.trim().toLowerCase(),
    password: data.password,
  };
}

// --- todo fields -----------------------------------------------------------

function cleanTitle(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, 'title is required and must be text');
  }

  const title = value.trim();
  if (title.length > TITLE_MAX) {
    throw new HttpError(400, `title must be ${TITLE_MAX} characters or fewer`);
  }

  return title;
}

function cleanNotes(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'notes must be text');
  }

  const notes = value.trim();
  if (notes.length > NOTES_MAX) {
    throw new HttpError(400, `notes must be ${NOTES_MAX} characters or fewer`);
  }

  return notes === '' ? null : notes;
}

function cleanDueDate(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !DATE_SHAPE.test(value)) {
    throw new HttpError(400, 'due_date must be a date written like 2026-01-31');
  }

  // Catch dates that look right but do not exist, such as 2026-02-31.
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `due_date ${value} is not a real date`);
  }

  return value;
}

// Body of POST /api/todos: title is required, the rest is optional.
function readCreate(body) {
  const data = bodyOf(body);
  const input = {
    title: cleanTitle(data.title),
    notes: null,
    due_date: null,
  };

  if (data.notes !== undefined) input.notes = cleanNotes(data.notes);
  if (data.due_date !== undefined) input.due_date = cleanDueDate(data.due_date);

  return input;
}

// Body of PATCH /api/todos/:id: every field is optional, but the ones that are
// sent must be valid.
function readPatch(body) {
  const data = bodyOf(body);
  const patch = {};

  if (data.title !== undefined) patch.title = cleanTitle(data.title);
  if (data.notes !== undefined) patch.notes = cleanNotes(data.notes);
  if (data.due_date !== undefined) patch.due_date = cleanDueDate(data.due_date);

  if (data.done !== undefined) {
    if (typeof data.done !== 'boolean') {
      throw new HttpError(400, 'done must be true or false');
    }
    patch.done = data.done;
  }

  return patch;
}

module.exports = { readRegister, readLogin, readCreate, readPatch };
