-- Interview rounds -----------------------------------------------------------
-- The timeline of one application: recruiter call → OA → technical → final …
CREATE TABLE interview_rounds (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL,
  round_type     ENUM('recruiter_call','online_assessment','technical','live_coding',
                      'system_design','behavioural','final','other') NOT NULL,
  title          VARCHAR(150) NOT NULL,
  scheduled_at   DATETIME NULL,              -- UTC; NULL while not yet scheduled
  duration_min   SMALLINT UNSIGNED NULL,
  outcome        ENUM('pending','passed','failed','cancelled') NOT NULL DEFAULT 'pending',
  notes          TEXT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Timeline query: "rounds of this application in date order".
  KEY idx_round_app_scheduled (application_id, scheduled_at),
  CONSTRAINT fk_round_app FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
