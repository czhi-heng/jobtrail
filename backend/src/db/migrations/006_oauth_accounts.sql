-- OAuth sign-in -------------------------------------------------------------
-- Links a JobTrail user to an identity at an OAuth provider (GitHub for now).
-- A user can have several (GitHub + Google later); an identity belongs to exactly one user.
CREATE TABLE oauth_accounts (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id          INT UNSIGNED NOT NULL,
  provider         VARCHAR(20) NOT NULL,       -- 'github'
  provider_user_id VARCHAR(64) NOT NULL,       -- GitHub's numeric id, as text (never the login, which can change)
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Callback lookup: "which user is GitHub user 12345?"
  UNIQUE KEY uq_oauth_provider_user (provider, provider_user_id),
  -- One account per provider per user.
  UNIQUE KEY uq_oauth_user_provider (user_id, provider),
  CONSTRAINT fk_oauth_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
