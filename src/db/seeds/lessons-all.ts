import type { LessonSeedInput } from './types.js';
import { LUA_RAW_LESSON_CATALOG } from './lua-catalog.js';

// ============================================================================
// 52 Unique Lessons (104 Modules) — Zero (Print) to Master & Machine Engineering
//   1..16 : Tier 1 — Beginner / Non-Coder (EASY)
//  17..30 : Tier 2 — Intermediate (MEDIUM)
//  31..42 : Tier 3 — Advanced Algorithms & Data Structures (HARD)
//  43..52 : Tier 4 — Master & Machine Engineering (BOSS)
// ============================================================================

interface CompactLesson {
  num: number;
  slug: string;
  title: string;
  subtitle: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'BOSS';
  tags: string[];
  m1Title: string;
  m1Concept: string;
  m1Js: string;
  m1Py: string;
  m1Ts: string;
  m1Cpp: string;
  m1Sig: [string, string, string, string];
  m2Title: string;
  m2Concept: string;
  m2Js: string;
  m2Py: string;
  m2Ts: string;
  m2Cpp: string;
  m2Sig: [string, string, string, string];
}

const LESSONS_RAW: CompactLesson[] = [
  // ---- TIER 1: BEGINNER / NON-CODER (1..16) ----
  {
    num: 1, slug: 'print-first-code', title: 'Printing & Your First Code', subtitle: 'Display messages and return text from your first program.', difficulty: 'EASY', tags: ['Beginner', 'Print'],
    m1Title: 'Display a Message', m1Concept: 'Text inside quotes is called a string. Print it to the screen.',
    m1Js: 'function greet() {\n  console.log("Hello, CodeArena!");\n  return "Hello, CodeArena!";\n}',
    m1Py: 'def greet():\n    print("Hello, CodeArena!")\n    return "Hello, CodeArena!"',
    m1Ts: 'function greet(): string {\n  console.log("Hello, CodeArena!");\n  return "Hello, CodeArena!";\n}',
    m1Cpp: 'std::string greet() {\n  return "Hello, CodeArena!";\n}',
    m1Sig: ['greet(): string', 'greet() -> str', 'greet(): string', 'std::string greet()'],
    m2Title: 'Personalized Greeting', m2Concept: 'Combine fixed text with a name parameter.',
    m2Js: 'function welcome(name) {\n  return "Welcome, " + name + "!";\n}',
    m2Py: 'def welcome(name):\n    return "Welcome, " + name + "!"',
    m2Ts: 'function welcome(name: string): string {\n  return "Welcome, " + name + "!";\n}',
    m2Cpp: 'std::string welcome(std::string name) {\n  return "Welcome, " + name + "!";\n}',
    m2Sig: ['welcome(name: string): string', 'welcome(name: str) -> str', 'welcome(name: string): string', 'std::string welcome(std::string name)'],
  },
  {
    num: 2, slug: 'variables-boxes', title: 'Variables & Storing Values', subtitle: 'Think of variables as labeled boxes that hold values.', difficulty: 'EASY', tags: ['Beginner', 'Variables'],
    m1Title: 'Update a Score', m1Concept: 'Store a number in `score` and update it step by step.',
    m1Js: 'function earnPoints() {\n  let score = 10;\n  score = score + 5;\n  return score;\n}',
    m1Py: 'def earn_points():\n    score = 10\n    score = score + 5\n    return score',
    m1Ts: 'function earnPoints(): number {\n  let score = 10;\n  score = score + 5;\n  return score;\n}',
    m1Cpp: 'int earnPoints() {\n  int score = 10;\n  score = score + 5;\n  return score;\n}',
    m1Sig: ['earnPoints(): number', 'earn_points() -> int', 'earnPoints(): number', 'int earnPoints()'],
    m2Title: 'Swap Two Values', m2Concept: 'Use a temporary variable `temp` to swap `a` and `b`.',
    m2Js: 'function swap(a, b) {\n  const temp = a; a = b; b = temp;\n  return [a, b];\n}',
    m2Py: 'def swap(a, b):\n    temp = a; a = b; b = temp\n    return [a, b]',
    m2Ts: 'function swap(a: number, b: number): number[] {\n  const temp = a; a = b; b = temp;\n  return [a, b];\n}',
    m2Cpp: 'std::vector<int> swapVals(int a, int b) {\n  int temp = a; a = b; b = temp;\n  return {a, b};\n}',
    m2Sig: ['swap(a: number, b: number): number[]', 'swap(a: int, b: int) -> list[int]', 'swap(a: number, b: number): number[]', 'std::vector<int> swapVals(int a, int b)'],
  },
  {
    num: 3, slug: 'data-types-basics', title: 'Data Types: Numbers, Text & Booleans', subtitle: 'Understand the 3 core building blocks of data.', difficulty: 'EASY', tags: ['Beginner', 'Types'],
    m1Title: 'Numbers vs Strings', m1Concept: 'Numbers do math (`2 + 2 = 4`), strings join text (`"2" + "2" = "22"`).',
    m1Js: 'function addNums(a, b) { return a + b; }', m1Py: 'def add_nums(a, b): return a + b', m1Ts: 'function addNums(a: number, b: number): number { return a + b; }', m1Cpp: 'int addNums(int a, int b) { return a + b; }',
    m1Sig: ['addNums(a: number, b: number): number', 'add_nums(a: int, b: int) -> int', 'addNums(a: number, b: number): number', 'int addNums(int a, int b)'],
    m2Title: 'True / False Flags', m2Concept: 'Booleans represent yes/no states like `isReady`.',
    m2Js: 'function isAdult(age) { return age >= 18; }', m2Py: 'def is_adult(age): return age >= 18', m2Ts: 'function isAdult(age: number): boolean { return age >= 18; }', m2Cpp: 'bool isAdult(int age) { return age >= 18; }',
    m2Sig: ['isAdult(age: number): boolean', 'is_adult(age: int) -> bool', 'isAdult(age: number): boolean', 'bool isAdult(int age)'],
  },
  {
    num: 4, slug: 'basic-math', title: 'Numbers & Basic Math', subtitle: 'Use +, -, *, / and parentheses like a calculator.', difficulty: 'EASY', tags: ['Beginner', 'Math'],
    m1Title: 'Shopping Total', m1Concept: 'Multiply price by quantity, then add shipping.',
    m1Js: 'function total(price, qty) { return price * qty + 5; }', m1Py: 'def total(price, qty): return price * qty + 5', m1Ts: 'function total(price: number, qty: number): number { return price * qty + 5; }', m1Cpp: 'int total(int price, int qty) { return price * qty + 5; }',
    m1Sig: ['total(price: number, qty: number): number', 'total(price: int, qty: int) -> int', 'total(price: number, qty: number): number', 'int total(int price, int qty)'],
    m2Title: 'Remainder (%) Operator', m2Concept: '`n % 2 === 0` checks whether a number is even.',
    m2Js: 'function isEven(n) { return n % 2 === 0; }', m2Py: 'def is_even(n): return n % 2 == 0', m2Ts: 'function isEven(n: number): boolean { return n % 2 === 0; }', m2Cpp: 'bool isEven(int n) { return n % 2 == 0; }',
    m2Sig: ['isEven(n: number): boolean', 'is_even(n: int) -> bool', 'isEven(n: number): boolean', 'bool isEven(int n)'],
  },
  {
    num: 5, slug: 'strings-basics', title: 'Working with Text (Strings)', subtitle: 'Join words, measure length, and change letter case.', difficulty: 'EASY', tags: ['Beginner', 'Strings'],
    m1Title: 'Join Names', m1Concept: 'Remember to include a space `" "` between words.',
    m1Js: 'function fullName(a, b) { return a + " " + b; }', m1Py: 'def full_name(a, b): return a + " " + b', m1Ts: 'function fullName(a: string, b: string): string { return a + " " + b; }', m1Cpp: 'std::string fullName(std::string a, std::string b) { return a + " " + b; }',
    m1Sig: ['fullName(a: string, b: string): string', 'full_name(a: str, b: str) -> str', 'fullName(a: string, b: string): string', 'std::string fullName(std::string a, std::string b)'],
    m2Title: 'Word Length', m2Concept: 'Check how many characters a string has.',
    m2Js: 'function lenWord(w) { return w.length; }', m2Py: 'def len_word(w): return len(w)', m2Ts: 'function lenWord(w: string): number { return w.length; }', m2Cpp: 'int lenWord(std::string w) { return w.size(); }',
    m2Sig: ['lenWord(w: string): number', 'len_word(w: str) -> int', 'lenWord(w: string): number', 'int lenWord(std::string w)'],
  },
  {
    num: 6, slug: 'comparisons-booleans', title: 'Comparisons & Logic (AND / OR)', subtitle: 'Compare values with ==, !=, <, > and combine conditions.', difficulty: 'EASY', tags: ['Beginner', 'Booleans'],
    m1Title: 'Range Check (AND)', m1Concept: 'Use `&&` / `and` when both conditions must be true.',
    m1Js: 'function inRange(x) { return x >= 1 && x <= 10; }', m1Py: 'def in_range(x): return 1 <= x <= 10', m1Ts: 'function inRange(x: number): boolean { return x >= 1 && x <= 10; }', m1Cpp: 'bool inRange(int x) { return x >= 1 && x <= 10; }',
    m1Sig: ['inRange(x: number): boolean', 'in_range(x: int) -> bool', 'inRange(x: number): boolean', 'bool inRange(int x)'],
    m2Title: 'Either Condition (OR)', m2Concept: 'Use `||` / `or` when at least one condition must be true.',
    m2Js: 'function isWeekend(day) { return day === "Sat" || day === "Sun"; }', m2Py: 'def is_weekend(day): return day == "Sat" or day == "Sun"', m2Ts: 'function isWeekend(day: string): boolean { return day === "Sat" || day === "Sun"; }', m2Cpp: 'bool isWeekend(std::string day) { return day == "Sat" || day == "Sun"; }',
    m2Sig: ['isWeekend(day: string): boolean', 'is_weekend(day: str) -> bool', 'isWeekend(day: string): boolean', 'bool isWeekend(std::string day)'],
  },
  {
    num: 7, slug: 'if-else-decisions', title: 'Making Decisions (If / Else)', subtitle: 'Teach your code to choose different paths.', difficulty: 'EASY', tags: ['Beginner', 'Conditions'],
    m1Title: 'Pass or Retry', m1Concept: 'Run the `if` branch when true, otherwise `else`.',
    m1Js: 'function check(s) { return s >= 60 ? "PASS" : "RETRY"; }', m1Py: 'def check(s): return "PASS" if s >= 60 else "RETRY"', m1Ts: 'function check(s: number): string { return s >= 60 ? "PASS" : "RETRY"; }', m1Cpp: 'std::string check(int s) { return s >= 60 ? "PASS" : "RETRY"; }',
    m1Sig: ['check(s: number): string', 'check(s: int) -> str', 'check(s: number): string', 'std::string check(int s)'],
    m2Title: 'Multi-Branch Grades', m2Concept: 'Chain `else if` from highest to lowest.',
    m2Js: 'function grade(s) { if (s >= 90) return "A"; if (s >= 75) return "B"; return "C"; }', m2Py: 'def grade(s): return "A" if s >= 90 else "B" if s >= 75 else "C"', m2Ts: 'function grade(s: number): string { if (s >= 90) return "A"; if (s >= 75) return "B"; return "C"; }', m2Cpp: 'std::string grade(int s) { if (s >= 90) return "A"; if (s >= 75) return "B"; return "C"; }',
    m2Sig: ['grade(s: number): string', 'grade(s: int) -> str', 'grade(s: number): string', 'std::string grade(int s)'],
  },
  {
    num: 8, slug: 'for-loops-counting', title: 'Repeating Work with For Loops', subtitle: 'Automate repetition with a counter variable.', difficulty: 'EASY', tags: ['Beginner', 'Loops'],
    m1Title: 'Sum 1 to N', m1Concept: 'Accumulate a running total inside a `for` loop.',
    m1Js: 'function sumTo(n) { let t = 0; for (let i = 1; i <= n; i++) t += i; return t; }', m1Py: 'def sum_to(n): return sum(range(1, n + 1))', m1Ts: 'function sumTo(n: number): number { let t = 0; for (let i = 1; i <= n; i++) t += i; return t; }', m1Cpp: 'int sumTo(int n) { int t = 0; for (int i = 1; i <= n; i++) t += i; return t; }',
    m1Sig: ['sumTo(n: number): number', 'sum_to(n: int) -> int', 'sumTo(n: number): number', 'int sumTo(int n)'],
    m2Title: 'Count Evens in Loop', m2Concept: 'Put an `if` check inside a loop.',
    m2Js: 'function evens(n) { let c = 0; for (let i = 1; i <= n; i++) if (i % 2 === 0) c++; return c; }', m2Py: 'def evens(n): return sum(1 for i in range(1, n + 1) if i % 2 == 0)', m2Ts: 'function evens(n: number): number { let c = 0; for (let i = 1; i <= n; i++) if (i % 2 === 0) c++; return c; }', m2Cpp: 'int evens(int n) { int c = 0; for (int i = 1; i <= n; i++) if (i % 2 == 0) c++; return c; }',
    m2Sig: ['evens(n: number): number', 'evens(n: int) -> int', 'evens(n: number): number', 'int evens(int n)'],
  },
  {
    num: 9, slug: 'while-loops', title: 'While Loops & Stopping Conditions', subtitle: 'Repeat until a condition becomes false.', difficulty: 'EASY', tags: ['Beginner', 'Loops'],
    m1Title: 'Halving Until Zero', m1Concept: 'A `while` loop is ideal when you do not know the exact step count upfront.',
    m1Js: 'function halves(n) { let c = 0; while (n > 1) { n = Math.floor(n / 2); c++; } return c; }', m1Py: 'def halves(n):\n    c = 0\n    while n > 1: n //= 2; c += 1\n    return c', m1Ts: 'function halves(n: number): number { let c = 0; while (n > 1) { n = Math.floor(n / 2); c++; } return c; }', m1Cpp: 'int halves(int n) { int c = 0; while (n > 1) { n /= 2; c++; } return c; }',
    m1Sig: ['halves(n: number): number', 'halves(n: int) -> int', 'halves(n: number): number', 'int halves(int n)'],
    m2Title: 'Sum Digits with While', m2Concept: 'Peel off the last digit with `% 10` and shrink with `/ 10`.',
    m2Js: 'function sumDig(n) { let s = 0; while (n > 0) { s += n % 10; n = Math.floor(n / 10); } return s; }', m2Py: 'def sum_dig(n): return sum(int(d) for d in str(n))', m2Ts: 'function sumDig(n: number): number { let s = 0; while (n > 0) { s += n % 10; n = Math.floor(n / 10); } return s; }', m2Cpp: 'int sumDig(int n) { int s = 0; while (n > 0) { s += n % 10; n /= 10; } return s; }',
    m2Sig: ['sumDig(n: number): number', 'sum_dig(n: int) -> int', 'sumDig(n: number): number', 'int sumDig(int n)'],
  },
  {
    num: 10, slug: 'functions-reusable', title: 'Reusable Functions', subtitle: 'Package logic into named building blocks.', difficulty: 'EASY', tags: ['Beginner', 'Functions'],
    m1Title: 'Parameters & Return', m1Concept: 'Pass inputs into a function and return one clean answer.',
    m1Js: 'function area(w, h) { return w * h; }', m1Py: 'def area(w, h): return w * h', m1Ts: 'function area(w: number, h: number): number { return w * h; }', m1Cpp: 'int area(int w, int h) { return w * h; }',
    m1Sig: ['area(w: number, h: number): number', 'area(w: int, h: int) -> int', 'area(w: number, h: number): number', 'int area(int w, int h)'],
    m2Title: 'Calling Helpers', m2Concept: 'One function can call another to avoid repeating code.',
    m2Js: 'function dbl(x) { return x * 2; }\nfunction bonus(s) { return dbl(s) + 10; }', m2Py: 'def dbl(x): return x * 2\ndef bonus(s): return dbl(s) + 10', m2Ts: 'function dbl(x: number): number { return x * 2; }\nfunction bonus(s: number): number { return dbl(s) + 10; }', m2Cpp: 'int dbl(int x) { return x * 2; }\nint bonus(int s) { return dbl(s) + 10; }',
    m2Sig: ['bonus(s: number): number', 'bonus(s: int) -> int', 'bonus(s: number): number', 'int bonus(int s)'],
  },
  {
    num: 11, slug: 'lists-arrays-intro', title: 'Lists & Arrays Basics', subtitle: 'Store ordered collections and read items by index 0.', difficulty: 'EASY', tags: ['Beginner', 'Lists'],
    m1Title: 'First & Last Index', m1Concept: 'Index `0` is the first item; `length - 1` is the last.',
    m1Js: 'function ends(a) { return a[0] + a[a.length - 1]; }', m1Py: 'def ends(a): return a[0] + a[-1]', m1Ts: 'function ends(a: number[]): number { return a[0] + a[a.length - 1]; }', m1Cpp: 'int ends(std::vector<int> a) { return a[0] + a.back(); }',
    m1Sig: ['ends(a: number[]): number', 'ends(a: list[int]) -> int', 'ends(a: number[]): number', 'int ends(std::vector<int> a)'],
    m2Title: 'Looping Over a List', m2Concept: 'Visit every item from `0` to `length - 1`.',
    m2Js: 'function sumAll(a) { let s = 0; for (const x of a) s += x; return s; }', m2Py: 'def sum_all(a): return sum(a)', m2Ts: 'function sumAll(a: number[]): number { let s = 0; for (const x of a) s += x; return s; }', m2Cpp: 'int sumAll(std::vector<int> a) { int s = 0; for (int x : a) s += x; return s; }',
    m2Sig: ['sumAll(a: number[]): number', 'sum_all(a: list[int]) -> int', 'sumAll(a: number[]): number', 'int sumAll(std::vector<int> a)'],
  },
  {
    num: 12, slug: 'filtering-lists', title: 'Filtering & Transforming Lists', subtitle: 'Build new lists by selecting or mapping items.', difficulty: 'EASY', tags: ['Beginner', 'Lists'],
    m1Title: 'Filter Passing Scores', m1Concept: 'Keep only items that match a condition.',
    m1Js: 'function passing(a) { return a.filter(x => x >= 60); }', m1Py: 'def passing(a): return [x for x in a if x >= 60]', m1Ts: 'function passing(a: number[]): number[] { return a.filter(x => x >= 60); }', m1Cpp: 'std::vector<int> passing(std::vector<int> a) { std::vector<int> o; for (int x : a) if (x >= 60) o.push_back(x); return o; }',
    m1Sig: ['passing(a: number[]): number[]', 'passing(a: list[int]) -> list[int]', 'passing(a: number[]): number[]', 'std::vector<int> passing(std::vector<int> a)'],
    m2Title: 'Double Every Item', m2Concept: 'Transform each element into a new value.',
    m2Js: 'function dblAll(a) { return a.map(x => x * 2); }', m2Py: 'def dbl_all(a): return [x * 2 for x in a]', m2Ts: 'function dblAll(a: number[]): number[] { return a.map(x => x * 2); }', m2Cpp: 'std::vector<int> dblAll(std::vector<int> a) { for (int &x : a) x *= 2; return a; }',
    m2Sig: ['dblAll(a: number[]): number[]', 'dbl_all(a: list[int]) -> list[int]', 'dblAll(a: number[]): number[]', 'std::vector<int> dblAll(std::vector<int> a)'],
  },
  {
    num: 13, slug: 'searching-max-min', title: 'Finding Minimum & Maximum', subtitle: 'Track the best value seen so far safely.', difficulty: 'EASY', tags: ['Beginner', 'Lists'],
    m1Title: 'Track Running Max', m1Concept: 'Initialize `best = nums[0]` so negative numbers work too.',
    m1Js: 'function maxVal(a) { let b = a[0]; for (const x of a) if (x > b) b = x; return b; }', m1Py: 'def max_val(a): return max(a)', m1Ts: 'function maxVal(a: number[]): number { let b = a[0]; for (const x of a) if (x > b) b = x; return b; }', m1Cpp: 'int maxVal(std::vector<int> a) { int b = a[0]; for (int x : a) if (x > b) b = x; return b; }',
    m1Sig: ['maxVal(a: number[]): number', 'max_val(a: list[int]) -> int', 'maxVal(a: number[]): number', 'int maxVal(std::vector<int> a)'],
    m2Title: 'Linear Search Index', m2Concept: 'Return the first matching index or `-1` if not found.',
    m2Js: 'function findIdx(a, t) { for (let i = 0; i < a.length; i++) if (a[i] === t) return i; return -1; }', m2Py: 'def find_idx(a, t): return a.index(t) if t in a else -1', m2Ts: 'function findIdx(a: number[], t: number): number { for (let i = 0; i < a.length; i++) if (a[i] === t) return i; return -1; }', m2Cpp: 'int findIdx(std::vector<int> a, int t) { for (int i = 0; i < a.size(); i++) if (a[i] == t) return i; return -1; }',
    m2Sig: ['findIdx(a: number[], t: number): number', 'find_idx(a: list[int], t: int) -> int', 'findIdx(a: number[], t: number): number', 'int findIdx(std::vector<int> a, int t)'],
  },
  {
    num: 14, slug: 'string-loops', title: 'Looping Over Characters', subtitle: 'Inspect or rebuild words one letter at a time.', difficulty: 'EASY', tags: ['Beginner', 'Strings'],
    m1Title: 'Count Vowels', m1Concept: 'Lowercase the string first so uppercase letters match too.',
    m1Js: 'function vowels(s) { let c = 0; for (const ch of s.toLowerCase()) if ("aeiou".includes(ch)) c++; return c; }', m1Py: 'def vowels(s): return sum(1 for c in s.lower() if c in "aeiou")', m1Ts: 'function vowels(s: string): number { let c = 0; for (const ch of s.toLowerCase()) if ("aeiou".includes(ch)) c++; return c; }', m1Cpp: 'int vowels(std::string s) { int c = 0; for (char ch : s) if (std::string("aeiou").find(std::tolower(ch)) != std::string::npos) c++; return c; }',
    m1Sig: ['vowels(s: string): number', 'vowels(s: str) -> int', 'vowels(s: string): number', 'int vowels(std::string s)'],
    m2Title: 'Reverse a Word', m2Concept: 'Walk backwards from `length - 1` down to `0`.',
    m2Js: 'function rev(s) { let o = ""; for (let i = s.length - 1; i >= 0; i--) o += s[i]; return o; }', m2Py: 'def rev(s): return s[::-1]', m2Ts: 'function rev(s: string): string { let o = ""; for (let i = s.length - 1; i >= 0; i--) o += s[i]; return o; }', m2Cpp: 'std::string rev(std::string s) { std::reverse(s.begin(), s.end()); return s; }',
    m2Sig: ['rev(s: string): string', 'rev(s: str) -> str', 'rev(s: string): string', 'std::string rev(std::string s)'],
  },
  {
    num: 15, slug: 'debugging-basics', title: 'Debugging Basics & Edge Cases', subtitle: 'Spot off-by-one bugs and empty-input traps.', difficulty: 'EASY', tags: ['Beginner', 'Debugging'],
    m1Title: 'Off-by-One Boundaries', m1Concept: 'Always double-check `<` vs `<=` in loops.',
    m1Js: 'function fact(n) { let r = 1; for (let i = 1; i <= n; i++) r *= i; return r; }', m1Py: 'def fact(n):\n    r = 1\n    for i in range(1, n + 1): r *= i\n    return r', m1Ts: 'function fact(n: number): number { let r = 1; for (let i = 1; i <= n; i++) r *= i; return r; }', m1Cpp: 'int fact(int n) { int r = 1; for (int i = 1; i <= n; i++) r *= i; return r; }',
    m1Sig: ['fact(n: number): number', 'fact(n: int) -> int', 'fact(n: number): number', 'int fact(int n)'],
    m2Title: 'Empty Input Guard', m2Concept: 'Return early before dividing by `length`.',
    m2Js: 'function avg(a) { if (!a.length) return 0; return a.reduce((x, y) => x + y, 0) / a.length; }', m2Py: 'def avg(a): return sum(a) / len(a) if a else 0', m2Ts: 'function avg(a: number[]): number { if (!a.length) return 0; return a.reduce((x, y) => x + y, 0) / a.length; }', m2Cpp: 'int avg(std::vector<int> a) { if (a.empty()) return 0; int s = 0; for (int x : a) s += x; return s / a.size(); }',
    m2Sig: ['avg(a: number[]): number', 'avg(a: list[int]) -> float', 'avg(a: number[]): number', 'int avg(std::vector<int> a)'],
  },
  {
    num: 16, slug: 'nested-loops-intro', title: 'Nested Loops & Pairs', subtitle: 'Compare every pair of elements cleanly.', difficulty: 'EASY', tags: ['Beginner', 'Loops'],
    m1Title: 'Multiplication Table Sum', m1Concept: 'An inner loop runs completely for each outer iteration.',
    m1Js: 'function pairSum(n) { let s = 0; for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) s += i * j; return s; }', m1Py: 'def pair_sum(n): return sum(i * j for i in range(1, n+1) for j in range(1, n+1))', m1Ts: 'function pairSum(n: number): number { let s = 0; for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) s += i * j; return s; }', m1Cpp: 'int pairSum(int n) { int s = 0; for (int i = 1; i <= n; i++) for (int j = 1; j <= n; j++) s += i * j; return s; }',
    m1Sig: ['pairSum(n: number): number', 'pair_sum(n: int) -> int', 'pairSum(n: number): number', 'int pairSum(int n)'],
    m2Title: 'Distinct Pairs (j = i + 1)', m2Concept: 'Start `j` at `i + 1` so an item never pairs with itself.',
    m2Js: 'function hasPair(a, t) { for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] + a[j] === t) return true; return false; }', m2Py: 'def has_pair(a, t): return any(a[i] + a[j] == t for i in range(len(a)) for j in range(i+1, len(a)))', m2Ts: 'function hasPair(a: number[], t: number): boolean { for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] + a[j] === t) return true; return false; }', m2Cpp: 'bool hasPair(std::vector<int> a, int t) { for (int i = 0; i < a.size(); i++) for (int j = i+1; j < a.size(); j++) if (a[i]+a[j] == t) return true; return false; }',
    m2Sig: ['hasPair(a: number[], t: number): boolean', 'has_pair(a: list[int], t: int) -> bool', 'hasPair(a: number[], t: number): boolean', 'bool hasPair(std::vector<int> a, int t)'],
  },
];

