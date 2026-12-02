import { authRepository } from '../auth.repository';
import { GithubError, type GithubProfile } from './github.client';
import { oauthRepository } from './oauth.repository';
import { query } from '../../../db/pool';

const PROVIDER = 'github';

export const oauthService = {
  /**
   * Find or create the JobTrail user for a GitHub identity:
   *  1. already linked → that user
   *  2. a user with the same *verified* email exists → link it (GitHub has verified the address)
   *  3. otherwise → create a password-less user and link it
   */
  async userIdForGithub(profile: GithubProfile): Promise<number> {
    const providerUserId = String(profile.id);
    const linked = await oauthRepository.findUserId(PROVIDER, providerUserId);
    if (linked) return linked;

    if (!profile.email) throw new GithubError('no_verified_email');

    let userId: number;
    const existing = await authRepository.findUserByEmail(profile.email);
    if (existing) {
      const [other] = await query<{ n: number }>(
        'SELECT COUNT(*) AS n FROM oauth_accounts WHERE user_id = :userId AND provider = :provider',
        { userId: existing.id, provider: PROVIDER },
      );
      // That JobTrail account is already tied to a different GitHub account.
      if (Number(other.n) > 0) throw new GithubError('email_linked_to_other_account');
      userId = existing.id;
    } else {
      userId = await authRepository.createUser({
        email: profile.email,
        name: (profile.name ?? profile.login).slice(0, 100),
        passwordHash: null,
      });
    }

    await oauthRepository.link(userId, PROVIDER, providerUserId);
    return userId;
  },
};
