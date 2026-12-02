import { SKILL_DICTIONARY, type SkillDefinition } from './skills.dictionary';

export interface ExtractedSkill {
  slug: string;
  name: string;
  category: SkillDefinition['category'];
  mentions: number;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\/#]/g, '\\$&');

/**
 * Word-boundary pattern that also works for aliases containing symbols like "C#", ".NET", "CI/CD".
 * `\b` fails there because '#', '.', '/' are not word characters, so we use lookarounds instead.
 */
const buildPattern = (aliases: string[], flags: string): RegExp | null => {
  if (aliases.length === 0) return null;
  // Longest first so "tailwind css" wins over "css" inside the same alternation.
  const alternation = [...aliases]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');
  return new RegExp(`(?<![A-Za-z0-9])(?:${alternation})(?![A-Za-z0-9])`, flags);
};

interface CompiledSkill {
  def: SkillDefinition;
  insensitive: RegExp | null;
  sensitive: RegExp | null;
}

const compile = (dictionary: SkillDefinition[]): CompiledSkill[] =>
  dictionary.map((def) => ({
    def,
    insensitive: buildPattern(def.aliases, 'gi'),
    sensitive: buildPattern(def.caseSensitiveAliases ?? [], 'g'),
  }));

const DEFAULT_COMPILED = compile(SKILL_DICTIONARY);

/**
 * Detects skills mentioned in free text (typically a job description).
 * Pure function — no I/O — so it is cheap to unit test and to run on every save.
 *
 * Overlaps are resolved longest-match-first across *all* skills, so "Tailwind CSS"
 * counts as Tailwind only (not also CSS) and "Linux/Windows servers" as Windows Server + Linux.
 * Results are sorted by number of mentions (most emphasised skills first).
 */
export function extractSkills(text: string, dictionary?: SkillDefinition[]): ExtractedSkill[] {
  if (!text?.trim()) return [];
  const compiled = dictionary ? compile(dictionary) : DEFAULT_COMPILED;

  // 1. Collect every candidate match with its span.
  const candidates: { def: SkillDefinition; start: number; end: number }[] = [];
  for (const { def, insensitive, sensitive } of compiled) {
    for (const pattern of [insensitive, sensitive]) {
      if (!pattern) continue;
      for (const m of text.matchAll(pattern)) {
        candidates.push({ def, start: m.index, end: m.index + m[0].length });
      }
    }
  }

  // 2. Accept longest matches first; drop any candidate overlapping an accepted span.
  candidates.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken: [number, number][] = [];
  const counts = new Map<string, { def: SkillDefinition; mentions: number }>();
  for (const c of candidates) {
    if (taken.some(([s, e]) => c.start < e && s < c.end)) continue;
    taken.push([c.start, c.end]);
    const entry = counts.get(c.def.slug) ?? { def: c.def, mentions: 0 };
    entry.mentions += 1;
    counts.set(c.def.slug, entry);
  }

  return [...counts.values()]
    .map(({ def, mentions }) => ({ slug: def.slug, name: def.name, category: def.category, mentions }))
    .sort((a, b) => b.mentions - a.mentions || a.name.localeCompare(b.name));
}
