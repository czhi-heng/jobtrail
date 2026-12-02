-- Runs once when the MariaDB container is first created: a separate database for integration tests.
CREATE DATABASE IF NOT EXISTS jobtrail_test;
GRANT ALL PRIVILEGES ON jobtrail_test.* TO 'jobtrail'@'%';
FLUSH PRIVILEGES;
