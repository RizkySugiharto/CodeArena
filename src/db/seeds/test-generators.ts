import type { CaseTestJson, SuiteTimeLimitsJson } from '../schema.js';
import type { CaseSeedInput } from './types.js';
import { parseFnSignature } from '../../lib/testkit.js';

export function suiteLimitsForDifficulty(
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'BOSS'
): SuiteTimeLimitsJson {
  switch (difficulty) {
    case 'EASY':
      return { basic: 40, complex: 100, random: 80 };
    case 'MEDIUM':
      return { basic: 50, complex: 150, random: 100 };
    case 'HARD':
      return { basic: 60, complex: 220, random: 150 };
    case 'BOSS':
      return { basic: 60, complex: 250, random: 180 };
  }
}

function serializeTestCaseBlock(t: CaseTestJson, indent = '  '): string {
  const name = JSON.stringify(t.name);
  const args = JSON.stringify(t.args ?? []);
  const expected = JSON.stringify(t.expected);
  return `${indent}it(${name}, () => {\n${indent}  expectCase({ args: ${args}, expected: ${expected} });\n${indent}});`;
}

// Tailored domain-specific Random suite blocks for cases with algorithmic preconditions
const CUSTOM_RANDOM_SUITES: Record<string, string> = {
  case_hello_greeting: `  repeat(8, (i) => {
    const name: string = gen.choice(['Maya', 'Budi', 'Rina', 'Alex', 'Zara', 'Kai', 'Noah', 'Lina']) + gen.int(1, 99);
    it(\`random greeting #\${i + 1}\`, () => {
      expectCase({ args: [name] });
    });
  });`,
  case_minutes_to_seconds: `  repeat(8, (i) => {
    const minutes: number = gen.int(0, 180);
    it(\`random minutes #\${i + 1}\`, () => {
      expectCase({ args: [minutes] });
    });
  });`,
  case_hours_to_minutes: `  repeat(8, (i) => {
    const hours: number = gen.int(0, 72);
    it(\`random hours #\${i + 1}\`, () => {
      expectCase({ args: [hours] });
    });
  });`,
  case_rectangle_area: `  repeat(8, (i) => {
    const w: number = gen.int(1, 100);
    const h: number = gen.int(1, 100);
    it(\`random rectangle #\${i + 1}\`, () => {
      expectCase({ args: [w, h] });
    });
  });`,
  case_exam_pass: `  repeat(8, (i) => {
    const score: number = gen.int(0, 100);
    it(\`random exam score #\${i + 1}\`, () => {
      expectCase({ args: [score] });
    });
  });`,
  case_can_vote: `  repeat(8, (i) => {
    const age: number = gen.int(10, 80);
    it(\`random age #\${i + 1}\`, () => {
      expectCase({ args: [age] });
    });
  });`,
  case_letter_grade: `  repeat(8, (i) => {
    const score: number = gen.int(40, 100);
    it(\`random grade score #\${i + 1}\`, () => {
      expectCase({ args: [score] });
    });
  });`,
  case_discount_price: `  repeat(8, (i) => {
    const price: number = gen.int(10, 500) * 10;
    const isMember: boolean = gen.bool();
    it(\`random checkout #\${i + 1}\`, () => {
      expectCase({ args: [price, isMember] });
    });
  });`,
  case_clamp_number: `  repeat(8, (i) => {
    const [low, high] = gen.sortedPair(-50, 50);
    const n: number = gen.int(-80, 80);
    it(\`random clamp #\${i + 1}\`, () => {
      expectCase({ args: [n, low, high] });
    });
  });`,
  case_sum_to_n: `  repeat(8, (i) => {
    const n: number = gen.int(1, 120);
    it(\`random sumToN #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_factorial_basic: `  repeat(8, (i) => {
    const n: number = gen.int(0, 12);
    it(\`random factorial #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_count_evens_to_n: `  repeat(8, (i) => {
    const n: number = gen.int(0, 200);
    it(\`random countEvens #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_repeat_word: `  repeat(8, (i) => {
    const word: string = gen.word(2, 5);
    const times: number = gen.int(0, 6);
    it(\`random repeatWord #\${i + 1}\`, () => {
      expectCase({ args: [word, times] });
    });
  });`,
  case_power_loop: `  repeat(8, (i) => {
    const base: number = gen.int(1, 6);
    const exp: number = gen.int(0, 7);
    it(\`random power #\${i + 1}\`, () => {
      expectCase({ args: [base, exp] });
    });
  });`,
  case_countdown_list: `  repeat(8, (i) => {
    const n: number = gen.int(1, 15);
    it(\`random countdown #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_first_char: `  repeat(8, (i) => {
    const word: string = gen.word(1, 12);
    it(\`random firstChar #\${i + 1}\`, () => {
      expectCase({ args: [word] });
    });
  });`,
  case_first_and_last: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 12, -50, 50);
    it(\`random firstPlusLast #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_last_list_item: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 12, -100, 100);
    it(\`random lastItem #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_contains_target: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(2, 12, -20, 20);
    const target: number = gen.bool() ? gen.choice(nums) : gen.int(-25, 25);
    it(\`random contains #\${i + 1}\`, () => {
      expectCase({ args: [nums, target] });
    });
  });`,
  case_count_occurrences: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(4, 15, 0, 6);
    const target: number = gen.int(0, 6);
    it(\`random countTarget #\${i + 1}\`, () => {
      expectCase({ args: [nums, target] });
    });
  });`,
  case_find_max: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 15, -100, 100);
    it(\`random findMax #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_class_average: `  repeat(8, (i) => {
    const k: number = gen.int(2, 6);
    const base: number = gen.int(40, 90);
    const nums: number[] = gen.array(() => base + gen.int(-10, 10) * k, k, k);
    it(\`random average #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_is_palindrome: `  repeat(8, (i) => {
    const half: string = gen.string(2, 5);
    const makePal: boolean = gen.bool();
    const word: string = makePal ? half + half.split('').reverse().join('') : gen.string(3, 8);
    it(\`random palindrome #\${i + 1}\`, () => {
      expectCase({ args: [word] });
    });
  });`,
  case_two_sum_beginner: `  repeat(8, (i) => {
    const nums: number[] = gen.uniqueInts(gen.int(3, 12), -40, 40);
    const a: number = gen.int(0, nums.length - 2);
    const b: number = gen.int(a + 1, nums.length - 1);
    const target: number = nums[a] + nums[b];
    it(\`random twoSum #\${i + 1}\`, () => {
      expectCase({ args: [nums, target] });
    });
  });`,
  case_second_largest: `  repeat(8, (i) => {
    const uniq: number[] = gen.uniqueInts(gen.int(2, 10), -50, 50);
    const nums: number[] = gen.shuffle([...uniq, gen.choice(uniq)]);
    it(\`random secondLargest #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_anagram_check: `  repeat(8, (i) => {
    const a: string = gen.string(3, 8);
    const b: string = gen.bool() ? gen.shuffle(a.split('')).join('') : gen.string(3, 8);
    it(\`random anagram #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_missing_number: `  repeat(8, (i) => {
    const n: number = gen.int(3, 18);
    const missing: number = gen.int(0, n);
    const full: number[] = [];
    for (let x = 0; x <= n; x++) {
      if (x !== missing) full.push(x);
    }
    const nums: number[] = gen.shuffle(full);
    it(\`random missingNumber #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_valid_parens: `  repeat(8, (i) => {
    const validSamples: string[] = ['()', '(())', '()()', '(()())', '((()))', '(()(()))'];
    const invalidSamples: string[] = ['(', ')', ')(', '(()', '())', '())(()'];
    const s: string = gen.bool() ? gen.choice(validSamples) : gen.choice(invalidSamples);
    it(\`random parens #\${i + 1}\`, () => {
      expectCase({ args: [s] });
    });
  });`,
  case_fibonacci_n: `  repeat(8, (i) => {
    const n: number = gen.int(0, 22);
    it(\`random fib #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_gcd_euclid: `  repeat(8, (i) => {
    const factor: number = gen.int(1, 15);
    const a: number = factor * gen.int(1, 25);
    const b: number = factor * gen.int(1, 25);
    it(\`random gcd #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_is_prime: `  repeat(8, (i) => {
    const n: number = gen.int(0, 200);
    it(\`random isPrime #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_binary_search_mid: `  repeat(8, (i) => {
    const nums: number[] = gen.uniqueInts(gen.int(3, 16), -60, 60, { sorted: true });
    const target: number = gen.bool() ? gen.choice(nums) : gen.int(-70, 70);
    it(\`random binarySearch #\${i + 1}\`, () => {
      expectCase({ args: [nums, target] });
    });
  });`,
  case_majority_element: `  repeat(8, (i) => {
    const maj: number = gen.int(-20, 20);
    const half: number = gen.int(2, 6);
    const others: number[] = gen.intArray(half - 1, half - 1, -20, 20);
    const arr: number[] = [...others];
    for (let k = 0; k <= half; k++) arr.push(maj);
    const nums: number[] = gen.shuffle(arr);
    it(\`random majority #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_rotate_array_right: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 12, -50, 50);
    const k: number = gen.int(0, 20);
    it(\`random rotateRight #\${i + 1}\`, () => {
      expectCase({ args: [nums, k] });
    });
  });`,
  case_merge_sorted_lists: `  repeat(8, (i) => {
    const a: number[] = gen.intArray(0, 8, -40, 40, { sorted: true });
    const b: number[] = gen.intArray(0, 8, -40, 40, { sorted: true });
    it(\`random mergeSorted #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_max_subarray_kadane: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 16, -25, 25);
    it(\`random maxSubarray #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_best_time_stock: `  repeat(8, (i) => {
    const prices: number[] = gen.intArray(2, 16, 1, 100);
    it(\`random stock prices #\${i + 1}\`, () => {
      expectCase({ args: [prices] });
    });
  });`,
  case_title_case: `  repeat(8, (i) => {
    const s: string = gen.sentence(1, 5);
    it(\`random titleCase #\${i + 1}\`, () => {
      expectCase({ args: [s] });
    });
  });`,
  case_single_number_xor: `  repeat(8, (i) => {
    const pairs: number[] = gen.uniqueInts(gen.int(2, 7), -50, 50);
    const uniqueVal: number = pairs[0];
    const rest: number[] = pairs.slice(1);
    const nums: number[] = gen.shuffle([uniqueVal, ...rest, ...rest]);
    it(\`random singleNumber #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_matrix_transpose: `  repeat(8, (i) => {
    const rows: number = gen.int(1, 5);
    const cols: number = gen.int(1, 5);
    const matrix: number[][] = gen.matrix(rows, cols, () => gen.int(-20, 20));
    it(\`random transpose #\${i + 1}\`, () => {
      expectCase({ args: [matrix] });
    });
  });`,
  case_sliding_max_sum: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(3, 16, -20, 40);
    const k: number = gen.int(1, nums.length);
    it(\`random maxWindowSum #\${i + 1}\`, () => {
      expectCase({ args: [nums, k] });
    });
  });`,
  case_climb_stairs_dp: `  repeat(8, (i) => {
    const n: number = gen.int(1, 25);
    it(\`random climbStairs #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_coin_change_min: `  repeat(8, (i) => {
    const coins: number[] = gen.uniqueInts(gen.int(2, 4), 1, 10, { sorted: true });
    const amount: number = gen.int(0, 35);
    it(\`random coinChange #\${i + 1}\`, () => {
      expectCase({ args: [coins, amount] });
    });
  });`,
  case_house_robber: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 14, 0, 50);
    it(\`random houseRobber #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_merge_intervals: `  repeat(8, (i) => {
    const count: number = gen.int(1, 8);
    const intervals: number[][] = gen.array(() => {
      const s = gen.int(0, 30);
      return [s, s + gen.int(1, 10)];
    }, count, count);
    it(\`random mergeIntervals #\${i + 1}\`, () => {
      expectCase({ args: [intervals] });
    });
  });`,
  case_container_water: `  repeat(8, (i) => {
    const heights: number[] = gen.intArray(2, 14, 0, 40);
    it(\`random maxArea #\${i + 1}\`, () => {
      expectCase({ args: [heights] });
    });
  });`,
  case_kth_largest: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(2, 15, -50, 50);
    const k: number = gen.int(1, nums.length);
    it(\`random kthLargest #\${i + 1}\`, () => {
      expectCase({ args: [nums, k] });
    });
  });`,
  case_daily_temperatures: `  repeat(8, (i) => {
    const temps: number[] = gen.intArray(2, 14, 50, 95);
    it(\`random dailyTemps #\${i + 1}\`, () => {
      expectCase({ args: [temps] });
    });
  });`,
  case_num_islands: `  repeat(8, (i) => {
    const r: number = gen.int(2, 5);
    const c: number = gen.int(2, 5);
    const grid: number[][] = gen.matrix(r, c, () => (gen.bool(0.45) ? 1 : 0));
    it(\`random islands #\${i + 1}\`, () => {
      expectCase({ args: [grid] });
    });
  });`,
  case_unique_paths_grid: `  repeat(8, (i) => {
    const m: number = gen.int(1, 8);
    const n: number = gen.int(1, 8);
    it(\`random uniquePaths #\${i + 1}\`, () => {
      expectCase({ args: [m, n] });
    });
  });`,
  case_jump_game: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 12, 0, 4);
    it(\`random canJump #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_subarray_sum_k: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(2, 12, -5, 10);
    const k: number = gen.int(-5, 15);
    it(\`random subarraySum #\${i + 1}\`, () => {
      expectCase({ args: [nums, k] });
    });
  });`,
  case_edit_distance: `  repeat(8, (i) => {
    const a: string = gen.string(2, 7, 'abcde');
    const b: string = gen.string(2, 7, 'abcde');
    it(\`random editDistance #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_lcs_length: `  repeat(8, (i) => {
    const a: string = gen.string(3, 9, 'abcdef');
    const b: string = gen.string(3, 9, 'abcdef');
    it(\`random lcs #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_search_rotated: `  repeat(8, (i) => {
    const sorted: number[] = gen.uniqueInts(gen.int(3, 14), -40, 40, { sorted: true });
    const pivot: number = gen.int(0, sorted.length - 1);
    const nums: number[] = [...sorted.slice(pivot), ...sorted.slice(0, pivot)];
    const target: number = gen.bool() ? gen.choice(nums) : gen.int(-50, 50);
    it(\`random searchRotated #\${i + 1}\`, () => {
      expectCase({ args: [nums, target] });
    });
  });`,
  case_trapping_rain_water: `  repeat(8, (i) => {
    const height: number[] = gen.intArray(3, 15, 0, 12);
    it(\`random trapWater #\${i + 1}\`, () => {
      expectCase({ args: [height] });
    });
  });`,
  case_knapsack_01: `  repeat(8, (i) => {
    const n: number = gen.int(2, 7);
    const weights: number[] = gen.intArray(n, n, 1, 8);
    const values: number[] = gen.intArray(n, n, 1, 20);
    const cap: number = gen.int(3, 18);
    it(\`random knapsack #\${i + 1}\`, () => {
      expectCase({ args: [weights, values, cap] });
    });
  });`,
  case_topo_sort_dag: `  repeat(8, (i) => {
    const n: number = gen.int(2, 7);
    const prereqs: number[][] = gen.graphEdges(n, gen.int(1, n), { directed: true });
    it(\`random dag #\${i + 1}\`, () => {
      expectCase({ args: [n, prereqs] });
    });
  });`,
  case_shortest_path_bfs: `  repeat(8, (i) => {
    const n: number = gen.int(2, 8);
    const edges: number[][] = gen.graphEdges(n, gen.int(1, n + 2), { directed: false });
    it(\`random shortestHops #\${i + 1}\`, () => {
      expectCase({ args: [n, edges] });
    });
  });`,
  case_min_path_sum_grid: `  repeat(8, (i) => {
    const r: number = gen.int(2, 5);
    const c: number = gen.int(2, 5);
    const grid: number[][] = gen.matrix(r, c, () => gen.int(1, 15));
    it(\`random minPathSum #\${i + 1}\`, () => {
      expectCase({ args: [grid] });
    });
  });`,
  case_decode_ways: `  repeat(8, (i) => {
    const s: string = gen.string(1, 8, '123456789');
    it(\`random decodeWays #\${i + 1}\`, () => {
      expectCase({ args: [s] });
    });
  });`,
  case_word_break_dp: `  repeat(8, (i) => {
    const dict: string[] = gen.array(() => gen.choice(['code', 'arena', 'bit', 'heap', 'node', 'run', 'zip']), 2, 4, { unique: true });
    const parts: string[] = gen.array(() => gen.choice(dict), 2, 4);
    const s: string = gen.bool(0.65) ? parts.join('') : parts.join('') + 'x';
    it(\`random wordBreak #\${i + 1}\`, () => {
      expectCase({ args: [s, dict] });
    });
  });`,
  case_min_meeting_rooms: `  repeat(8, (i) => {
    const count: number = gen.int(1, 8);
    const intervals: number[][] = gen.array(() => {
      const start = gen.int(0, 40);
      return [start, start + gen.int(2, 15)];
    }, count, count);
    it(\`random meetingRooms #\${i + 1}\`, () => {
      expectCase({ args: [intervals] });
    });
  });`,
  case_count_subsets_sum: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(3, 8, 1, 8);
    const target: number = gen.int(2, 15);
    it(\`random countSubsets #\${i + 1}\`, () => {
      expectCase({ args: [nums, target] });
    });
  });`,
  case_rpn_evaluator: `  repeat(8, (i) => {
    const a: number = gen.int(1, 12);
    const b: number = gen.int(1, 12);
    const c: number = gen.int(1, 10);
    const op1: string = gen.choice(['+', '-', '*']);
    const op2: string = gen.choice(['+', '-', '*']);
    const tokens: string[] = [String(a), String(b), op1, String(c), op2];
    it(\`random rpn #\${i + 1}\`, () => {
      expectCase({ args: [tokens] });
    });
  });`,
  case_popcount_bits: `  repeat(8, (i) => {
    const n: number = gen.int(0, 65535);
    it(\`random popcount #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_power_of_two_bit: `  repeat(8, (i) => {
    const n: number = gen.bool() ? Math.pow(2, gen.int(0, 16)) : gen.int(-10, 500);
    it(\`random powerOfTwo #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_ring_buffer_sim: `  repeat(8, (i) => {
    const stream: number[] = gen.intArray(1, 16, 1, 99);
    const cap: number = gen.int(1, 8);
    it(\`random ringBuffer #\${i + 1}\`, () => {
      expectCase({ args: [stream, cap] });
    });
  });`,
  case_lru_cache_hits: `  repeat(8, (i) => {
    const cap: number = gen.int(1, 5);
    const requests: number[] = gen.intArray(4, 16, 1, 6);
    it(\`random lruHits #\${i + 1}\`, () => {
      expectCase({ args: [cap, requests] });
    });
  });`,
  case_token_bucket_limiter: `  repeat(8, (i) => {
    const cap: number = gen.int(1, 5);
    const rate: number = gen.int(1, 3);
    const times: number[] = gen.intArray(3, 12, 0, 10, { sorted: true });
    it(\`random tokenBucket #\${i + 1}\`, () => {
      expectCase({ args: [cap, rate, times] });
    });
  });`,
  case_dot_product_ml: `  repeat(8, (i) => {
    const n: number = gen.int(1, 10);
    const a: number[] = gen.intArray(n, n, -20, 20);
    const b: number[] = gen.intArray(n, n, -20, 20);
    it(\`random dotProduct #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_matrix_multiply: `  repeat(8, (i) => {
    const m: number = gen.int(1, 4);
    const k: number = gen.int(1, 4);
    const n: number = gen.int(1, 4);
    const A: number[][] = gen.matrix(m, k, () => gen.int(-5, 5));
    const B: number[][] = gen.matrix(k, n, () => gen.int(-5, 5));
    it(\`random matMul #\${i + 1}\`, () => {
      expectCase({ args: [A, B] });
    });
  });`,
  case_conv1d_signal: `  repeat(8, (i) => {
    const kLen: number = gen.int(1, 4);
    const sLen: number = gen.int(kLen, kLen + 8);
    const signal: number[] = gen.intArray(sLen, sLen, -10, 10);
    const kernel: number[] = gen.intArray(kLen, kLen, -3, 3);
    it(\`random conv1d #\${i + 1}\`, () => {
      expectCase({ args: [signal, kernel] });
    });
  });`,
  case_pid_step: `  repeat(8, (i) => {
    const setpoint: number = gen.int(50, 150);
    const measured: number = gen.int(20, 140);
    const prevErr: number = gen.int(-20, 20);
    const integral: number = gen.int(-30, 30);
    const kp: number = gen.int(1, 4);
    const ki: number = gen.int(0, 3);
    const kd: number = gen.int(0, 4);
    it(\`random pidStep #\${i + 1}\`, () => {
      expectCase({ args: [setpoint, measured, prevErr, integral, kp, ki, kd] });
    });
  });`,
  case_fsm_turnstile: `  repeat(8, (i) => {
    const events: string[] = gen.array(() => gen.choice(['COIN', 'PUSH']), 1, 10);
    it(\`random turnstile #\${i + 1}\`, () => {
      expectCase({ args: [events] });
    });
  });`,
  case_mini_stack_vm: `  repeat(8, (i) => {
    const a: number = gen.int(1, 12);
    const b: number = gen.int(1, 12);
    const op: string = gen.choice(['ADD', 'SUB', 'MUL']);
    const ops: string[] = [\`PUSH \${a}\`, 'DUP', 'ADD', \`PUSH \${b}\`, op];
    it(\`random stackVM #\${i + 1}\`, () => {
      expectCase({ args: [ops] });
    });
  });`,
  case_rle_compress: `  repeat(8, (i) => {
    const runs: number = gen.int(1, 5);
    let s = '';
    for (let r = 0; r < runs; r++) {
      s += gen.char('abcde').repeat(gen.int(1, 4));
    }
    it(\`random rle #\${i + 1}\`, () => {
      expectCase({ args: [s] });
    });
  });`,
  case_consistent_hash_ring: `  repeat(8, (i) => {
    const ring: number[] = gen.uniqueInts(gen.int(2, 8), 1, 200, { sorted: true });
    const keyHash: number = gen.int(0, 220);
    it(\`random routeKey #\${i + 1}\`, () => {
      expectCase({ args: [ring, keyHash] });
    });
  });`,
  case_cpu_round_robin: `  repeat(8, (i) => {
    const bursts: number[] = gen.intArray(1, 8, 1, 25);
    const quantum: number = gen.int(1, 8);
    it(\`random roundRobin #\${i + 1}\`, () => {
      expectCase({ args: [bursts, quantum] });
    });
  });`,
  case_bloom_filter_sim: `  repeat(8, (i) => {
    const m: number = gen.choice([8, 16, 32, 64]);
    const items: number[] = gen.intArray(1, 6, 1, 100);
    const query: number = gen.bool() ? gen.choice(items) : gen.int(1, 100);
    it(\`random bloomFilter #\${i + 1}\`, () => {
      expectCase({ args: [m, items, query] });
    });
  });`,
  case_sliding_median_window: `  repeat(8, (i) => {
    const readings: number[] = gen.intArray(3, 12, 0, 100);
    const k: number = gen.int(1, readings.length);
    it(\`random movingAvg #\${i + 1}\`, () => {
      expectCase({ args: [readings, k] });
    });
  });`,
  case_lww_crdt_merge: `  repeat(8, (i) => {
    const replicas: number[][] = gen.array(() => [gen.int(1, 30), gen.int(-50, 50)], 2, 7);
    it(\`random lwwMerge #\${i + 1}\`, () => {
      expectCase({ args: [replicas] });
    });
  });`,
  case_memory_align_up: `  repeat(8, (i) => {
    const size: number = gen.int(0, 512);
    const align: number = gen.choice([2, 4, 8, 16, 32, 64]);
    it(\`random alignUp #\${i + 1}\`, () => {
      expectCase({ args: [size, align] });
    });
  });`,
  case_quorum_majority: `  repeat(8, (i) => {
    const nodes: number = gen.int(1, 15);
    const votes: number = gen.int(0, nodes);
    it(\`random quorum #\${i + 1}\`, () => {
      expectCase({ args: [nodes, votes] });
    });
  });`,
  case_argmax_logits: `  repeat(8, (i) => {
    const logits: number[] = gen.intArray(1, 12, -50, 50);
    it(\`random argmax #\${i + 1}\`, () => {
      expectCase({ args: [logits] });
    });
  });`,
  case_gradient_step: `  repeat(8, (i) => {
    const n: number = gen.int(1, 8);
    const weights: number[] = gen.intArray(n, n, -50, 50);
    const grads: number[] = gen.intArray(n, n, -10, 10);
    const lr: number = gen.int(1, 5);
    it(\`random sgdStep #\${i + 1}\`, () => {
      expectCase({ args: [weights, grads, lr] });
    });
  });`,
  case_cosine_sim_sign: `  repeat(8, (i) => {
    const n: number = gen.int(2, 8);
    const a: number[] = gen.intArray(n, n, -10, 10);
    const b: number[] = gen.intArray(n, n, -10, 10);
    it(\`random cosineAlign #\${i + 1}\`, () => {
      expectCase({ args: [a, b] });
    });
  });`,
  case_exponential_backoff: `  repeat(8, (i) => {
    const base: number = gen.choice([50, 100, 200]);
    const attempt: number = gen.int(0, 6);
    const maxDelay: number = gen.choice([500, 1000, 3000]);
    it(\`random backoff #\${i + 1}\`, () => {
      expectCase({ args: [base, attempt, maxDelay] });
    });
  });`,
  case_circuit_breaker: `  repeat(8, (i) => {
    const threshold: number = gen.int(1, 4);
    const outcomes: boolean[] = gen.array(() => gen.bool(0.45), 2, 10);
    it(\`random circuitBreaker #\${i + 1}\`, () => {
      expectCase({ args: [threshold, outcomes] });
    });
  });`,
  case_sum_digits: `  repeat(8, (i) => {
    const n: number = gen.int(0, 99999);
    it(\`random sumDigits #\${i + 1}\`, () => {
      expectCase({ args: [n] });
    });
  });`,
  case_count_words: `  repeat(8, (i) => {
    const text: string = gen.bool(0.2) ? '   ' : '  ' + gen.sentence(1, 6) + '  ';
    it(\`random countWords #\${i + 1}\`, () => {
      expectCase({ args: [text] });
    });
  });`,
  case_chunk_array: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 14, -20, 20);
    const k: number = gen.int(1, Math.min(6, nums.length + 1));
    it(\`random chunkList #\${i + 1}\`, () => {
      expectCase({ args: [nums, k] });
    });
  });`,
  case_min_rotated_sorted: `  repeat(8, (i) => {
    const sorted: number[] = gen.uniqueInts(gen.int(1, 14), -50, 50, { sorted: true });
    const pivot: number = gen.int(0, sorted.length - 1);
    const nums: number[] = [...sorted.slice(pivot), ...sorted.slice(0, pivot)];
    it(\`random rotatedMin #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_gas_station_circuit: `  repeat(8, (i) => {
    const n: number = gen.int(2, 8);
    const gas: number[] = gen.intArray(n, n, 1, 10);
    const cost: number[] = gen.intArray(n, n, 1, 10);
    it(\`random gasStation #\${i + 1}\`, () => {
      expectCase({ args: [gas, cost] });
    });
  });`,
  case_max_product_subarray: `  repeat(8, (i) => {
    const nums: number[] = gen.intArray(1, 9, -5, 5);
    it(\`random maxProduct #\${i + 1}\`, () => {
      expectCase({ args: [nums] });
    });
  });`,
  case_quantize_int8: `  repeat(8, (i) => {
    const vals: number[] = gen.intArray(1, 10, -400, 400);
    const scale: number = gen.int(1, 5);
    it(\`random quantizeInt8 #\${i + 1}\`, () => {
      expectCase({ args: [vals, scale] });
    });
  });`,
  case_hamming_distance: `  repeat(8, (i) => {
    const x: number = gen.int(0, 65535);
    const y: number = gen.int(0, 65535);
    it(\`random hamming #\${i + 1}\`, () => {
      expectCase({ args: [x, y] });
    });
  });`,
  case_sliding_window_rate: `  repeat(8, (i) => {
    const ts: number[] = gen.intArray(3, 14, 0, 20, { sorted: true });
    const win: number = gen.int(2, 8);
    const limit: number = gen.int(1, 4);
    it(\`random throttle #\${i + 1}\`, () => {
      expectCase({ args: [ts, win, limit] });
    });
  });`,
};

function buildGenericRandomSuite(c: CaseSeedInput): string {
  const sig = parseFnSignature(c.tsSig || c.jsSig);
  const lines: string[] = [];
  const argVars: string[] = [];

  sig.params.forEach((p, idx) => {
    const varName = `p${idx}_${p.name.replace(/[^a-zA-Z0-9_]/g, '') || 'arg'}`;
    argVars.push(varName);
    const t = p.type.replace(/\s+/g, '');

    if (t === 'number[][]') {
      lines.push(`    const ${varName}: number[][] = gen.matrix(gen.int(1, 4), gen.int(1, 4), () => gen.int(-20, 20));`);
    } else if (t === 'number[]') {
      lines.push(`    const ${varName}: number[] = gen.intArray(1, 12, -50, 50);`);
    } else if (t === 'string[]') {
      lines.push(`    const ${varName}: string[] = gen.stringArray(1, 8, { minWordLength: 2, maxWordLength: 7 });`);
    } else if (t === 'boolean[]') {
      lines.push(`    const ${varName}: boolean[] = gen.array(() => gen.bool(), 1, 10);`);
    } else if (t === 'string') {
      lines.push(`    const ${varName}: string = gen.string(1, 12);`);
    } else if (t === 'boolean') {
      lines.push(`    const ${varName}: boolean = gen.bool();`);
    } else {
      lines.push(`    const ${varName}: number = gen.int(-100, 100);`);
    }
  });

  return `  repeat(8, (i) => {\n${lines.join('\n')}\n    it(\`random test #\${i + 1}\`, () => {\n      expectCase({ args: [${argVars.join(', ')}] });\n    });\n  });`;
}

export function buildSeedTestGeneratorCode(c: CaseSeedInput): string {
  const basicTests = c.tests.filter((t) => t.suite === 'Basic');
  const complexTests = c.tests.filter((t) => t.suite === 'Complex');

  // Ensure BOTH Basic and Complex suites always have at least 1 test
  const finalBasic = basicTests.length > 0 ? basicTests : c.tests.slice(0, 1);
  const finalComplex =
    complexTests.length > 0
      ? complexTests
      : c.tests.length > 1
      ? c.tests.slice(1)
      : c.tests.slice(0, 1).map((t) => ({ ...t, name: `${t.name} (Boundary)` }));

  const basicBody = finalBasic.map((t) => serializeTestCaseBlock(t)).join('\n\n');
  const complexBody = finalComplex.map((t) => serializeTestCaseBlock(t)).join('\n\n');
  const randomBody = CUSTOM_RANDOM_SUITES[c.id] || buildGenericRandomSuite(c);

  return `// @code-arena/testkit — Universal Test Suite for ${c.title}
// Signature: ${c.tsSig}

describe('Basic', () => {
${basicBody}
});

describe('Complex', () => {
${complexBody}
});

describe('Random', () => {
${randomBody}
});
`;
}
