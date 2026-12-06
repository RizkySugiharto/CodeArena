import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from '../src/env.js';
import { partyBus } from '../src/realtime/partyBus.js';
import {
  canAccessPartyLobby,
  canStartPartyMatch,
  pickRandomAvailableTeam,
  sanitizeChatText,
} from '../src/routes/parties.js';
import { createApp, PAGE_ROUTES } from '../src/app.js';
import { ALL_SEED_CASES, ALL_SEED_LESSONS } from '../src/db/seed.js';
import { toCaseInserts, toLessonInserts } from '../src/db/seeds/types.js';
import { buildSeedTestGeneratorCode, suiteLimitsForDifficulty } from '../src/db/seeds/test-generators.js';
import { validateAndCompileCaseTests, validateTestGenerator } from '../src/lib/testkit.js';
import { patchPointerAssignment } from '../src/lib/pointerPatcher.js';
import { paginatedEnvelope } from '../src/lib/http.js';
import { verifyCsrfRequest } from '../src/middleware/security.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const randomTests = require('../public/random-tests.js');

const VALID_ENV = {
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://postgres:secret@db.example.supabase.co:5432/postgres',
  BETTER_AUTH_SECRET: 'a_very_secure_32_char_minimum_secret_value_1234',
  BETTER_AUTH_URL: 'http://localhost:3000',
  GOOGLE_CLIENT_ID: 'google-client-id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'google-client-secret',
  GITHUB_CLIENT_ID: 'github-client-id',
  GITHUB_CLIENT_SECRET: 'github-client-secret',
};

test('parseEnv accepts complete valid configuration without AI keys', () => {
  const parsed = parseEnv(VALID_ENV);
  assert.equal(parsed.PORT, 3000);
  assert.equal(parsed.GOOGLE_CLIENT_ID, VALID_ENV.GOOGLE_CLIENT_ID);
  assert.equal(parsed.GITHUB_CLIENT_ID, VALID_ENV.GITHUB_CLIENT_ID);
});

test('parseEnv rejects missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET', () => {
  const { GOOGLE_CLIENT_ID: _id, ...missingId } = VALID_ENV;
  const { GOOGLE_CLIENT_SECRET: _sec, ...missingSecret } = VALID_ENV;
  assert.throws(() => parseEnv(missingId), /GOOGLE_CLIENT_ID/);
  assert.throws(() => parseEnv(missingSecret), /GOOGLE_CLIENT_SECRET/);
});

test('parseEnv rejects missing DATABASE_URL', () => {
  const { DATABASE_URL: _d, ...missingDb } = VALID_ENV;
  assert.throws(() => parseEnv(missingDb), /DATABASE_URL/);
});

test('every multi-page route in PAGE_ROUTES maps to an existing HTML file in public/', () => {
  for (const [route, fileName] of Object.entries(PAGE_ROUTES)) {
    const fullPath = join(process.cwd(), 'public', fileName);
    assert.equal(existsSync(fullPath), true, `Missing HTML page for route ${route}: ${fileName}`);
  }
  assert.equal(existsSync(join(process.cwd(), 'public', 'worker.js')), true);
  assert.equal(existsSync(join(process.cwd(), 'public', 'visualizer.js')), true);
  assert.equal(existsSync(join(process.cwd(), 'public', 'intellisense.js')), true);
  assert.equal(existsSync(join(process.cwd(), 'public', 'skeleton.js')), true);
  assert.equal(existsSync(join(process.cwd(), 'public', 'testkit.js')), true);
  assert.equal(existsSync(join(process.cwd(), 'public', 'docs.html')), true);
  assert.equal(existsSync(join(process.cwd(), 'public', 'docs.js')), true);
  assert.equal(PAGE_ROUTES['/docs'], 'docs.html');
});

test('canAccessPartyLobby blocks non-members once started and redirects members', () => {
  assert.deepEqual(canAccessPartyLobby('WAITING', false), { ok: true, action: 'LOBBY' });
  assert.deepEqual(canAccessPartyLobby('WAITING', true), { ok: true, action: 'LOBBY' });
  assert.deepEqual(canAccessPartyLobby('IN_PROGRESS', true), { ok: true, action: 'REDIRECT_ARENA' });
  assert.equal(canAccessPartyLobby('IN_PROGRESS', false).ok, false);
  assert.deepEqual(canAccessPartyLobby('FINISHED', true), { ok: true, action: 'REDIRECT_RESULTS' });
  assert.equal(canAccessPartyLobby('FINISHED', false).ok, false);
});

test('canStartPartyMatch enforces both Team Alpha and Team Bravo have players and are 100% ready', () => {
  assert.equal(canStartPartyMatch([], [{ ready: true }]).ok, false);
  assert.equal(canStartPartyMatch([{ ready: true }], []).ok, false);
  assert.equal(canStartPartyMatch([{ ready: true }, { ready: false }], [{ ready: true }]).ok, false);
  assert.equal(canStartPartyMatch([{ ready: true }], [{ ready: true }, { ready: false }]).ok, false);
  assert.equal(canStartPartyMatch([{ ready: true }], [{ ready: true }]).ok, true);
  assert.equal(
    canStartPartyMatch([{ ready: true }, { ready: true }], [{ ready: true }, { ready: true }]).ok,
    true
  );
});

test('pickRandomAvailableTeam respects empty seats and full rooms', () => {
  assert.equal(pickRandomAvailableTeam(3, 3, 3), null);
  assert.equal(pickRandomAvailableTeam(3, 1, 3), 'BRAVO');
  assert.equal(pickRandomAvailableTeam(1, 3, 3), 'ALPHA');
  const picked = pickRandomAvailableTeam(1, 1, 3);
  assert.ok(picked === 'ALPHA' || picked === 'BRAVO');
});

test('sanitizeChatText strips HTML tags while preserving plain text and emojis', () => {
  assert.equal(sanitizeChatText('<b>Hello</b> squad 🚀🔥'), 'Hello squad 🚀🔥');
  assert.equal(sanitizeChatText('<script>alert(1)</script>'), 'alert(1)');
});

test('partyBus publishes and unsubscribes room events including CHAT_MESSAGE', () => {
  const received: string[] = [];
  const unsub = partyBus.subscribe('CA-7K2M', (ev) => {
    received.push(ev.type);
  });

  partyBus.publish({
    type: 'CHAT_MESSAGE',
    code: 'CA-7K2M',
    timestamp: new Date().toISOString(),
    data: { id: 'msg_1', content: 'GLHF 🚀' },
  });
  unsub();
  partyBus.publish({
    type: 'TEAM_UPDATED',
    code: 'CA-7K2M',
    timestamp: new Date().toISOString(),
    data: { ok: true },
  });

  assert.deepEqual(received, ['CHAT_MESSAGE']);
});

test('seed data provides 100+ unique cases and 50+ unique lessons from Beginner to Master/Machine Engineering', () => {
  assert.ok(ALL_SEED_CASES.length >= 100, `Expected >= 100 cases, got ${ALL_SEED_CASES.length}`);
  assert.ok(ALL_SEED_LESSONS.length >= 50, `Expected >= 50 lessons, got ${ALL_SEED_LESSONS.length}`);

  const caseIds = new Set(ALL_SEED_CASES.map((c) => c.id));
  const caseSlugs = new Set(ALL_SEED_CASES.map((c) => c.slug));
  assert.equal(caseIds.size, ALL_SEED_CASES.length, 'Case IDs must be unique');
  assert.equal(caseSlugs.size, ALL_SEED_CASES.length, 'Case slugs must be unique');

  const diffs = new Set(ALL_SEED_CASES.map((c) => c.difficulty));
  for (const tier of ['EASY', 'MEDIUM', 'HARD', 'BOSS']) {
    assert.ok(diffs.has(tier as 'EASY' | 'MEDIUM' | 'HARD' | 'BOSS'), `Missing case difficulty tier: ${tier}`);
  }

  const lessonIds = new Set(ALL_SEED_LESSONS.map((l) => l.id));
  assert.equal(lessonIds.size, ALL_SEED_LESSONS.length, 'Lesson IDs must be unique');
});

