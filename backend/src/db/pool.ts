import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from 'mysql2/promise';
import { env } from '../config/env';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SqlParams = Record<string, any> | any[];

export const pool: Pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: 10,
  namedPlaceholders: true,
  dateStrings: true,
  decimalNumbers: true,
  timezone: 'Z',
});

/** Run a parameterised SELECT and return typed rows. Always use placeholders — never string-concatenate input. */
export async function query<T>(sql: string, params: SqlParams = []): Promise<T[]> {
  const [rows] = await pool.query<RowDataPacket[]>(sql, params);
  return rows as T[];
}

/** Run an INSERT/UPDATE/DELETE and return the result header (insertId, affectedRows). */
export async function execute(
  sql: string,
  params: SqlParams = [],
  conn: Pool | PoolConnection = pool,
): Promise<ResultSetHeader> {
  const [result] = await conn.query<ResultSetHeader>(sql, params);
  return result;
}

/** Run several statements atomically. Rolls back if the callback throws. */
export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
