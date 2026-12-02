-- Skill Radar ---------------------------------------------------------------
-- Canonical skill dictionary (synced from src/modules/skills/skills.dictionary.ts on migrate).
CREATE TABLE skills (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug      VARCHAR(60) NOT NULL,
  name      VARCHAR(80) NOT NULL,
  category  ENUM('language','frontend','backend','database','devops','cloud','testing','practice') NOT NULL,
  UNIQUE KEY uq_skills_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Skills detected in an application's job description (many-to-many).
CREATE TABLE application_skills (
  application_id INT UNSIGNED NOT NULL,
  skill_id       INT UNSIGNED NOT NULL,
  mentions       SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (application_id, skill_id),
  KEY idx_appskill_skill (skill_id),
  CONSTRAINT fk_appskill_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_appskill_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The user's self-assessed confidence per skill, 1 (beginner) to 5 (expert).
CREATE TABLE user_skills (
  user_id    INT UNSIGNED NOT NULL,
  skill_id   INT UNSIGNED NOT NULL,
  rating     TINYINT UNSIGNED NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, skill_id),
  CONSTRAINT chk_user_skill_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_userskill_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_userskill_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