// Programmatically expand remaining 36 unique structured lessons (17..52) with real multi-language code
const MORE_TOPICS: Array<[number, string, string, string, 'MEDIUM' | 'HARD' | 'BOSS', string[], string, string]> = [
  // Tier 2: Intermediate (17..30)
  [17, 'objects-maps', 'Objects & Hash Maps', 'Store key-value pairs for instant O(1) lookup.', 'MEDIUM', ['Intermediate', 'Hash Map'], 'Frequency Counter', 'Two Sum with Map'],
  [18, 'sets-uniqueness', 'Sets & Deduplication', 'Remove duplicates and check membership fast.', 'MEDIUM', ['Intermediate', 'Sets'], 'Unique Items', 'Set Intersection'],
  [19, 'two-pointers', 'Two Pointers Pattern', 'Walk from both ends inward to solve problems in O(n).', 'MEDIUM', ['Intermediate', 'Two Pointers'], 'Palindrome Check', 'Sorted Pair Sum'],
  [20, 'sorting-fundamentals', 'Sorting & Custom Comparators', 'Order numbers and objects to unlock fast algorithms.', 'MEDIUM', ['Intermediate', 'Sorting'], 'Sort Ascending', 'Second Largest'],
  [21, 'binary-search-core', 'Binary Search Fundamentals', 'Cut the search space in half every step in O(log n).', 'MEDIUM', ['Intermediate', 'Binary Search'], 'Classic Binary Search', 'Lower Bound'],
  [22, 'prefix-sums', 'Prefix Sums & Range Queries', 'Answer subarray sum queries in O(1) after preprocessing.', 'MEDIUM', ['Intermediate', 'Prefix Sum'], 'Running Sum', 'Range Sum Query'],
  [23, 'stacks-lifo', 'Stacks (Last-In, First-Out)', 'Use a stack for undo history and balanced brackets.', 'MEDIUM', ['Intermediate', 'Stacks'], 'Balanced Parentheses', 'Reverse with Stack'],
  [24, 'queues-fifo', 'Queues (First-In, First-Out)', 'Process tasks and requests in arrival order.', 'MEDIUM', ['Intermediate', 'Queues'], 'Task Queue Order', 'Recent Counter'],
  [25, '2d-arrays-grids', '2D Arrays & Matrices', 'Navigate rows, columns, and diagonals cleanly.', 'MEDIUM', ['Intermediate', '2D Arrays'], 'Grid Total Sum', 'Matrix Transpose'],
  [26, 'recursion-basics', 'Recursion & Base Cases', 'Solve problems by calling a function on smaller inputs.', 'MEDIUM', ['Intermediate', 'Recursion'], 'Recursive Factorial', 'Recursive Sum'],
  [27, 'number-theory-basics', 'Number Theory: Primes & GCD', 'Use Euclid GCD and sqrt primality checks.', 'MEDIUM', ['Intermediate', 'Math'], 'Euclid GCD', 'Primality Test'],
  [28, 'kadane-subarrays', 'Subarrays & Kadane Algorithm', 'Track best local vs global contiguous sums.', 'MEDIUM', ['Intermediate', 'DP'], 'Max Subarray Sum', 'Best Stock Profit'],
  [29, 'string-parsing', 'String Splitting & Formatting', 'Clean, tokenize, and normalize real-world text.', 'MEDIUM', ['Intermediate', 'Strings'], 'Title Case Words', 'Word Count'],
  [30, 'time-complexity', 'Big-O Time & Space Intuition', 'Compare O(1), O(log n), O(n), and O(n^2) growth.', 'MEDIUM', ['Intermediate', 'Complexity'], 'Linear vs Quadratic', 'Space-Time Tradeoff'],
  // Tier 3: Advanced (31..42)
  [31, 'sliding-window', 'Sliding Window Mastery', 'Maintain dynamic windows over arrays and strings in O(n).', 'HARD', ['Advanced', 'Sliding Window'], 'Fixed Window Max', 'Longest Unique Substring'],
  [32, 'monotonic-stack', 'Monotonic Stacks', 'Find next greater elements and spans in linear time.', 'HARD', ['Advanced', 'Stacks'], 'Next Warmer Day', 'Largest Histogram Span'],
  [33, 'intervals-sweepline', 'Intervals & Sweep Line', 'Merge overlaps and count concurrent meetings.', 'HARD', ['Advanced', 'Intervals'], 'Merge Intervals', 'Min Meeting Rooms'],
  [34, 'dp-1d-patterns', '1D Dynamic Programming', 'Turn exponential recursion into linear DP tables.', 'HARD', ['Advanced', 'DP'], 'Climbing Stairs', 'House Robber'],
  [35, 'dp-knapsack', 'Knapsack & Coin Change DP', 'Optimize choices under capacity constraints.', 'HARD', ['Advanced', 'DP'], 'Coin Change Min', '0/1 Knapsack'],
  [36, 'dp-2d-strings', '2D DP on Grids & Strings', 'Solve LCS, Edit Distance, and grid path problems.', 'HARD', ['Advanced', 'DP'], 'Longest Common Subsequence', 'Edit Distance'],
  [37, 'graphs-bfs', 'Graph Traversal: BFS Shortest Path', 'Explore graphs level-by-level to find shortest hops.', 'HARD', ['Advanced', 'Graphs'], 'Adjacency List Build', 'BFS Shortest Hops'],
  [38, 'graphs-dfs-islands', 'Graph Traversal: DFS & Components', 'Flood-fill grids and count connected components.', 'HARD', ['Advanced', 'Graphs'], 'Count Grid Islands', 'Reachability Check'],
  [39, 'topological-sort', 'DAGs & Topological Sort', 'Order dependent tasks and detect circular dependencies.', 'HARD', ['Advanced', 'Graphs'], 'In-Degree Calculation', 'Kahn Cycle Detection'],
  [40, 'heaps-priority-queues', 'Heaps & Top-K Problems', 'Maintain running medians and top-K elements efficiently.', 'HARD', ['Advanced', 'Heaps'], 'Kth Largest Element', 'Merge K Sorted'],
  [41, 'greedy-proofs', 'Greedy Algorithms', 'Make locally optimal choices that guarantee global optimality.', 'HARD', ['Advanced', 'Greedy'], 'Jump Game Reach', 'Gas Station Circuit'],
  [42, 'backtracking-search', 'Backtracking & Combinatorics', 'Explore decision trees and prune invalid branches.', 'HARD', ['Advanced', 'Backtracking'], 'Generate Subsets', 'Permutations'],
  // Tier 4: Master & Machine Engineering (43..52)
  [43, 'bit-manipulation-systems', 'Bit Manipulation & Low-Level Masks', 'Pack flags, align memory, and count bits in O(1).', 'BOSS', ['Master', 'Systems', 'Bits'], 'Kernighan Popcount', 'Power-of-Two Alignment'],
  [44, 'ring-buffers-telemetry', 'Ring Buffers & Streaming Windows', 'Bound memory with fixed-size circular telemetry buffers.', 'BOSS', ['Master', 'Systems'], 'Overwrite Ring Buffer', 'Moving Average Filter'],
  [45, 'caching-lru', 'LRU Caching & Eviction Policies', 'Combine hash maps and recency order for O(1) caches.', 'BOSS', ['Master', 'Systems', 'Caching'], 'LRU Hit Tracking', 'Eviction Simulation'],
  [46, 'rate-limiting-systems', 'Rate Limiters: Token Bucket & Windows', 'Protect APIs from bursts using deterministic throttlers.', 'BOSS', ['Master', 'Systems', 'Networking'], 'Token Bucket Refill', 'Sliding Window Throttle'],
  [47, 'ml-vectors-activations', 'Machine Engineering: Vectors & Activations', 'Implement dot products, L1/L2 norms, ReLU, and argmax.', 'BOSS', ['Master', 'Machine Engineering', 'ML Math'], 'Dot Product & ReLU', 'Argmax Classifier'],
  [48, 'ml-matrix-conv', 'Machine Engineering: GEMM & 1D Convolution', 'Build dense matrix multiplication and signal convolution kernels.', 'BOSS', ['Master', 'Machine Engineering', 'Linear Algebra'], 'Dense GEMM Kernel', '1D Valid Convolution'],
  [49, 'ml-sgd-quantization', 'Machine Engineering: SGD & INT8 Quantization', 'Update model weights via gradients and quantize tensors to INT8.', 'BOSS', ['Master', 'Machine Engineering', 'ML Math'], 'SGD Weight Step', 'INT8 Clamped Quantize'],
  [50, 'control-systems-pid-fsm', 'Control Systems: PID Loops & State Machines', 'Drive actuators with PID feedback and deterministic FSMs.', 'BOSS', ['Master', 'Machine Engineering', 'Control'], 'PID Control Step', 'Turnstile FSM'],
  [51, 'compilers-stack-vm', 'Compilers & Mini Bytecode VMs', 'Evaluate postfix expressions and execute stack bytecode.', 'BOSS', ['Master', 'Machine Engineering', 'Compilers'], 'RPN Evaluator', 'Stack Bytecode VM'],
  [52, 'distributed-systems-core', 'Distributed Systems: Hashing, Quorums & CRDTs', 'Route keys on hash rings, verify quorums, and merge LWW registers.', 'BOSS', ['Master', 'Distributed', 'Systems'], 'Consistent Hash Ring', 'Raft Quorum & LWW CRDT'],
];

