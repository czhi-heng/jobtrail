import { describe, expect, it } from 'vitest';
import { extractSkills } from '../../src/modules/skills/skill-extractor';

const slugs = (text: string) =>
  extractSkills(text)
    .map((s) => s.slug)
    .sort();

describe('extractSkills', () => {
  it('returns an empty list for empty input', () => {
    expect(extractSkills('')).toEqual([]);
    expect(extractSkills('   ')).toEqual([]);
  });

  it('detects skills from a real full-stack job description', () => {
    const jd = `Develop and maintain web applications using Node.js, Express.js, and Angular.
      Design and implement RESTful APIs. Work with MariaDB and basic SQL queries.
      Implement responsive designs using CSS frameworks like Bootstrap, Tailwind CSS, or similar.
      Writing unit tests. Familiarity with version control systems like Git. Agile environment.
      Experience with TypeScript. Knowledge of deployment tools and CI/CD pipelines.
      Cloud platforms like AWS or Azure. Authentication frameworks like JWT, OAuth2. Linux/Windows servers.`;

    expect(slugs(jd)).toEqual(
      [
        'agile',
        'angular',
        'aws',
        'azure',
        'bootstrap',
        'ci-cd',
        'css',
        'express',
        'git',
        'jwt',
        'linux',
        'mariadb',
        'nodejs',
        'oauth',
        'responsive-design',
        'rest-api',
        'sql',
        'tailwind',
        'typescript',
        'unit-testing',
        'windows-server',
      ].sort(),
    );
  });

  it('does not confuse Java with JavaScript', () => {
    expect(slugs('We use JavaScript on the frontend')).toEqual(['javascript']);
    expect(slugs('Backend in Java 21')).toEqual(['java']);
  });

  it('matches aliases containing symbols such as C#, .NET and CI/CD', () => {
    expect(slugs('C# and .NET with CI/CD')).toEqual(['ci-cd', 'csharp', 'dotnet']);
  });

  it('only matches ambiguous English words when capitalised as a technology', () => {
    expect(slugs('Please express your ideas clearly, react quickly and help the rest of the team')).toEqual(
      [],
    );
    expect(slugs('Built with React and Express on a REST backend')).toEqual(['express', 'react', 'rest-api']);
  });

  it('prefers the longest alias so "Tailwind CSS" is not double-counted as CSS', () => {
    const result = extractSkills('Tailwind CSS');
    expect(result.map((s) => s.slug)).toEqual(['tailwind']);
  });

  it('counts mentions and sorts by emphasis', () => {
    const result = extractSkills('Angular. Angular. Angular. Node.js.');
    expect(result[0]).toMatchObject({ slug: 'angular', mentions: 3 });
    expect(result[1]).toMatchObject({ slug: 'nodejs', mentions: 1 });
  });
});
