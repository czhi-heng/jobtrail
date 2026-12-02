// Runs database migrations during a Vercel production build, so a deploy never serves code that
// expects a newer schema. Preview builds skip it: they must never touch the production database.
if (process.env.VERCEL_ENV !== 'production') {
  console.log(`Skipping migrations (VERCEL_ENV=${process.env.VERCEL_ENV ?? 'unset'})`);
  process.exit(0);
}
require('../backend/dist/db/migrate')
  .migrate()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