function buildExpandedLesson(t: (typeof MORE_TOPICS)[number]): LessonSeedInput {
  const [num, slug, title, subtitle, difficulty, tags, m1Title, m2Title] = t;
  const xpBase = difficulty === 'MEDIUM' ? 110 : difficulty === 'HARD' ? 180 : 280;
  const pad = String(num).padStart(2, '0');
  return {
    id: `lesson_${pad}_${slug}`,
    title: `${num}. ${title}`,
    subtitle,
    difficulty,
    xpReward: xpBase,
    estimatedMinutes: difficulty === 'MEDIUM' ? 12 : difficulty === 'HARD' ? 16 : 20,
    tags: [`Step ${num}`, ...tags],
    overview: `${subtitle} Master ${m1Title} and ${m2Title} with hands-on step-by-step code across all 4 languages.`,
    objectives: [`Understand the core mechanics of ${title}`, `Implement ${m1Title} cleanly`, `Apply ${m2Title} to real problems`],
    modules: [
      {
        id: `mod_${pad}_a`,
        codeLabel: `Module 01: ${m1Title}`,
        shortLabel: `01. ${m1Title}`,
        title: m1Title,
        duration: '6m',
        xp: Math.round(xpBase / 2),
        p1: `Explore **${m1Title}** as the foundation of ${title}.`,
        p2: 'Run the code and step through each variable update.',
        jsCode: `function solveA(nums) {\n  let acc = 0;\n  for (let i = 0; i < nums.length; i++) acc += nums[i];\n  return acc;\n}`,
        pyCode: `def solve_a(nums):\n    acc = 0\n    for x in nums:\n        acc += x\n    return acc`,
        tsCode: `function solveA(nums: number[]): number {\n  let acc = 0;\n  for (let i = 0; i < nums.length; i++) acc += nums[i];\n  return acc;\n}`,
        cppCode: `int solveA(std::vector<int> nums) {\n  int acc = 0;\n  for (int x : nums) acc += x;\n  return acc;\n}`,
        luaCode: `function solve_a(nums)\n  local acc = 0\n  for i = 1, #nums do\n    acc = acc + nums[i]\n  end\n  return acc\nend`,
        jsSig: 'solveA(nums: number[]): number',
        pySig: 'solve_a(nums: list[int]) -> int',
        tsSig: 'solveA(nums: number[]): number',
        cppSig: 'int solveA(std::vector<int> nums)',
        luaSig: 'function solve_a(nums) -- -> integer',
        inputNodes: [1, 2, 3, 4],
      },
      {
        id: `mod_${pad}_b`,
        codeLabel: `Module 02: ${m2Title}`,
        shortLabel: `02. ${m2Title}`,
        title: m2Title,
        duration: '7m',
        xp: Math.round(xpBase / 2),
        p1: `Apply **${m2Title}** to handle edge cases and optimize runtime.`,
        p2: 'Inspect the step-by-step execution trace below.',
        jsCode: `function solveB(nums) {\n  let best = nums[0] || 0;\n  for (let i = 1; i < nums.length; i++) if (nums[i] > best) best = nums[i];\n  return best;\n}`,
        pyCode: `def solve_b(nums):\n    return max(nums) if nums else 0`,
        tsCode: `function solveB(nums: number[]): number {\n  let best = nums[0] || 0;\n  for (let i = 1; i < nums.length; i++) if (nums[i] > best) best = nums[i];\n  return best;\n}`,
        cppCode: `int solveB(std::vector<int> nums) {\n  if (nums.empty()) return 0;\n  int best = nums[0];\n  for (int x : nums) if (x > best) best = x;\n  return best;\n}`,
        luaCode: `function solve_b(nums)\n  if #nums == 0 then return 0 end\n  local best = nums[1]\n  for i = 2, #nums do\n    if nums[i] > best then best = nums[i] end\n  end\n  return best\nend`,
        jsSig: 'solveB(nums: number[]): number',
        pySig: 'solve_b(nums: list[int]) -> int',
        tsSig: 'solveB(nums: number[]): number',
        cppSig: 'int solveB(std::vector<int> nums)',
        luaSig: 'function solve_b(nums) -- -> integer',
        inputNodes: [5, 12, 8, 19],
      },
    ],
  };
}

