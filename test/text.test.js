import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, words, limitAnalysis } from '../lib/text.js';
const passages = count => Array(10).fill(Array(count).fill('word').join(' '));
test('validates the full batch and inclusive word boundaries', () => {
  for (const n of [150,200,250]) assert.equal(validate(passages(n)),null);
  for (const n of [0,149,251]) assert.ok(validate(passages(n)));
  assert.ok(validate(passages(150).slice(1)));
  assert.ok(validate([...passages(150), 'extra']));
  assert.ok(validate(null));
  const mixed = passages(160); mixed[8] = 5;
  assert.match(validate(mixed), /Passage 9/);
});
test('counts whitespace consistently and caps the model output in code', () => {
  assert.deepEqual(words(' a\nb\t c  '),['a','b','c']);
  assert.equal(words(limitAnalysis(passages(150)[0])).length,100);
  assert.equal(limitAnalysis('  concise result '),'concise result');
  assert.equal(limitAnalysis('\n'),'');
});