test('verifyCsrfRequest enforces Origin, Sec-Fetch-Site, and double-submit CSRF tokens', () => {
  const allowed = new Set(['https://codearena.vercel.app']);
  const token = 'a'.repeat(64);

  // Safe methods always pass
  assert.equal(verifyCsrfRequest({ method: 'GET', allowedOrigins: allowed }).ok, true);

  // Cross-site blocked
  assert.equal(
    verifyCsrfRequest({
      method: 'POST',
      origin: 'https://codearena.vercel.app',
      secFetchSite: 'cross-site',
      csrfCookie: token,
      csrfHeader: token,
      allowedOrigins: allowed,
    }).ok,
    false
  );

  // Missing Origin blocked
  assert.equal(
    verifyCsrfRequest({
      method: 'POST',
      csrfCookie: token,
      csrfHeader: token,
      allowedOrigins: allowed,
    }).ok,
    false
  );

  // Mismatched CSRF token blocked
  assert.equal(
    verifyCsrfRequest({
      method: 'POST',
      origin: 'https://codearena.vercel.app',
      csrfCookie: token,
      csrfHeader: 'b'.repeat(64),
      allowedOrigins: allowed,
    }).ok,
    false
  );

  // Valid same-origin + matching double-submit token passes
  assert.equal(
    verifyCsrfRequest({
      method: 'POST',
      origin: 'https://codearena.vercel.app',
      secFetchSite: 'same-origin',
      csrfCookie: token,
      csrfHeader: token,
      allowedOrigins: allowed,
    }).ok,
    true
  );
});

test('CodeArenaRandomTests generates deterministic schema-driven random tests with constraints', () => {
  const cfg = {
    enabled: true,
    count: 6,
    timeLimitMs: 75,
    seed: 'stress-42',
    args: [
      { name: 'nums', type: 'int_array', min: 1, max: 50, minLength: 4, maxLength: 6, unique: true, sorted: true },
      { name: 'meta', type: 'object', fields: [{ name: 'tag', type: 'string', minLength: 3, maxLength: 5 }, { name: 'ok', type: 'boolean' }] },
    ],
  };

  const run1 = randomTests.generateRandomTestCases(cfg);
  const run2 = randomTests.generateRandomTestCases(cfg);
  assert.equal(run1.length, 6);
  assert.deepEqual(run1, run2);

  for (const tc of run1) {
    assert.equal(tc.suite, 'Random');
    assert.equal(tc.timeLimitMs, 75);
    const [nums, meta] = tc.args;
    assert.ok(Array.isArray(nums) && nums.length >= 4 && nums.length <= 6);
    assert.equal(new Set(nums).size, nums.length, 'int_array should be unique');
    for (let i = 1; i < nums.length; i++) {
      assert.ok(nums[i] >= nums[i - 1], 'int_array should be sorted');
    }
    assert.equal(typeof meta.tag, 'string');
    assert.equal(typeof meta.ok, 'boolean');
  }
});

test('@code-arena/testkit enforces TypeScript types, AST structure (Basic/Complex/Random), security, arity, and TLE', () => {
  // 1. Missing Random suite must fail
  const missingRandom = validateTestGenerator(
    `
    describe('Basic', () => { it('b1', () => expectCase({ args: [1, 2], expected: 3 })); });
    describe('Complex', () => { it('c1', () => expectCase({ args: [-5, 5], expected: 0 })); });
    `,
    { fnSignature: 'add(a: number, b: number): number' }
  );
  assert.equal(missingRandom.ok, false);
  assert.ok(missingRandom.diagnostics.some((d) => d.code === 'STRUCT_MISSING_RANDOM'));

  // 2. Invalid gen.* method caught by real TypeScript 5.9 semantic checker
  const badTs = validateTestGenerator(
    `
    describe('Basic', () => { it('b1', () => expectCase({ args: [1], expected: 2 })); });
    describe('Complex', () => { it('c1', () => expectCase({ args: [0], expected: 0 })); });
    describe('Random', () => { repeat(3, (i) => it('r' + i, () => expectCase({ args: [gen.nonExistentMethod(1, 5)] }))); });
    `,
    { fnSignature: 'double(n: number): number' }
  );
  assert.equal(badTs.ok, false);
  assert.ok(badTs.diagnostics.some((d) => d.source === 'typecheck'));

  // 3. Unsafe global access blocked by security layer
  const unsafe = validateTestGenerator(
    `
    describe('Basic', () => { it('b1', () => { fetch('https://example.com'); expectCase({ args: [1], expected: 1 }); }); });
    describe('Complex', () => { it('c1', () => expectCase({ args: [0], expected: 0 })); });
    describe('Random', () => { repeat(2, (i) => it('r' + i, () => expectCase({ args: [gen.int(1, 5)] }))); });
    `,
    { fnSignature: 'id(n: number): number' }
  );
  assert.equal(unsafe.ok, false);
  assert.ok(unsafe.diagnostics.some((d) => d.source === 'security' || d.source === 'typecheck'));

  // 4. Arity mismatch caught against fnSignature
  const wrongArity = validateTestGenerator(
    `
    describe('Basic', () => { it('b1', () => expectCase({ args: [1], expected: 2 })); });
    describe('Complex', () => { it('c1', () => expectCase({ args: [1, 2], expected: 3 })); });
    describe('Random', () => { repeat(2, (i) => it('r' + i, () => expectCase({ args: [1, 2] }))); });
    `,
    { fnSignature: 'add(a: number, b: number): number' }
  );
  assert.equal(wrongArity.ok, false);
  assert.ok(wrongArity.diagnostics.some((d) => d.code === 'TYPE_ARITY_MISMATCH'));

  // 5. Valid suite with omitted expected auto-computes expected + rich typed displays
  const validRes = validateAndCompileCaseTests({
    testGeneratorCode: `
      describe('Basic', () => {
        it('adds 2 + 3', () => expectCase({ args: [2, 3], expected: 5 }));
      });
      describe('Complex', () => {
        it('adds negatives', () => expectCase({ args: [-10, 10], expected: 0 }));
      });
      describe('Random', () => {
        repeat(5, (i) => {
          const a: number = gen.int(-20, 20);
          const b: number = gen.int(-20, 20);
          it(\`rand #\${i + 1}\`, () => expectCase({ args: [a, b] }));
        });
      });
    `,
    solutionCode: 'function add(a, b) { return a + b; }',
    fnSignature: 'add(a: number, b: number): number',
    suiteTimeLimits: { basic: 40, complex: 120, random: 80 },
  });
  assert.equal(validRes.ok, true);
  assert.equal(validRes.compiledTests.length, 7);
  assert.equal(validRes.compiledTests[0].timeLimitMs, 40);
  assert.equal(validRes.compiledTests[1].timeLimitMs, 120);
  assert.equal(validRes.compiledTests[2].timeLimitMs, 80);
  assert.ok(validRes.compiledTests[0].inputDisplay.includes('a: number = 2'));
  assert.equal(validRes.compiledTests[2].computeExpected, false);
  assert.notEqual(validRes.compiledTests[2].expected, undefined);
});

test('all 130 seeded cases pass strict @code-arena/testkit TypeScript + AST validation and 100% Reference Solution dry-run', () => {
  assert.equal(ALL_SEED_CASES.length, 130);
  for (const c of ALL_SEED_CASES) {
    const genCode = buildSeedTestGeneratorCode(c);
    const limits = suiteLimitsForDifficulty(c.difficulty);
    const res = validateAndCompileCaseTests({
      testGeneratorCode: genCode,
      solutionCode: c.jsSolution,
      fnSignature: c.tsSig || c.jsSig,
      suiteTimeLimits: limits,
      seed: `verify-${c.id}`,
    });
    assert.equal(
      res.ok,
      true,
      `Seed case '${c.id}' failed TestKit validation/dry-run: ${res.error || JSON.stringify(res.validation.diagnostics)}`
    );
    assert.ok(res.validation.summary.counts.Basic >= 1, `${c.id} missing Basic tests`);
    assert.ok(res.validation.summary.counts.Complex >= 1, `${c.id} missing Complex tests`);
    assert.ok(res.validation.summary.counts.Random >= 1, `${c.id} missing Random tests`);
    assert.equal(res.dryRun?.allPassed, true, `${c.id} dryRun did not pass 100%`);
  }
});

test('HTTP routes serve /docs HTML and /api/v1/cases/validate-tests validates generators', async () => {
  const app = createApp();

  const docsRes = await app.request('/docs');
  assert.equal(docsRes.status, 200);
  const docsHtml = await docsRes.text();
  assert.ok(docsHtml.includes('Documentation Hub — CodeArena'));

  const csrfToken = 'c'.repeat(64);
  const valRes = await app.request('/api/v1/cases/validate-tests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:3000',
      'Sec-Fetch-Site': 'same-origin',
      Cookie: `ca_csrf=${csrfToken}`,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      testGeneratorCode: `
        describe('Basic', () => { it('b', () => expectCase({ args: [3], expected: 9 })); });
        describe('Complex', () => { it('c', () => expectCase({ args: [-4], expected: 16 })); });
        describe('Random', () => { repeat(4, (i) => it('r' + i, () => expectCase({ args: [gen.int(-20, 20)] }))); });
      `,
      fnSignature: 'square(n: number): number',
      solutionCode: 'function square(n) { return n * n; }',
      suiteTimeLimits: { basic: 40, complex: 100, random: 80 },
    }),
  });
  assert.equal(valRes.status, 200);
  const valBody = (await valRes.json()) as { ok: boolean; compiledTests: unknown[] };
  assert.equal(valBody.ok, true);
  assert.equal(valBody.compiledTests.length, 6);
});

