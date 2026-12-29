// ToolBari — 100% Client-Side ATS Resume Analyzer Engine
// Zero network calls, deterministic scoring, real JD keyword matching.

export type AtsCheckStatus = 'pass' | 'warn' | 'fail';

export interface AtsCheckItem {
  id: string;
  category: 'parseability' | 'sections' | 'impact' | 'keywords';
  status: AtsCheckStatus;
  title: string;
  detail: string;
  tip?: string;
}

export interface AtsCategoryScore {
  key: 'parseability' | 'sections' | 'impact' | 'keywords';
  label: string;
  score: number;
  max: number;
}

export interface AtsReport {
  overallScore: number;
  grade: 'Excellent' | 'Good' | 'Needs Work' | 'At Risk';
  categoryScores: AtsCategoryScore[];
  checks: AtsCheckItem[];
  stats: {
    wordCount: number;
    charCount: number;
    lineCount: number;
    pageCount: number | null;
    metricsCount: number;
    actionVerbsCount: number;
    bulletCount: number;
  };
  detectedContact: {
    email: string | null;
    phone: string | null;
    linkedin: boolean;
    github: boolean;
    portfolio: boolean;
  };
  detectedSections: {
    summary: boolean;
    experience: boolean;
    education: boolean;
    skills: boolean;
    projects: boolean;
    certifications: boolean;
  };
  jdMatch: {
    hasJd: boolean;
    matchPercent: number;
    matchedKeywords: string[];
    missingKeywords: string[];
    totalJdKeywords: number;
  };
  foundActionVerbs: string[];
  foundMetrics: string[];
  clichesFound: string[];
}

export interface AtsAnalyzeInput {
  text: string;
  jobDescription?: string;
  fileName?: string;
  fileType?: 'pdf' | 'docx' | 'txt' | 'paste';
  pageCount?: number | null;
  hasMultipleColumnsHint?: boolean;
}

const STRONG_ACTION_VERBS = [
  'achieved', 'accelerated', 'architected', 'automated', 'built', 'collaborated',
  'consolidated', 'coordinated', 'created', 'decreased', 'delivered', 'deployed',
  'designed', 'developed', 'directed', 'drove', 'eliminated', 'engineered',
  'enhanced', 'established', 'executed', 'expanded', 'facilitated', 'formulated',
  'generated', 'grew', 'implemented', 'improved', 'increased', 'initiated',
  'integrated', 'launched', 'led', 'managed', 'mentored', 'migrated', 'modernized',
  'negotiated', 'optimized', 'orchestrated', 'overhauled', 'pioneered', 'planned',
  'produced', 'published', 'rebuilt', 'reduced', 'refactored', 'redesigned',
  'resolved', 'revamped', 'scaled', 'secured', 'shipped', 'simplified',
  'spearheaded', 'standardized', 'streamlined', 'strengthened', 'supervised',
  'transformed', 'upgraded',
];

const WEAK_CLICHES = [
  'hardworking',
  'hard-working',
  'team player',
  'go-getter',
  'self-starter',
  'detail-oriented',
  'detail oriented',
  'synergy',
  'think outside the box',
  'references available upon request',
  'responsible for',
  'duties included',
  'fast learner',
  'results-driven',
  'passionate about',
];

