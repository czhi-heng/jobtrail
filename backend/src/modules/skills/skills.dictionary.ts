export type SkillCategory =
  'language' | 'frontend' | 'backend' | 'database' | 'devops' | 'cloud' | 'testing' | 'practice';

export interface SkillDefinition {
  slug: string;
  name: string;
  category: SkillCategory;
  /** Phrases matched case-insensitively on word boundaries. */
  aliases: string[];
  /**
   * Phrases that only count when the casing matches exactly. Used for words that are also
   * ordinary English ("Express your ideas", "react quickly", "REST of the team").
   */
  caseSensitiveAliases?: string[];
}

/**
 * The single source of truth for skills JobTrail can detect.
 * `npm run db:migrate` syncs this list into the `skills` table.
 * To support a new skill: add it here, re-run migrate, and add a test case.
 */
export const SKILL_DICTIONARY: SkillDefinition[] = [
  // Languages
  {
    slug: 'javascript',
    name: 'JavaScript',
    category: 'language',
    aliases: ['javascript', 'ecmascript', 'es6'],
  },
  { slug: 'typescript', name: 'TypeScript', category: 'language', aliases: ['typescript'] },
  { slug: 'python', name: 'Python', category: 'language', aliases: ['python'] },
  { slug: 'java', name: 'Java', category: 'language', aliases: ['java'] },
  { slug: 'csharp', name: 'C#', category: 'language', aliases: ['c#', 'c sharp'] },
  { slug: 'php', name: 'PHP', category: 'language', aliases: ['php'] },
  { slug: 'golang', name: 'Go', category: 'language', aliases: ['golang'] },
  { slug: 'sql', name: 'SQL', category: 'language', aliases: ['sql', 'sql queries'] },

  // Frontend
  { slug: 'angular', name: 'Angular', category: 'frontend', aliases: ['angular', 'angularjs'] },
  {
    slug: 'react',
    name: 'React',
    category: 'frontend',
    aliases: ['react.js', 'reactjs'],
    caseSensitiveAliases: ['React'],
  },
  { slug: 'vue', name: 'Vue', category: 'frontend', aliases: ['vue', 'vue.js', 'vuejs'] },
  { slug: 'nextjs', name: 'Next.js', category: 'frontend', aliases: ['next.js', 'nextjs'] },
  { slug: 'html', name: 'HTML', category: 'frontend', aliases: ['html', 'html5'] },
  { slug: 'css', name: 'CSS', category: 'frontend', aliases: ['css', 'css3', 'scss', 'sass'] },
  {
    slug: 'tailwind',
    name: 'Tailwind CSS',
    category: 'frontend',
    aliases: ['tailwind', 'tailwind css', 'tailwindcss'],
  },
  {
    slug: 'bootstrap',
    name: 'Bootstrap',
    category: 'frontend',
    aliases: [],
    caseSensitiveAliases: ['Bootstrap'],
  },
  {
    slug: 'responsive-design',
    name: 'Responsive Design',
    category: 'frontend',
    aliases: ['responsive design', 'responsive designs', 'responsive web design', 'mobile-first'],
  },

  // Backend
  { slug: 'nodejs', name: 'Node.js', category: 'backend', aliases: ['node.js', 'nodejs', 'node js'] },
  {
    slug: 'express',
    name: 'Express.js',
    category: 'backend',
    aliases: ['express.js', 'expressjs'],
    caseSensitiveAliases: ['Express'],
  },
  { slug: 'nestjs', name: 'NestJS', category: 'backend', aliases: ['nestjs', 'nest.js'] },
  {
    slug: 'spring-boot',
    name: 'Spring Boot',
    category: 'backend',
    aliases: ['spring boot', 'springboot', 'spring framework'],
  },
  { slug: 'dotnet', name: '.NET', category: 'backend', aliases: ['.net', 'asp.net', 'dotnet'] },
  { slug: 'fastapi', name: 'FastAPI', category: 'backend', aliases: ['fastapi'] },
  {
    slug: 'rest-api',
    name: 'REST APIs',
    category: 'backend',
    aliases: ['restful', 'rest api', 'rest apis', 'restful api', 'restful apis'],
    caseSensitiveAliases: ['REST'],
  },
  { slug: 'graphql', name: 'GraphQL', category: 'backend', aliases: ['graphql'] },
  { slug: 'jwt', name: 'JWT', category: 'backend', aliases: ['jwt', 'json web token', 'json web tokens'] },
  {
    slug: 'oauth',
    name: 'OAuth 2.0',
    category: 'backend',
    aliases: ['oauth', 'oauth2', 'oauth 2.0', 'openid connect', 'oidc'],
  },

  // Databases
  { slug: 'mariadb', name: 'MariaDB', category: 'database', aliases: ['mariadb'] },
  { slug: 'mysql', name: 'MySQL', category: 'database', aliases: ['mysql'] },
  { slug: 'postgresql', name: 'PostgreSQL', category: 'database', aliases: ['postgresql', 'postgres'] },
  { slug: 'mongodb', name: 'MongoDB', category: 'database', aliases: ['mongodb', 'mongo'] },
  { slug: 'redis', name: 'Redis', category: 'database', aliases: ['redis'] },

  // DevOps
  { slug: 'git', name: 'Git', category: 'devops', aliases: ['git', 'github', 'gitlab', 'bitbucket'] },
  {
    slug: 'docker',
    name: 'Docker',
    category: 'devops',
    aliases: ['docker', 'containers', 'containerization'],
  },
  { slug: 'kubernetes', name: 'Kubernetes', category: 'devops', aliases: ['kubernetes', 'k8s'] },
  {
    slug: 'ci-cd',
    name: 'CI/CD',
    category: 'devops',
    aliases: [
      'ci/cd',
      'ci cd',
      'continuous integration',
      'continuous delivery',
      'continuous deployment',
      'github actions',
      'jenkins',
    ],
  },
  { slug: 'linux', name: 'Linux', category: 'devops', aliases: ['linux', 'ubuntu', 'unix'] },
  {
    slug: 'windows-server',
    name: 'Windows Server',
    category: 'devops',
    aliases: ['windows server', 'windows servers'],
  },
  { slug: 'nginx', name: 'Nginx', category: 'devops', aliases: ['nginx'] },
  { slug: 'terraform', name: 'Terraform', category: 'devops', aliases: ['terraform'] },

  // Cloud
  { slug: 'aws', name: 'AWS', category: 'cloud', aliases: ['aws', 'amazon web services', 'ec2', 's3'] },
  { slug: 'azure', name: 'Azure', category: 'cloud', aliases: ['azure', 'microsoft azure'] },
  { slug: 'gcp', name: 'Google Cloud', category: 'cloud', aliases: ['gcp', 'google cloud'] },

  // Testing
  {
    slug: 'unit-testing',
    name: 'Unit Testing',
    category: 'testing',
    aliases: ['unit test', 'unit tests', 'unit testing'],
  },
  { slug: 'jest', name: 'Jest', category: 'testing', aliases: ['jest'] },
  {
    slug: 'e2e-testing',
    name: 'E2E Testing',
    category: 'testing',
    aliases: ['e2e', 'end-to-end testing', 'cypress', 'playwright'],
  },

  // Practices
  { slug: 'agile', name: 'Agile / Scrum', category: 'practice', aliases: ['agile', 'scrum', 'kanban'] },
  {
    slug: 'code-review',
    name: 'Code Review',
    category: 'practice',
    aliases: ['code review', 'code reviews'],
  },
  {
    slug: 'performance',
    name: 'Performance Optimization',
    category: 'practice',
    aliases: ['performance optimization', 'optimize application performance', 'performance tuning'],
  },
];
