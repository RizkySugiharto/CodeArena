import 'dotenv/config';
import { getDb, closeDb, schema } from './index.js';
import type { CaseTestJson, SupportedLanguage } from './schema.js';

// ============================================================================
// CodeArena Production Seed Script
// - Seeds 108 realistic multi-language Cases
// - Seeds 105 realistic multi-language Lessons (210+ Modules)
// - Seeds 105 realistic Shared Execution Traces
// - Seeds 105 realistic Public Party Waiting Rooms
// - Leaves user / account / session / verification tables 100% UNTOUCHED
// ============================================================================

const CREATOR_HANDLES = [
  '@budi_dev',
  '@siti_codes',
  '@algo_master',
  '@kaito_sys',
  '@elena_vm',
  '@raka_kernel',
  '@maya_heap',
  '@diego_ptr',
  '@lina_rust',
  '@arif_trace',
  '@hana_graph',
  '@viktor_mem',
];

interface CaseBlueprint {
  slugBase: string;
  titleBase: string;
  fnName: string;
  category: string;
  tags: string[];
  crimeScene: boolean;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | 'BOSS';
  description: string;
  jsStarter: string;
  jsSolution: string;
  pyStarter: string;
  pySolution: string;
  tsStarter: string;
  tsSolution: string;
  cppStarter: string;
  cppSolution: string;
  jsSig: string;
  pySig: string;
  tsSig: string;
  cppSig: string;
  inputExample: string;
  expectedExample: string;
  tests: CaseTestJson[];
}

