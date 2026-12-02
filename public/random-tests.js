// ============================================================================
// CodeArena Schema-Driven Random Test Case Generator
// Supports: int, float, string, boolean, int_array, string_array, object
// ============================================================================
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined' && root) {
    root.CodeArenaRandomTests = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    if (seed === undefined || seed === null || String(seed).trim() === '') {
      return () => Math.random();
    }
    let state = hashSeed(seed) || 1;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, min, max) {
    const lo = Math.ceil(Number.isFinite(min) ? min : 0);
    const hi = Math.floor(Number.isFinite(max) ? max : 100);
    const a = Math.min(lo, hi);
    const b = Math.max(lo, hi);
    return a + Math.floor(rng() * (b - a + 1));
  }

  function randFloat(rng, min, max) {
    const lo = Number.isFinite(min) ? min : 0;
    const hi = Number.isFinite(max) ? max : 100;
    const a = Math.min(lo, hi);
    const b = Math.max(lo, hi);
    return Math.round((a + rng() * (b - a)) * 100) / 100;
  }

  function randString(rng, minLen, maxLen, charset) {
    const chars = charset && charset.length > 0 ? charset : 'abcdefghijklmnopqrstuvwxyz';
    const len = randInt(rng, Number.isFinite(minLen) ? minLen : 3, Number.isFinite(maxLen) ? maxLen : 10);
    let out = '';
    for (let i = 0; i < Math.max(0, len); i++) {
      out += chars[Math.floor(rng() * chars.length)];
    }
    return out;
  }

  function generateValue(spec, rng) {
    const type = spec && spec.type ? spec.type : 'int';
    if (type === 'int') {
      return randInt(rng, spec.min ?? 0, spec.max ?? 100);
    }
    if (type === 'float') {
      return randFloat(rng, spec.min ?? 0, spec.max ?? 100);
    }
    if (type === 'boolean') {
      return rng() >= 0.5;
    }
    if (type === 'string') {
      return randString(rng, spec.minLength ?? 3, spec.maxLength ?? 10, spec.charset);
    }
    if (type === 'int_array') {
      const len = randInt(rng, spec.minLength ?? 1, spec.maxLength ?? 10);
      const lo = spec.min ?? 0;
      const hi = spec.max ?? 100;
      const arr = [];
      const seen = new Set();
      let guard = 0;
      while (arr.length < len && guard < len * 20 + 20) {
        guard++;
        const v = randInt(rng, lo, hi);
        if (spec.unique && seen.has(v)) continue;
        seen.add(v);
        arr.push(v);
      }
      if (spec.sorted) arr.sort((a, b) => a - b);
      return arr;
    }
    if (type === 'string_array') {
      const len = randInt(rng, spec.minLength ?? 1, spec.maxLength ?? 6);
      const arr = [];
      const seen = new Set();
      let guard = 0;
      while (arr.length < len && guard < len * 20 + 20) {
        guard++;
        const v = randString(rng, 2, 8, spec.charset);
        if (spec.unique && seen.has(v)) continue;
        seen.add(v);
        arr.push(v);
      }
      if (spec.sorted) arr.sort();
      return arr;
    }
    if (type === 'object') {
      const obj = {};
      const fields = Array.isArray(spec.fields) ? spec.fields : [];
      for (const f of fields) {
        if (!f || !f.name) continue;
        obj[f.name] = generateValue(f, rng);
      }
      return obj;
    }
    return 0;
  }

  function generateRandomTestCases(config) {
    if (!config || !config.enabled || !Array.isArray(config.args) || config.args.length === 0) {
      return [];
    }
    const count = Math.max(1, Math.min(50, Math.floor(Number(config.count) || 5)));
    const timeLimitMs = Math.max(10, Math.min(2000, Number(config.timeLimitMs) || 50));
    const rng = createRng(config.seed);
    const paramNames = config.args.map((a, i) => (a && a.name ? String(a.name) : `arg${i + 1}`));
    const tests = [];

    for (let i = 0; i < count; i++) {
      const args = config.args.map((spec) => generateValue(spec, rng));
      const inputDisplay = paramNames
        .map((p, idx) => `${p} = ${JSON.stringify(args[idx])}`)
        .join(', ');
      tests.push({
        id: `rand_${i + 1}`,
        suite: 'Random',
        name: `Random Case #${i + 1}`,
        args,
        paramNames,
        expected: undefined,
        inputDisplay,
        expectedDisplay: 'Computed from solution',
        timeLimitMs,
        isGeneratedRandom: true,
      });
    }
    return tests;
  }

  return {
    createRng,
    generateValue,
    generateRandomTestCases,
  };
});