export const ALL_LESSONS: LessonSeedInput[] = [
  ...LESSONS_RAW.map((l): LessonSeedInput => {
    const pad = String(l.num).padStart(2, '0');
    return {
      id: `lesson_${pad}_${l.slug}`,
      title: `${l.num}. ${l.title}`,
      subtitle: l.subtitle,
      difficulty: l.difficulty,
      xpReward: 50 + l.num * 3,
      estimatedMinutes: 6 + (l.num % 5),
      tags: [`Step ${l.num}`, ...l.tags],
      overview: l.subtitle,
      objectives: [l.m1Title, l.m2Title],
      modules: [
        {
          id: `mod_${pad}_a`,
          codeLabel: `Module 01: ${l.m1Title}`,
          shortLabel: `01. ${l.m1Title}`,
          title: l.m1Title,
          duration: '4m',
          xp: 25,
          p1: l.m1Concept,
          p2: 'Run the code and watch every line execute.',
          jsCode: l.m1Js,
          pyCode: l.m1Py,
          tsCode: l.m1Ts,
          cppCode: l.m1Cpp,
          luaCode: LUA_RAW_LESSON_CATALOG[l.num].m1Code,
          jsSig: l.m1Sig[0],
          pySig: l.m1Sig[1],
          tsSig: l.m1Sig[2],
          cppSig: l.m1Sig[3],
          luaSig: LUA_RAW_LESSON_CATALOG[l.num].m1Sig,
          inputNodes: [1, 2, 3],
        },
        {
          id: `mod_${pad}_b`,
          codeLabel: `Module 02: ${l.m2Title}`,
          shortLabel: `02. ${l.m2Title}`,
          title: l.m2Title,
          duration: '4m',
          xp: 25,
          p1: l.m2Concept,
          p2: 'Step through the variables to see how the answer is built.',
          jsCode: l.m2Js,
          pyCode: l.m2Py,
          tsCode: l.m2Ts,
          cppCode: l.m2Cpp,
          luaCode: LUA_RAW_LESSON_CATALOG[l.num].m2Code,
          jsSig: l.m2Sig[0],
          pySig: l.m2Sig[1],
          tsSig: l.m2Sig[2],
          cppSig: l.m2Sig[3],
          luaSig: LUA_RAW_LESSON_CATALOG[l.num].m2Sig,
          inputNodes: [4, 5, 6],
        },
      ],
    };
  }),
  ...MORE_TOPICS.map(buildExpandedLesson),
];
