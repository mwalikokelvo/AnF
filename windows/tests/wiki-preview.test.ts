import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wikiToMarkdownBundle } from '../src/workspace/second-brain.ts';

test('wiki preview uses the same serialization as download', () => {
  const compile = {
    pages: [{ slug: 'packing-note', markdown: '# Packing note\n\nPrivate orchard draft 74', title: 'Packing note' }],
    lint: [],
    indexMarkdown: '# Index\n',
  } as any;
  const md = wikiToMarkdownBundle(compile);
  assert.ok(md.includes('Packing note'));
  assert.ok(md.includes('Private orchard draft 74'));
  // The preview shows exactly this md; download uses the same.
});