test('paginatedEnvelope computes hasMore & nextOffset accurately and partyBus carries excludeUserId on delta events', () => {
  const page1 = paginatedEnvelope([1, 2, 3, 4, 5], 12, 5, 0);
  assert.deepEqual(page1, { items: [1, 2, 3, 4, 5], total: 12, hasMore: true, nextOffset: 5 });

  const lastPage = paginatedEnvelope([11, 12], 12, 5, 10);
  assert.deepEqual(lastPage, { items: [11, 12], total: 12, hasMore: false, nextOffset: 12 });

  const received: Array<{ type: string; excludeUserId?: string; data: unknown }> = [];
  const unsub = partyBus.subscribe('CA-DELTA', (ev) => {
    received.push({ type: ev.type, excludeUserId: ev.excludeUserId, data: ev.data });
  });
  partyBus.publish({
    type: 'READY_UPDATED',
    code: 'CA-DELTA',
    timestamp: new Date().toISOString(),
    excludeUserId: 'usr_sender',
    data: { id: 'pm_1', ready: true },
  });
  unsub();
  assert.equal(received.length, 1);
  assert.equal(received[0].excludeUserId, 'usr_sender');
  assert.deepEqual(received[0].data, { id: 'pm_1', ready: true });
});

test('Crime Scene pointerPatcher performs surgical JS/Python/C++ unlink, node-to-node rewire, cycle break, and idempotency', () => {
  const listSnap = {
    stepIndex: 4,
    line: 5,
    callStack: [
      {
        fnName: 'removeTail()',
        line: 5,
        typedLocals: {
          head: { value: 'ListNode @ 0x1000', type: 'ListNode', refId: '0x1000' },
          curr: { value: 'ListNode @ 0x1040', type: 'ListNode', refId: '0x1040' },
        },
      },
    ],
    edges: [
      { fromId: '0x1000', field: 'next', toId: '0x1040', kind: 'pointer' },
      { fromId: '0x1040', field: 'next', toId: '0x1080', kind: 'leaked' },
    ],
  };

  // 1. JS drag-to-NULL unlink
  const jsCode = [
    'function removeTail(head) {',
    '  if (!head || !head.next) return null;',
    '  let curr = head;',
    '  while (curr.next && curr.next.next) curr = curr.next;',
    '  return head;',
    '}',
  ].join('\n');
  const jsRes = patchPointerAssignment({
    code: jsCode,
    language: 'javascript',
    snapshot: listSnap,
    fromNodeId: '0x1040',
    field: 'next',
    toNodeId: 'NULL',
  });
  assert.equal(jsRes.patched, true);
  assert.equal(jsRes.statement, 'curr.next = null;');
  assert.ok(jsRes.code.includes('  curr.next = null;\n  return head;'));

  // Idempotency
  const jsAgain = patchPointerAssignment({
    code: jsRes.code,
    language: 'javascript',
    snapshot: listSnap,
    fromNodeId: '0x1040',
    field: 'next',
    toNodeId: 'NULL',
  });
  assert.equal(jsAgain.patched, false);

  // 2. Python drag-to-NULL unlink
  const pyCode = [
    'def remove_tail(head):',
    '    curr = head',
    '    while curr.next and curr.next.next:',
    '        curr = curr.next',
    '    return head',
  ].join('\n');
  const pyRes = patchPointerAssignment({
    code: pyCode,
    language: 'python',
    snapshot: listSnap,
    fromNodeId: '0x1040',
    field: 'next',
    toNodeId: 'NULL',
  });
  assert.equal(pyRes.patched, true);
  assert.equal(pyRes.statement, 'curr.next = None');
  assert.ok(pyRes.code.includes('    curr.next = None\n    return head'));

  // 3. C++ drag-to-NULL unlink
  const cppCode = [
    'ListNode* removeTail(ListNode* head) {',
    '  ListNode* curr = head;',
    '  while (curr->next && curr->next->next) curr = curr->next;',
    '  return head;',
    '}',
  ].join('\n');
  const cppRes = patchPointerAssignment({
    code: cppCode,
    language: 'cpp',
    snapshot: listSnap,
    fromNodeId: '0x1040',
    field: 'next',
    toNodeId: 'NULL',
  });
  assert.equal(cppRes.patched, true);
  assert.equal(cppRes.statement, 'curr->next = nullptr;');

  // 4. Node-to-Node rewire (head.next -> 0x1080 resolves via BFS to curr.next)
  const rewireRes = patchPointerAssignment({
    code: jsCode,
    language: 'javascript',
    snapshot: listSnap,
    fromNodeId: '0x1000',
    field: 'next',
    toNodeId: '0x1080',
  });
  assert.equal(rewireRes.patched, true);
  assert.equal(rewireRes.statement, 'head.next = curr.next;');

  // 5. Cycle break inserts before `break`
  const cycleSnap = {
    stepIndex: 3,
    line: 5,
    callStack: [
      {
        fnName: 'breakCycle()',
        line: 5,
        typedLocals: {
          fast: { value: 'ListNode @ 0x1040', type: 'ListNode', refId: '0x1040' },
        },
      },
    ],
    edges: [{ fromId: '0x1040', field: 'next', toId: '0x1000', kind: 'cycle' }],
  };
  const cycleCode = [
    'function breakCycle(head) {',
    '  let slow = head, fast = head;',
    '  while (fast && fast.next) {',
    '    if (slow === fast) {',
    '      break;',
    '    }',
    '  }',
    '  return head;',
    '}',
  ].join('\n');
  const cycleRes = patchPointerAssignment({
    code: cycleCode,
    language: 'javascript',
    snapshot: cycleSnap,
    fromNodeId: '0x1040',
    field: 'next',
    toNodeId: 'NULL',
    caseObj: { id: 'case_cyclic_trap' },
  });
  assert.equal(cycleRes.patched, true);
  assert.ok(cycleRes.code.includes('      fast.next = null;\n      break;'));
});

test('Visualizer worker preserves outer scope variables inside nested blocks even with TDZ let/const declarations', () => {
  const workerSrc = readFileSync(join(process.cwd(), 'public', 'worker.js'), 'utf8');
  const posted: Array<Record<string, unknown>> = [];
  const fakeSelf: Record<string, unknown> = {
    importScripts: undefined,
    postMessage: (msg: Record<string, unknown>) => posted.push(msg),
    onmessage: null,
  };
  new Function('self', workerSrc)(fakeSelf);
  const onmessage = fakeSelf.onmessage as (e: { data: Record<string, unknown> }) => void;
  assert.equal(typeof onmessage, 'function');

  const nestedCode = [
    'function sumEvens(nums) {',
    '  let total = 0;',
    '  for (let i = 0; i < nums.length; i++) {',
    '    const val = nums[i];',
    '    if (val % 2 === 0) {',
    '      const doubled = val * 2;',
    '      total += doubled;',
    '    }',
    '  }',
    '  return total;',
    '}',
  ].join('\n');

  onmessage({
    data: {
      runId: 1,
      mode: 'trace',
      language: 'javascript',
      caseObj: { id: 'test_nested_scopes', tests: [{ id: 't1', args: [[2, 3, 4]], paramNames: ['nums'] }] },
      codeStr: nestedCode,
      vizInput: { args: [[2, 3, 4]], paramNames: ['nums'] },
    },
  });

  const resultMsgs = posted.filter((m) => m.type !== 'run-phase');
  assert.equal(resultMsgs.length, 1);
  assert.equal(resultMsgs[0].ok, true, `Worker trace failed: ${String(resultMsgs[0].error || '')}`);
  const trace = resultMsgs[0].trace as Array<{
    line: number;
    variables: Array<{ name: string; scope?: string; value: string }>;
  }>;
  assert.ok(trace.length > 5);

  // Inside `if (val % 2 === 0)` on `const doubled = val * 2;` (Line 6, where `doubled` is in TDZ!),
  // outer variables `nums`, `total`, `i`, `val` MUST all still be captured with scope='outer'!
  const line6Step = trace.find((s) => s.line === 6);
  assert.ok(line6Step, 'Expected trace step on line 6 inside nested if block');
  const line6Names = new Map(line6Step.variables.map((v) => [v.name, v]));
  assert.ok(line6Names.has('nums'), 'outer param `nums` should be detected inside nested if block');
  assert.ok(line6Names.has('total'), 'outer var `total` should be detected inside nested if block');
  assert.ok(line6Names.has('i'), 'outer loop var `i` should be detected inside nested if block');
  assert.ok(line6Names.has('val'), 'outer block var `val` should be detected inside nested if block');
  assert.equal(line6Names.get('total')?.scope, 'outer');

  // On Line 7 (`total += doubled;`), `doubled` is now initialized as `local`, while `total` stays `outer`
  const line7Step = trace.find((s) => s.line === 7);
  assert.ok(line7Step, 'Expected trace step on line 7 inside nested if block');
  const line7Names = new Map(line7Step.variables.map((v) => [v.name, v]));
  assert.equal(line7Names.get('doubled')?.scope, 'local');
  assert.equal(line7Names.get('doubled')?.value, '4');
  assert.equal(line7Names.get('total')?.scope, 'outer');
});

