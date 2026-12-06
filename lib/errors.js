'use strict';

// A tiny error that carries the HTTP status we want to send back.
// Routes throw it, and one error handler at the bottom of the app turns it
// into JSON: { "error": "the message" }.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { HttpError };
