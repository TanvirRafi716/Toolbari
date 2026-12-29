import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeResume, extractJdKeywords } from '../components/tools/atsAnalyzer.ts';

const STRONG_RESUME = `
Tanvir Ahmed
tanvir.ahmed@example.com | +880 1712-345678 | linkedin.com/in/tanvir | github.com/tanvir

Professional Summary
Full-stack Software Engineer with 5+ years of experience building scalable web applications using React, Next.js, TypeScript, and Node.js.

Work Experience
Senior Frontend Engineer — Acme Corp (Jan 2022 - Present)
- Architected a Next.js and TypeScript design system used across 12 products, reducing UI bugs by 42%.
- Optimized Core Web Vitals and bundle splitting, improving page load speed by 55% for 250k+ monthly users.
- Led a 4-person frontend team and mentored junior engineers on automated testing with Playwright.
- Delivered CI/CD pipelines using Docker and AWS, cutting deployment time from 25 minutes to 4 minutes.

Software Engineer — Beta Labs (Jun 2019 - Dec 2021)
- Built REST API services in Node.js and PostgreSQL handling 10,000+ daily requests with 99.9% uptime.
- Implemented Redis caching layer that reduced database latency by 60% and saved $18,000 annually.
- Collaborated with product and UX designers in Figma to launch 6 customer-facing workflows.

Education
B.Sc. in Computer Science — Dhaka University (2015 - 2019)

Technical Skills
JavaScript, TypeScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, AWS, Tailwind CSS, Git, CI/CD, Playwright, Figma

Projects
- Built an open-source PDF utility suite serving 50k+ users per month with 100% client-side WebAssembly processing.
`;

const SAMPLE_JD = `
We are looking for a Senior Frontend Engineer experienced with React, Next.js, TypeScript, Tailwind CSS, GraphQL, Docker, AWS, and Playwright.
You will architect scalable web applications, optimize performance, and work with PostgreSQL and CI/CD pipelines.
`;

test('strong resume with matching JD scores high and identifies matched/missing keywords', () => {
  const report = analyzeResume({
    text: STRONG_RESUME,
    jobDescription: SAMPLE_JD,
    pageCount: 1,
    fileType: 'pdf',
  });

  assert.ok(report.overallScore >= 75, `Expected score >= 75, got ${report.overallScore}`);
  assert.equal(report.detectedContact.email, 'tanvir.ahmed@example.com');
  assert.ok(report.detectedContact.phone);
  assert.equal(report.detectedContact.linkedin, true);
  assert.equal(report.detectedContact.github, true);
  assert.equal(report.detectedSections.experience, true);
  assert.equal(report.detectedSections.education, true);
  assert.equal(report.detectedSections.skills, true);
  assert.equal(report.jdMatch.hasJd, true);
  assert.ok(report.jdMatch.matchedKeywords.includes('react'));
  assert.ok(report.jdMatch.matchedKeywords.includes('next.js'));
  assert.ok(report.jdMatch.matchedKeywords.includes('typescript'));
  assert.ok(report.jdMatch.missingKeywords.includes('graphql'));
  assert.ok(report.stats.metricsCount >= 5);
  assert.ok(report.stats.actionVerbsCount >= 6);
});

test('empty or scanned-image resume fails parseability cleanly', () => {
  const report = analyzeResume({
    text: '   ',
    pageCount: 1,
    fileType: 'pdf',
  });

  assert.ok(report.overallScore < 30, `Expected low score for empty text, got ${report.overallScore}`);
  assert.equal(report.grade, 'At Risk');
  const parseCheck = report.checks.find((c) => c.id === 'text-extractable');
  assert.equal(parseCheck?.status, 'fail');
});

test('extractJdKeywords filters HR boilerplate and preserves real skills', () => {
  const kws = extractJdKeywords(SAMPLE_JD);
  assert.ok(kws.includes('react'));
  assert.ok(kws.includes('next.js'));
  assert.ok(kws.includes('graphql'));
  assert.ok(!kws.includes('looking'));
  assert.ok(!kws.includes('experienced'));
});
