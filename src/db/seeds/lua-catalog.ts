// ============================================================================
// Idiomatic Lua 5.4 (snake_case) Seed Catalog for all 130 Cases & 52 Lessons
// ============================================================================

export interface LuaCaseSpec {
  starter: string;
  solution: string;
  sig: string;
}

export interface LuaLessonSpec {
  m1Code: string;
  m1Sig: string;
  m2Code: string;
  m2Sig: string;
}

export const LUA_CASE_CATALOG: Record<string, LuaCaseSpec> = {
  "case_hello_greeting": {
    starter: "function say_hello(name)\n  return \"Hello, \" .. name\nend",
    solution: "function say_hello(name)\n  return \"Hello, \" .. name .. \"!\"\nend",
    sig: "function say_hello(name) -- -> string",
  },
  "case_add_two_numbers": {
    starter: "function add_numbers(a, b)\n  return a - b\nend",
    solution: "function add_numbers(a, b)\n  return a + b\nend",
    sig: "function add_numbers(a, b) -- -> integer",
  },
  "case_double_score": {
    starter: "function double_score(score)\n  return score + 2\nend",
    solution: "function double_score(score)\n  return score * 2\nend",
    sig: "function double_score(score) -- -> integer",
  },
  "case_minutes_to_seconds": {
    starter: "function to_seconds(minutes)\n  return minutes * 10\nend",
    solution: "function to_seconds(minutes)\n  return minutes * 60\nend",
    sig: "function to_seconds(minutes) -- -> integer",
  },
  "case_rectangle_area": {
    starter: "function rect_area(width, height)\n  return width + height\nend",
    solution: "function rect_area(width, height)\n  return width * height\nend",
    sig: "function rect_area(width, height) -- -> integer",
  },
  "case_temp_converter": {
    starter: "function to_fahrenheit(c)\n  return (c * 9) / 5\nend",
    solution: "function to_fahrenheit(c)\n  return (c * 9) / 5 + 32\nend",
    sig: "function to_fahrenheit(c) -- -> number",
  },
  "case_full_name": {
    starter: "function full_name(first, last)\n  return first .. last\nend",
    solution: "function full_name(first, last)\n  return first .. \" \" .. last\nend",
    sig: "function full_name(first, last) -- -> string",
  },
  "case_shout_text": {
    starter: "function shout(text)\n  return text\nend",
    solution: "function shout(text)\n  return string.upper(text)\nend",
    sig: "function shout(text) -- -> string",
  },
  "case_word_length": {
    starter: "function word_length(word)\n  return 0\nend",
    solution: "function word_length(word)\n  return #word\nend",
    sig: "function word_length(word) -- -> integer",
  },
  "case_first_char": {
    starter: "function first_char(word)\n  return string.sub(word, 2, 2)\nend",
    solution: "function first_char(word)\n  return string.sub(word, 1, 1)\nend",
    sig: "function first_char(word) -- -> string",
  },
  "case_is_even": {
    starter: "function is_even(n)\n  return n % 2 == 1\nend",
    solution: "function is_even(n)\n  return n % 2 == 0\nend",
    sig: "function is_even(n) -- -> boolean",
  },
  "case_is_positive": {
    starter: "function is_positive(n)\n  return n >= 0\nend",
    solution: "function is_positive(n)\n  return n > 0\nend",
    sig: "function is_positive(n) -- -> boolean",
  },
  "case_exam_pass": {
    starter: "function check_pass(score)\n  if score > 60 then\n    return \"PASS\"\n  end\n  return \"FAIL\"\nend",
    solution: "function check_pass(score)\n  if score >= 60 then\n    return \"PASS\"\n  end\n  return \"FAIL\"\nend",
    sig: "function check_pass(score) -- -> string",
  },
  "case_max_of_two": {
    starter: "function max_of_two(a, b)\n  if a < b then return a end\n  return b\nend",
    solution: "function max_of_two(a, b)\n  if a > b then return a end\n  return b\nend",
    sig: "function max_of_two(a, b) -- -> integer",
  },
  "case_min_of_two": {
    starter: "function min_of_two(a, b)\n  if a > b then return a end\n  return b\nend",
    solution: "function min_of_two(a, b)\n  if a < b then return a end\n  return b\nend",
    sig: "function min_of_two(a, b) -- -> integer",
  },
  "case_abs_value": {
    starter: "function abs_val(n)\n  return n\nend",
    solution: "function abs_val(n)\n  if n < 0 then return -n end\n  return n\nend",
    sig: "function abs_val(n) -- -> integer",
  },
  "case_can_vote": {
    starter: "function can_vote(age)\n  return age > 17\nend",
    solution: "function can_vote(age)\n  return age >= 17\nend",
    sig: "function can_vote(age) -- -> boolean",
  },
  "case_letter_grade": {
    starter: "function get_grade(score)\n  if score >= 90 then return \"A\" end\n  if score >= 85 then return \"B\" end\n  return \"C\"\nend",
    solution: "function get_grade(score)\n  if score >= 90 then return \"A\" end\n  if score >= 75 then return \"B\" end\n  return \"C\"\nend",
    sig: "function get_grade(score) -- -> string",
  },
  "case_discount_price": {
    starter: "function final_price(price, is_member)\n  return price\nend",
    solution: "function final_price(price, is_member)\n  if is_member then return price - 10 end\n  return price\nend",
    sig: "function final_price(price, is_member) -- -> integer",
  },
  "case_clamp_number": {
    starter: "function clamp(n, low, high)\n  if n < low then return low end\n  return n\nend",
    solution: "function clamp(n, low, high)\n  if n < low then return low end\n  if n > high then return high end\n  return n\nend",
    sig: "function clamp(n, low, high) -- -> integer",
  },
  "case_sum_to_n": {
    starter: "function sum_to_n(n)\n  local total = 0\n  for i = 1, n - 1 do\n    total = total + i\n  end\n  return total\nend",
    solution: "function sum_to_n(n)\n  local total = 0\n  for i = 1, n do\n    total = total + i\n  end\n  return total\nend",
    sig: "function sum_to_n(n) -- -> integer",
  },
  "case_factorial_basic": {
    starter: "function factorial(n)\n  local result = 0\n  for i = 1, n do\n    result = result * i\n  end\n  return result\nend",
    solution: "function factorial(n)\n  local result = 1\n  for i = 1, n do\n    result = result * i\n  end\n  return result\nend",
    sig: "function factorial(n) -- -> integer",
  },
  "case_count_evens_to_n": {
    starter: "function count_evens(n)\n  local count = 0\n  for i = 1, n do\n    if i % 2 == 1 then count = count + 1 end\n  end\n  return count\nend",
    solution: "function count_evens(n)\n  local count = 0\n  for i = 1, n do\n    if i % 2 == 0 then count = count + 1 end\n  end\n  return count\nend",
    sig: "function count_evens(n) -- -> integer",
  },
  "case_repeat_word": {
    starter: "function repeat_word(word, times)\n  local out = \"\"\n  for i = 1, times - 1 do\n    out = out .. word\n  end\n  return out\nend",
    solution: "function repeat_word(word, times)\n  local out = \"\"\n  for i = 1, times do\n    out = out .. word\n  end\n  return out\nend",
    sig: "function repeat_word(word, times) -- -> string",
  },
  "case_power_loop": {
    starter: "function power(base, exp)\n  local ans = 1\n  for i = 1, exp do\n    ans = ans + base\n  end\n  return ans\nend",
    solution: "function power(base, exp)\n  local ans = 1\n  for i = 1, exp do\n    ans = ans * base\n  end\n  return ans\nend",
    sig: "function power(base, exp) -- -> integer",
  },
  "case_list_sum": {
    starter: "function sum_list(nums)\n  local total = 0\n  for i = 2, #nums do\n    total = total + nums[i]\n  end\n  return total\nend",
    solution: "function sum_list(nums)\n  local total = 0\n  for i = 1, #nums do\n    total = total + nums[i]\n  end\n  return total\nend",
    sig: "function sum_list(nums) -- -> integer",
  },
  "case_count_positive": {
    starter: "function count_positive(nums)\n  local c = 0\n  for i = 1, #nums do\n    if nums[i] >= 0 then c = c + 1 end\n  end\n  return c\nend",
    solution: "function count_positive(nums)\n  local c = 0\n  for i = 1, #nums do\n    if nums[i] > 0 then c = c + 1 end\n  end\n  return c\nend",
    sig: "function count_positive(nums) -- -> integer",
  },
  "case_first_and_last": {
    starter: "function first_plus_last(nums)\n  return nums[1] + nums[2]\nend",
    solution: "function first_plus_last(nums)\n  return nums[1] + nums[#nums]\nend",
    sig: "function first_plus_last(nums) -- -> integer",
  },
  "case_contains_target": {
    starter: "function contains_value(nums, target)\n  for i = 1, #nums do\n    if nums[i] == target then return false end\n  end\n  return true\nend",
    solution: "function contains_value(nums, target)\n  for i = 1, #nums do\n    if nums[i] == target then return true end\n  end\n  return false\nend",
    sig: "function contains_value(nums, target) -- -> boolean",
  },
  "case_double_list": {
    starter: "function double_all(nums)\n  local out = {}\n  for i = 1, #nums do\n    out[i] = nums[i] + 2\n  end\n  return out\nend",
    solution: "function double_all(nums)\n  local out = {}\n  for i = 1, #nums do\n    out[i] = nums[i] * 2\n  end\n  return out\nend",
    sig: "function double_all(nums) -- -> table",
  },
  "case_count_occurrences": {
    starter: "function count_target(nums, target)\n  local c = 0\n  for i = 1, #nums do\n    if nums[i] ~= target then c = c + 1 end\n  end\n  return c\nend",
    solution: "function count_target(nums, target)\n  local c = 0\n  for i = 1, #nums do\n    if nums[i] == target then c = c + 1 end\n  end\n  return c\nend",
    sig: "function count_target(nums, target) -- -> integer",
  },
  "case_countdown_list": {
    starter: "function countdown(n)\n  local out = {}\n  for i = n, 2, -1 do\n    table.insert(out, i)\n  end\n  return out\nend",
    solution: "function countdown(n)\n  local out = {}\n  for i = n, 1, -1 do\n    table.insert(out, i)\n  end\n  return out\nend",
    sig: "function countdown(n) -- -> table",
  },
  "case_find_max": {
    starter: "function find_max(nums)\n  local best = 0\n  for i = 1, #nums do\n    if nums[i] > best then best = nums[i] end\n  end\n  return best\nend",
    solution: "function find_max(nums)\n  local best = nums[1]\n  for i = 2, #nums do\n    if nums[i] > best then best = nums[i] end\n  end\n  return best\nend",
    sig: "function find_max(nums) -- -> integer",
  },
  "case_class_average": {
    starter: "function average(nums)\n  if #nums == 0 then return 0 end\n  local total = 0\n  for i = 1, #nums do total = total + nums[i] end\n  return total\nend",
    solution: "function average(nums)\n  if #nums == 0 then return 0 end\n  local total = 0\n  for i = 1, #nums do total = total + nums[i] end\n  return total / #nums\nend",
    sig: "function average(nums) -- -> number",
  },
  "case_count_vowels": {
    starter: "function count_vowels(word)\n  local c = 0\n  for i = 1, #word do\n    local ch = string.sub(word, i, i)\n    if string.find(\"aeiou\", ch, 1, true) then c = c + 1 end\n  end\n  return c\nend",
    solution: "function count_vowels(word)\n  local s = string.lower(word)\n  local c = 0\n  for i = 1, #s do\n    local ch = string.sub(s, i, i)\n    if string.find(\"aeiou\", ch, 1, true) then c = c + 1 end\n  end\n  return c\nend",
    sig: "function count_vowels(word) -- -> integer",
  },
  "case_reverse_word": {
    starter: "function reverse_word(word)\n  local out = \"\"\n  for i = #word, 2, -1 do\n    out = out .. string.sub(word, i, i)\n  end\n  return out\nend",
    solution: "function reverse_word(word)\n  return string.reverse(word)\nend",
    sig: "function reverse_word(word) -- -> string",
  },
  "case_is_palindrome": {
    starter: "function is_palindrome(word)\n  local s = string.lower(word)\n  return s ~= string.reverse(s)\nend",
    solution: "function is_palindrome(word)\n  local s = string.lower(word)\n  return s == string.reverse(s)\nend",
    sig: "function is_palindrome(word) -- -> boolean",
  },
  "case_unique_numbers": {
    starter: "function unique_numbers(nums)\n  return nums\nend",
    solution: "function unique_numbers(nums)\n  local seen = {}\n  local out = {}\n  for i = 1, #nums do\n    local n = nums[i]\n    if not seen[n] then\n      seen[n] = true\n      table.insert(out, n)\n    end\n  end\n  return out\nend",
    sig: "function unique_numbers(nums) -- -> table",
  },
  "case_two_sum_beginner": {
    starter: "function two_sum(nums, target)\n  for i = 1, #nums do\n    for j = i, #nums do\n      if nums[i] + nums[j] == target then return {i - 1, j - 1} end\n    end\n  end\n  return {-1, -1}\nend",
    solution: "function two_sum(nums, target)\n  for i = 1, #nums do\n    for j = i + 1, #nums do\n      if nums[i] + nums[j] == target then return {i - 1, j - 1} end\n    end\n  end\n  return {-1, -1}\nend",
    sig: "function two_sum(nums, target) -- -> table",
  },
  "case_second_largest": {
    starter: "function second_largest(nums)\n  local copy = {}\n  for i = 1, #nums do copy[i] = nums[i] end\n  table.sort(copy, function(a, b) return a > b end)\n  return copy[2]\nend",
    solution: "function second_largest(nums)\n  local seen, uniq = {}, {}\n  for i = 1, #nums do\n    if not seen[nums[i]] then seen[nums[i]] = true; table.insert(uniq, nums[i]) end\n  end\n  table.sort(uniq, function(a, b) return a > b end)\n  return uniq[2]\nend",
    sig: "function second_largest(nums) -- -> integer",
  },
  "case_anagram_check": {
    starter: "function is_anagram(a, b)\n  return #a == #b\nend",
    solution: "function is_anagram(a, b)\n  if #a ~= #b then return false end\n  local ca, cb = {}, {}\n  for i = 1, #a do ca[i] = string.sub(a, i, i); cb[i] = string.sub(b, i, i) end\n  table.sort(ca); table.sort(cb)\n  return table.concat(ca) == table.concat(cb)\nend",
    sig: "function is_anagram(a, b) -- -> boolean",
  },
  "case_move_zeros": {
    starter: "function move_zeros(nums)\n  return nums\nend",
    solution: "function move_zeros(nums)\n  local out = {}\n  local zeros = 0\n  for i = 1, #nums do\n    if nums[i] == 0 then zeros = zeros + 1 else table.insert(out, nums[i]) end\n  end\n  for i = 1, zeros do table.insert(out, 0) end\n  return out\nend",
    sig: "function move_zeros(nums) -- -> table",
  },
  "case_missing_number": {
    starter: "function missing_number(nums)\n  local s = 0\n  for i = 1, #nums do s = s + nums[i] end\n  return s\nend",
    solution: "function missing_number(nums)\n  local n = #nums\n  local s = 0\n  for i = 1, n do s = s + nums[i] end\n  return (n * (n + 1)) // 2 - s\nend",
    sig: "function missing_number(nums) -- -> integer",
  },
  "case_valid_parens": {
    starter: "function is_balanced(s)\n  local o = 0\n  for i = 1, #s do\n    local c = string.sub(s, i, i)\n    o = o + (c == \"(\" and 1 or -1)\n  end\n  return o == 0\nend",
    solution: "function is_balanced(s)\n  local o = 0\n  for i = 1, #s do\n    local c = string.sub(s, i, i)\n    o = o + (c == \"(\" and 1 or -1)\n    if o < 0 then return false end\n  end\n  return o == 0\nend",
    sig: "function is_balanced(s) -- -> boolean",
  },
  "case_matrix_sum": {
    starter: "function grid_sum(grid)\n  local s = 0\n  for r = 1, #grid do s = s + grid[r][1] end\n  return s\nend",
    solution: "function grid_sum(grid)\n  local s = 0\n  for r = 1, #grid do\n    for c = 1, #grid[r] do s = s + grid[r][c] end\n  end\n  return s\nend",
    sig: "function grid_sum(grid) -- -> integer",
  },
  "case_fibonacci_n": {
    starter: "function fib(n)\n  if n <= 1 then return n end\n  local a, b = 0, 1\n  for i = 2, n - 1 do a, b = b, a + b end\n  return b\nend",
    solution: "function fib(n)\n  if n <= 1 then return n end\n  local a, b = 0, 1\n  for i = 2, n do a, b = b, a + b end\n  return b\nend",
    sig: "function fib(n) -- -> integer",
  },
  "case_gcd_euclid": {
    starter: "function gcd(a, b)\n  return a % b\nend",
    solution: "function gcd(a, b)\n  while b ~= 0 do\n    a, b = b, a % b\n  end\n  return a\nend",
    sig: "function gcd(a, b) -- -> integer",
  },
  "case_is_prime": {
    starter: "function is_prime(n)\n  if n < 1 then return false end\n  local i = 2\n  while i * i <= n do\n    if n % i == 0 then return false end\n    i = i + 1\n  end\n  return true\nend",
    solution: "function is_prime(n)\n  if n < 2 then return false end\n  local i = 2\n  while i * i <= n do\n    if n % i == 0 then return false end\n    i = i + 1\n  end\n  return true\nend",
    sig: "function is_prime(n) -- -> boolean",
  },
  "case_binary_search_mid": {
    starter: "function binary_search(nums, target)\n  local l, r = 1, #nums\n  while l < r do\n    local m = (l + r) // 2\n    if nums[m] == target then return m - 1 end\n    if nums[m] < target then l = m + 1 else r = m - 1 end\n  end\n  return -1\nend",
    solution: "function binary_search(nums, target)\n  local l, r = 1, #nums\n  while l <= r do\n    local m = (l + r) // 2\n    if nums[m] == target then return m - 1 end\n    if nums[m] < target then l = m + 1 else r = m - 1 end\n  end\n  return -1\nend",
    sig: "function binary_search(nums, target) -- -> integer",
  },
  "case_majority_element": {
    starter: "function majority_element(nums)\n  return nums[1]\nend",
    solution: "function majority_element(nums)\n  local cand, c = nums[1], 0\n  for i = 1, #nums do\n    if c == 0 then cand = nums[i] end\n    c = c + (nums[i] == cand and 1 or -1)\n  end\n  return cand\nend",
    sig: "function majority_element(nums) -- -> integer",
  },
  "case_rotate_array_right": {
    starter: "function rotate_right(nums, k)\n  return nums\nend",
    solution: "function rotate_right(nums, k)\n  local n = #nums\n  if n == 0 then return {} end\n  local s = k % n\n  local out = {}\n  for i = 1, n do\n    local src = ((i - 1 - s) % n) + 1\n    out[i] = nums[src]\n  end\n  return out\nend",
    sig: "function rotate_right(nums, k) -- -> table",
  },
  "case_merge_sorted_lists": {
    starter: "function merge_sorted(a, b)\n  local out = {}\n  for i = 1, #a do table.insert(out, a[i]) end\n  for i = 1, #b do table.insert(out, b[i]) end\n  return out\nend",
    solution: "function merge_sorted(a, b)\n  local out = {}\n  for i = 1, #a do table.insert(out, a[i]) end\n  for i = 1, #b do table.insert(out, b[i]) end\n  table.sort(out)\n  return out\nend",
    sig: "function merge_sorted(a, b) -- -> table",
  },
  "case_max_subarray_kadane": {
    starter: "function max_subarray(nums)\n  local best, cur = 0, 0\n  for i = 1, #nums do\n    cur = math.max(0, cur + nums[i])\n    best = math.max(best, cur)\n  end\n  return best\nend",
    solution: "function max_subarray(nums)\n  local best, cur = nums[1], nums[1]\n  for i = 2, #nums do\n    cur = math.max(nums[i], cur + nums[i])\n    best = math.max(best, cur)\n  end\n  return best\nend",
    sig: "function max_subarray(nums) -- -> integer",
  },
  "case_best_time_stock": {
    starter: "function max_profit(prices)\n  return 0\nend",
    solution: "function max_profit(prices)\n  local min_p, best = math.huge, 0\n  for i = 1, #prices do\n    if prices[i] < min_p then min_p = prices[i] end\n    if prices[i] - min_p > best then best = prices[i] - min_p end\n  end\n  return best\nend",
    sig: "function max_profit(prices) -- -> integer",
  },
  "case_prefix_sums": {
    starter: "function running_sum(nums)\n  return nums\nend",
    solution: "function running_sum(nums)\n  local out, acc = {}, 0\n  for i = 1, #nums do\n    acc = acc + nums[i]\n    out[i] = acc\n  end\n  return out\nend",
    sig: "function running_sum(nums) -- -> table",
  },
  "case_intersection_lists": {
    starter: "function common_items(a, b)\n  return {}\nend",
    solution: "function common_items(a, b)\n  local set_a, added, out = {}, {}, {}\n  for i = 1, #a do set_a[a[i]] = true end\n  for i = 1, #b do\n    if set_a[b[i]] and not added[b[i]] then\n      added[b[i]] = true\n      table.insert(out, b[i])\n    end\n  end\n  table.sort(out)\n  return out\nend",
    sig: "function common_items(a, b) -- -> table",
  },
  "case_title_case": {
    starter: "function title_case(s)\n  return string.lower(s)\nend",
    solution: "function title_case(s)\n  local res = string.gsub(string.lower(s), \"(%S+)\", function(w)\n    return string.upper(string.sub(w, 1, 1)) .. string.sub(w, 2)\n  end)\n  return res\nend",
    sig: "function title_case(s) -- -> string",
  },
  "case_first_unique_char": {
    starter: "function first_unique(s)\n  return 0\nend",
    solution: "function first_unique(s)\n  local freq = {}\n  for i = 1, #s do\n    local c = string.sub(s, i, i)\n    freq[c] = (freq[c] or 0) + 1\n  end\n  for i = 1, #s do\n    if freq[string.sub(s, i, i)] == 1 then return i - 1 end\n  end\n  return -1\nend",
    sig: "function first_unique(s) -- -> integer",
  },
  "case_single_number_xor": {
    starter: "function single_number(nums)\n  return nums[1]\nend",
    solution: "function single_number(nums)\n  local ans = 0\n  for i = 1, #nums do ans = ans ~ nums[i] end\n  return ans\nend",
    sig: "function single_number(nums) -- -> integer",
  },
  "case_matrix_transpose": {
    starter: "function transpose(matrix)\n  return matrix\nend",
    solution: "function transpose(matrix)\n  local rows, cols = #matrix, #matrix[1]\n  local out = {}\n  for c = 1, cols do\n    out[c] = {}\n    for r = 1, rows do out[c][r] = matrix[r][c] end\n  end\n  return out\nend",
    sig: "function transpose(matrix) -- -> table",
  },
  "case_sliding_max_sum": {
    starter: "function max_window_sum(nums, k)\n  local s = 0\n  for i = 1, k do s = s + nums[i] end\n  return s\nend",
    solution: "function max_window_sum(nums, k)\n  local s = 0\n  for i = 1, k do s = s + nums[i] end\n  local best = s\n  for i = k + 1, #nums do\n    s = s + nums[i] - nums[i - k]\n    if s > best then best = s end\n  end\n  return best\nend",
    sig: "function max_window_sum(nums, k) -- -> integer",
  },
  "case_longest_unique_substr": {
    starter: "function longest_unique(s)\n  return #s\nend",
    solution: "function longest_unique(s)\n  local last, l, best = {}, 1, 0\n  for r = 1, #s do\n    local ch = string.sub(s, r, r)\n    if last[ch] and last[ch] >= l then l = last[ch] + 1 end\n    last[ch] = r\n    best = math.max(best, r - l + 1)\n  end\n  return best\nend",
    sig: "function longest_unique(s) -- -> integer",
  },
  "case_climb_stairs_dp": {
    starter: "function climb_stairs(n)\n  return n\nend",
    solution: "function climb_stairs(n)\n  if n <= 2 then return n end\n  local a, b = 1, 2\n  for i = 3, n do a, b = b, a + b end\n  return b\nend",
    sig: "function climb_stairs(n) -- -> integer",
  },
  "case_coin_change_min": {
    starter: "function coin_change(coins, amount)\n  return -1\nend",
    solution: "function coin_change(coins, amount)\n  local inf = 1000000000\n  local dp = { [0] = 0 }\n  for a = 1, amount do dp[a] = inf end\n  for a = 1, amount do\n    for i = 1, #coins do\n      local c = coins[i]\n      if a >= c and dp[a - c] + 1 < dp[a] then dp[a] = dp[a - c] + 1 end\n    end\n  end\n  return dp[amount] >= inf and -1 or dp[amount]\nend",
    sig: "function coin_change(coins, amount) -- -> integer",
  },
  "case_house_robber": {
    starter: "function max_non_adjacent(nums)\n  return 0\nend",
    solution: "function max_non_adjacent(nums)\n  local p2, p1 = 0, 0\n  for i = 1, #nums do\n    p2, p1 = p1, math.max(p1, p2 + nums[i])\n  end\n  return p1\nend",
    sig: "function max_non_adjacent(nums) -- -> integer",
  },
  "case_lis_length": {
    starter: "function lis_length(nums)\n  return 1\nend",
    solution: "function lis_length(nums)\n  if #nums == 0 then return 0 end\n  local dp, best = {}, 1\n  for i = 1, #nums do\n    dp[i] = 1\n    for j = 1, i - 1 do\n      if nums[j] < nums[i] and dp[j] + 1 > dp[i] then dp[i] = dp[j] + 1 end\n    end\n    if dp[i] > best then best = dp[i] end\n  end\n  return best\nend",
    sig: "function lis_length(nums) -- -> integer",
  },
  "case_merge_intervals": {
    starter: "function merge_intervals(intervals)\n  return intervals\nend",
    solution: "function merge_intervals(intervals)\n  if #intervals == 0 then return {} end\n  local s = {}\n  for i = 1, #intervals do s[i] = {intervals[i][1], intervals[i][2]} end\n  table.sort(s, function(a, b) return a[1] < b[1] or (a[1] == b[1] and a[2] < b[2]) end)\n  local out = { s[1] }\n  for i = 2, #s do\n    local last = out[#out]\n    if s[i][1] <= last[2] then last[2] = math.max(last[2], s[i][2]) else table.insert(out, s[i]) end\n  end\n  return out\nend",
    sig: "function merge_intervals(intervals) -- -> table",
  },
  "case_container_water": {
    starter: "function max_area(heights)\n  return 0\nend",
    solution: "function max_area(heights)\n  local l, r, best = 1, #heights, 0\n  while l < r do\n    best = math.max(best, math.min(heights[l], heights[r]) * (r - l))\n    if heights[l] < heights[r] then l = l + 1 else r = r - 1 end\n  end\n  return best\nend",
    sig: "function max_area(heights) -- -> integer",
  },
  "case_product_except_self": {
    starter: "function product_except_self(nums)\n  return nums\nend",
    solution: "function product_except_self(nums)\n  local n = #nums\n  local out = {}\n  local p = 1\n  for i = 1, n do out[i] = p; p = p * nums[i] end\n  p = 1\n  for i = n, 1, -1 do out[i] = out[i] * p; p = p * nums[i] end\n  return out\nend",
    sig: "function product_except_self(nums) -- -> table",
  },
  "case_kth_largest": {
    starter: "function kth_largest(nums, k)\n  return nums[1]\nend",
    solution: "function kth_largest(nums, k)\n  local copy = {}\n  for i = 1, #nums do copy[i] = nums[i] end\n  table.sort(copy, function(a, b) return a > b end)\n  return copy[k]\nend",
    sig: "function kth_largest(nums, k) -- -> integer",
  },
  "case_daily_temperatures": {
    starter: "function daily_temps(temps)\n  local out = {}\n  for i = 1, #temps do out[i] = 0 end\n  return out\nend",
    solution: "function daily_temps(temps)\n  local out, st = {}, {}\n  for i = 1, #temps do out[i] = 0 end\n  for i = 1, #temps do\n    while #st > 0 and temps[i] > temps[st[#st]] do\n      local idx = table.remove(st)\n      out[idx] = i - idx\n    end\n    table.insert(st, i)\n  end\n  return out\nend",
    sig: "function daily_temps(temps) -- -> table",
  },
  "case_num_islands": {
    starter: "function count_islands(grid)\n  return 0\nend",
    solution: "function count_islands(grid)\n  local R, C = #grid, #grid[1]\n  local g = {}\n  for r = 1, R do g[r] = {}; for c = 1, C do g[r][c] = grid[r][c] end end\n  local function dfs(r, c)\n    if r < 1 or c < 1 or r > R or c > C or g[r][c] ~= 1 then return end\n    g[r][c] = 0\n    dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1)\n  end\n  local ans = 0\n  for r = 1, R do\n    for c = 1, C do\n      if g[r][c] == 1 then ans = ans + 1; dfs(r, c) end\n    end\n  end\n  return ans\nend",
    sig: "function count_islands(grid) -- -> integer",
  },
  "case_unique_paths_grid": {
    starter: "function unique_paths(m, n)\n  return m + n\nend",
    solution: "function unique_paths(m, n)\n  local dp = {}\n  for c = 1, n do dp[c] = 1 end\n  for r = 2, m do\n    for c = 2, n do dp[c] = dp[c] + dp[c - 1] end\n  end\n  return dp[n]\nend",
    sig: "function unique_paths(m, n) -- -> integer",
  },
  "case_jump_game": {
    starter: "function can_jump(nums)\n  return false\nend",
    solution: "function can_jump(nums)\n  local reach = 1\n  for i = 1, #nums do\n    if i > reach then return false end\n    reach = math.max(reach, i + nums[i])\n  end\n  return true\nend",
    sig: "function can_jump(nums) -- -> boolean",
  },
  "case_subarray_sum_k": {
    starter: "function subarray_sum(nums, k)\n  return 0\nend",
    solution: "function subarray_sum(nums, k)\n  local seen = { [0] = 1 }\n  local s, ans = 0, 0\n  for i = 1, #nums do\n    s = s + nums[i]\n    ans = ans + (seen[s - k] or 0)\n    seen[s] = (seen[s] or 0) + 1\n  end\n  return ans\nend",
    sig: "function subarray_sum(nums, k) -- -> integer",
  },
  "case_edit_distance": {
    starter: "function edit_distance(a, b)\n  return math.abs(#a - #b)\nend",
    solution: "function edit_distance(a, b)\n  local m, n = #a, #b\n  local dp = {}\n  for i = 0, m do dp[i] = { [0] = i } end\n  for j = 0, n do dp[0][j] = j end\n  for i = 1, m do\n    for j = 1, n do\n      if string.sub(a, i, i) == string.sub(b, j, j) then\n        dp[i][j] = dp[i - 1][j - 1]\n      else\n        dp[i][j] = 1 + math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])\n      end\n    end\n  end\n  return dp[m][n]\nend",
    sig: "function edit_distance(a, b) -- -> integer",
  },
  "case_lcs_length": {
    starter: "function lcs(a, b)\n  return 0\nend",
    solution: "function lcs(a, b)\n  local m, n = #a, #b\n  local dp = {}\n  for i = 0, m do dp[i] = {}; for j = 0, n do dp[i][j] = 0 end end\n  for i = 1, m do\n    for j = 1, n do\n      if string.sub(a, i, i) == string.sub(b, j, j) then\n        dp[i][j] = dp[i - 1][j - 1] + 1\n      else\n        dp[i][j] = math.max(dp[i - 1][j], dp[i][j - 1])\n      end\n    end\n  end\n  return dp[m][n]\nend",
    sig: "function lcs(a, b) -- -> integer",
  },
  "case_search_rotated": {
    starter: "function search_rotated(nums, target)\n  return -1\nend",
    solution: "function search_rotated(nums, target)\n  local l, r = 1, #nums\n  while l <= r do\n    local m = (l + r) // 2\n    if nums[m] == target then return m - 1 end\n    if nums[l] <= nums[m] then\n      if nums[l] <= target and target < nums[m] then r = m - 1 else l = m + 1 end\n    else\n      if nums[m] < target and target <= nums[r] then l = m + 1 else r = m - 1 end\n    end\n  end\n  return -1\nend",
    sig: "function search_rotated(nums, target) -- -> integer",
  },
  "case_trapping_rain_water": {
    starter: "function trap_water(height)\n  return 0\nend",
    solution: "function trap_water(height)\n  local l, r, lm, rm, w = 1, #height, 0, 0, 0\n  while l < r do\n    if height[l] < height[r] then\n      lm = math.max(lm, height[l]); w = w + lm - height[l]; l = l + 1\n    else\n      rm = math.max(rm, height[r]); w = w + rm - height[r]; r = r - 1\n    end\n  end\n  return w\nend",
    sig: "function trap_water(height) -- -> integer",
  },
  "case_knapsack_01": {
    starter: "function knapsack(weights, values, cap)\n  return 0\nend",
    solution: "function knapsack(weights, values, cap)\n  local dp = {}\n  for w = 0, cap do dp[w] = 0 end\n  for i = 1, #weights do\n    local wt, val = weights[i], values[i]\n    for w = cap, wt, -1 do\n      dp[w] = math.max(dp[w], dp[w - wt] + val)\n    end\n  end\n  return dp[cap]\nend",
    sig: "function knapsack(weights, values, cap) -- -> integer",
  },
  "case_topo_sort_dag": {
    starter: "function can_finish(n, prereqs)\n  return true\nend",
    solution: "function can_finish(n, prereqs)\n  local indeg, adj = {}, {}\n  for i = 0, n - 1 do indeg[i] = 0; adj[i] = {} end\n  for i = 1, #prereqs do\n    local a, b = prereqs[i][1], prereqs[i][2]\n    table.insert(adj[b], a); indeg[a] = indeg[a] + 1\n  end\n  local q, head, vis = {}, 1, 0\n  for i = 0, n - 1 do if indeg[i] == 0 then table.insert(q, i) end end\n  while head <= #q do\n    local u = q[head]; head = head + 1; vis = vis + 1\n    for i = 1, #adj[u] do\n      local v = adj[u][i]\n      indeg[v] = indeg[v] - 1\n      if indeg[v] == 0 then table.insert(q, v) end\n    end\n  end\n  return vis == n\nend",
    sig: "function can_finish(n, prereqs) -- -> boolean",
  },
  "case_shortest_path_bfs": {
    starter: "function shortest_hops(n, edges)\n  return -1\nend",
    solution: "function shortest_hops(n, edges)\n  local adj, dist = {}, {}\n  for i = 0, n - 1 do adj[i] = {}; dist[i] = -1 end\n  for i = 1, #edges do\n    local u, v = edges[i][1], edges[i][2]\n    table.insert(adj[u], v); table.insert(adj[v], u)\n  end\n  dist[0] = 0\n  local q, head = {0}, 1\n  while head <= #q do\n    local u = q[head]; head = head + 1\n    for i = 1, #adj[u] do\n      local v = adj[u][i]\n      if dist[v] == -1 then dist[v] = dist[u] + 1; table.insert(q, v) end\n    end\n  end\n  return dist[n - 1]\nend",
    sig: "function shortest_hops(n, edges) -- -> integer",
  },
  "case_min_path_sum_grid": {
    starter: "function min_path_sum(grid)\n  return 0\nend",
    solution: "function min_path_sum(grid)\n  local R, C = #grid, #grid[1]\n  local dp = {}\n  for r = 1, R do dp[r] = {}; for c = 1, C do dp[r][c] = grid[r][c] end end\n  for r = 1, R do\n    for c = 1, C do\n      if not (r == 1 and c == 1) then\n        local top = r > 1 and dp[r - 1][c] or math.huge\n        local left = c > 1 and dp[r][c - 1] or math.huge\n        dp[r][c] = dp[r][c] + math.min(top, left)\n      end\n    end\n  end\n  return dp[R][C]\nend",
    sig: "function min_path_sum(grid) -- -> integer",
  },
  "case_decode_ways": {
    starter: "function num_decodings(s)\n  return 0\nend",
    solution: "function num_decodings(s)\n  if #s == 0 or string.sub(s, 1, 1) == \"0\" then return 0 end\n  local p2, p1 = 1, 1\n  for i = 2, #s do\n    local cur = string.sub(s, i, i) ~= \"0\" and p1 or 0\n    local two = tonumber(string.sub(s, i - 1, i))\n    if two >= 10 and two <= 26 then cur = cur + p2 end\n    p2, p1 = p1, cur\n  end\n  return p1\nend",
    sig: "function num_decodings(s) -- -> integer",
  },
  "case_word_break_dp": {
    starter: "function word_break(s, d)\n  return false\nend",
    solution: "function word_break(s, d)\n  local dict = {}\n  for i = 1, #d do dict[d[i]] = true end\n  local dp = { [0] = true }\n  for i = 1, #s do\n    dp[i] = false\n    for j = 0, i - 1 do\n      if dp[j] and dict[string.sub(s, j + 1, i)] then dp[i] = true; break end\n    end\n  end\n  return dp[#s]\nend",
    sig: "function word_break(s, d) -- -> boolean",
  },
  "case_min_meeting_rooms": {
    starter: "function min_rooms(intervals)\n  return 1\nend",
    solution: "function min_rooms(intervals)\n  local st, en = {}, {}\n  for i = 1, #intervals do st[i] = intervals[i][1]; en[i] = intervals[i][2] end\n  table.sort(st); table.sort(en)\n  local r, best, e = 0, 0, 1\n  for i = 1, #st do\n    if st[i] < en[e] then r = r + 1 else e = e + 1 end\n    if r > best then best = r end\n  end\n  return best\nend",
    sig: "function min_rooms(intervals) -- -> integer",
  },
  "case_count_subsets_sum": {
    starter: "function count_subsets(nums, target)\n  return 0\nend",
    solution: "function count_subsets(nums, target)\n  local dp = { [0] = 1 }\n  for s = 1, target do dp[s] = 0 end\n  for i = 1, #nums do\n    local n = nums[i]\n    for s = target, n, -1 do dp[s] = dp[s] + dp[s - n] end\n  end\n  return dp[target]\nend",
    sig: "function count_subsets(nums, target) -- -> integer",
  },
  "case_rpn_evaluator": {
    starter: "function eval_rpn(tokens)\n  return 0\nend",
    solution: "function eval_rpn(tokens)\n  local st = {}\n  for i = 1, #tokens do\n    local t = tokens[i]\n    if t == \"+\" or t == \"-\" or t == \"*\" then\n      local b = table.remove(st)\n      local a = table.remove(st)\n      table.insert(st, t == \"+\" and (a + b) or (t == \"-\" and (a - b) or (a * b)))\n    else\n      table.insert(st, tonumber(t))\n    end\n  end\n  return st[1]\nend",
    sig: "function eval_rpn(tokens) -- -> integer",
  },
  "case_popcount_bits": {
    starter: "function popcount(n)\n  return 0\nend",
    solution: "function popcount(n)\n  local c = 0\n  while n > 0 do\n    n = n & (n - 1)\n    c = c + 1\n  end\n  return c\nend",
    sig: "function popcount(n) -- -> integer",
  },
  "case_power_of_two_bit": {
    starter: "function is_power_of_two(n)\n  return (n & (n - 1)) == 0\nend",
    solution: "function is_power_of_two(n)\n  return n > 0 and (n & (n - 1)) == 0\nend",
    sig: "function is_power_of_two(n) -- -> boolean",
  },
  "case_ring_buffer_sim": {
    starter: "function ring_buffer(stream, cap)\n  local out = {}\n  for i = 1, math.min(#stream, cap) do out[i] = stream[i] end\n  return out\nend",
    solution: "function ring_buffer(stream, cap)\n  if cap <= 0 then return {} end\n  local out = {}\n  local start = math.max(1, #stream - cap + 1)\n  for i = start, #stream do table.insert(out, stream[i]) end\n  return out\nend",
    sig: "function ring_buffer(stream, cap) -- -> table",
  },
  "case_lru_cache_hits": {
    starter: "function lru_hits(cap, requests)\n  return 0\nend",
    solution: "function lru_hits(cap, requests)\n  local order, hits = {}, 0\n  for i = 1, #requests do\n    local r = requests[i]\n    local found = nil\n    for j = 1, #order do if order[j] == r then found = j; break end end\n    if found then\n      hits = hits + 1\n      table.remove(order, found)\n      table.insert(order, r)\n    else\n      if #order == cap then table.remove(order, 1) end\n      table.insert(order, r)\n    end\n  end\n  return hits\nend",
    sig: "function lru_hits(cap, requests) -- -> integer",
  },
  "case_token_bucket_limiter": {
    starter: "function allow_count(cap, rate, times)\n  return #times\nend",
    solution: "function allow_count(cap, rate, times)\n  if #times == 0 then return 0 end\n  local tokens, prev, ok = cap, times[1], 0\n  for i = 1, #times do\n    local t = times[i]\n    tokens = math.min(cap, tokens + (t - prev) * rate)\n    prev = t\n    if tokens >= 1 then tokens = tokens - 1; ok = ok + 1 end\n  end\n  return ok\nend",
    sig: "function allow_count(cap, rate, times) -- -> integer",
  },
  "case_dot_product_ml": {
    starter: "function dot_product(a, b)\n  return 0\nend",
    solution: "function dot_product(a, b)\n  local s = 0\n  for i = 1, #a do s = s + a[i] * b[i] end\n  return s\nend",
    sig: "function dot_product(a, b) -- -> integer",
  },
  "case_relu_activation": {
    starter: "function relu(vals)\n  return vals\nend",
    solution: "function relu(vals)\n  local out = {}\n  for i = 1, #vals do out[i] = vals[i] > 0 and vals[i] or 0 end\n  return out\nend",
    sig: "function relu(vals) -- -> table",
  },
  "case_matrix_multiply": {
    starter: "function mat_mul(A, B)\n  return A\nend",
    solution: "function mat_mul(A, B)\n  local m, k, n = #A, #A[1], #B[1]\n  local C = {}\n  for i = 1, m do\n    C[i] = {}\n    for j = 1, n do C[i][j] = 0 end\n    for p = 1, k do\n      for j = 1, n do C[i][j] = C[i][j] + A[i][p] * B[p][j] end\n    end\n  end\n  return C\nend",
    sig: "function mat_mul(A, B) -- -> table",
  },
  "case_conv1d_signal": {
    starter: "function conv1d(signal, kernel)\n  return {}\nend",
    solution: "function conv1d(signal, kernel)\n  local k, out = #kernel, {}\n  for i = 1, #signal - k + 1 do\n    local s = 0\n    for j = 1, k do s = s + signal[i + j - 1] * kernel[j] end\n    out[i] = s\n  end\n  return out\nend",
    sig: "function conv1d(signal, kernel) -- -> table",
  },
  "case_pid_step": {
    starter: "function pid_step(setpoint, measured, prev_err, integral, kp, ki, kd)\n  return 0\nend",
    solution: "function pid_step(setpoint, measured, prev_err, integral, kp, ki, kd)\n  local err = setpoint - measured\n  return kp * err + ki * (integral + err) + kd * (err - prev_err)\nend",
    sig: "function pid_step(setpoint, measured, prev_err, integral, kp, ki, kd) -- -> integer",
  },
  "case_fsm_turnstile": {
    starter: "function run_turnstile(events)\n  return \"LOCKED\"\nend",
    solution: "function run_turnstile(events)\n  local s = \"LOCKED\"\n  for i = 1, #events do\n    if events[i] == \"COIN\" then s = \"UNLOCKED\"\n    elseif events[i] == \"PUSH\" then s = \"LOCKED\" end\n  end\n  return s\nend",
    sig: "function run_turnstile(events) -- -> string",
  },
  "case_mini_stack_vm": {
    starter: "function run_vm(ops)\n  return 0\nend",
    solution: "function run_vm(ops)\n  local st = {}\n  for i = 1, #ops do\n    local op = ops[i]\n    if string.sub(op, 1, 5) == \"PUSH \" then\n      table.insert(st, tonumber(string.sub(op, 6)))\n    elseif op == \"ADD\" then\n      table.insert(st, table.remove(st) + table.remove(st))\n    elseif op == \"MUL\" then\n      table.insert(st, table.remove(st) * table.remove(st))\n    elseif op == \"DUP\" then\n      table.insert(st, st[#st])\n    end\n  end\n  return st[#st]\nend",
    sig: "function run_vm(ops) -- -> integer",
  },
  "case_rle_compress": {
    starter: "function rle_encode(s)\n  return s\nend",
    solution: "function rle_encode(s)\n  if #s == 0 then return \"\" end\n  local out, c = {}, 1\n  for i = 2, #s + 1 do\n    if i <= #s and string.sub(s, i, i) == string.sub(s, i - 1, i - 1) then\n      c = c + 1\n    else\n      table.insert(out, string.sub(s, i - 1, i - 1) .. tostring(c))\n      c = 1\n    end\n  end\n  return table.concat(out)\nend",
    sig: "function rle_encode(s) -- -> string",
  },
  "case_crc_xor_checksum": {
    starter: "function xor_checksum(b)\n  return 0\nend",
    solution: "function xor_checksum(b)\n  local c = 0\n  for i = 1, #b do c = c ~ (b[i] & 255) end\n  return c\nend",
    sig: "function xor_checksum(b) -- -> integer",
  },
  "case_consistent_hash_ring": {
    starter: "function route_key(ring, key_hash)\n  return ring[1]\nend",
    solution: "function route_key(ring, key_hash)\n  for i = 1, #ring do\n    if ring[i] >= key_hash then return ring[i] end\n  end\n  return ring[1]\nend",
    sig: "function route_key(ring, key_hash) -- -> integer",
  },
  "case_cpu_round_robin": {
    starter: "function total_slices(bursts, quantum)\n  return #bursts\nend",
    solution: "function total_slices(bursts, quantum)\n  local total = 0\n  for i = 1, #bursts do\n    total = total + (bursts[i] + quantum - 1) // quantum\n  end\n  return total\nend",
    sig: "function total_slices(bursts, quantum) -- -> integer",
  },
  "case_bloom_filter_sim": {
    starter: "function bloom_may_contain(m, items, query)\n  return false\nend",
    solution: "function bloom_may_contain(m, items, query)\n  local bits = {}\n  for i = 1, #items do\n    local x = items[i]\n    bits[x % m] = true\n    bits[(x * 7 + 3) % m] = true\n  end\n  return bits[query % m] == true and bits[(query * 7 + 3) % m] == true\nend",
    sig: "function bloom_may_contain(m, items, query) -- -> boolean",
  },
  "case_sliding_median_window": {
    starter: "function moving_avg(readings, k)\n  return {}\nend",
    solution: "function moving_avg(readings, k)\n  local out, s = {}, 0\n  for i = 1, #readings do\n    s = s + readings[i]\n    if i > k then s = s - readings[i - k] end\n    if i >= k then table.insert(out, s // k) end\n  end\n  return out\nend",
    sig: "function moving_avg(readings, k) -- -> table",
  },
  "case_lww_crdt_merge": {
    starter: "function lww_merge(replicas)\n  return replicas[1][2]\nend",
    solution: "function lww_merge(replicas)\n  local best = replicas[1]\n  for i = 2, #replicas do\n    if replicas[i][1] > best[1] or (replicas[i][1] == best[1] and replicas[i][2] > best[2]) then\n      best = replicas[i]\n    end\n  end\n  return best[2]\nend",
    sig: "function lww_merge(replicas) -- -> integer",
  },
  "case_memory_align_up": {
    starter: "function align_up(size, align)\n  return size\nend",
    solution: "function align_up(size, align)\n  return (size + align - 1) & ~(align - 1)\nend",
    sig: "function align_up(size, align) -- -> integer",
  },
  "case_quorum_majority": {
    starter: "function has_quorum(nodes, votes)\n  return votes >= nodes / 2\nend",
    solution: "function has_quorum(nodes, votes)\n  return votes > nodes // 2\nend",
    sig: "function has_quorum(nodes, votes) -- -> boolean",
  },
  "case_argmax_logits": {
    starter: "function argmax(logits)\n  return 0\nend",
    solution: "function argmax(logits)\n  local best_i = 1\n  for i = 2, #logits do\n    if logits[i] > logits[best_i] then best_i = i end\n  end\n  return best_i - 1\nend",
    sig: "function argmax(logits) -- -> integer",
  },
  "case_gradient_step": {
    starter: "function sgd_step(weights, grads, lr)\n  return weights\nend",
    solution: "function sgd_step(weights, grads, lr)\n  local out = {}\n  for i = 1, #weights do out[i] = weights[i] - lr * grads[i] end\n  return out\nend",
    sig: "function sgd_step(weights, grads, lr) -- -> table",
  },
  "case_cosine_sim_sign": {
    starter: "function alignment(a, b)\n  return 0\nend",
    solution: "function alignment(a, b)\n  local d = 0\n  for i = 1, #a do d = d + a[i] * b[i] end\n  if d > 0 then return 1 elseif d < 0 then return -1 else return 0 end\nend",
    sig: "function alignment(a, b) -- -> integer",
  },
  "case_exponential_backoff": {
    starter: "function backoff_delay(base, attempt, max_delay)\n  return base * attempt\nend",
    solution: "function backoff_delay(base, attempt, max_delay)\n  return math.min(max_delay, base * (1 << attempt))\nend",
    sig: "function backoff_delay(base, attempt, max_delay) -- -> integer",
  },
  "case_circuit_breaker": {
    starter: "function circuit_state(threshold, outcomes)\n  return \"CLOSED\"\nend",
    solution: "function circuit_state(threshold, outcomes)\n  local fails = 0\n  for i = 1, #outcomes do\n    fails = outcomes[i] and 0 or (fails + 1)\n    if fails >= threshold then return \"OPEN\" end\n  end\n  return \"CLOSED\"\nend",
    sig: "function circuit_state(threshold, outcomes) -- -> string",
  },
  "case_square_number": {
    starter: "function square(n)\n  return n + n\nend",
    solution: "function square(n)\n  return n * n\nend",
    sig: "function square(n) -- -> integer",
  },
  "case_hours_to_minutes": {
    starter: "function to_minutes(hours)\n  return hours * 24\nend",
    solution: "function to_minutes(hours)\n  return hours * 60\nend",
    sig: "function to_minutes(hours) -- -> integer",
  },
  "case_is_empty_text": {
    starter: "function is_empty(text)\n  return #text > 0\nend",
    solution: "function is_empty(text)\n  return #text == 0\nend",
    sig: "function is_empty(text) -- -> boolean",
  },
  "case_last_list_item": {
    starter: "function last_item(nums)\n  return nums[1]\nend",
    solution: "function last_item(nums)\n  return nums[#nums]\nend",
    sig: "function last_item(nums) -- -> integer",
  },
  "case_sum_digits": {
    starter: "function sum_digits(n)\n  return n\nend",
    solution: "function sum_digits(n)\n  local s = 0\n  while n > 0 do\n    s = s + (n % 10)\n    n = n // 10\n  end\n  return s\nend",
    sig: "function sum_digits(n) -- -> integer",
  },
  "case_count_words": {
    starter: "function count_words(text)\n  return #text\nend",
    solution: "function count_words(text)\n  local c = 0\n  for _ in string.gmatch(text, \"%S+\") do c = c + 1 end\n  return c\nend",
    sig: "function count_words(text) -- -> integer",
  },
  "case_chunk_array": {
    starter: "function chunk_list(nums, k)\n  return { nums }\nend",
    solution: "function chunk_list(nums, k)\n  local out = {}\n  for i = 1, #nums, k do\n    local chunk = {}\n    for j = i, math.min(i + k - 1, #nums) do table.insert(chunk, nums[j]) end\n    table.insert(out, chunk)\n  end\n  return out\nend",
    sig: "function chunk_list(nums, k) -- -> table",
  },
  "case_flatten_2d": {
    starter: "function flatten_2d(grid)\n  return {}\nend",
    solution: "function flatten_2d(grid)\n  local out = {}\n  for r = 1, #grid do\n    for c = 1, #grid[r] do table.insert(out, grid[r][c]) end\n  end\n  return out\nend",
    sig: "function flatten_2d(grid) -- -> table",
  },
  "case_longest_consecutive": {
    starter: "function longest_consecutive(nums)\n  return 0\nend",
    solution: "function longest_consecutive(nums)\n  local s, best = {}, 0\n  for i = 1, #nums do s[nums[i]] = true end\n  for n, _ in pairs(s) do\n    if not s[n - 1] then\n      local c = 1\n      while s[n + c] do c = c + 1 end\n      if c > best then best = c end\n    end\n  end\n  return best\nend",
    sig: "function longest_consecutive(nums) -- -> integer",
  },
  "case_min_rotated_sorted": {
    starter: "function find_min_rotated(nums)\n  return nums[1]\nend",
    solution: "function find_min_rotated(nums)\n  local l, r = 1, #nums\n  while l < r do\n    local m = (l + r) // 2\n    if nums[m] > nums[r] then l = m + 1 else r = m end\n  end\n  return nums[l]\nend",
    sig: "function find_min_rotated(nums) -- -> integer",
  },
  "case_gas_station_circuit": {
    starter: "function can_complete_circuit(gas, cost)\n  return -1\nend",
    solution: "function can_complete_circuit(gas, cost)\n  local tot, tank, start = 0, 0, 1\n  for i = 1, #gas do\n    local d = gas[i] - cost[i]\n    tot = tot + d; tank = tank + d\n    if tank < 0 then start = i + 1; tank = 0 end\n  end\n  return tot >= 0 and (start - 1) or -1\nend",
    sig: "function can_complete_circuit(gas, cost) -- -> integer",
  },
  "case_max_product_subarray": {
    starter: "function max_product(nums)\n  return nums[1]\nend",
    solution: "function max_product(nums)\n  local hi, lo, best = nums[1], nums[1], nums[1]\n  for i = 2, #nums do\n    local x = nums[i]\n    local a, b = hi * x, lo * x\n    hi = math.max(x, a, b)\n    lo = math.min(x, a, b)\n    best = math.max(best, hi)\n  end\n  return best\nend",
    sig: "function max_product(nums) -- -> integer",
  },
  "case_quantize_int8": {
    starter: "function quantize_int8(vals, scale)\n  return vals\nend",
    solution: "function quantize_int8(vals, scale)\n  local out = {}\n  for i = 1, #vals do\n    local v = math.floor(vals[i] * scale + 0.5)\n    out[i] = math.max(-128, math.min(127, v))\n  end\n  return out\nend",
    sig: "function quantize_int8(vals, scale) -- -> table",
  },
  "case_hamming_distance": {
    starter: "function hamming(x, y)\n  return 0\nend",
    solution: "function hamming(x, y)\n  local d, c = x ~ y, 0\n  while d > 0 do\n    d = d & (d - 1)\n    c = c + 1\n  end\n  return c\nend",
    sig: "function hamming(x, y) -- -> integer",
  },
  "case_sliding_window_rate": {
    starter: "function throttle(ts, win, limit)\n  return #ts\nend",
    solution: "function throttle(ts, win, limit)\n  local q, head, ok = {}, 1, 0\n  for i = 1, #ts do\n    local t = ts[i]\n    while head <= #q and q[head] <= t - win do head = head + 1 end\n    if (#q - head + 1) < limit then table.insert(q, t); ok = ok + 1 end\n  end\n  return ok\nend",
    sig: "function throttle(ts, win, limit) -- -> integer",
  },
  "case_vector_l1_norm": {
    starter: "function l1_norm(v)\n  return 0\nend",
    solution: "function l1_norm(v)\n  local s = 0\n  for i = 1, #v do s = s + math.abs(v[i]) end\n  return s\nend",
    sig: "function l1_norm(v) -- -> integer",
  },
};

