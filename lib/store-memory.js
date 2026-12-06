'use strict';

// In-memory store, used only when DATABASE_URL is not set.
// Everything lives in these two arrays, so all data is gone when the process
// restarts. Good for trying the API out, not for real use.
const { randomUUID } = require('node:crypto');

const users = [];
const todos = []; // kept newest first

function copy(row) {
  return { ...row };
}

// --- users -----------------------------------------------------------------

// Returns the new user, or null when the email is already taken.
async function createUser({ email, password_hash }) {
  if (users.some((user) => user.email === email)) return null;

  const user = {
    id: randomUUID(),
    email,
    password_hash,
    created_at: new Date().toISOString(),
  };

  users.push(user);
  return copy(user);
}

async function findUserByEmail(email) {
  const user = users.find((item) => item.email === email);
  return user ? copy(user) : null;
}

async function findUserById(id) {
  const user = users.find((item) => item.id === id);
  return user ? copy(user) : null;
}

// --- todos -----------------------------------------------------------------

// Every todo function takes the user id first, so one user can never reach
// another user's rows by guessing an id.
async function list(userId, { done, q } = {}) {
  const needle = q ? q.toLowerCase() : null;

  return todos
    .filter((todo) => {
      if (todo.user_id !== userId) return false;
      if (done !== undefined && todo.done !== done) return false;
      if (needle) {
        const haystack = `${todo.title} ${todo.notes || ''}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    })
    .map(copy);
}

async function create(userId, input) {
  const now = new Date().toISOString();
  const todo = {
    id: randomUUID(),
    user_id: userId,
    title: input.title,
    notes: input.notes ?? null,
    done: false,
    due_date: input.due_date ?? null,
    created_at: now,
    updated_at: now,
  };

  todos.unshift(todo);
  return copy(todo);
}

async function get(userId, id) {
  const todo = todos.find((item) => item.id === id && item.user_id === userId);
  return todo ? copy(todo) : null;
}

async function update(userId, id, patch) {
  const todo = todos.find((item) => item.id === id && item.user_id === userId);
  if (!todo) return null;

  for (const key of ['title', 'notes', 'done', 'due_date']) {
    if (patch[key] !== undefined) todo[key] = patch[key];
  }
  todo.updated_at = new Date().toISOString();

  return copy(todo);
}

async function remove(userId, id) {
  const index = todos.findIndex((item) => item.id === id && item.user_id === userId);
  if (index === -1) return false;

  todos.splice(index, 1);
  return true;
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