const KNOWN_SKILLS_PHRASES = [
  'machine learning', 'deep learning', 'data analysis', 'data science', 'data engineering',
  'project management', 'product management', 'agile', 'scrum', 'kanban',
  'rest api', 'restful api', 'graphql', 'microservices', 'system design',
  'ci/cd', 'devops', 'cloud computing', 'aws', 'azure', 'google cloud', 'gcp',
  'docker', 'kubernetes', 'terraform', 'linux', 'git', 'github', 'gitlab',
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'golang', 'go', 'rust', 'php', 'ruby', 'swift', 'kotlin',
  'react', 'next.js', 'nextjs', 'vue', 'angular', 'svelte', 'node.js', 'nodejs', 'express', 'nestjs', 'django', 'flask', 'fastapi', 'spring boot', 'laravel',
  'html', 'css', 'tailwind', 'tailwindcss', 'sass', 'webpack', 'vite',
  'sql', 'postgresql', 'postgres', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'firebase', 'supabase', 'prisma',
  'figma', 'adobe xd', 'photoshop', 'illustrator', 'ui/ux', 'ux design', 'ui design', 'wireframing', 'prototyping',
  'excel', 'power bi', 'tableau', 'looker', 'salesforce', 'hubspot', 'jira', 'confluence', 'notion',
  'seo', 'sem', 'google analytics', 'content marketing', 'digital marketing', 'copywriting', 'social media',
  'unit testing', 'jest', 'playwright', 'cypress', 'selenium', 'tdd', 'qa',
  'cybersecurity', 'oauth', 'jwt', 'webassembly', 'webgl', 'three.js',
  'financial modeling', 'accounting', 'budgeting', 'forecasting', 'supply chain', 'customer success',
  'public speaking', 'stakeholder management', 'cross-functional', 'b2b', 'saas',
];

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'across', 'after', 'again', 'against', 'all', 'almost', 'alone', 'along', 'already', 'also',
  'although', 'always', 'am', 'among', 'an', 'and', 'another', 'any', 'anyone', 'anything', 'are', 'around', 'as',
  'at', 'be', 'became', 'because', 'become', 'becomes', 'been', 'before', 'being', 'below', 'between', 'both', 'but',
  'by', 'can', 'cannot', 'could', 'did', 'do', 'does', 'doing', 'done', 'down', 'during', 'each', 'either', 'else',
  'enough', 'etc', 'even', 'ever', 'every', 'everyone', 'for', 'from', 'further', 'get', 'gets', 'getting', 'give',
  'given', 'go', 'going', 'good', 'got', 'great', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'him',
  'his', 'how', 'however', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just', 'keep', 'know', 'large', 'last', 'least',
  'less', 'let', 'like', 'likely', 'long', 'look', 'looking', 'make', 'making', 'many', 'may', 'me', 'might', 'more',
  'most', 'much', 'must', 'my', 'need', 'needed', 'needs', 'never', 'new', 'next', 'no', 'not', 'now', 'of', 'off',
  'often', 'on', 'once', 'one', 'only', 'or', 'other', 'others', 'our', 'out', 'over', 'own', 'part', 'per', 'please',
  'plus', 'put', 'rather', 'really', 'right', 'same', 'see', 'seem', 'seems', 'several', 'shall', 'she', 'should',
  'show', 'since', 'so', 'some', 'someone', 'something', 'still', 'such', 'take', 'than', 'that', 'the', 'their',
  'them', 'then', 'there', 'these', 'they', 'thing', 'things', 'think', 'this', 'those', 'through', 'to', 'together',
  'too', 'toward', 'towards', 'try', 'under', 'until', 'up', 'upon', 'us', 'use', 'used', 'using', 'very', 'via',
  'want', 'was', 'way', 'we', 'well', 'were', 'what', 'when', 'where', 'whether', 'which', 'while', 'who', 'whom',
  'whose', 'why', 'will', 'with', 'within', 'without', 'would', 'yes', 'yet', 'you', 'your', 'yours',
  // Common JD boilerplate words (not real skills/keywords)
  'ability', 'able', 'about', 'apply', 'applying', 'applicant', 'applicants', 'background', 'based', 'benefits',
  'best', 'bonus', 'build', 'building', 'candidate', 'candidates', 'career', 'collaborate', 'collaborating',
  'company', 'competitive', 'culture', 'day', 'days', 'degree', 'demonstrated', 'department', 'description',
  'diverse', 'diversity', 'driven', 'duties', 'dynamic', 'employee', 'employees', 'employer', 'employment',
  'ensure', 'environment', 'equal', 'equivalent', 'essential', 'excellent', 'exciting', 'expected', 'experience',
  'experienced', 'fast', 'field', 'full', 'full-time', 'gender', 'global', 'growing', 'growth', 'health', 'help',
  'high', 'highly', 'hiring', 'hybrid', 'ideal', 'impact', 'include', 'includes', 'including', 'individual',
  'industry', 'innovative', 'insurance', 'job', 'join', 'joining', 'key', 'knowledge', 'level', 'location',
  'maintain', 'maintaining', 'minimum', 'mission', 'motivated', 'multiple', 'national', 'office', 'onsite',
  'opportunity', 'opportunities', 'organization', 'orientation', 'paced', 'paid', 'partner', 'passionate',
  'people', 'perform', 'performance', 'person', 'position', 'preferred', 'prior', 'problem', 'problems',
  'process', 'processes', 'product', 'products', 'professional', 'proven', 'qualification', 'qualifications',
  'quality', 'race', 'related', 'religion', 'remote', 'require', 'required', 'requirement', 'requirements',
  'responsibilities', 'responsibility', 'responsible', 'results', 'role', 'roles', 'salary', 'seeking',
  'self', 'senior', 'service', 'services', 'sex', 'skills', 'skill', 'solutions', 'solving', 'status',
  'strong', 'success', 'successful', 'support', 'supporting', 'tasks', 'team', 'teams', 'technical', 'time',
  'title', 'understanding', 'veteran', 'work', 'working', 'world', 'written', 'year', 'years', 'verbal',
  'communication', 'stronger', 'effectively', 'efficiently', 'closely', 'actively', 'directly', 'across',
]);

