'use strict';

// Picks where data is stored, once, when the app starts.
//   DATABASE_URL set     -> Postgres (this is what you want on Vercel)
//   DATABASE_URL missing -> memory (quick local runs, data is lost on restart)
const usePostgres = Boolean(process.env.DATABASE_URL);

const store = usePostgres
  ? require('./store-postgres')
  : require('./store-memory');

module.exports = {
  kind: usePostgres ? 'postgres' : 'memory',
  createUser: store.createUser,
  findUserByEmail: store.findUserByEmail,
  findUserById: store.findUserById,
  list: store.list,
  create: store.create,
  get: store.get,
  update: store.update,
  remove: store.remove,
};
