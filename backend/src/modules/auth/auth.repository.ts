import { execute, query } from '../../db/pool';

export interface UserRow {
  id: number;
  email: string;
  name: string;
  password_hash: string | null;
  created_at: string;
}

export const authRepository = {
  async findUserByEmail(email: string): Promise<UserRow | undefined> {
    const rows = await query<UserRow>('SELECT * FROM users WHERE email = :email', { email });
    return rows[0];
  },

  async findUserById(id: number): Promise<UserRow | undefined> {
    const rows = await query<UserRow>('SELECT * FROM users WHERE id = :id', { id });
    return rows[0];
  },

  async createUser(data: { email: string; name: string; passwordHash: string | null }): Promise<number> {
    const result = await execute(
      'INSERT INTO users (email, name, password_hash) VALUES (:email, :name, :passwordHash)',
      data,
    );
    return result.insertId;
  },

  async saveRefreshToken(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await execute(
      'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (:userId, :tokenHash, :expiresAt)',
      { userId, tokenHash, expiresAt },
    );
  },

  async findActiveRefreshToken(tokenHash: string): Promise<{ id: number; user_id: number } | undefined> {
    const rows = await query<{ id: number; user_id: number }>(
      `SELECT id, user_id FROM refresh_tokens
       WHERE token_hash = :tokenHash AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()`,
      { tokenHash },
    );
    return rows[0];
  },

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await execute(
      'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = :tokenHash AND revoked_at IS NULL',
      { tokenHash },
    );
  },
};
