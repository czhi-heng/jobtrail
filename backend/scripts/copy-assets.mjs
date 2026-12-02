// Copies non-TypeScript runtime assets (SQL migrations, OpenAPI spec) into dist/ after tsc.
import { cpSync } from 'node:fs';

cpSync('src/db/migrations', 'dist/db/migrations', { recursive: true });
cpSync('src/docs', 'dist/docs', { recursive: true });
