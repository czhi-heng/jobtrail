-- Dashboard / pipeline stats ------------------------------------------------
-- "Applications per week" filters one user's applications by an applied_at date range.
-- With (user_id, applied_at) that is an index range scan instead of reading every row of the user.
CREATE INDEX idx_app_user_applied ON applications (user_id, applied_at);