test('CodeArenaLangEngines & IntelliSense provide VS Code-grade completions, hover, signature help, definitions, symbols, references & formatting across JS/TS/Python/C++', () => {
  const langSrc = readFileSync(join(process.cwd(), 'public', 'lang-engines.js'), 'utf8');
  const intSrc = readFileSync(join(process.cwd(), 'public', 'intellisense.js'), 'utf8');
  const fakeWindow: Record<string, unknown> = {};
  new Function('window', langSrc)(fakeWindow);
  new Function('window', intSrc)(fakeWindow);

  const E = fakeWindow.CodeArenaLangEngines as {
    getCompletions: (code: string, offset: number, lang: string, ctx?: Record<string, unknown>) => {
      mode?: string;
      isNumericDotFix?: boolean;
      items: Array<{ label: string; numericDotFix?: { rawNum: string } }>;
    };
    getHoverInfo: (code: string, line: number, col: number, word: string, lang: string) => string[] | null;
    getSignatureHelp: (code: string, offset: number, lang: string) => {
      signatures: Array<{ label: string }>;
      activeParameter: number;
    } | null;
    getDefinition: (code: string, line: number, col: number, word: string, lang: string) => {
      isStdlib: boolean;
      lineNumber?: number;
      range?: { startLineNumber: number };
    } | null;
    analyzeDocument: (code: string, lang: string) => {
      symbols: Array<{ name: string; kind: string; children: Array<{ name: string }> }>;
    };
    findAllOccurrences: (code: string, word: string, lang: string) => Array<{ range: { startLineNumber: number } }>;
    getInlayHints: (code: string, lang: string) => Array<{ label: string }>;
    formatDocument: (code: string, lang: string, tabSize?: number) => string;
  };
  assert.ok(E, 'CodeArenaLangEngines should attach to window');

  // JavaScript / TypeScript expression literals & chaining
  assert.ok(E.getCompletions('[].inc', 6, 'javascript').items.some((i) => i.label === 'includes'));
  assert.ok(E.getCompletions('(1).toS', 7, 'javascript').items.some((i) => i.label === 'toString'));
  const numFix = E.getCompletions('1.toS', 5, 'javascript');
  assert.equal(numFix.isNumericDotFix, true);
  assert.ok(numFix.items.some((i) => i.label === 'toString' && i.numericDotFix?.rawNum === '1'));
  assert.ok(E.getCompletions('"".trim().split(",").inc', 24, 'typescript').items.some((i) => i.label === 'includes'));

  // Python expression literals, chaining, stdlib imports, signature help, hover, virtual stdlib peek def, symbols & inlay hints
  assert.ok(E.getCompletions("''.str", 6, 'python').items.some((i) => i.label === 'strip'));
  assert.ok(E.getCompletions('[].app', 6, 'python').items.some((i) => i.label === 'append'));
  assert.ok(E.getCompletions('(1).bit', 7, 'python').items.some((i) => i.label === 'bit_length'));
  assert.ok(E.getCompletions('"".strip().split().app', 22, 'python').items.some((i) => i.label === 'append'));
  const pyProg = 'from collections import deque\ndef solve(nums: list[int]) -> int:\n    q = deque()\n    q.app';
  assert.ok(E.getCompletions(pyProg, pyProg.length, 'python').items.some((i) => i.label === 'appendleft'));
  const pySig = E.getSignatureHelp("''.replace('a', ", 16, 'python');
  assert.ok(pySig && pySig.activeParameter === 1 && pySig.signatures[0].label.includes('replace'));
  const pyHover = E.getHoverInfo("s = ''.strip()", 1, 9, 'strip', 'python');
  assert.ok(pyHover && pyHover.join('\n').includes('strip'));
  const pyDef = E.getDefinition("s = ''.strip()", 1, 9, 'strip', 'python');
  assert.ok(pyDef && pyDef.isStdlib && (pyDef.lineNumber || 0) > 0);
  const pySyms = E.analyzeDocument('class Solver:\n    def run(self, x: int) -> int:\n        res = []\n        return len(res)', 'python');
  assert.equal(pySyms.symbols[0]?.name, 'Solver');
  assert.equal(pySyms.symbols[0]?.children[0]?.name, 'run');
  assert.ok(E.getInlayHints('res = [1, 2, 3]', 'python').some((h) => h.label.includes('list')));

  // C++20 STL, std:: namespace, temporary brace-init, pointer -> chain, virtual stdlib peek def, formatting
  assert.ok(E.getCompletions('std::so', 7, 'cpp').items.some((i) => i.label === 'sort'));
  assert.ok(E.getCompletions('std::vector<int>{}.push_', 24, 'cpp').items.some((i) => i.label === 'push_back'));
  const cppProg = 'struct ListNode { int val; ListNode* next; };\nvoid f(ListNode* head) {\n  auto curr = head;\n  curr->next->v';
  assert.ok(E.getCompletions(cppProg, cppProg.length, 'cpp').items.some((i) => i.label === 'val'));
  const cppDef = E.getDefinition('std::vector<int> v; v.push_back(1);', 1, 24, 'push_back', 'cpp');
  assert.ok(cppDef && cppDef.isStdlib && (cppDef.lineNumber || 0) > 0);
  assert.equal(E.findAllOccurrences('int x = 1; // x\nreturn x; // "x"', 'x', 'cpp').length, 2);
  const formattedCpp = E.formatDocument('int main() {\nint x = 1;\nreturn x;\n}', 'cpp', 2);
  assert.ok(formattedCpp.includes('  int x = 1;'));
});

test('All code-editing and code-viewing HTML pages load lang-engines.js, intellisense.js, and ide-editor.js in order', () => {
  const expectedPages = [
    'arena.html',
    'lesson-player.html',
    'studio.html',
    'studio-case-editor.html',
    'studio-lesson-editor.html',
    'trace.html',
    'case-results.html',
    'party-results.html',
    'case-overview.html',
    'lesson-overview.html',
    'docs.html',
    'index.html',
  ];
  for (const page of expectedPages) {
    const html = readFileSync(join(process.cwd(), 'public', page), 'utf8');
    const iLang = html.indexOf('/lang-engines.js');
    const iInt = html.indexOf('/intellisense.js');
    const iIde = html.indexOf('/ide-editor.js');
    assert.ok(iLang > 0 && iInt > iLang && iIde > iInt, `${page} must load lang-engines.js -> intellisense.js -> ide-editor.js in order`);
  }
});

test('Cases tab normalization and secure invite code generation', async () => {
  const { normalizeCasesTab } = await import('../src/lib/queries.js');
  const { generateSecureInviteCode } = await import('../src/routes/cases.js');

  assert.equal(normalizeCasesTab(undefined), 'all');
  assert.equal(normalizeCasesTab('Crime Scene Specials'), 'crime-scene');
  assert.equal(normalizeCasesTab('crime-scene'), 'crime-scene');
  assert.equal(normalizeCasesTab('In Progress (3)'), 'in-progress');
  assert.equal(normalizeCasesTab('in-progress'), 'in-progress');
  assert.equal(normalizeCasesTab('Invited to Me'), 'invited');
  assert.equal(normalizeCasesTab('invited'), 'invited');
  assert.equal(normalizeCasesTab('My Created'), 'created');
  assert.equal(normalizeCasesTab('created'), 'created');

  const code1 = generateSecureInviteCode();
  const code2 = generateSecureInviteCode();
  assert.match(code1, /^CA-[A-F0-9]{8}$/);
  assert.notEqual(code1, code2);
});

test('Removed redundant /invites/received endpoint and Cases page Create Case button', () => {
  const casesRouteSrc = readFileSync(join(process.cwd(), 'src/routes/cases.ts'), 'utf8');
  const apiClientSrc = readFileSync(join(process.cwd(), 'public/assets/api.js'), 'utf8');
  const bridgeSrc = readFileSync(join(process.cwd(), 'public/api-bridge.js'), 'utf8');
  const appSrc = readFileSync(join(process.cwd(), 'public/app.js'), 'utf8');

  assert.ok(!casesRouteSrc.includes('/invites/received'), 'Redundant /invites/received route must be removed');
  assert.ok(!apiClientSrc.includes('listReceivedInvites'), 'listReceivedInvites client helper must be removed');
  assert.ok(!bridgeSrc.includes('listReceivedInvites'), 'api-bridge must not call listReceivedInvites');

  const rcStart = appSrc.indexOf('function renderCases()');
  const rcEnd = appSrc.indexOf('15. ARENA EXECUTION HANDLERS', rcStart);
  const rcBody = appSrc.slice(rcStart, rcEnd);
  assert.ok(!rcBody.includes('openStudioNewCaseForm'), 'Create Case button must be removed from /cases');
  assert.ok(!rcBody.includes('>Create Case<'), 'Create Case label must be removed from /cases');
  assert.ok(rcBody.includes('selectCasesTab'), 'Cases tabs must trigger SQL-filtered API fetches');

  const rdStart = appSrc.indexOf('function renderDrawer()');
  const rdEnd = appSrc.indexOf('LESSONS CATALOG PAGE', rdStart);
  const rdBody = appSrc.slice(rdStart, rdEnd);
  assert.ok(rdBody.includes('refreshNotificationsDrawer()'), 'Notification drawer must include single-endpoint reload button');
});

