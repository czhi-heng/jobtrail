import { execute, query } from '../../../db/pool';

export const oauthRepository = {
  async findUserId(provider: string, providerUserId: string): Promise<number | undefined> {
    const rows = await query<{ user_id: number }>(
      'SELECT user_id FROM oauth_accounts WHERE provider = :provider AND provider_user_id = :providerUserId',
      { provider, providerUserId },
    );
    return rows[0]?.user_id;
  },

  async link(userId: number, provider: string, providerUserId: string): Promise<void> {
    await execute(
      `INSERT INTO oauth_accounts (user_id, provider, provider_user_id)
       VALUES (:userId, :provider, :providerUserId)`,
      { userId, provider, providerUserId },
    );
  },
};
