import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  categorizeBragText,
  buildBragDocument,
  type BragDocumentInput,
} from '../src/workspace/brag-document.js';

describe('Latent-Spaces Brag Document Generator', () => {
  test('categorizeBragText accurately partitions accomplishments', () => {
    assert.equal(categorizeBragText('Unit test coverage for DSP engine'), 'Quality');
    assert.equal(categorizeBragText('Regression gate verification check'), 'Quality');
    assert.equal(categorizeBragText('RFC 5545 iCalendar task stream export'), 'Standard');
    assert.equal(categorizeBragText('Podcasting 2.0 namespace XML specification'), 'Standard');
    assert.equal(categorizeBragText('Web Audio DSP GainNode parameter automation pipeline'), 'Architecture');
    assert.equal(categorizeBragText('Decouple database adapter and cache layer'), 'Architecture');
    assert.equal(categorizeBragText('Interactive Kanban board with drag-and-drop cards'), 'Feature');
    assert.equal(categorizeBragText('Substack article publishing editor'), 'Feature');
  });

  test('buildBragDocument generates complete Markdown document with frontmatter and metrics', () => {
    const input: BragDocumentInput = {
      title: 'Q4 Core Platform Accomplishments',
      period: '2026-Q4',
      author: 'Antigravity AI Pair Programmer',
      completedTasks: [
        { text: 'Interactive Kanban board with List View toggle', source: 'Dashboard Notes' },
        { text: 'Sample-accurate Web Audio GainNode crossfades', category: 'Architecture', source: 'Audio DSP' },
        { text: 'RFC 5545 iCalendar task export for Cal.com', source: 'Sprint Log' },
        { text: 'Automated 11/11 release regression checks', source: 'CI Pipeline' },
      ],
      inProgressTasks: [
        { text: 'Cross-device WebRTC p2p local sync', source: 'Roadmap' },
      ],
      architecturalMilestones: [
        'Eliminated duplicate file maintenance by introducing single-source-of-truth re-exports',
        'Zero external npm dependencies added; 100% native platform Web APIs utilized',
      ],
      qualityMetrics: {
        unitTestsPassing: 401,
        testSuites: 56,
        e2eTestsPassing: 138,
        regressionGatesPassing: 11,
        bundleBuildTime: '6.92s',
      },
      keyLearnings: [
        'Ponytail senior dev rule: Shortest working diff is always superior to elaborate wrappers',
      ],
    };

    const doc = buildBragDocument(input);

    assert.ok(doc.startsWith('---'));
    assert.ok(doc.includes('title: "Q4 Core Platform Accomplishments"'));
    assert.ok(doc.includes('type: brag-document'));
    assert.ok(doc.includes('completed_items: 4'));
    assert.ok(doc.includes('tags:\n  - brag\n  - accomplishments'));
    assert.ok(doc.includes('# Q4 Core Platform Accomplishments'));
    assert.ok(doc.includes('## Features & User Capabilities (1)'));
    assert.ok(!doc.includes('Shipped **'));
    assert.ok(doc.includes('## Architectural & Core Engine Improvements (1)'));
    assert.ok(doc.includes('## Open Standards & Data Portability (1)'));
    assert.ok(doc.includes('## Quality, Testing & Reliability (1)'));
    assert.ok(doc.includes('401 unit tests passing (56 suites)'));
    assert.ok(doc.includes('## Major Architectural Milestones'));
    assert.ok(doc.includes('## In-Flight / Next Focus Items (1)'));
    assert.ok(doc.includes('## Key Engineering Insights'));
  });

  test('buildBragDocument handles minimal input without crashing', () => {
    const doc = buildBragDocument({ completedTasks: [] });
    assert.ok(doc.startsWith('---'));
    assert.ok(doc.includes('completed_items: 0'));
    assert.ok(doc.includes('# Engineering Accomplishments'));
    // No invented author, shipped claim or quality metrics.
    assert.ok(!doc.includes('Senior Software Engineer'));
    assert.ok(!doc.includes('100%'));
    assert.ok(!doc.includes('11/11'));
    const partial = buildBragDocument({ completedTasks: [], qualityMetrics: {} });
    assert.ok(!partial.includes('Automated Gates'));
    const one = buildBragDocument({ completedTasks: [], qualityMetrics: { unitTestsPassing: 12 } });
    assert.ok(one.includes('12 unit tests passing'));
    assert.ok(!one.includes('E2E'));
  });
});

describe('brag/work-log injection and secret blockers', () => {
  test('frontmatter and items cannot inject; decision is not Quality by substring', async () => {
    const { parseLocalWorkLog, workLogToMarkdown } = await import('../src/workspace/brag-document.js');
    assert.equal(categorizeBragText('Decision record for the editor'), 'Feature');
    const doc = buildBragDocument({
      title: 'Q4"\ntype: hacked', period: '2026"\ncompleted_items: 999',
      completedTasks: [{ text: 'Shipped thing\n- [x] **Fake accomplishment**', source: 'Notes\n## Fake' }],
      qualityMetrics: { unitTestsPassing: -5 },
    });
    assert.ok(!doc.includes('\ntype: hacked'));
    assert.ok(!doc.includes('\ncompleted_items: 999'));
    assert.ok(!doc.includes('\n- [x] **Fake accomplishment**'));
    assert.ok(!doc.includes('-5 unit tests'));
    const paste = [
      '2026-12-23 abc1234 feat: real thing',
      '-----BEGIN PRIVATE KEY-----',
      'c3ludGhldGljLWtleS1tYXRlcmlhbA==',
      '-----END PRIVATE KEY-----',
      'password=hunter2secret',
      '2026-12-24 def5678 fix: other thing',
    ].join('\n');
    const parsed = parseLocalWorkLog(paste);
    assert.deepEqual(parsed.entries.map((e) => e.text), ['fix: other thing', 'feat: real thing']);
    assert.ok(parsed.droppedSecrets >= 4);
    assert.ok(!workLogToMarkdown(parsed.entries, 'recent\n## Fake').includes('hunter2secret'));
  });
});
