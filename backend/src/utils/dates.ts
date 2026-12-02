/**
 * The database stores DATETIME values in UTC, and mysql2 returns them as plain strings
 * ("2026-12-02 16:39:00", because of dateStrings: true). Without a zone, browsers would read them
 * as local time, so every timestamp leaves the API as ISO 8601 with a Z: "2026-12-02T16:39:00Z".
 */
export function toIsoUtc(value: string): string;
export function toIsoUtc(value: string | null): string | null;
export function toIsoUtc(value: string | null): string | null {
  return value ? `${value.replace(' ', 'T')}Z` : null;
}