const CASE_BLUEPRINTS: CaseBlueprint[] = [
  {
    slugBase: 'linked-list-tail-leak',
    titleBase: 'Linked List Tail Leak',
    fnName: 'removeTail',
    category: 'Pointers',
    tags: ['Crime Scene', 'Pointers', 'LinkedList'],
    crimeScene: true,
    difficulty: 'EASY',
    description:
      '`removeTail(head)` traverses to the second-to-last node, but forgets to unlink `curr.next = null`, leaving the detached tail node strongly reachable on the heap.',
    jsStarter: `function removeTail(head) {
  if (!head || !head.next) return null;
  let curr = head;
  while (curr.next.next) curr = curr.next;
  return head;
}`,
    jsSolution: `function removeTail(head) {
  if (!head || !head.next) return null;
  let curr = head;
  while (curr.next.next) curr = curr.next;
  curr.next = null;
  return head;
}`,
    pyStarter: `def remove_tail(head):
    if not head or not head.next:
        return None
    curr = head
    while curr.next.next:
        curr = curr.next
    return head`,
    pySolution: `def remove_tail(head):
    if not head or not head.next:
        return None
    curr = head
    while curr.next.next:
        curr = curr.next
    curr.next = None
    return head`,
    tsStarter: `function removeTail(head: ListNode | null): ListNode | null {
  if (!head || !head.next) return null;
  let curr: ListNode = head;
  while (curr.next && curr.next.next) curr = curr.next;
  return head;
}`,
    tsSolution: `function removeTail(head: ListNode | null): ListNode | null {
  if (!head || !head.next) return null;
  let curr: ListNode = head;
  while (curr.next && curr.next.next) curr = curr.next;
  curr.next = null;
  return head;
}`,
    cppStarter: `ListNode* removeTail(ListNode* head) {
  if (!head || !head->next) return nullptr;
  ListNode* curr = head;
  while (curr->next->next) curr = curr->next;
  return head;
}`,
    cppSolution: `ListNode* removeTail(ListNode* head) {
  if (!head || !head->next) return nullptr;
  ListNode* curr = head;
  while (curr->next->next) curr = curr->next;
  delete curr->next;
  curr->next = nullptr;
  return head;
}`,
    jsSig: 'removeTail(head: ListNode | null)',
    pySig: 'remove_tail(head: Optional[ListNode]) -> Optional[ListNode]',
    tsSig: 'removeTail(head: ListNode | null): ListNode | null',
    cppSig: 'ListNode* removeTail(ListNode* head)',
    inputExample: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }',
    expectedExample: '{ val: 10, next: { val: 20, next: null } } (0 leaks)',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · Single Node', inputValues: [10], inputDisplay: 'head = { val: 10, next: null }', expectedDisplay: 'null (0 leaks)', timeLimitMs: 25 },
      { id: 't2', suite: 'Basic', name: 'Case #2 · Two Nodes', inputValues: [10, 20], inputDisplay: 'head = { val: 10, next: { val: 20, next: null } }', expectedDisplay: '{ val: 10, next: null } (0 leaks)', timeLimitMs: 25 },
      { id: 't3', suite: 'Complex', name: 'Case #3 · Tail Leak', inputValues: [10, 20, 30], inputDisplay: 'head = { val: 10, next: { val: 20, next: { val: 30, next: null } } }', expectedDisplay: '{ val: 10, next: { val: 20, next: null } } (0 leaks)', timeLimitMs: 50 },
      { id: 't4', suite: 'Random', name: 'Case #4 · 500 Nodes', inputValues: Array.from({ length: 500 }, (_, i) => i + 1), inputDisplay: 'head = { val: 1, next: ... (500 ListNodes) }', expectedDisplay: '{ val: 1, next: ... { val: 499, next: null } } (0 leaks)', timeLimitMs: 100 },
    ],
  },
  {
    slugBase: 'infinite-tree-dfs',
    titleBase: 'Infinite Tree DFS',
    fnName: 'countNodes',
    category: 'Recursion',
    tags: ['Recursion', 'CallStack', 'Trees'],
    crimeScene: false,
    difficulty: 'MEDIUM',
    description:
      '`countNodes(root)` recursively visits left and right subtrees without guarding against null leaf pointers, triggering an immediate Call Stack crash.',
    jsStarter: `function countNodes(root) {
  // BUG: missing null base case!
  return 1 + countNodes(root.left) + countNodes(root.right);
}`,
    jsSolution: `function countNodes(root) {
  if (!root) return 0;
  return 1 + countNodes(root.left) + countNodes(root.right);
}`,
    pyStarter: `def count_nodes(root):
    # BUG: missing None base case!
    return 1 + count_nodes(root.left) + count_nodes(root.right)`,
    pySolution: `def count_nodes(root):
    if root is None:
        return 0
    return 1 + count_nodes(root.left) + count_nodes(root.right)`,
    tsStarter: `function countNodes(root: TreeNode | null): number {
  // BUG: missing null base case!
  return 1 + countNodes(root!.left) + countNodes(root!.right);
}`,
    tsSolution: `function countNodes(root: TreeNode | null): number {
  if (!root) return 0;
  return 1 + countNodes(root.left) + countNodes(root.right);
}`,
    cppStarter: `int countNodes(TreeNode* root) {
  // BUG: missing nullptr base case!
  return 1 + countNodes(root->left) + countNodes(root->right);
}`,
    cppSolution: `int countNodes(TreeNode* root) {
  if (!root) return 0;
  return 1 + countNodes(root->left) + countNodes(root->right);
}`,
    jsSig: 'countNodes(root: TreeNode | null)',
    pySig: 'count_nodes(root: Optional[TreeNode]) -> int',
    tsSig: 'countNodes(root: TreeNode | null): number',
    cppSig: 'int countNodes(TreeNode* root)',
    inputExample: 'root = { val: 1, left: { val: 2, left: null, right: null }, right: { val: 3, left: null, right: null } }',
    expectedExample: '3 (0 runtime errors)',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · Empty Root', treeSpec: null, inputDisplay: 'root = null', expectedDisplay: '0', timeLimitMs: 25 },
      { id: 't2', suite: 'Complex', name: 'Case #2 · Balanced 3-Node', treeSpec: { val: 1, left: { val: 2, left: null, right: null }, right: { val: 3, left: null, right: null } }, inputDisplay: 'root = { val: 1, left: 2, right: 3 }', expectedDisplay: '3', timeLimitMs: 50 },
      { id: 't3', suite: 'Random', name: 'Case #3 · Skewed Depth-120', treeDepth: 120, inputDisplay: 'root = { val: 1, left: { val: 2, ... (depth 120) } }', expectedDisplay: '120', timeLimitMs: 100 },
    ],
  },
  {
    slugBase: 'cyclic-pointer-trap',
    titleBase: 'Cyclic Pointer Trap',
    fnName: 'breakCycle',
    category: 'Graphs',
    tags: ['Crime Scene', 'Graphs', 'Pointers'],
    crimeScene: true,
    difficulty: 'HARD',
    description:
      'Detect and sever a circular back-pointer (`tail.next = head`) before the 2,000-step execution cap terminates the trace.',
    jsStarter: `function breakCycle(head) {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) break;
  }
  return head;
}`,
    jsSolution: `function breakCycle(head) {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow.next;
    fast = fast.next.next;
    if (slow === fast) {
      fast.next = null;
      break;
    }
  }
  return head;
}`,
    pyStarter: `def break_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            break
    return head`,
    pySolution: `def break_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            fast.next = None
            break
    return head`,
    tsStarter: `function breakCycle(head: ListNode | null): ListNode | null {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) break;
  }
  return head;
}`,
    tsSolution: `function breakCycle(head: ListNode | null): ListNode | null {
  let slow = head, fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) { fast.next = null; break; }
  }
  return head;
}`,
    cppStarter: `ListNode* breakCycle(ListNode* head) {
  ListNode *slow = head, *fast = head;
  while (fast && fast->next) {
    slow = slow->next;
    fast = fast->next->next;
    if (slow == fast) break;
  }
  return head;
}`,
    cppSolution: `ListNode* breakCycle(ListNode* head) {
  ListNode *slow = head, *fast = head;
  while (fast && fast->next) {
    slow = slow->next;
    fast = fast->next->next;
    if (slow == fast) { fast->next = nullptr; break; }
  }
  return head;
}`,
    jsSig: 'breakCycle(head: ListNode | null)',
    pySig: 'break_cycle(head: Optional[ListNode]) -> Optional[ListNode]',
    tsSig: 'breakCycle(head: ListNode | null): ListNode | null',
    cppSig: 'ListNode* breakCycle(ListNode* head)',
    inputExample: 'head = { val: 1, next: { val: 2, next: [Circular 0x12] } }',
    expectedExample: '{ val: 1, next: { val: 2, next: null } } (0 cycles)',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · 2-Node Loop', cycleValues: [1, 2], inputDisplay: 'head = { val: 1, next: { val: 2, next: [Circular head] } }', expectedDisplay: '{ val: 1, next: { val: 2, next: null } } (0 cycles)', timeLimitMs: 25 },
      { id: 't2', suite: 'Complex', name: 'Case #2 · Self Loop', cycleValues: [9], inputDisplay: 'head = { val: 9, next: [Circular head] }', expectedDisplay: '{ val: 9, next: null } (0 cycles)', timeLimitMs: 50 },
    ],
  },
  {
    slugBase: 'closure-cache-retain',
    titleBase: 'Closure Cache Retain',
    fnName: 'createSession',
    category: 'MemoryLeak',
    tags: ['MemoryLeak', 'Closures', 'Crime Scene'],
    crimeScene: true,
    difficulty: 'BOSS',
    description:
      'A session cache closure retains a 4KB heap buffer via mutual strong references (`buffer.owner = session`). Null out both `buffer.owner` and `session.cache` on release.',
    jsStarter: `function createSession(id) {
  const session = { id, active: true, cache: null };
  const buffer = { size: 4096, owner: session };
  session.cache = buffer;
  return () => { session.active = false; return { session, buffer }; };
}`,
    jsSolution: `function createSession(id) {
  const session = { id, active: true, cache: null };
  const buffer = { size: 4096, owner: session };
  session.cache = buffer;
  return () => { session.active = false; buffer.owner = null; session.cache = null; return { session, buffer }; };
}`,
    pyStarter: `def create_session(session_id):
    session = {"id": session_id, "active": True, "cache": None}
    buf = {"size": 4096, "owner": session}
    session["cache"] = buf
    def release():
        session["active"] = False
        return session, buf
    return release`,
    pySolution: `def create_session(session_id):
    session = {"id": session_id, "active": True, "cache": None}
    buf = {"size": 4096, "owner": session}
    session["cache"] = buf
    def release():
        session["active"] = False
        buf["owner"] = None
        session["cache"] = None
        return session, buf
    return release`,
    tsStarter: `function createSession(id: string) {
  const session: any = { id, active: true, cache: null };
  const buffer: any = { size: 4096, owner: session };
  session.cache = buffer;
  return () => { session.active = false; return { session, buffer }; };
}`,
    tsSolution: `function createSession(id: string) {
  const session: any = { id, active: true, cache: null };
  const buffer: any = { size: 4096, owner: session };
  session.cache = buffer;
  return () => { session.active = false; buffer.owner = null; session.cache = null; return { session, buffer }; };
}`,
    cppStarter: `auto createSession(std::string id) {
  auto session = std::make_shared<Session>(id);
  auto buffer = std::make_shared<Buffer>(4096, session);
  session->cache = buffer;
  return [=]() { session->active = false; return std::pair{session, buffer}; };
}`,
    cppSolution: `auto createSession(std::string id) {
  auto session = std::make_shared<Session>(id);
  auto buffer = std::make_shared<Buffer>(4096, session);
  session->cache = buffer;
  return [=]() { session->active = false; buffer->owner.reset(); session->cache.reset(); return std::pair{session, buffer}; };
}`,
    jsSig: 'createSession(id: string): () => SessionState',
    pySig: 'create_session(session_id: str) -> Callable[[], tuple]',
    tsSig: 'createSession(id: string): () => SessionState',
    cppSig: 'std::function<SessionPair()> createSession(std::string id)',
    inputExample: 'id = "usr_0x9A"',
    expectedExample: '{ session: { active: false, cache: null }, buffer: { owner: null } }',
    tests: [
      { id: 't1', suite: 'Complex', name: 'Case #1 · Mutual Reference Release', sessionId: 'usr_0x9A', inputDisplay: 'id = "usr_0x9A" -> release()', expectedDisplay: 'buffer.owner === null && session.cache === null (0 leaks)', timeLimitMs: 50 },
    ],
  },
  {
    slugBase: 'doubly-linked-list-reversal',
    titleBase: 'Doubly Linked List Reversal',
    fnName: 'reverseDLL',
    category: 'Pointers',
    tags: ['Crime Scene', 'Pointers', 'LinkedList'],
    crimeScene: true,
    difficulty: 'MEDIUM',
    description:
      'Swap `.prev` and `.next` pointers across every node without dropping the reversed link or losing the new head reference.',
    jsStarter: `function reverseDLL(head) {
  let curr = head, temp = null;
  while (curr) {
    temp = curr.prev;
    curr.prev = curr.next;
    curr = curr.prev;
  }
  return temp ? temp.prev : head;
}`,
    jsSolution: `function reverseDLL(head) {
  let curr = head, temp = null;
  while (curr) {
    temp = curr.prev;
    curr.prev = curr.next;
    curr.next = temp;
    curr = curr.prev;
  }
  return temp ? temp.prev : head;
}`,
    pyStarter: `def reverse_dll(head):
    curr, temp = head, None
    while curr:
        temp = curr.prev
        curr.prev = curr.next
        curr = curr.prev
    return temp.prev if temp else head`,
    pySolution: `def reverse_dll(head):
    curr, temp = head, None
    while curr:
        temp = curr.prev
        curr.prev = curr.next
        curr.next = temp
        curr = curr.prev
    return temp.prev if temp else head`,
    tsStarter: `function reverseDLL(head: DoublyListNode | null): DoublyListNode | null {
  let curr = head, temp: DoublyListNode | null = null;
  while (curr) {
    temp = curr.prev;
    curr.prev = curr.next;
    curr = curr.prev;
  }
  return temp ? temp.prev : head;
}`,
    tsSolution: `function reverseDLL(head: DoublyListNode | null): DoublyListNode | null {
  let curr = head, temp: DoublyListNode | null = null;
  while (curr) {
    temp = curr.prev;
    curr.prev = curr.next;
    curr.next = temp;
    curr = curr.prev;
  }
  return temp ? temp.prev : head;
}`,
    cppStarter: `DNode* reverseDLL(DNode* head) {
  DNode *curr = head, *temp = nullptr;
  while (curr) {
    temp = curr->prev;
    curr->prev = curr->next;
    curr = curr->prev;
  }
  return temp ? temp->prev : head;
}`,
    cppSolution: `DNode* reverseDLL(DNode* head) {
  DNode *curr = head, *temp = nullptr;
  while (curr) {
    temp = curr->prev;
    curr->prev = curr->next;
    curr->next = temp;
    curr = curr->prev;
  }
  return temp ? temp->prev : head;
}`,
    jsSig: 'reverseDLL(head: DoublyListNode | null)',
    pySig: 'reverse_dll(head: Optional[DoublyListNode]) -> Optional[DoublyListNode]',
    tsSig: 'reverseDLL(head: DoublyListNode | null): DoublyListNode | null',
    cppSig: 'DNode* reverseDLL(DNode* head)',
    inputExample: 'head = { val: 1 <-> val: 2 <-> val: 3 }',
    expectedExample: '{ val: 3 <-> val: 2 <-> val: 1 }',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · 3 Nodes', dllValues: [1, 2, 3], inputDisplay: 'head = { val: 1 <-> val: 2 <-> val: 3 }', expectedDisplay: '{ val: 3 <-> val: 2 <-> val: 1 }', timeLimitMs: 25 },
    ],
  },
  {
    slugBase: 'stack-frame-leak-guard',
    titleBase: 'Stack Frame Leak Guard',
    fnName: 'popFrame',
    category: 'MemoryLeak',
    tags: ['Pointers', 'MemoryLeak', 'CallStack'],
    crimeScene: true,
    difficulty: 'EASY',
    description:
      'Pop the top execution frame from an intrusive stack without leaving `popped.next` pointing into the active stack chain.',
    jsStarter: `function popFrame(top) {
  if (!top) return null;
  const nextTop = top.next;
  return nextTop;
}`,
    jsSolution: `function popFrame(top) {
  if (!top) return null;
  const nextTop = top.next;
  top.next = null;
  return nextTop;
}`,
    pyStarter: `def pop_frame(top):
    if not top:
        return None
    next_top = top.next
    return next_top`,
    pySolution: `def pop_frame(top):
    if not top:
        return None
    next_top = top.next
    top.next = None
    return next_top`,
    tsStarter: `function popFrame(top: StackNode | null): StackNode | null {
  if (!top) return null;
  const nextTop = top.next;
  return nextTop;
}`,
    tsSolution: `function popFrame(top: StackNode | null): StackNode | null {
  if (!top) return null;
  const nextTop = top.next;
  top.next = null;
  return nextTop;
}`,
    cppStarter: `StackNode* popFrame(StackNode* top) {
  if (!top) return nullptr;
  StackNode* nextTop = top->next;
  return nextTop;
}`,
    cppSolution: `StackNode* popFrame(StackNode* top) {
  if (!top) return nullptr;
  StackNode* nextTop = top->next;
  top->next = nullptr;
  return nextTop;
}`,
    jsSig: 'popFrame(top: StackNode | null)',
    pySig: 'pop_frame(top: Optional[StackNode]) -> Optional[StackNode]',
    tsSig: 'popFrame(top: StackNode | null): StackNode | null',
    cppSig: 'StackNode* popFrame(StackNode* top)',
    inputExample: 'top = { val: 99, next: { val: 42, next: null } }',
    expectedExample: '{ val: 42, next: null } (0 leaks)',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · Pop Top Frame', inputValues: [99, 42], inputDisplay: 'top = { val: 99, next: { val: 42, next: null } }', expectedDisplay: '{ val: 42, next: null } (0 leaks)', timeLimitMs: 25 },
    ],
  },
  {
    slugBase: 'two-sum-hashmap-bug',
    titleBase: 'Two Sum Hash Map Bug',
    fnName: 'twoSum',
    category: 'Algorithms',
    tags: ['Algorithms', 'HashMap', 'Arrays'],
    crimeScene: false,
    difficulty: 'EASY',
    description:
      '`twoSum(nums, target)` stores each value in a `Map` before checking for its complement, causing it to pair an element with itself when `nums[i] * 2 === target`. Check `seen.has(need)` before inserting `nums[i]`.',
    jsStarter: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    seen.set(nums[i], i);
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
  }
  return [-1, -1];
}`,
    jsSolution: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(nums[i], i);
  }
  return [-1, -1];
}`,
    pyStarter: `def two_sum(nums, target):
    seen = {}
    i = 0
    while i < len(nums):
        need = target - nums[i]
        seen[nums[i]] = i
        if need in seen:
            return [seen[need], i]
        i = i + 1
    return [-1, -1]`,
    pySolution: `def two_sum(nums, target):
    seen = {}
    i = 0
    while i < len(nums):
        need = target - nums[i]
        if need in seen:
            return [seen[need], i]
        seen[nums[i]] = i
        i = i + 1
    return [-1, -1]`,
    tsStarter: `function twoSum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    seen.set(nums[i], i);
    if (seen.has(need)) {
      return [seen.get(need)!, i];
    }
  }
  return [-1, -1];
}`,
    tsSolution: `function twoSum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need)!, i];
    }
    seen.set(nums[i], i);
  }
  return [-1, -1];
}`,
    cppStarter: `std::vector<int> twoSum(std::vector<int> nums, int target) {
  std::unordered_map<int, int> seen;
  for (int i = 0; i < nums.size(); i++) {
    int need = target - nums[i];
    seen[nums[i]] = i;
    if (seen.count(need)) {
      return {seen[need], i};
    }
  }
  return {-1, -1};
}`,
    cppSolution: `std::vector<int> twoSum(std::vector<int> nums, int target) {
  std::unordered_map<int, int> seen;
  for (int i = 0; i < nums.size(); i++) {
    int need = target - nums[i];
    if (seen.count(need)) {
      return {seen[need], i};
    }
    seen[nums[i]] = i;
  }
  return {-1, -1};
}`,
    jsSig: 'twoSum(nums: number[], target: number): number[]',
    pySig: 'two_sum(nums: list[int], target: int) -> list[int]',
    tsSig: 'twoSum(nums: number[], target: number): number[]',
    cppSig: 'std::vector<int> twoSum(std::vector<int> nums, int target)',
    inputExample: 'nums = [3, 2, 4], target = 6',
    expectedExample: '[1, 2]',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · Half-Target Self-Match Trap', args: [[3, 2, 4], 6], expected: [1, 2], paramNames: ['nums', 'target'], inputDisplay: 'nums = [3, 2, 4], target = 6', expectedDisplay: '[1, 2]', timeLimitMs: 25 },
      { id: 't2', suite: 'Basic', name: 'Case #2 · Standard Pair', args: [[2, 7, 11, 15], 9], expected: [0, 1], paramNames: ['nums', 'target'], inputDisplay: 'nums = [2, 7, 11, 15], target = 9', expectedDisplay: '[0, 1]', timeLimitMs: 25 },
      { id: 't3', suite: 'Complex', name: 'Case #3 · Duplicate Values', args: [[3, 3], 6], expected: [0, 1], paramNames: ['nums', 'target'], inputDisplay: 'nums = [3, 3], target = 6', expectedDisplay: '[0, 1]', timeLimitMs: 50 },
    ],
  },
  {
    slugBase: 'binary-search-off-by-one',
    titleBase: 'Binary Search Off-by-One',
    fnName: 'binarySearch',
    category: 'Algorithms',
    tags: ['Algorithms', 'BinarySearch', 'Arrays'],
    crimeScene: false,
    difficulty: 'MEDIUM',
    description:
      '`binarySearch(nums, target)` uses `while (left < right)` instead of `while (left <= right)`, missing the target whenever `left === right` (such as the last element or a 1-element array). Step through with the Variable Debugger to watch `left`, `mid`, and `right` pointers!',
    jsStarter: `function binarySearch(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
    jsSolution: `function binarySearch(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
    pyStarter: `def binary_search(nums, target):
    left = 0
    right = len(nums) - 1
    while left < right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    pySolution: `def binary_search(nums, target):
    left = 0
    right = len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`,
    tsStarter: `function binarySearch(nums: number[], target: number): number {
  let left = 0;
  let right = nums.length - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
    tsSolution: `function binarySearch(nums: number[], target: number): number {
  let left = 0;
  let right = nums.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
    cppStarter: `int binarySearch(std::vector<int> nums, int target) {
  int left = 0;
  int right = nums.size() - 1;
  while (left < right) {
    int mid = (left + right) / 2;
    if (nums[mid] == target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
    cppSolution: `int binarySearch(std::vector<int> nums, int target) {
  int left = 0;
  int right = nums.size() - 1;
  while (left <= right) {
    int mid = (left + right) / 2;
    if (nums[mid] == target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}`,
    jsSig: 'binarySearch(nums: number[], target: number): number',
    pySig: 'binary_search(nums: list[int], target: int) -> int',
    tsSig: 'binarySearch(nums: number[], target: number): number',
    cppSig: 'int binarySearch(std::vector<int> nums, int target)',
    inputExample: 'nums = [-1, 0, 3, 5, 9, 12], target = 12',
    expectedExample: '5',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · Last Element Boundary', args: [[-1, 0, 3, 5, 9, 12], 12], expected: 5, paramNames: ['nums', 'target'], inputDisplay: 'nums = [-1, 0, 3, 5, 9, 12], target = 12', expectedDisplay: '5', timeLimitMs: 25 },
      { id: 't2', suite: 'Basic', name: 'Case #2 · Single Element Match', args: [[7], 7], expected: 0, paramNames: ['nums', 'target'], inputDisplay: 'nums = [7], target = 7', expectedDisplay: '0', timeLimitMs: 25 },
      { id: 't3', suite: 'Complex', name: 'Case #3 · Missing Target', args: [[1, 4, 8, 15, 22], 10], expected: -1, paramNames: ['nums', 'target'], inputDisplay: 'nums = [1, 4, 8, 15, 22], target = 10', expectedDisplay: '-1', timeLimitMs: 50 },
    ],
  },
  {
    slugBase: 'sliding-window-max-sum',
    titleBase: 'Sliding Window Max Sum',
    fnName: 'maxWindowSum',
    category: 'Algorithms',
    tags: ['Algorithms', 'SlidingWindow', 'Arrays'],
    crimeScene: false,
    difficulty: 'MEDIUM',
    description:
      '`maxWindowSum(nums, k)` computes the maximum sum of any contiguous subarray of length `k`, but forgets to subtract the element leaving the left side of the window (`nums[i - k]`).',
    jsStarter: `function maxWindowSum(nums, k) {
  let windowSum = 0;
  let maxSum = -Infinity;
  for (let i = 0; i < nums.length; i++) {
    windowSum += nums[i];
    if (i >= k - 1) {
      if (windowSum > maxSum) maxSum = windowSum;
    }
  }
  return maxSum;
}`,
    jsSolution: `function maxWindowSum(nums, k) {
  let windowSum = 0;
  let maxSum = -Infinity;
  for (let i = 0; i < nums.length; i++) {
    windowSum += nums[i];
    if (i >= k) {
      windowSum -= nums[i - k];
    }
    if (i >= k - 1) {
      if (windowSum > maxSum) maxSum = windowSum;
    }
  }
  return maxSum;
}`,
    pyStarter: `def max_window_sum(nums, k):
    window_sum = 0
    max_sum = -999999
    i = 0
    while i < len(nums):
        window_sum = window_sum + nums[i]
        if i >= k - 1:
            if window_sum > max_sum:
                max_sum = window_sum
        i = i + 1
    return max_sum`,
    pySolution: `def max_window_sum(nums, k):
    window_sum = 0
    max_sum = -999999
    i = 0
    while i < len(nums):
        window_sum = window_sum + nums[i]
        if i >= k:
            window_sum = window_sum - nums[i - k]
        if i >= k - 1:
            if window_sum > max_sum:
                max_sum = window_sum
        i = i + 1
    return max_sum`,
    tsStarter: `function maxWindowSum(nums: number[], k: number): number {
  let windowSum = 0;
  let maxSum = -Infinity;
  for (let i = 0; i < nums.length; i++) {
    windowSum += nums[i];
    if (i >= k - 1) {
      if (windowSum > maxSum) maxSum = windowSum;
    }
  }
  return maxSum;
}`,
    tsSolution: `function maxWindowSum(nums: number[], k: number): number {
  let windowSum = 0;
  let maxSum = -Infinity;
  for (let i = 0; i < nums.length; i++) {
    windowSum += nums[i];
    if (i >= k) {
      windowSum -= nums[i - k];
    }
    if (i >= k - 1) {
      if (windowSum > maxSum) maxSum = windowSum;
    }
  }
  return maxSum;
}`,
    cppStarter: `int maxWindowSum(std::vector<int> nums, int k) {
  int windowSum = 0;
  int maxSum = -999999;
  for (int i = 0; i < nums.size(); i++) {
    windowSum += nums[i];
    if (i >= k - 1) {
      if (windowSum > maxSum) maxSum = windowSum;
    }
  }
  return maxSum;
}`,
    cppSolution: `int maxWindowSum(std::vector<int> nums, int k) {
  int windowSum = 0;
  int maxSum = -999999;
  for (int i = 0; i < nums.size(); i++) {
    windowSum += nums[i];
    if (i >= k) {
      windowSum -= nums[i - k];
    }
    if (i >= k - 1) {
      if (windowSum > maxSum) maxSum = windowSum;
    }
  }
  return maxSum;
}`,
    jsSig: 'maxWindowSum(nums: number[], k: number): number',
    pySig: 'max_window_sum(nums: list[int], k: int) -> int',
    tsSig: 'maxWindowSum(nums: number[], k: number): number',
    cppSig: 'int maxWindowSum(std::vector<int> nums, int k)',
    inputExample: 'nums = [2, 1, 5, 1, 3, 2], k = 3',
    expectedExample: '9',
    tests: [
      { id: 't1', suite: 'Basic', name: 'Case #1 · Window Size 3', args: [[2, 1, 5, 1, 3, 2], 3], expected: 9, paramNames: ['nums', 'target'], inputDisplay: 'nums = [2, 1, 5, 1, 3, 2], k = 3', expectedDisplay: '9', timeLimitMs: 25 },
      { id: 't2', suite: 'Basic', name: 'Case #2 · Window Size 2', args: [[2, 3, 4, 1, 5], 2], expected: 7, paramNames: ['nums', 'k'], inputDisplay: 'nums = [2, 3, 4, 1, 5], k = 2', expectedDisplay: '7', timeLimitMs: 25 },
      { id: 't3', suite: 'Complex', name: 'Case #3 · Negative Numbers', args: [[-2, -1, -5, -1], 2], expected: -3, paramNames: ['nums', 'k'], inputDisplay: 'nums = [-2, -1, -5, -1], k = 2', expectedDisplay: '-3', timeLimitMs: 50 },
    ],
  },
];

const SCENARIO_DOMAINS = [
  'Kernel Allocator',
  'LRU Cache Eviction',
  'Telemetry Ring Buffer',
  'DOM Subtree Pruner',
  'Event Loop Queue',
  'Worker Pool Dispatcher',
  'Graph Cycle Guard',
  'Slab Memory Compactor',
  'WebSocket Frame Queue',
  'Trie Prefix Unlinker',
  'AST Scope Unwinder',
  'Session Pool Reclaimer',
  'B-Tree Leaf Merger',
  'Scheduler Runqueue',
  'Packet Fragment Chain',
  'Undo History Stack',
  'Connection Pool Reaper',
  'Shader Resource Table',
];

const LANG_COMBINATIONS: SupportedLanguage[][] = [
  ['javascript', 'python', 'typescript', 'cpp'],
  ['javascript', 'typescript', 'python'],
  ['javascript', 'python'],
  ['javascript', 'typescript', 'cpp'],
  ['javascript', 'cpp'],
];

const DIFF_LIST: Array<'EASY' | 'MEDIUM' | 'HARD' | 'BOSS'> = ['EASY', 'MEDIUM', 'HARD', 'BOSS'];
const XP_MAP: Record<string, number> = { EASY: 50, MEDIUM: 100, HARD: 200, BOSS: 400 };

function generate108Cases(): Array<typeof schema.cases.$inferInsert> {
  const result: Array<typeof schema.cases.$inferInsert> = [];

  // 1. Canonical 6 flagship cases (exact IDs preserved for direct links & demos)
  const flagshipIds = [
    'case_tail_leak',
    'case_tree_dfs',
    'case_cyclic_trap',
    'case_closure_cache',
    'case_doubly_rev',
    'case_stack_unwind',
    'case_two_sum_bug',
    'case_binary_search_bug',
    'case_max_subarray_window',
  ];

  CASE_BLUEPRINTS.forEach((bp, idx) => {
    const langs: SupportedLanguage[] = ['javascript', 'python', 'typescript', 'cpp'];
    result.push({
      id: flagshipIds[idx],
      slug: bp.slugBase,
      creatorHandle: CREATOR_HANDLES[idx % CREATOR_HANDLES.length],
      title: bp.titleBase,
      description: bp.description,
      difficulty: bp.difficulty,
      xp: XP_MAP[bp.difficulty],
      points: XP_MAP[bp.difficulty] * 2,
      tags: bp.tags,
      availableLanguages: langs,
      crimeScene: bp.crimeScene,
      visibility: 'PUBLIC',
      inviteCode: `CA-${String(101 + idx).padStart(3, '0')}A`,
      solversCount: 420 + (6 - idx) * 215,
      passRate: 52 + ((idx * 13) % 42),
      starterCode: bp.jsStarter,
      solutionCode: bp.jsSolution,
      fnSignature: bp.jsSig,
      starterCodeByLang: {
        javascript: bp.jsStarter,
        python: bp.pyStarter,
        typescript: bp.tsStarter,
        cpp: bp.cppStarter,
      },
      solutionCodeByLang: {
        javascript: bp.jsSolution,
        python: bp.pySolution,
        typescript: bp.tsSolution,
        cpp: bp.cppSolution,
      },
      fnSignatureByLang: {
        javascript: bp.jsSig,
        python: bp.pySig,
        typescript: bp.tsSig,
        cpp: bp.cppSig,
      },
      inputExample: bp.inputExample,
      expectedExample: bp.expectedExample,
      tests: bp.tests,
    });
  });

  // 2. Generate 102 additional realistic production cases (total = 108 cases)
  for (let i = 0; i < 102; i++) {
    const bp = CASE_BLUEPRINTS[i % CASE_BLUEPRINTS.length];
    const domain = SCENARIO_DOMAINS[i % SCENARIO_DOMAINS.length];
    const tier = Math.floor(i / SCENARIO_DOMAINS.length) + 1;
    const diff = DIFF_LIST[(i + tier) % DIFF_LIST.length];
    const langs = LANG_COMBINATIONS[i % LANG_COMBINATIONS.length];
    const num = String(i + 7).padStart(3, '0');

    const starterByLang: Record<string, string> = {};
    const solutionByLang: Record<string, string> = {};
    const sigByLang: Record<string, string> = {};

    const allStarters: Record<SupportedLanguage, string> = {
      javascript: bp.jsStarter,
      python: bp.pyStarter,
      typescript: bp.tsStarter,
      cpp: bp.cppStarter,
    };
    const allSolutions: Record<SupportedLanguage, string> = {
      javascript: bp.jsSolution,
      python: bp.pySolution,
      typescript: bp.tsSolution,
      cpp: bp.cppSolution,
    };
    const allSigs: Record<SupportedLanguage, string> = {
      javascript: bp.jsSig,
      python: bp.pySig,
      typescript: bp.tsSig,
      cpp: bp.cppSig,
    };

    for (const lang of langs) {
      starterByLang[lang] = allStarters[lang];
      solutionByLang[lang] = allSolutions[lang];
      sigByLang[lang] = allSigs[lang];
    }

    const defaultLang = langs[0];
    const slug = `${domain.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${bp.slugBase}-${num}`;
    const title = `${domain}: ${bp.titleBase} #${tier}`;

    result.push({
      id: `case_prod_${num}`,
      slug,
      creatorHandle: CREATOR_HANDLES[(i + 3) % CREATOR_HANDLES.length],
      title,
      description: `Production forensic case in **${domain}** (Tier ${tier}): ${bp.description}`,
      difficulty: diff,
      xp: XP_MAP[diff],
      points: XP_MAP[diff] * 2,
      tags: Array.from(new Set([...bp.tags, domain.split(' ')[0]])),
      availableLanguages: langs,
      crimeScene: bp.crimeScene,
      visibility: 'PUBLIC',
      inviteCode: `CA-${num}P`,
      solversCount: 35 + ((i * 37) % 1450),
      passRate: 38 + ((i * 17) % 56),
      starterCode: starterByLang[defaultLang],
      solutionCode: solutionByLang[defaultLang],
      fnSignature: sigByLang[defaultLang],
      starterCodeByLang: starterByLang,
      solutionCodeByLang: solutionByLang,
      fnSignatureByLang: sigByLang,
      inputExample: bp.inputExample,
      expectedExample: bp.expectedExample,
      tests: bp.tests,
    });
  }

  return result;
}

const LESSON_TOPICS = [
  { topic: 'Memory Forensics & Pointer Safety', tags: ['Pointers', 'LinkedList', 'HeapLeak'] },
  { topic: 'Call Stack & Recursion Diagnostics', tags: ['Recursion', 'CallStack', 'Trees'] },
  { topic: 'Heap Cycles & Closure Retention', tags: ['Graphs', 'MemoryLeak', 'Closures'] },
  { topic: 'Doubly Linked List Rewiring', tags: ['Pointers', 'LinkedList', 'Crime Scene'] },
  { topic: 'Intrusive Stack Frame Unwinding', tags: ['CallStack', 'MemoryLeak', 'Systems'] },
  { topic: 'Binary Tree Traversal Base Cases', tags: ['Trees', 'Recursion', 'DFS'] },
  { topic: 'Ring Buffer Slot Deallocation', tags: ['Buffers', 'Pointers', 'Systems'] },
  { topic: 'LRU Cache Node Eviction Patterns', tags: ['Caching', 'Pointers', 'HeapLeak'] },
  { topic: 'Graph Back-Edge Cycle Detection', tags: ['Graphs', 'Algorithms', 'Crime Scene'] },
  { topic: 'Garbage Collection Root Reachability', tags: ['GC', 'MemoryLeak', 'Runtime'] },
  { topic: 'Sentinel Nodes & Boundary Guards', tags: ['LinkedList', 'EdgeCases', 'Pointers'] },
  { topic: 'Tail Call Optimization & Stack Depth', tags: ['Recursion', 'CallStack', 'Performance'] },
];

function generate105Lessons(): {
  lessons: Array<typeof schema.lessons.$inferInsert>;
  modules: Array<typeof schema.lessonModules.$inferInsert>;
} {
  const lessons: Array<typeof schema.lessons.$inferInsert> = [];
  const modules: Array<typeof schema.lessonModules.$inferInsert> = [];

  for (let i = 0; i < 105; i++) {
    const spec = LESSON_TOPICS[i % LESSON_TOPICS.length];
    const trackNum = Math.floor(i / LESSON_TOPICS.length) + 1;
    const diff = DIFF_LIST[i % DIFF_LIST.length];
    const langs = LANG_COMBINATIONS[i % LANG_COMBINATIONS.length];
    const defaultLang = langs[0];
    const lessonId =
      i === 0
        ? 'lesson_mem_forensics'
        : i === 1
        ? 'lesson_recursion_stack'
        : i === 2
        ? 'lesson_cyclic_heap'
        : `lesson_prod_${String(i + 1).padStart(3, '0')}`;

    const title = trackNum === 1 ? spec.topic : `${spec.topic} — Track ${trackNum}`;
    const bp1 = CASE_BLUEPRINTS[i % CASE_BLUEPRINTS.length];
    const bp2 = CASE_BLUEPRINTS[(i + 1) % CASE_BLUEPRINTS.length];

    lessons.push({
      id: lessonId,
      title,
      subtitle: `Hands-on multi-language visual debugging curriculum for ${spec.topic.toLowerCase()}.`,
      author: CREATOR_HANDLES[i % CREATOR_HANDLES.length],
      difficulty: diff,
      xpReward: 50 + (i % 4) * 25,
      estimatedMinutes: 10 + (i % 12),
      tags: spec.tags,
      availableLanguages: langs,
      overview: `Inspect live Call Stack frames and Heap Memory graphs for ${spec.topic}. Switch seamlessly between ${langs.join(', ')} to compare runtime pointer safety and memory reclamation.`,
      objectives: [
        `Trace pointer & stack mutations across ${langs.length} supported language runtimes.`,
        `Identify root-cause memory leaks or unbounded recursion in ${spec.topic}.`,
        `Verify 0 heap leaks on the interactive visual memory canvas.`,
      ],
    });

    const pair = [bp1, bp2];
    pair.forEach((bp, mIdx) => {
      const modId =
        i === 0 && mIdx === 0
          ? 'm1'
          : i === 0 && mIdx === 1
          ? 'm2'
          : `${lessonId}_m${mIdx + 1}`;

      const starterByLang: Record<string, string> = {};
      const solutionByLang: Record<string, string> = {};
      const sigByLang: Record<string, string> = {};
      const allS: Record<SupportedLanguage, string> = {
        javascript: bp.jsStarter,
        python: bp.pyStarter,
        typescript: bp.tsStarter,
        cpp: bp.cppStarter,
      };
      const allSol: Record<SupportedLanguage, string> = {
        javascript: bp.jsSolution,
        python: bp.pySolution,
        typescript: bp.tsSolution,
        cpp: bp.cppSolution,
      };
      const allSig: Record<SupportedLanguage, string> = {
        javascript: bp.jsSig,
        python: bp.pySig,
        typescript: bp.tsSig,
        cpp: bp.cppSig,
      };
      for (const l of langs) {
        starterByLang[l] = allS[l];
        solutionByLang[l] = allSol[l];
        sigByLang[l] = allSig[l];
      }

      const nodes = [10 + (i % 5) * 5, 20 + (i % 5) * 5, 30 + (i % 5) * 5];
      modules.push({
        id: modId,
        lessonId,
        orderIndex: mIdx + 1,
        codeLabel: `Module 0${mIdx + 1}: ${bp.titleBase}`,
        shortLabel: `0${mIdx + 1}. ${bp.titleBase}`,
        title: `${bp.titleBase} Diagnostics`,
        duration: `${4 + mIdx * 2}m`,
        xp: 25 + (i % 3) * 10,
        p1: bp.description,
        p2: `Step through the Call Stack & Heap Graph below, switch languages in the custom selector, and verify 0 memory leaks.`,
        markdown: `# ${bp.titleBase}

${bp.description}

:::code-sim{file="lesson_demo.js"}
:::memory-graph{highlight="leak"}`,
        availableLanguages: langs,
        starterCode: starterByLang[defaultLang],
        solutionCode: solutionByLang[defaultLang],
        fnSignature: sigByLang[defaultLang],
        starterCodeByLang: starterByLang,
        solutionCodeByLang: solutionByLang,
        fnSignatureByLang: sigByLang,
        inputNodes: nodes,
        inputJson: JSON.stringify(nodes),
      });
    });
  }

  return { lessons, modules };
}

function generate105Traces(
  seededCases: Array<typeof schema.cases.$inferInsert>
): Array<typeof schema.sharedTraces.$inferInsert> {
  const extMap: Record<SupportedLanguage, string> = {
    javascript: 'js',
    python: 'py',
    typescript: 'ts',
    cpp: 'cpp',
  };

  const traces: Array<typeof schema.sharedTraces.$inferInsert> = [];
  for (let i = 0; i < 105; i++) {
    const c = seededCases[i % seededCases.length];
    const langs = (c.availableLanguages as SupportedLanguage[]) || ['javascript'];
    const lang = langs[i % langs.length];
    const id = i === 0 ? 'tr_9f2a' : `tr_${(1000 + i).toString(16)}`;
    const code = (c.starterCodeByLang as Record<string, string>)?.[lang] || c.starterCode;

    traces.push({
      id,
      authorHandle: CREATOR_HANDLES[i % CREATOR_HANDLES.length],
      language: lang,
      fileName: `${c.slug}.${extMap[lang]}`,
      caseId: c.id,
      step: 2 + (i % 4),
      maxSteps: 6,
      code,
      isLeaked: i % 3 !== 0,
    });
  }
  return traces;
}

function generate105Parties(
  seededCases: Array<typeof schema.cases.$inferInsert>
): Array<typeof schema.parties.$inferInsert> {
  const modes = ['1v1', '2v2', '3v3', '4v4', '5v5'];
  const timers = [10, 15, 20, 25, 30, 45];
  const parties: Array<typeof schema.parties.$inferInsert> = [];

  for (let i = 0; i < 105; i++) {
    const c = seededCases[i % seededCases.length];
    const langs = (c.availableLanguages as SupportedLanguage[]) || ['javascript'];
    const lang = langs[i % langs.length];
    const code = i === 0 ? 'CA-7K2M' : `CA-${String(1000 + i).toUpperCase().slice(-4)}`;

    parties.push({
      code,
      mode: modes[i % modes.length],
      timerMinutes: timers[i % timers.length],
      caseId: c.id,
      language: lang,
      status: 'WAITING',
    });
  }
  return parties;
}

async function batchInsert<T>(
  label: string,
  rows: T[],
  fn: (chunk: T[]) => Promise<unknown>,
  chunkSize = 25
) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    await fn(rows.slice(i, i + chunkSize));
  }
  console.log(`[CodeArena Seed] ${label}: ${rows.length} rows ready.`);
}

async function seed() {
  const db = getDb();
  console.log('[CodeArena Seed] Starting production-scale Supabase seed (user/account tables untouched)...');

  const casesData = generate108Cases();
  await batchInsert('cases', casesData, (chunk) =>
    db.insert(schema.cases).values(chunk).onConflictDoNothing({ target: schema.cases.id })
  );

  const { lessons: lessonsData, modules: modulesData } = generate105Lessons();
  await batchInsert('lessons', lessonsData, (chunk) =>
    db.insert(schema.lessons).values(chunk).onConflictDoNothing({ target: schema.lessons.id })
  );
  await batchInsert('lesson_modules', modulesData, (chunk) =>
    db
      .insert(schema.lessonModules)
      .values(chunk)
      .onConflictDoNothing({ target: schema.lessonModules.id })
  );

  const tracesData = generate105Traces(casesData);
  await batchInsert('shared_traces', tracesData, (chunk) =>
    db
      .insert(schema.sharedTraces)
      .values(chunk)
      .onConflictDoNothing({ target: schema.sharedTraces.id })
  );

  const partiesData = generate105Parties(casesData);
  await batchInsert('parties', partiesData, (chunk) =>
    db.insert(schema.parties).values(chunk).onConflictDoNothing({ target: schema.parties.code })
  );

  console.log('[CodeArena Seed] Completed successfully (108 cases, 105 lessons / 210 modules, 105 shared_traces, 105 parties).');
  await closeDb();
}

seed().catch((err) => {
  console.error('[CodeArena Seed] Failed:', err);
  process.exit(1);
});
