export function dbConnectionOptions() {
  const useSsl = process.env.DATABASE_SSL === 'true';
  return {
    connectionString: process.env.DATABASE_URL,
    ...(useSsl && { ssl: { rejectUnauthorized: false } }),
    max: 10,
    idleTimeoutMillis: 0,
    keepAlive: true,
    connectionTimeoutMillis: 15_000,
  };
}