function normalizeText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/\u00A0/g, ' ').trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(haystackLower: string, termLower: string): boolean {
  // Handle terms with symbols like c++, c#, next.js, ci/cd, ui/ux, node.js
  const escaped = escapeRegExp(termLower);
  const startsWord = /^[a-z0-9]/i.test(termLower);
  const endsWord = /[a-z0-9]$/i.test(termLower);
  const pattern = `${startsWord ? '(?<![a-z0-9])' : ''}${escaped}${endsWord ? '(?![a-z0-9])' : ''}`;
  try {
    return new RegExp(pattern, 'i').test(haystackLower);
  } catch {
    return haystackLower.includes(termLower);
  }
}

/**
 * Extracts high-signal keywords and recognized multi-word skills from a Job Description.
 */
export function extractJdKeywords(jdText: string): string[] {
  const clean = normalizeText(jdText);
  if (!clean) return [];
  const lower = clean.toLowerCase();

  const keywordScores = new Map<string, number>();

  // 1. First match known multi-word & symbol-heavy skills (e.g., "next.js", "c++", "machine learning")
  for (const phrase of KNOWN_SKILLS_PHRASES) {
    if (containsTerm(lower, phrase)) {
      keywordScores.set(phrase, (keywordScores.get(phrase) || 0) + 5);
    }
  }

  // 2. Extract single-word & hyphen/dot technical tokens from the JD
  const tokens = lower.match(/[a-z][a-z0-9+#./-]{1,28}/g) || [];
  for (const rawToken of tokens) {
    const token = rawToken.replace(/^[./-]+|[./-]+$/g, '');
    if (token.length < 2) continue;
    if (STOP_WORDS.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    // Skip URLs/emails
    if (token.includes('http') || token.includes('www.') || token.includes('@')) continue;

    // Skip single words already represented inside a matched multi-word skill phrase
    let coveredByPhrase = false;
    for (const phrase of keywordScores.keys()) {
      if (phrase.includes(' ') && phrase.split(' ').includes(token)) {
        coveredByPhrase = true;
        break;
      }
    }
    if (coveredByPhrase) continue;

    keywordScores.set(token, (keywordScores.get(token) || 0) + 1);
  }

  // Sort by score descending, take top 28 highest-signal keywords
  return Array.from(keywordScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 28)
    .map(([kw]) => kw);
}

export function analyzeResume(input: AtsAnalyzeInput): AtsReport {
  const text = normalizeText(input.text || '');
  const lower = text.toLowerCase();
  const lines = text ? text.split('\n').map((l) => l.trim()).filter(Boolean) : [];
  const words = text ? text.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const charCount = text.length;
  const lineCount = lines.length;
  const pageCount = input.pageCount ?? null;

  const checks: AtsCheckItem[] = [];

  // ─── 1. PARSEABILITY & STRUCTURE (20 pts) ────────────────────
  let parseScore = 0;

  if (wordCount >= 80) {
    parseScore += 8;
    checks.push({
      id: 'text-extractable',
      category: 'parseability',
      status: 'pass',
      title: 'Text is ATS-readable',
      detail: `Successfully extracted ${wordCount} words of selectable text.`,
    });
  } else if (wordCount >= 20) {
    parseScore += 3;
    checks.push({
      id: 'text-extractable',
      category: 'parseability',
      status: 'warn',
      title: 'Very little text detected',
      detail: `Only ${wordCount} words found. Part of your resume may be an image or graphic.`,
      tip: 'Export your resume as a text-based PDF or DOCX instead of a scanned image.',
    });
  } else {
    checks.push({
      id: 'text-extractable',
      category: 'parseability',
      status: 'fail',
      title: 'Resume text could not be read',
      detail: 'Almost no selectable text was found. ATS bots cannot read scanned images or flattened graphics.',
      tip: 'Re-create or export your resume from Word, Google Docs, or LaTeX with selectable text.',
    });
  }

  // Word count sweet spot
  if (wordCount >= 300 && wordCount <= 1100) {
    parseScore += 5;
    checks.push({
      id: 'word-count',
      category: 'parseability',
      status: 'pass',
      title: 'Ideal resume length',
      detail: `${wordCount} words fits the ideal 300–1,100 word ATS range.`,
    });
  } else if (wordCount > 1100 && wordCount <= 1600) {
    parseScore += 3;
    checks.push({
      id: 'word-count',
      category: 'parseability',
      status: 'warn',
      title: 'Resume is slightly long',
      detail: `${wordCount} words detected. Concise 1–2 page resumes are easier for recruiters to scan.`,
      tip: 'Trim older or less relevant bullets to stay closer to 450–900 words.',
    });
  } else if (wordCount > 1600) {
    parseScore += 1;
    checks.push({
      id: 'word-count',
      category: 'parseability',
      status: 'warn',
      title: 'Resume may be too long',
      detail: `${wordCount} words detected. Long resumes often dilute keyword relevance.`,
      tip: 'Focus on your most recent 8–10 years of impactful experience.',
    });
  } else if (wordCount >= 80) {
    parseScore += 2;
    checks.push({
      id: 'word-count',
      category: 'parseability',
      status: 'warn',
      title: 'Resume feels brief',
      detail: `${wordCount} words detected. Adding concrete achievements and skills can improve ATS matching.`,
      tip: 'Aim for at least 350–600 words covering experience, projects, and technical skills.',
    });
  }

  // Page count check
  if (pageCount !== null) {
    if (pageCount <= 2) {
      parseScore += 3;
      checks.push({
        id: 'page-count',
        category: 'parseability',
        status: 'pass',
        title: `Clean page count (${pageCount} ${pageCount === 1 ? 'page' : 'pages'})`,
        detail: '1–2 pages is the preferred length for almost all ATS and hiring managers.',
      });
    } else {
      parseScore += 1;
      checks.push({
        id: 'page-count',
        category: 'parseability',
        status: 'warn',
        title: `${pageCount} pages detected`,
        detail: 'Unless applying for senior academic/executive roles, 1–2 pages performs best.',
        tip: 'Tighten margins, spacing, or redundant bullet points to fit on 1–2 pages.',
      });
    }
  } else {
    parseScore += 3;
  }

  // Multi-column / layout & special characters check
  const weirdSymbols = (text.match(/[★☆◆◇■□●○▸▹►▻✓✔✕✖❖✦✧➤➢➣]/g) || []).length;
  if (input.hasMultipleColumnsHint) {
    parseScore += 1;
    checks.push({
      id: 'layout-columns',
      category: 'parseability',
      status: 'warn',
      title: 'Multi-column layout detected',
      detail: 'Side-by-side columns can cause older ATS parsers to scramble reading order across lines.',
      tip: 'Check the "ATS Bot Preview" below to confirm your text reads in the right order, or switch to a single-column layout.',
    });
  } else if (weirdSymbols > 15) {
    parseScore += 2;
    checks.push({
      id: 'layout-symbols',
      category: 'parseability',
      status: 'warn',
      title: 'Decorative symbols detected',
      detail: `Found ${weirdSymbols} decorative unicode icons/symbols that some ATS parsers drop or garble.`,
      tip: 'Use standard round bullets (•) or hyphens (-) instead of custom icons or rating stars.',
    });
  } else {
    parseScore += 4;
    checks.push({
      id: 'layout-clean',
      category: 'parseability',
      status: 'pass',
      title: 'Clean ATS-friendly layout',
      detail: 'No broken column scrambling or excessive decorative symbols detected.',
    });
  }

  // ─── 2. CONTACT & ESSENTIAL SECTIONS (25 pts) ────────────────
  let sectionsScore = 0;

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,5}/);
  const hasLinkedin = /linkedin\.com\/in\/|linkedin/i.test(text);
  const hasGithub = /github\.com\/|github/i.test(text);
  const hasPortfolio = /https?:\/\/|portfolio|behance|dribbble/i.test(text);

  const detectedContact = {
    email: emailMatch ? emailMatch[0] : null,
    phone: phoneMatch && phoneMatch[0].replace(/\D/g, '').length >= 9 ? phoneMatch[0].trim() : null,
    linkedin: hasLinkedin,
    github: hasGithub,
    portfolio: hasPortfolio,
  };

  if (detectedContact.email) {
    sectionsScore += 4;
  }
  if (detectedContact.phone) {
    sectionsScore += 3;
  }
  if (detectedContact.linkedin || detectedContact.github || detectedContact.portfolio) {
    sectionsScore += 3;
  }

  if (detectedContact.email && detectedContact.phone) {
    checks.push({
      id: 'contact-info',
      category: 'sections',
      status: 'pass',
      title: 'Contact details found',
      detail: `Detected email (${detectedContact.email}) and phone number${detectedContact.linkedin || detectedContact.github ? ' plus profile links' : ''}.`,
    });
  } else {
    const missing: string[] = [];
    if (!detectedContact.email) missing.push('email address');
    if (!detectedContact.phone) missing.push('phone number');
    checks.push({
      id: 'contact-info',
      category: 'sections',
      status: 'fail',
      title: `Missing ${missing.join(' & ')}`,
      detail: 'ATS systems rely on clear top-of-page contact details to create your candidate profile.',
      tip: 'Place your email, phone number, and LinkedIn/GitHub URL as plain text at the top (avoid headers/footers).',
    });
  }

  const sectionPatterns = {
    summary: /(?:^|\n)\s*(?:professional\s+summary|summary|profile|about\s+me|career\s+objective|objective)\b/i,
    experience: /(?:^|\n)\s*(?:work\s+experience|professional\s+experience|experience|employment\s+history|career\s+history|work\s+history)\b/i,
    education: /(?:^|\n)\s*(?:education|academic\s+background|academics|qualifications)\b/i,
    skills: /(?:^|\n)\s*(?:technical\s+skills|core\s+competencies|skills|key\s+skills|technologies|skills\s*&\s*tools)\b/i,
    projects: /(?:^|\n)\s*(?:projects|selected\s+projects|key\s+projects|personal\s+projects)\b/i,
    certifications: /(?:^|\n)\s*(?:certifications|certificates|licenses|awards|achievements)\b/i,
  };

  const detectedSections = {
    summary: sectionPatterns.summary.test(text),
    experience: sectionPatterns.experience.test(text),
    education: sectionPatterns.education.test(text),
    skills: sectionPatterns.skills.test(text),
    projects: sectionPatterns.projects.test(text),
    certifications: sectionPatterns.certifications.test(text),
  };

  if (detectedSections.experience) sectionsScore += 5;
  if (detectedSections.education) sectionsScore += 4;
  if (detectedSections.skills) sectionsScore += 4;
  if (detectedSections.summary || detectedSections.projects) sectionsScore += 2;

  const missingCore: string[] = [];
  if (!detectedSections.experience) missingCore.push('Work Experience');
  if (!detectedSections.education) missingCore.push('Education');
  if (!detectedSections.skills) missingCore.push('Skills');

  if (missingCore.length === 0) {
    checks.push({
      id: 'core-sections',
      category: 'sections',
      status: 'pass',
      title: 'All core ATS sections present',
      detail: 'Detected Experience, Education, and Skills headings clearly.',
    });
  } else {
    checks.push({
      id: 'core-sections',
      category: 'sections',
      status: missingCore.length >= 2 ? 'fail' : 'warn',
      title: `Missing standard heading${missingCore.length > 1 ? 's' : ''}: ${missingCore.join(', ')}`,
      detail: 'Standard section titles help ATS parsers categorize your timeline and skills accurately.',
      tip: 'Use clear headings like "Work Experience", "Education", and "Skills" on their own lines.',
    });
  }

  // ─── 3. IMPACT, METRICS & ACTION VERBS (25 pts) ──────────────
  let impactScore = 0;

  // Quantifiable metrics (percentages, currency, multipliers, counts like 50k+, 10+, 3x)
  const metricMatches =
    text.match(
      /(?:\$[\d,.]+[kKmMbB]?|\d+(?:\.\d+)?%|\b\d+(?:,\d{3})+\+?|\b\d+(?:\.\d+)?[kKmMbB]\+?|\b\d+x\b|\b\d+\+\s*(?:years?|clients?|users?|projects?|engineers?|members?|customers?|apps?|sites?))/gi
    ) || [];
  const foundMetrics = Array.from(new Set(metricMatches.map((m) => m.trim()))).slice(0, 15);
  const metricsCount = foundMetrics.length;

  if (metricsCount >= 5) {
    impactScore += 10;
    checks.push({
      id: 'quantified-impact',
      category: 'impact',
      status: 'pass',
      title: `Strong quantified impact (${metricsCount} metrics)`,
      detail: `Found concrete numbers such as ${foundMetrics.slice(0, 4).join(', ')}.`,
    });
  } else if (metricsCount >= 2) {
    impactScore += 6;
    checks.push({
      id: 'quantified-impact',
      category: 'impact',
      status: 'warn',
      title: `Some metrics found (${metricsCount}) — add more`,
      detail: 'Resumes with 5+ measurable outcomes stand out much more to recruiters.',
      tip: 'Quantify results using %, $, time saved, user scale, or team size (e.g., "Reduced load time by 40%").',
    });
  } else {
    impactScore += 1;
    checks.push({
      id: 'quantified-impact',
      category: 'impact',
      status: 'fail',
      title: 'Few or no measurable metrics found',
      detail: 'Numbers and percentages prove real business impact instead of just listing job duties.',
      tip: 'Add measurable results to at least 3–5 bullet points (e.g., "+25% conversion", "managed 6-person team").',
    });
  }

  // Strong action verbs
  const foundActionVerbs = STRONG_ACTION_VERBS.filter((verb) => containsTerm(lower, verb));
  const actionVerbsCount = foundActionVerbs.length;

  if (actionVerbsCount >= 6) {
    impactScore += 8;
    checks.push({
      id: 'action-verbs',
      category: 'impact',
      status: 'pass',
      title: `Strong action verbs (${actionVerbsCount} found)`,
      detail: `Uses impactful verbs like ${foundActionVerbs.slice(0, 5).join(', ')}.`,
    });
  } else if (actionVerbsCount >= 3) {
    impactScore += 5;
    checks.push({
      id: 'action-verbs',
      category: 'impact',
      status: 'warn',
      title: `Moderate action verb usage (${actionVerbsCount} found)`,
      detail: 'Starting each bullet with a strong action verb makes achievements punchier.',
      tip: 'Lead bullets with verbs like "Architected", "Launched", "Optimized", "Reduced", or "Delivered".',
    });
  } else {
    impactScore += 1;
    checks.push({
      id: 'action-verbs',
      category: 'impact',
      status: 'fail',
      title: 'Weak or missing action verbs',
      detail: 'Very few strong action verbs were detected.',
      tip: 'Replace passive phrases like "Responsible for..." with "Built...", "Led...", or "Improved...".',
    });
  }

  // Bullet points check
  const bulletLines = lines.filter((l) => /^[-•*–—▪‣]\s+/.test(l));
  const bulletCount = bulletLines.length;
  if (bulletCount >= 5) {
    impactScore += 4;
  } else if (bulletCount >= 2) {
    impactScore += 2;
  }

  // Clichés / weak buzzwords check
  const clichesFound = WEAK_CLICHES.filter((phrase) => containsTerm(lower, phrase));
  if (clichesFound.length === 0) {
    impactScore += 3;
    checks.push({
      id: 'cliches',
      category: 'impact',
      status: 'pass',
      title: 'No generic buzzwords or clichés',
      detail: 'Avoids filler phrases like "hardworking", "synergy", or "responsible for".',
    });
  } else {
    impactScore += 1;
    checks.push({
      id: 'cliches',
      category: 'impact',
      status: 'warn',
      title: `Generic buzzwords found (${clichesFound.length})`,
      detail: `Detected: "${clichesFound.slice(0, 4).join('", "')}".`,
      tip: 'Replace generic adjectives with concrete projects, tools, and measurable outcomes.',
    });
  }

  // ─── 4. KEYWORDS & JD MATCH (30 pts) ─────────────────────────
  let keywordsScore = 0;
  const jdText = normalizeText(input.jobDescription || '');
  const hasJd = jdText.length >= 30;
  let matchedKeywords: string[] = [];
  let missingKeywords: string[] = [];
  let matchPercent = 0;
  let totalJdKeywords = 0;

  if (hasJd) {
    const jdKeywords = extractJdKeywords(jdText);
    totalJdKeywords = jdKeywords.length;

    for (const kw of jdKeywords) {
      if (containsTerm(lower, kw)) {
        matchedKeywords.push(kw);
      } else {
        missingKeywords.push(kw);
      }
    }

    matchPercent = totalJdKeywords > 0 ? Math.round((matchedKeywords.length / totalJdKeywords) * 100) : 0;
    keywordsScore = Math.min(30, Math.round((matchPercent / 100) * 30));

    if (matchPercent >= 70) {
      checks.push({
        id: 'jd-match',
        category: 'keywords',
        status: 'pass',
        title: `Strong JD keyword match (${matchPercent}%)`,
        detail: `Matched ${matchedKeywords.length} of ${totalJdKeywords} key terms from the job description.`,
      });
    } else if (matchPercent >= 45) {
      checks.push({
        id: 'jd-match',
        category: 'keywords',
        status: 'warn',
        title: `Moderate JD keyword match (${matchPercent}%)`,
        detail: `Matched ${matchedKeywords.length} of ${totalJdKeywords} key terms. Adding relevant missing keywords can boost ranking.`,
        tip: `Consider naturally incorporating: ${missingKeywords.slice(0, 6).join(', ')}.`,
      });
    } else {
      checks.push({
        id: 'jd-match',
        category: 'keywords',
        status: 'fail',
        title: `Low JD keyword match (${matchPercent}%)`,
        detail: `Only ${matchedKeywords.length} of ${totalJdKeywords} job description keywords appear in your resume.`,
        tip: `Tailor your Skills and Experience bullets to include relevant terms like: ${missingKeywords.slice(0, 6).join(', ')}.`,
      });
    }
  } else {
    // No JD provided: score based on recognized skill density + date timeline clarity
    const recognizedSkills = KNOWN_SKILLS_PHRASES.filter((s) => containsTerm(lower, s));
    const hasDates = /(?:19|20)\d{2}\s*(?:[-–—]|to)\s*(?:(?:19|20)\d{2}|present|current)/i.test(text);

    if (recognizedSkills.length >= 8) {
      keywordsScore += 22;
    } else if (recognizedSkills.length >= 4) {
      keywordsScore += 15;
    } else if (recognizedSkills.length >= 1) {
      keywordsScore += 8;
    }

    if (hasDates) {
      keywordsScore += 8;
      checks.push({
        id: 'date-timeline',
        category: 'keywords',
        status: 'pass',
        title: 'Clear employment/education dates',
        detail: 'Standard year ranges (e.g. 2022 – Present) are easy for ATS parsers to map.',
      });
    } else {
      keywordsScore += 2;
      checks.push({
        id: 'date-timeline',
        category: 'keywords',
        status: 'warn',
        title: 'No clear date ranges detected',
        detail: 'ATS systems calculate years of experience from standard date ranges.',
        tip: 'Include clear dates like "Jan 2022 – Present" or "2020 – 2023" next to each role.',
      });
    }

    checks.push({
      id: 'jd-optional',
      category: 'keywords',
      status: recognizedSkills.length >= 6 ? 'pass' : 'warn',
      title:
        recognizedSkills.length >= 6
          ? `Good skill density (${recognizedSkills.length} recognized skills)`
          : 'Paste a Job Description for exact keyword matching',
      detail:
        recognizedSkills.length >= 6
          ? `Detected skills like ${recognizedSkills.slice(0, 6).join(', ')}. Paste a Job Description to check exact role fit.`
          : 'Adding a target Job Description unlocks exact missing-keyword analysis for that role.',
    });
  }

  const categoryScores: AtsCategoryScore[] = [
    { key: 'parseability', label: 'Parseability & Format', score: Math.min(20, parseScore), max: 20 },
    { key: 'sections', label: 'Contact & Sections', score: Math.min(25, sectionsScore), max: 25 },
    { key: 'impact', label: 'Impact & Action Verbs', score: Math.min(25, impactScore), max: 25 },
    { key: 'keywords', label: hasJd ? 'JD Keyword Match' : 'Skills & Timeline', score: Math.min(30, keywordsScore), max: 30 },
  ];

  const overallScore = Math.min(
    100,
    categoryScores.reduce((sum, c) => sum + c.score, 0)
  );

  const grade: AtsReport['grade'] =
    overallScore >= 82
      ? 'Excellent'
      : overallScore >= 65
        ? 'Good'
        : overallScore >= 45
          ? 'Needs Work'
          : 'At Risk';

  return {
    overallScore,
    grade,
    categoryScores,
    checks,
    stats: {
      wordCount,
      charCount,
      lineCount,
      pageCount,
      metricsCount,
      actionVerbsCount,
      bulletCount,
    },
    detectedContact,
    detectedSections,
    jdMatch: {
      hasJd,
      matchPercent,
      matchedKeywords,
      missingKeywords,
      totalJdKeywords,
    },
    foundActionVerbs,
    foundMetrics,
    clichesFound,
  };
}
