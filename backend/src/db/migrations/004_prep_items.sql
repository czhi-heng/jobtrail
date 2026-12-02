-- Prep checklist ------------------------------------------------------------
-- Things to do before an interview, optionally tied to a round and/or a skill gap.
CREATE TABLE prep_items (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL,
  round_id       INT UNSIGNED NULL,          -- "for the live coding round"
  skill_id       INT UNSIGNED NULL,          -- set when generated from a skill gap
  text           VARCHAR(255) NOT NULL,
  done           BOOLEAN NOT NULL DEFAULT FALSE,
  position       INT NOT NULL DEFAULT 0,     -- order within the application's checklist
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Checklist query: "items of this application in order".
  KEY idx_prep_app_pos (application_id, position),
  -- One generated item per skill per application, so "add my gaps" can be clicked twice safely.
  -- Hand-written items have skill_id NULL, and NULLs never collide in a UNIQUE index.
  UNIQUE KEY uq_prep_app_skill (application_id, skill_id),
  KEY idx_prep_round (round_id),
  KEY idx_prep_skill (skill_id),
  CONSTRAINT fk_prep_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  -- Deleting a round or a skill keeps the to-do, just without the link.
  CONSTRAINT fk_prep_round FOREIGN KEY (round_id) REFERENCES interview_rounds(id) ON DELETE SET NULL,
  CONSTRAINT fk_prep_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
