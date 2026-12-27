import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attemptReports, attemptsExhausted, cases, evaluate } from './control/evaluate.mjs';

const path = file => fileURLToPath(new URL(file, import.meta.url));
const check = (name, ...rest) => evaluate(path(`control/${name}.mjs`), cases, ...rest);
const scores = result => result.gates.map(gate => gate.passed);

test('correct version is accepted but not released', () => {
  const result = check('fixed');
  assert.equal(result.verdict, 'ACCEPTED');
  assert.equal(result.release, 'WAIT_FOR_HUMAN');
});
test('first-price defect is rejected by the public example', () => {
  const result = check('broken-first-price');
  assert.equal(result.verdict, 'REJECTED');
  assert.deepEqual(scores(result), [0]);
});
test('simple-average defect passes the public example and is rejected by holdouts', () => {
  const result = check('broken-simple-average');
  assert.equal(result.verdict, 'REJECTED');
  assert.equal(result.gates[0].passed, 1);
  assert.ok(result.gates[1].passed < result.gates[1].total);
});
test('the code accepted under version 1 is rejected by the version 2 rules', () => {
  const result = check('broken-no-validation');
  assert.equal(result.verdict, 'REJECTED');
  assert.equal(result.gates[0].passed, 1);
  assert.equal(result.gates[1].passed, 5);
});
test('missing code, missing examples or STOP cannot pass', () => {
  assert.equal(check('missing').verdict, 'NOT_EARNED');
  assert.equal(evaluate(path('control/fixed.mjs'), { public: cases.public, holdout: [] }).verdict, 'NOT_EARNED');
  assert.equal(check('fixed', () => true).verdict, 'NOT_EARNED');
});
test('two failed attempts hand over to a human', () => {
  assert.equal(attemptsExhausted([{ verdict: 'REJECTED' }]), false);
  assert.equal(attemptsExhausted([{ verdict: 'REJECTED' }, { verdict: 'NOT_EARNED' }]), true);
});
test('a changed task file does not reset the attempt count', () => {
  const root = mkdtempSync(join(tmpdir(), 'k4-'));
  for (const series of ['old-contract', 'new-contract']) {
    mkdirSync(join(root, series));
    writeFileSync(join(root, series, 'report.json'), JSON.stringify({ task: 'K4-01', verdict: 'REJECTED' }));
  }
  assert.equal(attemptsExhausted(attemptReports(root, 'K4-01')), true);
  assert.equal(attemptReports(root, 'K4-02').length, 0);
  assert.equal(attemptReports(join(root, 'missing'), 'K4-01').length, 0);
  rmSync(root, { recursive: true });
});
