import {
  pgTable,
  text,
  integer,
  boolean,
  real,
  timestamp,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

export type SupportedLanguage = 'javascript' | 'python' | 'typescript' | 'cpp' | 'lua';

// ============================================================================
// 1. Better Auth Core Tables (PostgreSQL + Drizzle Adapter)
// ============================================================================
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  handle: text('handle').unique(),
  bio: text('bio').notNull().default('Systems & pointer forensics enthusiast'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

// ============================================================================
// 2. User Statistics & Settings
// ============================================================================
export const userStats = pgTable('user_stats', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull().default(1400),
  xp: integer('xp').notNull().default(0),
  casesSolved: integer('cases_solved').notNull().default(0),
  casesCreated: integer('cases_created').notNull().default(0),
  partyWins: integer('party_wins').notNull().default(0),
  partyLosses: integer('party_losses').notNull().default(0),
  currentStreak: integer('current_streak').notNull().default(1),
  longestStreak: integer('longest_streak').notNull().default(1),
  lastActiveDate: timestamp('last_active_date', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userSettings = pgTable('user_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  theme: text('theme').notNull().default('dark'),
  editorFontSize: integer('editor_font_size').notNull().default(14),
  traceSpeed: text('trace_speed').notNull().default('1x'),
  highlightLeaks: boolean('highlight_leaks').notNull().default(true),
  inlineVars: boolean('inline_vars').notNull().default(true),
  allowInvites: text('allow_invites').notNull().default('EVERYONE'),
  publicProfile: boolean('public_profile').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ============================================================================
// 3. Debugging Cases (Multi-Language), Per-Language Drafts, Invites & Submissions
// ============================================================================
export interface CaseTestJson {
  id: string;
  suite: 'Basic' | 'Complex' | 'Random';
  name: string;
  args?: unknown[];
  expected?: unknown;
  paramNames?: string[];
  paramTypes?: string[];
  expectedType?: string;
  computeExpected?: boolean;
  tags?: string[];
  inputValues?: number[];
  treeSpec?: unknown;
  treeDepth?: number;
  cycleValues?: number[];
  sessionId?: string;
  dllValues?: number[];
  inputDisplay: string;
  expectedDisplay: string;
  timeLimitMs: number;
}

export interface SuiteTimeLimitsJson {
  basic: number;
  complex: number;
  random: number;
}

export interface RandomTestFieldSpec {
  name: string;
  type: 'int' | 'float' | 'string' | 'boolean' | 'int_array' | 'string_array' | 'object';
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  charset?: string;
  unique?: boolean;
  sorted?: boolean;
  fields?: RandomTestFieldSpec[];
}

export interface RandomTestConfigJson {
  enabled: boolean;
  count: number;
  timeLimitMs: number;
  seed?: string;
  args: RandomTestFieldSpec[];
}

export const cases = pgTable(
  'cases',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    creatorId: text('creator_id').references(() => user.id, { onDelete: 'set null' }),
    creatorHandle: text('creator_handle').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    difficulty: text('difficulty').notNull(), // EASY | MEDIUM | HARD | BOSS
    xp: integer('xp').notNull().default(50),
    points: integer('points').notNull().default(100),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    availableLanguages: jsonb('available_languages')
      .$type<SupportedLanguage[]>()
      .notNull()
      .default(['javascript']),
    crimeScene: boolean('crime_scene').notNull().default(true),
    visibility: text('visibility').notNull().default('PUBLIC'), // PUBLIC | PRIVATE
    inviteCode: text('invite_code').notNull().unique(),
    inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
    inviteMaxUses: integer('invite_max_uses'),
    inviteUsesCount: integer('invite_uses_count').notNull().default(0),
    solversCount: integer('solvers_count').notNull().default(0),
    passRate: integer('pass_rate').notNull().default(100),
    starterCode: text('starter_code').notNull(),
    solutionCode: text('solution_code').notNull(),
    fnSignature: text('fn_signature').notNull().default('solve(input)'),
    starterCodeByLang: jsonb('starter_code_by_lang')
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    solutionCodeByLang: jsonb('solution_code_by_lang')
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    fnSignatureByLang: jsonb('fn_signature_by_lang')
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    inputExample: text('input_example').notNull().default(''),
    expectedExample: text('expected_example').notNull().default(''),
    tests: jsonb('tests').$type<CaseTestJson[]>().notNull().default([]),
    testGeneratorCode: text('test_generator_code').notNull().default(''),
    suiteTimeLimits: jsonb('suite_time_limits')
      .$type<SuiteTimeLimitsJson>()
      .notNull()
      .default({ basic: 50, complex: 150, random: 100 }),
    randomTestConfig: jsonb('random_test_config').$type<RandomTestConfigJson | null>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cases_visibility').on(table.visibility),
    index('idx_cases_difficulty').on(table.difficulty),
    index('idx_cases_creator_created').on(table.creatorId, table.createdAt),
  ]
);

export const caseDrafts = pgTable(
  'case_drafts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    caseId: text('case_id')
      .notNull()
      .references(() => cases.id, { onDelete: 'cascade' }),
    language: text('language').notNull().default('javascript'),
    draftCode: text('draft_code').notNull(),
    status: text('status').notNull().default('UNSOLVED'), // UNSOLVED | DRAFT | SOLVED
    solvedAt: timestamp('solved_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.caseId, table.language] }),
    index('idx_case_drafts_user_status').on(table.userId, table.status, table.updatedAt),
  ]
);

export const caseInvites = pgTable(
  'case_invites',
  {
    id: text('id').primaryKey(),
    caseId: text('case_id')
      .notNull()
      .references(() => cases.id, { onDelete: 'cascade' }),
    inviterId: text('inviter_id').references(() => user.id, { onDelete: 'set null' }),
    inviteeUserId: text('invitee_user_id').references(() => user.id, { onDelete: 'cascade' }),
    inviteeHandle: text('invitee_handle'),
    inviteeEmail: text('invitee_email'),
    role: text('role').notNull().default('Solver'),
    source: text('source').notNull().default('DIRECT'), // DIRECT | CODE
    status: text('status').notNull().default('PENDING'), // PENDING | ACCEPTED | DECLINED | REVOKED
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_case_invites_case').on(table.caseId),
    index('idx_case_invites_invitee_user').on(table.inviteeUserId, table.status),
  ]
);

export const submissions = pgTable(
  'submissions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    caseId: text('case_id')
      .notNull()
      .references(() => cases.id, { onDelete: 'cascade' }),
    partyCode: text('party_code'),
    language: text('language').notNull().default('javascript'),
    code: text('code').notNull(),
    status: text('status').notNull(), // ACCEPTED | WRONG_ANSWER | RUNTIME_ERROR | STEP_LIMIT
    passedTests: integer('passed_tests').notNull().default(0),
    totalTests: integer('total_tests').notNull().default(0),
    executionSteps: integer('execution_steps').notNull().default(0),
    runtimeMs: real('runtime_ms').notNull().default(0),
    xpAwarded: integer('xp_awarded').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_submissions_user').on(table.userId),
    index('idx_submissions_case').on(table.caseId),
    index('idx_submissions_user_status_created').on(table.userId, table.status, table.createdAt),
  ]
);

// ============================================================================
// 4. Interactive Lessons & Modules (Multi-Language)
// ============================================================================
export const lessons = pgTable(
  'lessons',
  {
    id: text('id').primaryKey(),
    creatorId: text('creator_id').references(() => user.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull(),
    author: text('author').notNull(),
    difficulty: text('difficulty').notNull(), // EASY | MEDIUM | HARD | BOSS
    xpReward: integer('xp_reward').notNull().default(75),
    estimatedMinutes: integer('estimated_minutes').notNull().default(12),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    availableLanguages: jsonb('available_languages')
      .$type<SupportedLanguage[]>()
      .notNull()
      .default(['javascript']),
    overview: text('overview').notNull(),
    objectives: jsonb('objectives').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_lessons_creator_created').on(table.creatorId, table.createdAt)]
);

export const lessonModules = pgTable(
  'lesson_modules',
  {
    id: text('id').primaryKey(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull().default(1),
    codeLabel: text('code_label').notNull(),
    shortLabel: text('short_label').notNull(),
    title: text('title').notNull(),
    duration: text('duration').notNull().default('5m'),
    xp: integer('xp').notNull().default(25),
    p1: text('p1').notNull().default(''),
    p2: text('p2').notNull().default(''),
    markdown: text('markdown').notNull().default(''),
    availableLanguages: jsonb('available_languages')
      .$type<SupportedLanguage[]>()
      .notNull()
      .default(['javascript']),
    starterCode: text('starter_code').notNull(),
    solutionCode: text('solution_code').notNull(),
    fnSignature: text('fn_signature').notNull().default('solve(input)'),
    starterCodeByLang: jsonb('starter_code_by_lang')
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    solutionCodeByLang: jsonb('solution_code_by_lang')
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    fnSignatureByLang: jsonb('fn_signature_by_lang')
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    inputNodes: jsonb('input_nodes').$type<number[]>().notNull().default([10, 20, 30]),
    inputJson: text('input_json').notNull().default('[10, 20, 30]'),
  },
  (table) => [index('idx_lesson_modules_lesson').on(table.lessonId)]
);

export const lessonProgress = pgTable(
  'lesson_progress',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    moduleId: text('module_id')
      .notNull()
      .references(() => lessonModules.id, { onDelete: 'cascade' }),
    language: text('language').notNull().default('javascript'),
    completed: boolean('completed').notNull().default(false),
    draftCode: text('draft_code'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.moduleId] })]
);

// ============================================================================
// 5. Party Battles (1v1 - 5v5), Real-Time SSE Rooms & Waiting Room Chat
// ============================================================================
export const parties = pgTable('parties', {
  code: text('code').primaryKey(),
  hostId: text('host_id').references(() => user.id, { onDelete: 'set null' }),
  mode: text('mode').notNull().default('3v3'), // 1v1 | 2v2 | 3v3 | 4v4 | 5v5
  timerMinutes: integer('timer_minutes').notNull().default(20),
  caseId: text('case_id').references(() => cases.id, { onDelete: 'set null' }),
  language: text('language').notNull().default('javascript'),
  status: text('status').notNull().default('WAITING'), // WAITING | IN_PROGRESS | FINISHED
  winnerTeam: text('winner_team'), // ALPHA | BRAVO | DRAW
  startedAt: timestamp('started_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const partyMembers = pgTable(
  'party_members',
  {
    id: text('id').primaryKey(),
    partyCode: text('party_code')
      .notNull()
      .references(() => parties.code, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    handle: text('handle').notNull(),
    team: text('team').notNull().default('ALPHA'), // ALPHA | BRAVO
    role: text('role').notNull().default('Member'), // Host | Member
    elo: integer('elo').notNull().default(1400),
    ready: boolean('ready').notNull().default(false),
    status: text('status').notNull().default('WAITING'), // WAITING | IN_PROGRESS | SOLVED | TIMED_OUT
    score: integer('score').notNull().default(0),
    passedTests: integer('passed_tests').notNull().default(0),
    totalTests: integer('total_tests').notNull().default(0),
    solveTimeSec: integer('solve_time_sec'),
    runtimeMs: real('runtime_ms'),
    steps: integer('steps'),
    eloDelta: integer('elo_delta').notNull().default(0),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_party_members_code').on(table.partyCode),
    index('idx_party_members_user_joined').on(table.userId, table.joinedAt),
  ]
);

export const partyMessages = pgTable(
  'party_messages',
  {
    id: text('id').primaryKey(),
    partyCode: text('party_code')
      .notNull()
      .references(() => parties.code, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    senderHandle: text('sender_handle').notNull(),
    senderTeam: text('sender_team').notNull().default('ALPHA'),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_party_messages_code_created').on(table.partyCode, table.createdAt)]
);

export const partyHistory = pgTable(
  'party_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    partyCode: text('party_code'),
    result: text('result').notNull(), // WIN | LOSS
    mode: text('mode').notNull(),
    language: text('language').notNull().default('javascript'),
    caseTitle: text('case_title').notNull(),
    team: text('team').notNull(),
    duration: text('duration').notNull(),
    delta: text('delta').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_party_history_user').on(table.userId)]
);

// ============================================================================
// 6. Shared Traces & Notifications
// ============================================================================
export const sharedTraces = pgTable('shared_traces', {
  id: text('id').primaryKey(),
  authorHandle: text('author_handle').notNull(),
  language: text('language').notNull().default('javascript'),
  fileName: text('file_name').notNull(),
  caseId: text('case_id').notNull(),
  step: integer('step').notNull().default(0),
  maxSteps: integer('max_steps').notNull().default(1),
  code: text('code').notNull(),
  isLeaked: boolean('is_leaked').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    color: text('color').notNull().default('text-cyan-stack'),
    border: text('border').notNull().default('border-indigo-signal'),
    text: text('text').notNull(),
    actionLabel: text('action_label').notNull().default('Accept'),
    targetPage: text('target_page').notNull().default('cases'),
    targetCaseId: text('target_case_id'),
    inviteId: text('invite_id').references(() => caseInvites.id, { onDelete: 'set null' }),
    unread: boolean('unread').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_notifications_user').on(table.userId),
    index('idx_notifications_user_unread').on(table.userId, table.unread, table.createdAt),
  ]
);