export const LUA_RAW_LESSON_CATALOG: Record<number, LuaLessonSpec> = {
  1: {
    m1Code: "function greet()\n  print(\"Hello, CodeArena!\")\n  return \"Hello, CodeArena!\"\nend",
    m1Sig: "function greet() -- -> string",
    m2Code: "function welcome(name)\n  return \"Welcome, \" .. name .. \"!\"\nend",
    m2Sig: "function welcome(name) -- -> string",
  },
  2: {
    m1Code: "function earn_points()\n  local score = 10\n  score = score + 5\n  return score\nend",
    m1Sig: "function earn_points() -- -> integer",
    m2Code: "function swap(a, b)\n  local temp = a; a = b; b = temp\n  return {a, b}\nend",
    m2Sig: "function swap(a, b) -- -> table",
  },
  3: {
    m1Code: "function add_nums(a, b)\n  return a + b\nend",
    m1Sig: "function add_nums(a, b) -- -> integer",
    m2Code: "function is_adult(age)\n  return age >= 18\nend",
    m2Sig: "function is_adult(age) -- -> boolean",
  },
  4: {
    m1Code: "function total(price, qty)\n  return price * qty + 5\nend",
    m1Sig: "function total(price, qty) -- -> integer",
    m2Code: "function is_even(n)\n  return n % 2 == 0\nend",
    m2Sig: "function is_even(n) -- -> boolean",
  },
  5: {
    m1Code: "function full_name(a, b)\n  return a .. \" \" .. b\nend",
    m1Sig: "function full_name(a, b) -- -> string",
    m2Code: "function len_word(w)\n  return #w\nend",
    m2Sig: "function len_word(w) -- -> integer",
  },
  6: {
    m1Code: "function in_range(x)\n  return x >= 1 and x <= 10\nend",
    m1Sig: "function in_range(x) -- -> boolean",
    m2Code: "function is_weekend(day)\n  return day == \"Sat\" or day == \"Sun\"\nend",
    m2Sig: "function is_weekend(day) -- -> boolean",
  },
  7: {
    m1Code: "function check(s)\n  if s >= 60 then return \"PASS\" else return \"RETRY\" end\nend",
    m1Sig: "function check(s) -- -> string",
    m2Code: "function grade(s)\n  if s >= 90 then return \"A\" elseif s >= 75 then return \"B\" else return \"C\" end\nend",
    m2Sig: "function grade(s) -- -> string",
  },
  8: {
    m1Code: "function sum_to(n)\n  local t = 0\n  for i = 1, n do t = t + i end\n  return t\nend",
    m1Sig: "function sum_to(n) -- -> integer",
    m2Code: "function evens(n)\n  local c = 0\n  for i = 1, n do if i % 2 == 0 then c = c + 1 end end\n  return c\nend",
    m2Sig: "function evens(n) -- -> integer",
  },
  9: {
    m1Code: "function halves(n)\n  local c = 0\n  while n > 1 do n = n // 2; c = c + 1 end\n  return c\nend",
    m1Sig: "function halves(n) -- -> integer",
    m2Code: "function sum_dig(n)\n  local s = 0\n  while n > 0 do s = s + (n % 10); n = n // 10 end\n  return s\nend",
    m2Sig: "function sum_dig(n) -- -> integer",
  },
  10: {
    m1Code: "function area(w, h)\n  return w * h\nend",
    m1Sig: "function area(w, h) -- -> integer",
    m2Code: "local function dbl(x)\n  return x * 2\nend\nfunction bonus(s)\n  return dbl(s) + 10\nend",
    m2Sig: "function bonus(s) -- -> integer",
  },
  11: {
    m1Code: "function ends(a)\n  return a[1] + a[#a]\nend",
    m1Sig: "function ends(a) -- -> integer",
    m2Code: "function sum_all(a)\n  local s = 0\n  for i = 1, #a do s = s + a[i] end\n  return s\nend",
    m2Sig: "function sum_all(a) -- -> integer",
  },
  12: {
    m1Code: "function passing(a)\n  local out = {}\n  for i = 1, #a do if a[i] >= 60 then table.insert(out, a[i]) end end\n  return out\nend",
    m1Sig: "function passing(a) -- -> table",
    m2Code: "function dbl_all(a)\n  local out = {}\n  for i = 1, #a do out[i] = a[i] * 2 end\n  return out\nend",
    m2Sig: "function dbl_all(a) -- -> table",
  },
  13: {
    m1Code: "function max_val(a)\n  local b = a[1]\n  for i = 2, #a do if a[i] > b then b = a[i] end end\n  return b\nend",
    m1Sig: "function max_val(a) -- -> integer",
    m2Code: "function find_idx(a, t)\n  for i = 1, #a do if a[i] == t then return i - 1 end end\n  return -1\nend",
    m2Sig: "function find_idx(a, t) -- -> integer",
  },
  14: {
    m1Code: "function vowels(s)\n  local low, c = string.lower(s), 0\n  for i = 1, #low do if string.find(\"aeiou\", string.sub(low, i, i), 1, true) then c = c + 1 end end\n  return c\nend",
    m1Sig: "function vowels(s) -- -> integer",
    m2Code: "function rev(s)\n  return string.reverse(s)\nend",
    m2Sig: "function rev(s) -- -> string",
  },
  15: {
    m1Code: "function fact(n)\n  local r = 1\n  for i = 1, n do r = r * i end\n  return r\nend",
    m1Sig: "function fact(n) -- -> integer",
    m2Code: "function avg(a)\n  if #a == 0 then return 0 end\n  local s = 0\n  for i = 1, #a do s = s + a[i] end\n  return s / #a\nend",
    m2Sig: "function avg(a) -- -> number",
  },
  16: {
    m1Code: "function pair_sum(n)\n  local s = 0\n  for i = 1, n do for j = 1, n do s = s + i * j end end\n  return s\nend",
    m1Sig: "function pair_sum(n) -- -> integer",
    m2Code: "function has_pair(a, t)\n  for i = 1, #a do for j = i + 1, #a do if a[i] + a[j] == t then return true end end end\n  return false\nend",
    m2Sig: "function has_pair(a, t) -- -> boolean",
  },
};
