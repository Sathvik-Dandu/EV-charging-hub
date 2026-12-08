// The Supabase session pooler allows only 15 connections for the whole project. Keep the API well below that,
// so an API restart (old and new process for a moment), the seed script and the Supabase dashboard still fit.
// Change with DB_POOL_MAX if you use a local database or a bigger Supabase plan.
export const DB_POOL_MAX = Number(process.env.DB_POOL_MAX) || 5;

export function dbConnectionOptions() {
  const useSsl = process.env.DATABASE_SSL === 'true';
  return {
    connectionString: process.env.DATABASE_URL,
    ...(useSsl && { ssl: { rejectUnauthorized: false } }),
    max: DB_POOL_MAX,
    idleTimeoutMillis: 0,
    keepAlive: true,
    connectionTimeoutMillis: 15_000,
  };
}
