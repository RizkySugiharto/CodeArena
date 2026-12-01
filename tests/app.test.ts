import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv, parseGeminiModels } from '../src/env.js';
import { buildAiCacheKey, classifyPublicAiError } from '../src/routes/ai.js';
import { partyBus } from '../src/realtime/partyBus.js';
import {
  canStartPartyMatch,
  pickRandomAvailableTeam,
  sanitizeChatText,
} from '../src/routes/parties.js';
import { PAGE_ROUTES } from '../src/app.js';

const VALID_ENV = {
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://postgres:secret@db.example.supabase.co:5432/postgres',
  BETTER_AUTH_SECRET: 'a_very_secure_32_char_minimum_secret_value_1234',
  BETTER_AUTH_URL: 'http://localhost:3000',
  GOOGLE_CLIENT_ID: 'google-client-id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'google-client-secret',
  GEMINI_API_KEY: 'AIza-test-key',
  GEMINI_MODEL: 'gemini-2.5-flash',
};

test('parseEnv accepts complete valid configuration', () => {
  const parsed = parseEnv(VALID_ENV);
  assert.equal(parsed.PORT, 3000);
  assert.equal(parsed.GEMINI_MODEL, 'gemini-2.5-flash');
  assert.equal(parsed.GOOGLE_CLIENT_ID, VALID_ENV.GOOGLE_CLIENT_ID);
});

test('parseEnv rejects missing GEMINI_MODEL (no default value)', () => {
  const { GEMINI_MODEL: _omitted, ...missingModel } = VALID_ENV;
  assert.throws(() => parseEnv(missingModel), /GEMINI_MODEL/);
});

test('parseEnv rejects missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET', () => {
  const { GOOGLE_CLIENT_ID: _id, ...missingId } = VALID_ENV;
  const { GOOGLE_CLIENT_SECRET: _sec, ...missingSecret } = VALID_ENV;
  assert.throws(() => parseEnv(missingId), /GOOGLE_CLIENT_ID/);
  assert.throws(() => parseEnv(missingSecret), /GOOGLE_CLIENT_SECRET/);
});

test('parseEnv rejects missing GEMINI_API_KEY or DATABASE_URL', () => {
  const { GEMINI_API_KEY: _k, ...missingKey } = VALID_ENV;
  const { DATABASE_URL: _d, ...missingDb } = VALID_ENV;
  assert.throws(() => parseEnv(missingKey), /GEMINI_API_KEY/);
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

test('buildAiCacheKey produces deterministic SHA-256 hashes', () => {
  const payload = {
    caseId: 'case_tail_leak',
    caseTitle: 'Linked List Tail Leak',
    stepNumber: 5,
    totalSteps: 6,
    line: 5,
    activeCodeLine: 'return head;',
    code: 'function removeTail(head) { return head; }',
    callStack: [{ fnName: 'removeTail', locals: { head: '0x1000' } }],
    heap: [{ id: '0x1000', label: 'ListNode 0x1000', val: '10', next: 'null', status: 'healthy' }],
    isLeaked: true,
  };
  const h1 = buildAiCacheKey('gemini-2.5-flash', payload);
  const h2 = buildAiCacheKey('gemini-2.5-flash', payload);
  const h3 = buildAiCacheKey('gemini-2.5-pro', payload);

  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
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

test('parseGeminiModels parses comma-separated models left-to-right and deduplicates', () => {
  assert.deepEqual(
    parseGeminiModels(' gemini-2.5-flash , gemini-2.0-flash, gemini-2.5-flash , gemini-2.5-flash-lite '),
    ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite']
  );
  const parsed = parseEnv({
    ...VALID_ENV,
    GEMINI_MODEL: 'gemini-2.5-flash, gemini-2.0-flash',
  });
  assert.deepEqual(parsed.GEMINI_MODELS, ['gemini-2.5-flash', 'gemini-2.0-flash']);
});

test('classifyPublicAiError never leaks upstream JSON, model names, or .env hints', () => {
  const err503 = classifyPublicAiError(
    new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}')
  );
  assert.equal(err503.status, 503);
  assert.equal(err503.message.includes('{'), false);
  assert.equal(err503.message.toLowerCase().includes('gemini'), false);
  assert.equal(err503.message.toLowerCase().includes('.env'), false);

  const err429 = classifyPublicAiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded'));
  assert.equal(err429.status, 429);
  assert.equal(err429.message.toLowerCase().includes('gemini'), false);
});
