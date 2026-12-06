'use strict';

// Passwords and login tokens live here, so the routes stay short.
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { HttpError } = require('./errors');

const TOKEN_LIFETIME = '7d';
const SALT_ROUNDS = 10;

// Used only when you run the project on your own machine without JWT_SECRET.
// In production (Vercel sets NODE_ENV=production) a missing JWT_SECRET stops
// the request, so a known secret can never protect a real deployment.
const DEV_SECRET = 'dev-secret-not-for-production';
let warnedAboutDevSecret = false;

function jwtSecret() {
  const value = (process.env.JWT_SECRET || '').trim();
  if (value.length >= 16) return value;

  if (process.env.NODE_ENV === 'production') {
    const error = new HttpError(500, 'JWT_SECRET is not set. Add it in your environment variables and redeploy.');
    error.expose = true; // this message is safe to show, it is not a secret
    throw error;
  }

  if (!warnedAboutDevSecret) {
    warnedAboutDevSecret = true;
    console.warn('[auth] JWT_SECRET is not set, so a development secret is used. Set it before you deploy.');
  }

  return DEV_SECRET;
}

// bcrypt turns the password into a one-way hash. We store only the hash, so
// even someone reading the database cannot see anyone's password.
async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

async function checkPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

// A token is a signed note that says "this is user <id>". Nobody can change
// the note without the secret, and it stops working after TOKEN_LIFETIME.
function signToken(user) {
  return jwt.sign({ sub: user.id }, jwtSecret(), { expiresIn: TOKEN_LIFETIME });
}

// Returns the user id inside the token, or null when the token is missing,
// expired or simply wrong. We never tell the caller which of those it was.
function readToken(token) {
  const secret = jwtSecret(); // may throw the clear "JWT_SECRET is not set" error

  try {
    const payload = jwt.verify(token, secret);
    return payload.sub || null;
  } catch {
    return null;
  }
}

module.exports = {
  hashPassword,
  checkPassword,
  signToken,
  readToken,
  TOKEN_LIFETIME,
};