test('C++17 instrumenter, STL/pointer marshaling, trace builder & Lesson Player heap wiring', async () => {
  const vm = await import('node:vm');
  const cppWorkerSrc = readFileSync(join(process.cwd(), 'public/cpp-worker.js'), 'utf8');
  const sandbox: Record<string, unknown> = {
    self: {},
    console,
    performance: { now: () => 0 },
    setTimeout,
    clearTimeout,
  };
  sandbox.self = sandbox;
  vm.runInNewContext(cppWorkerSrc, sandbox);
  const exp = sandbox.__caCppTestExports as {
    MAX_CPP_TRACE_STEPS: number;
    parsePrimaryCppSignature: (code: string) => { retType: string; name: string; params: Array<{ type: string; name: string }> } | null;
    instrumentCppSource: (code: string) => string;
    jsValToCppLiteral: (val: unknown, cppType: string, spec?: Record<string, unknown> | null) => string;
    buildCppTraceSteps: (raw: string, fn: string) => {
      trace: Array<Record<string, unknown>>;
      runtimeError: { name: string; message: string } | null;
      resultMap: Map<number, { elapsedMs: number; actual: unknown }>;
    };
  };

  assert.equal(exp.MAX_CPP_TRACE_STEPS, 5000);
  assert.ok(!cppWorkerSrc.includes("'-fno-exceptions'"), 'clang -cc1 does not accept driver flag -fno-exceptions');
  assert.ok(!cppWorkerSrc.includes("'-fexceptions'"), 'wasm-clang sysroot is built without C++ exceptions');
  assert.ok(!cppWorkerSrc.includes('std::clock('), 'Generated C++ harness must not depend on WASI clock_time_get');
  assert.ok(cppWorkerSrc.includes('AppCtor.prototype.clock_time_get'), 'Must polyfill wasi_unstable.clock_time_get for user C++ code');

  // 1. Signature parsing for STL containers & pointers
  const sig = exp.parsePrimaryCppSignature('std::vector<int> twoSum(std::vector<int> nums, int target) { return {}; }');
  assert.ok(sig);
  assert.equal(sig!.name, 'twoSum');
  assert.equal(sig!.params.length, 2);
  assert.equal(sig!.params[0].name, 'nums');

  // 2. Single-line loops/branches auto-bracing, RAII frame, variable capture, return capture & delete tracking
  const sampleCpp = [
    'int solveA(std::vector<int> nums) {',
    '  int acc = 0;',
    '  for (int x : nums) acc += x;',
    '  if (acc > 10) return acc;',
    '  return 0;',
    '}',
  ].join('\n');
  const inst = exp.instrumentCppSource(sampleCpp);
  assert.ok(inst.includes('_CaFrame _ca_fr(1,"solveA"'), 'Must inject RAII frame guard');
  assert.ok(inst.includes('{"acc",_ca_val(acc)}'), 'Must capture declared local variable acc');
  assert.ok(inst.includes('{"x",_ca_val(x)}'), 'Must capture range-for variable x');
  assert.ok(inst.includes('{"return",_ca_val(_ca_rv)}'), 'Must capture return value before exiting');
  assert.ok(/for\s*\(int x : nums\)\s*\{/.test(inst), 'Must auto-brace single-line for loop');
  assert.ok(/if\s*\(acc > 10\)\s*\{/.test(inst), 'Must auto-brace single-line if statement');

  const delInst = exp.instrumentCppSource('void drop(ListNode* p) { delete p; }');
  assert.ok(delInst.includes('_ca_free(p)'), 'Must rewrite delete ptr to tracked _ca_free(ptr)');

  // 3. Input marshaling for TreeNode*, ListNode* cycle/dll, vector<bool>, 2D matrix
  assert.ok(exp.jsValToCppLiteral(null, 'ListNode*', { cycleValues: [1, 2] }).includes('_ca_make_cycle'));
  assert.ok(exp.jsValToCppLiteral(null, 'ListNode*', { dllValues: [1, 2, 3] }).includes('_ca_make_dll'));
  assert.ok(exp.jsValToCppLiteral(null, 'TreeNode*', { treeDepth: 5 }).includes('_ca_make_skewed_tree(5)'));
  assert.equal(exp.jsValToCppLiteral([true, false], 'std::vector<bool>'), 'std::vector<bool>{true, false}');

  // 4. Trace builder computes real diffs, index-pin rawValue, callStack frames, heap reachability & leaks
  const fakeOutput = [
    '__CA_TEST__0__1.25__[0,1]',
    '__CA_STEP__{"line":2,"fn":"solve","stack":[{"id":1,"fn":"solve","line":2,"vars":{"i":{"k":"prim","t":"int","v":0,"s":"0"},"head":{"k":"ptr","t":"ListNode*","ref":"0x10","s":"0x10"}}}],"heap":[{"id":"0x10","kind":"ListNode","val":10,"next":"0x20","prev":""},{"id":"0x20","kind":"ListNode","val":20,"next":"","prev":""}],"freed":[]}',
    '__CA_STEP__{"line":4,"fn":"solve","stack":[{"id":1,"fn":"solve","line":4,"vars":{"i":{"k":"prim","t":"int","v":1,"s":"1"},"head":{"k":"ptr","t":"ListNode*","ref":"0x10","s":"0x10"}}}],"heap":[{"id":"0x10","kind":"ListNode","val":10,"next":"","prev":""},{"id":"0x20","kind":"ListNode","val":20,"next":"","prev":""}],"freed":[]}',
  ].join('\n');
  const built = exp.buildCppTraceSteps(fakeOutput, 'solve');
  assert.equal(built.resultMap.get(0)?.elapsedMs, 1.25);
  assert.equal(built.trace.length, 2);
  const step1Vars = built.trace[1].variables as Array<{ name: string; rawValue?: unknown; mutated?: boolean; prevValue?: string }>;
  const iVar = step1Vars.find((v) => v.name === 'i');
  assert.equal(iVar?.rawValue, 1);
  assert.equal(iVar?.mutated, true);
  assert.equal(iVar?.prevValue, '0');
  assert.equal(built.trace[0].isLeaked, false);
  assert.equal(built.trace[1].isLeaked, true);
  assert.deepEqual(Array.from(built.trace[1].leakedAddresses as string[]), ['0x20']);

  // 5. Lesson Player uses renderHeapSvg (not broken renderHeapGraph) and has playback controls
  const appSrc = readFileSync(join(process.cwd(), 'public/app.js'), 'utf8');
  assert.ok(!appSrc.includes('renderHeapGraph'), 'Broken renderHeapGraph call must be replaced with renderHeapSvg');
  assert.ok(appSrc.includes('toggleLessonPlayback'), 'Lesson Player must include full playback controls');
});

test('JS/TS and Python tracers capture function return values, top-level variables, and visualizer schemas', () => {
  const workerSrc = readFileSync(join(process.cwd(), 'public/worker.js'), 'utf8');
  assert.ok(workerSrc.includes('__ca_return('), 'JS/TS instrumenter must emit __ca_return to capture return values in the function frame');
  assert.ok(workerSrc.includes('const topLevelScope = new Map();'), 'JS/TS instrumenter must track top-level variables declared in the editor');
  assert.ok(workerSrc.includes('items_to_record.append(("return", arg, "local"))'), 'Python sys.settrace must record return values on return events');
  assert.ok(workerSrc.includes('_collect_user_globals'), 'Python tracer must capture module-level user variables');
  assert.ok(workerSrc.includes('"setItems": set_items'), 'Python set snapshots must match visualizer.js setItems schema');
  assert.ok(workerSrc.includes('"items": items'), 'Python list/tuple snapshots must match visualizer.js items schema');
});

test('Centralized CODEARENA_TIMEOUTS, persistent JS/TS worker, two-phase watchdogs & 5,000-frame unlimited step buffer', () => {
  const bridgeSrc = readFileSync(join(process.cwd(), 'public/api-bridge.js'), 'utf8');
  const workerSrc = readFileSync(join(process.cwd(), 'public/worker.js'), 'utf8');
  const cppWorkerSrc = readFileSync(join(process.cwd(), 'public/cpp-worker.js'), 'utf8');
  const appSrc = readFileSync(join(process.cwd(), 'public/app.js'), 'utf8');

  // 1. Centralized timeout budgets & persistent JS/TS worker
  assert.ok(bridgeSrc.includes('const CODEARENA_TIMEOUTS = {'), 'Must define centralized CODEARENA_TIMEOUTS');
  assert.ok(bridgeSrc.includes('javascript: { bootMs: 20000, execMs: 10000, testMultiplier: 2, testMinMs: 100 }'));
  assert.ok(bridgeSrc.includes('typescript: { bootMs: 25000, execMs: 10000, testMultiplier: 2, testMinMs: 100 }'));
  assert.ok(bridgeSrc.includes('python: { bootMs: 90000, execMs: 15000, testMultiplier: 5, testMinMs: 250 }'));
  assert.ok(bridgeSrc.includes('cpp: { bootMs: 120000, execMs: 60000, testMultiplier: 3, testMinMs: 200 }'));
  assert.ok(bridgeSrc.includes('studioValidateMs: 25000'));
  assert.ok(bridgeSrc.includes('function getPersistentJsWorker()'), 'Must reuse persistent JS/TS worker');
  assert.ok(bridgeSrc.includes('window.CodeArenaJsWarmup'), 'Must expose background JS/TS worker warmup');

  // 2. Two-phase watchdog signaling (boot -> executing) in both workers
  assert.ok(bridgeSrc.includes('function createTwoPhaseWatchdog('), 'Must implement two-phase watchdog timer');
  assert.ok(bridgeSrc.includes("errorName: 'CompilerTimeoutError'"), 'Boot timeout must surface CompilerTimeoutError');
  assert.ok(workerSrc.includes("phase: 'executing'"), 'worker.js must emit run-phase executing');
  assert.ok(cppWorkerSrc.includes("phase: 'executing'"), 'cpp-worker.js must emit run-phase executing');

  // 3. Unlimited execution steps + 5,000-frame head+tail ring buffer
  assert.ok(workerSrc.includes('const MAX_TRACE_FRAMES = 5000;'));
  assert.ok(workerSrc.includes('function createTraceBuffer('));
  assert.ok(!workerSrc.includes('StepLimitError: Exceeded'), 'JS/TS worker must not hard-abort on step count');
  assert.ok(!workerSrc.includes('step trace limit (possible infinite loop)'), 'Python worker must not hard-abort on step count');
  assert.ok(cppWorkerSrc.includes('_ca_flush_tail_steps()'), 'C++ worker must flush head+tail ring buffer');
  assert.ok(!cppWorkerSrc.includes('std::exit(0)'), 'C++ worker must not hard-abort on step count');
  assert.ok(appSrc.includes('state.arenaTraceTruncated'), 'Arena UI must render truncation badge when >5,000 steps');
});
test('Lua 5.4 WASM worker: local-only /vendor/wasmoon.* serving, return/tail-call instrumenter, trace builder, shape-aware grading & Crime Scene patching', async () => {
  // 1. Verify src/app.ts serves /vendor/wasmoon.js & /vendor/wasmoon.wasm with application/wasm MIME
  const appTs = readFileSync(join(process.cwd(), 'src/app.ts'), 'utf8');
  assert.ok(appTs.includes("'wasmoon.js'"), 'src/app.ts must expose /vendor/wasmoon.js');
  assert.ok(appTs.includes("'wasmoon.wasm'"), 'src/app.ts must expose /vendor/wasmoon.wasm');
  assert.ok(appTs.includes("contentType: 'application/wasm'"), '/vendor/wasmoon.wasm must serve application/wasm MIME');

  // 2. Verify public/lua-worker.js enforces strict local /vendor/ loading (ZERO CDN fallback)
  const luaWorkerSrc = readFileSync(join(process.cwd(), 'public/lua-worker.js'), 'utf8');
  assert.ok(luaWorkerSrc.includes("const WASMOON_JS_URL = '/vendor/wasmoon.js';"));
  assert.ok(luaWorkerSrc.includes("const WASMOON_WASM_URL = '/vendor/wasmoon.wasm';"));
  assert.ok(!/https?:\/\/[^\s'"]*wasmoon/i.test(luaWorkerSrc), 'lua-worker.js must NOT contain any CDN fallback URL for wasmoon');
  assert.ok(luaWorkerSrc.includes("phase: 'executing'"), 'lua-worker.js must emit run-phase executing');
  assert.ok(luaWorkerSrc.includes('const MAX_VISUAL_FRAMES = 5000;'), 'lua-worker.js must enforce 5,000-frame ring buffer');

  // Load lua-worker.js exported helpers in CommonJS sandbox
  const mod: { exports: Record<string, any> } = { exports: {} };
  new Function('module', 'exports', luaWorkerSrc)(mod, mod.exports);
  const lw = mod.exports;

  // 3. Return & tail-call instrumenter preserves exact 1:1 line count & ignores comments/strings
  const sampleLua = [
    '-- return inside comment should stay untouched',
    'local function helper(x)',
    '  return x * 2, x + 1',
    'end',
    'function solve(n)',
    '  local label = "return 999"',
    '  if n == 0 then return end',
    '  return helper(n)',
    'end',
  ].join('\n');
  const inst = lw.instrumentLuaReturns(sampleLua);
  assert.equal(inst.split('\n').length, sampleLua.split('\n').length, 'instrumentLuaReturns must preserve exact 1:1 line numbers');
  assert.ok(inst.includes('-- return inside comment should stay untouched'));
  assert.ok(inst.includes('local label = "return 999"'));
  assert.ok(inst.includes('table.pack(x * 2, x + 1)'), 'Must capture multi-return expressions');
  assert.ok(inst.includes('table.pack(helper(n))'), 'Must wrap tail calls so recursion frames remain visible in Call Stack');
  assert.ok(inst.includes('__ca_ret({ n = 0 })'), 'Must handle bare return statements');

  // 4. Shape-aware empty table {} grading
  assert.equal(lw.deepEqualLua({ __ca_empty_table: true }, []), true, 'Empty Lua table {} must match expected []');
  assert.equal(lw.deepEqualLua({ __ca_empty_table: true }, {}), true, 'Empty Lua table {} must match expected {}');
  assert.equal(lw.deepEqualLua({ __ca_empty_table: true }, [1]), false, 'Empty Lua table {} must not match non-empty [1]');
  assert.deepEqual(lw.normalizeLuaResultForDisplay({ __ca_empty_table: true }, []), []);
  assert.deepEqual(lw.normalizeLuaResultForDisplay({ __ca_empty_table: true }, {}), {});

  // 5. Trace post-processor: 1-based arrays/matrices, mutation diffs, BFS leak & DFS cycle detection
  const fakeFrames = [
    {
      line: 2,
      stack: [
        {
          fn: 'remove_tail',
          line: 2,
          vars: [
            { name: 'i', k: 'prim', t: 'integer', s: '1', rv: 1, scope: 'local' },
            { name: 'arr', k: 'array', t: 'table[2]', s: '{10, 20}', ref: '0x1000', items: [{ idx: 1, value: '10' }, { idx: 2, value: '20' }], length: 2, scope: 'local' },
            { name: 'grid', k: 'matrix', t: 'table[1×2]', s: '0x1040', ref: '0x1040', rows: [[{ value: '1' }, { value: '2' }]], indexBase: 1, scope: 'local' },
            { name: 'head', k: 'ptr', t: 'table (node)', s: '0x1080', ref: '0x1080', entries: [{ key: 'val', value: '10' }], scope: 'local' },
          ],
        },
      ],
      heap: [
        { id: '0x1080', kind: 'ListNode', label: 'val: 10', fields: { val: { value: '10' }, next: { value: '0x10C0', refId: '0x10C0' } } },
        { id: '0x10C0', kind: 'ListNode', label: 'val: 20', fields: { val: { value: '20' }, next: { value: '0x1080', refId: '0x1080' } } },
      ],
      edges: [
        { fromId: '0x1080', field: 'next', toId: '0x10C0', kind: 'pointer' },
        { fromId: '0x10C0', field: 'next', toId: '0x1080', kind: 'pointer' },
      ],
      stdout: [],
    },
    {
      line: 4,
      stack: [
        {
          fn: 'remove_tail',
          line: 4,
          vars: [
            { name: 'i', k: 'prim', t: 'integer', s: '2', rv: 2, scope: 'local' },
            { name: 'head', k: 'ptr', t: 'table (node)', s: '0x1080', ref: '0x1080', entries: [{ key: 'val', value: '10' }], scope: 'local' },
            { name: 'return', k: 'ptr', t: 'table (node)', s: '0x1080', ref: '0x1080', entries: [{ key: 'val', value: '10' }], scope: 'local' },
          ],
        },
      ],
      heap: [
        { id: '0x1080', kind: 'ListNode', label: 'val: 10', fields: { val: { value: '10' } } },
        { id: '0x10C0', kind: 'ListNode', label: 'val: 20', fields: { val: { value: '20' } } },
      ],
      edges: [],
      stdout: ['done'],
    },
  ];
  const { trace } = lw.buildLuaTraceSteps(fakeFrames);
  assert.equal(trace.length, 2);
  assert.equal(trace[0].cycleAddresses.length, 2, 'Must detect 2-node cycle on step 0');
  assert.equal(trace[0].isLeaked, false);
  assert.equal(trace[1].isLeaked, true, 'Must detect leaked unreachable node 0x10C0 on step 1');
  assert.deepEqual(trace[1].leakedAddresses, ['0x10C0']);
  const arrVar = trace[0].variables.find((v: any) => v.name === 'arr');
  assert.equal(arrVar.items[0].idx, 1, 'Lua 1D sequence must preserve 1-based indices');
  const matVar = trace[0].variables.find((v: any) => v.name === 'grid');
  assert.equal(matVar.indexBase, 1, 'Lua 2D matrix must set indexBase = 1');
  const iStep1 = trace[1].variables.find((v: any) => v.name === 'i');
  assert.equal(iStep1.mutated, true);
  assert.equal(iStep1.prevValue, '1');
  assert.ok(trace[1].variables.some((v: any) => v.name === 'return'), 'Return value must be captured in variables[]');

  // 6. Crime Scene Lua pointer patching (nil, dot access, no semicolons, idempotent)
  const luaBuggy = [
    'function remove_tail(head)',
    '  local curr = head',
    '  while curr.next and curr.next.next do',
    '    curr = curr.next',
    '  end',
    '  return head',
    'end',
  ].join('\n');
  const luaPatch = patchPointerAssignment({
    code: luaBuggy,
    language: 'lua',
    snapshot: {
      stepIndex: 2,
      line: 4,
      callStack: [{ fnName: 'remove_tail', line: 4, typedLocals: { curr: { value: '0x1000', type: 'table (node)', refId: '0x1000' } } }],
      heap: [{ id: '0x1000' }, { id: '0x1040' }],
      edges: [{ fromId: '0x1000', field: 'next', toId: '0x1040', kind: 'pointer' }],
    },
    fromNodeId: '0x1000',
    field: 'next',
    toNodeId: 'NULL',
  });
  assert.equal(luaPatch.patched, true);
  assert.equal(luaPatch.statement, 'curr.next = nil');
  assert.ok(luaPatch.code.includes('curr.next = nil'));

  // 7. Lua IntelliSense & LangEngines (table., string., math., utf8., formatting)
  const leSrc = readFileSync(join(process.cwd(), 'public/lang-engines.js'), 'utf8');
  const fakeWin: Record<string, any> = {};
  new Function('window', leSrc)(fakeWin);
  const LE = fakeWin.CodeArenaLangEngines;
  assert.equal(LE.normalizeLang('lua'), 'lua');
  const tblComp = LE.getCompletions('table.', 6, 'lua');
  assert.ok(tblComp.items.some((it: any) => it.label === 'insert'), 'Lua table. completions must include insert');
  const strComp = LE.getCompletions('string.', 7, 'lua');
  assert.ok(strComp.items.some((it: any) => it.label === 'sub'), 'Lua string. completions must include sub');
  const hover = LE.getHoverInfo('pairs(t)', 1, 2, 'pairs', 'lua');
  assert.ok(Array.isArray(hover) && hover.length > 0 && hover.join('\n').includes('pairs'), 'Lua hover must resolve stdlib builtins');

  // 8. Frontend CODEARENA_TIMEOUTS.lua & UI wiring
  const bridgeSrc = readFileSync(join(process.cwd(), 'public/api-bridge.js'), 'utf8');
  assert.ok(bridgeSrc.includes('lua: { bootMs: 20000, execMs: 15000, testMultiplier: 3, testMinMs: 150 }'));
  assert.ok(bridgeSrc.includes('window.CodeArenaLuaWarmup'));
  assert.ok(bridgeSrc.includes('window.CodeArenaLuaLint'));

  // 9. Full Seed Catalog Parity: all 130 cases & 52 lessons (104 modules) include Lua
  const caseInserts = toCaseInserts(ALL_SEED_CASES, 0);
  assert.ok(caseInserts.length >= 130);
  for (const c of caseInserts) {
    assert.ok(c.availableLanguages?.includes('lua'), `Case ${c.id} missing 'lua' in availableLanguages`);
    assert.ok(c.starterCodeByLang?.lua?.includes('function '), `Case ${c.id} missing Lua starterCode`);
    assert.ok(c.solutionCodeByLang?.lua?.includes('function '), `Case ${c.id} missing Lua solutionCode`);
    assert.ok(c.fnSignatureByLang?.lua, `Case ${c.id} missing Lua fnSignature`);
  }
  const lessonBundle = toLessonInserts(ALL_SEED_LESSONS);
  assert.ok(lessonBundle.lessons.length >= 52);
  assert.ok(lessonBundle.modules.length >= 104);
  for (const l of lessonBundle.lessons) {
    assert.ok(l.availableLanguages?.includes('lua'), `Lesson ${l.id} missing 'lua'`);
  }
  for (const m of lessonBundle.modules) {
    assert.ok(m.availableLanguages?.includes('lua'), `Module ${m.id} missing 'lua'`);
    assert.ok(m.starterCodeByLang?.lua?.includes('function '), `Module ${m.id} missing Lua starterCode`);
  }

  // 10. Live Lua 5.4 WASM execution dry-run when wasmoon is installed in node_modules
  try {
    const wasmoonMod = await import('wasmoon');
    const LuaFactory = wasmoonMod.LuaFactory;
    const factory = new LuaFactory();
    const engine = await factory.createEngine({ openStandardLibs: true, injectObjects: false, enableProxy: false });
    try {
      const harness = await engine.doString(lw.LUA_HARNESS_SCRIPT);
      // Verify traced execution with recursion & return capture
      const recLua = 'function fact(n)\n  if n <= 1 then return 1 end\n  return n * fact(n - 1)\nend';
      const rawTrace = await harness.run_trace(lw.instrumentLuaReturns(recLua), recLua, 'fact', JSON.stringify({ kind: 'args', args: [4], argCount: 1 }));
      const parsedTrace = JSON.parse(rawTrace);
      assert.equal(parsedTrace.ok, true);
      assert.equal(parsedTrace.result, 24);
      const built = lw.buildLuaTraceSteps(parsedTrace.frames);
      assert.ok(built.trace.some((s: any) => s.callStack.length >= 3), 'Lua WASM tracer must capture multi-frame recursion stack');
      assert.ok(built.trace.some((s: any) => s.variables.some((v: any) => v.name === 'return' && v.value === '24')), 'Lua WASM tracer must capture return values');

      // Dry-run sample seeded Lua reference solutions against their Basic tests
      for (const c of caseInserts.slice(0, 15)) {
        const sol = c.solutionCodeByLang!.lua!;
        const fnName = lw.extractLuaEntryFnName(sol, c.fnSignatureByLang!.lua!);
        for (const t of (c.tests || []).slice(0, 2)) {
          const outRaw = await harness.run_single_test(sol, fnName, JSON.stringify({ kind: 'args', args: t.args || [], argCount: (t.args || []).length }));
          const out = JSON.parse(outRaw);
          assert.equal(out.ok, true, `Lua reference solution errored on ${c.id}/${t.name}: ${out.error}`);
          assert.equal(lw.deepEqualLua(out.result, t.expected), true, `Lua reference mismatch on ${c.id}/${t.name}: got ${JSON.stringify(out.result)}, expected ${JSON.stringify(t.expected)}`);
        }
      }
    } finally {
      engine.global.close();
    }
  } catch (err: any) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND') throw err;
  }
});


test('Page-Scoped BFF single-call architecture covers case-results and all MPA views', () => {
  const pagesSrc = readFileSync(join(process.cwd(), 'src', 'routes', 'pages.ts'), 'utf-8');
  const apiClientSrc = readFileSync(join(process.cwd(), 'public', 'assets', 'api.js'), 'utf-8');
  const bridgeSrc = readFileSync(join(process.cwd(), 'public', 'api-bridge.js'), 'utf-8');

  for (const route of [
    "pagesRoutes.get('/case-results'",
    "pagesRoutes.get('/case-overview'",
    "pagesRoutes.get('/arena'",
    "pagesRoutes.get('/lesson'",
    "pagesRoutes.get('/studio-case'",
    "pagesRoutes.get('/studio-lesson'",
    "pagesRoutes.get('/invite'",
  ]) {
    assert.ok(pagesSrc.includes(route), `Missing BFF route ${route} in src/routes/pages.ts`);
  }

  // Verify server-side solution gating on /api/v1/pages/case-results
  assert.ok(pagesSrc.includes('solutionsLocked: !canViewSolutions'));
  assert.ok(pagesSrc.includes('caseDto.solutionCode = \'\''));

  // Verify client API methods & bridge single-call boot wiring
  for (const fnName of [
    'getPageCaseResults',
    'getPageCaseOverview',
    'getPageArena',
    'getPageLesson',
    'getPageStudioCase',
    'getPageStudioLesson',
    'getPageInvite',
  ]) {
    assert.ok(apiClientSrc.includes(fnName), `Missing ${fnName} in public/assets/api.js`);
    assert.ok(bridgeSrc.includes(`API.${fnName}(`), `Missing API.${fnName}() call in public/api-bridge.js`);
  }
});

test('Published @code-arena/testkit npm dependency is configured without workspace/packages directory', async () => {
  const rootPkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf-8'));
  assert.ok(rootPkg.dependencies?.['@code-arena/testkit'], 'package.json must include @code-arena/testkit dependency');
  assert.equal(rootPkg.workspaces, undefined, 'package.json should not declare workspaces');
  assert.equal(existsSync(join(process.cwd(), 'packages')), false, 'packages/ directory should be removed');

  const pnpmWs = readFileSync(join(process.cwd(), 'pnpm-workspace.yaml'), 'utf-8');
  assert.ok(!pnpmWs.includes('packages/*'), 'pnpm-workspace.yaml should not list packages/*');

  // Execute live runtime check when @code-arena/testkit is installed in node_modules
  try {
    const tkPkg: any = await import('@code-arena/testkit');
    const { describe, it, expectCase, repeat, gen, dryRunCase, formatDryRunReport } = tkPkg;

    function twoSumSorted(nums: number[], target: number): [number, number] {
      let l = 0, r = nums.length - 1;
      while (l < r) {
        const sum = nums[l] + nums[r];
        if (sum === target) return [l, r];
        if (sum < target) l++;
        else r--;
      }
      return [-1, -1];
    }

    const fnReport = dryRunCase({
      fnSignature: 'twoSumSorted(nums: number[], target: number): [number, number]',
      referenceSolution: twoSumSorted,
      seed: 'unit-test-seed',
      suite: () => {
        describe('Basic', () => {
          it('pair at start', () => expectCase({ args: [[2, 7, 11, 15], 9], expected: [0, 1] }));
        });
        describe('Complex', () => {
          it('no pair', () => expectCase({ args: [[1, 2, 3], 99], expected: [-1, -1] }));
        });
        describe('Random', () => {
          repeat(4, (i: number) => {
            const nums = gen.intArray(4, 10, -20, 20, { sorted: 'asc', unique: true });
            it(`rand #${i + 1}`, () => expectCase({ args: [nums, nums[0] + nums[nums.length - 1]] }));
          });
        });
      },
    });

    assert.equal(fnReport.ok, true);
    assert.equal(fnReport.totalTests, 6);
    assert.equal(fnReport.passed, 6);
    assert.equal(fnReport.failed, 0);
    const textReport = formatDryRunReport(fnReport);
    assert.ok(textReport.includes('PASSED'));
    assert.ok(textReport.includes('Basic'));

    const strReport = dryRunCase({
      fnSignature: 'add(a: number, b: number): number',
      referenceSolution: 'function add(a, b) { return a + b; }',
      code: `
        describe('Basic', () => { it('adds', () => expectCase({ args: [2, 3], expected: 5 })); });
        describe('Complex', () => { it('zeros', () => expectCase({ args: [0, 0], expected: 0 })); });
        describe('Random', () => { repeat(3, (i) => it('r' + i, () => expectCase({ args: [gen.int(-5, 5), gen.int(-5, 5)] }))); });
      `,
    });
    assert.equal(strReport.ok, true);
    assert.equal(strReport.totalTests, 5);
  } catch (err: any) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND') throw err;
  }
});

test('TestKit validator allows @code-arena/testkit & safe pure built-in imports and blocks host/IO built-ins', async () => {
  const { validateTestGenerator, executeTestGenerator } = await import('../src/lib/testkit.js');

  const validWithImports = `
    import { describe, it, expectCase, repeat, gen } from '@code-arena/testkit';
    import assert from 'node:assert/strict';
    import { join } from 'node:path';
    import { Buffer } from 'node:buffer';
    import { randomInt } from 'node:crypto';

    describe('Basic', () => {
      it('joins path & encodes buffer', () => {
        assert.strictEqual(join('/a', 'b'), '/a/b');
        const hex = Buffer.from('ok', 'utf8').toString('hex');
        assert.strictEqual(hex, '6f6b');
        expectCase({ args: [2, 3], expected: 5 });
      });
    });
    describe('Complex', () => {
      it('handles negative', () => {
        expectCase({ args: [-5, 5], expected: 0 });
      });
    });
    describe('Random', () => {
      repeat(3, (i) => {
        const a = randomInt(1, 10);
        const b = gen.int(-5, 5);
        it(\`rand #\${i + 1}\`, () => expectCase({ args: [a, b], expected: a + b }));
      });
    });
  `;

  const okRes = validateTestGenerator(validWithImports, {
    fnSignature: 'add(a: number, b: number): number',
    seed: 'safe-builtins-seed',
  });
  assert.equal(okRes.ok, true, `Expected valid imports to pass, got: ${JSON.stringify(okRes.diagnostics)}`);
  assert.equal(okRes.generatedTests.length, 5);

  const execRes = executeTestGenerator(validWithImports, {
    fnSignature: 'add(a: number, b: number): number',
    seed: 'safe-builtins-seed',
  });
  assert.equal(execRes.counts.total, 5);

  // Dangerous host/IO built-ins must remain strictly blocked
  for (const blockedMod of ['node:fs', 'fs', 'child_process', 'node:child_process', 'node:os', 'node:vm', 'lodash']) {
    const evilCode = `
      import x from '${blockedMod}';
      describe('Basic', () => { it('a', () => expectCase({ args: [1], expected: 1 })); });
      describe('Complex', () => { it('b', () => expectCase({ args: [2], expected: 2 })); });
      describe('Random', () => { it('c', () => expectCase({ args: [3], expected: 3 })); });
    `;
    const blockedRes = validateTestGenerator(evilCode, { fnSignature: 'id(n: number): number' });
    assert.equal(blockedRes.ok, false, `Expected import '${blockedMod}' to be rejected`);
    assert.ok(
      blockedRes.diagnostics.some((d) => d.code === 'SEC_MODULE'),
      `Expected SEC_MODULE diagnostic for '${blockedMod}'`
    );
  }
});

test('Docs syntax highlighting, Installation tabs, Monaco @code-arena/testkit declarations, and vertical editor layout', () => {
  const docsSrc = readFileSync(join(process.cwd(), 'public', 'docs.js'), 'utf-8');
  const ideSrc = readFileSync(join(process.cwd(), 'public', 'ide-editor.js'), 'utf-8');
  const cssSrc = readFileSync(join(process.cwd(), 'public', 'assets', 'styles.css'), 'utf-8');

  // Docs VS Code highlighter & Installation tabs
  assert.ok(docsSrc.includes('function highlightDocsCode('));
  assert.ok(docsSrc.includes("id: 'testkit-install'"));
  assert.ok(docsSrc.includes('npm install --save-dev @code-arena/testkit'));
  assert.ok(docsSrc.includes('pnpm add -D @code-arena/testkit'));
  assert.ok(docsSrc.includes('yarn add -D @code-arena/testkit'));
  assert.ok(docsSrc.includes('bun add -d @code-arena/testkit'));
  assert.ok(docsSrc.includes('ca-code-ln'), 'Multi-line docs code blocks should support line numbers');

  // Vertical editor stacking in docs playground
  assert.ok(docsSrc.includes('id="docs-pg-generator"') && docsSrc.includes('data-ca-minimap="off"'));
  assert.ok(docsSrc.includes('id="docs-pg-solution"') && docsSrc.includes('data-ca-min-height="240"'));
  assert.ok(!docsSrc.includes('lg:col-span-7 flex flex-col gap-1'), 'Playground editors should be stacked vertically');

  // Monaco @code-arena/testkit + safe built-ins & ResizeObserver narrow-pane guard
  assert.ok(ideSrc.includes("file:///node_modules/@code-arena/testkit/index.d.ts"));
  assert.ok(ideSrc.includes("declare module '@code-arena/testkit'"));
  assert.ok(ideSrc.includes("declare module 'node:assert/strict'"));
  assert.ok(ideSrc.includes('ca-ide-narrow'));
  assert.ok(ideSrc.includes('computeMinimapEnabled'));

  // Global IDE chrome single-line CSS & VS Code Dark+/Light+ tokens
  assert.ok(cssSrc.includes('.ca-tok-keyword'));
  assert.ok(cssSrc.includes('.ca-ide-shell.ca-ide-narrow'));
});
