import { randomInt } from 'node:crypto';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { getDb, schema } from '../db/index.js';
import type { SupportedLanguage } from '../db/schema.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';
import { partyBus } from '../realtime/partyBus.js';
import { parsePagination } from '../lib/http.js';
import { queryUserPartyHistory } from '../lib/queries.js';

export const partiesRoutes = new Hono<{ Variables: AppVariables }>();

const languageEnum = z.enum(['javascript', 'python', 'typescript', 'cpp', 'lua']);

const createPartySchema = z
  .object({
    mode: z.enum(['1v1', '2v2', '3v3', '4v4', '5v5']).default('3v3'),
    timerMinutes: z.number().int().min(1).max(1440).default(20),
    caseId: z.string().min(1),
    language: languageEnum.optional(),
  })
  .optional();

const updatePartySchema = z.object({
  mode: z.enum(['1v1', '2v2', '3v3', '4v4', '5v5']).optional(),
  timerMinutes: z.number().int().min(1).max(1440).optional(),
  caseId: z.string().nullable().optional(),
  language: languageEnum.optional(),
  status: z.enum(['WAITING', 'IN_PROGRESS', 'FINISHED']).optional(),
});

const teamSwitchSchema = z.object({
  team: z.enum(['ALPHA', 'BRAVO']),
});

const chatMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(500, 'Message max length is 500 characters'),
});

const finishPartySchema = z.object({
  outcome: z.enum(['WIN', 'LOSS']),
  mode: z.string(),
  caseTitle: z.string(),
  language: languageEnum.default('javascript'),
  team: z.string(),
  duration: z.string(),
  eloDelta: z.number().int(),
  xpEarned: z.number().int().min(0),
});


export function canAccessPartyLobby(
  status: string,
  isMember: boolean
):
  | { ok: true; action: 'LOBBY' | 'REDIRECT_ARENA' | 'REDIRECT_RESULTS' }
  | { ok: false; reason: string } {
  if (status === 'WAITING') {
    return { ok: true, action: 'LOBBY' };
  }
  if (status === 'IN_PROGRESS') {
    if (isMember) return { ok: true, action: 'REDIRECT_ARENA' };
    return {
      ok: false,
      reason: 'This party match has already started. New players cannot enter the waiting room.',
    };
  }
  if (status === 'FINISHED') {
    if (isMember) return { ok: true, action: 'REDIRECT_RESULTS' };
    return {
      ok: false,
      reason: 'This party match has already ended.',
    };
  }
  return { ok: false, reason: 'This party room is no longer accepting players.' };
}

export function canStartPartyMatch(
  alphaMembers: Array<{ ready: boolean }>,
  bravoMembers: Array<{ ready: boolean }>
): { ok: boolean; reason?: string } {
  if (alphaMembers.length === 0 || bravoMembers.length === 0) {
    return {
      ok: false,
      reason: 'Both Team Alpha and Team Bravo must have at least 1 player before starting the match.',
    };
  }
  const alphaReady = alphaMembers.every((m) => Boolean(m.ready));
  const bravoReady = bravoMembers.every((m) => Boolean(m.ready));
  if (!alphaReady && !bravoReady) {
    return {
      ok: false,
      reason: 'Both Team Alpha and Team Bravo must be ready before starting the match.',
    };
  }
  if (!alphaReady) {
    return {
      ok: false,
      reason: 'All players on Team Alpha must be ready before starting the match.',
    };
  }
  if (!bravoReady) {
    return {
      ok: false,
      reason: 'All players on Team Bravo must be ready before starting the match.',
    };
  }
  return { ok: true };
}

export function pickRandomAvailableTeam(
  alphaCount: number,
  bravoCount: number,
  teamCap: number
): 'ALPHA' | 'BRAVO' | null {
  const candidates: Array<'ALPHA' | 'BRAVO'> = [];
  if (alphaCount < teamCap) candidates.push('ALPHA');
  if (bravoCount < teamCap) candidates.push('BRAVO');
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  return candidates[randomInt(0, candidates.length)];
}

export function sanitizeChatText(raw: string): string {
  // Only allow plain text and emojis (strip HTML tags and control characters)
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 500);
}

function getTeamCap(mode: string): number {
  const cap = Number(String(mode || '3v3').split('v')[0]);
  return Number.isFinite(cap) && cap >= 1 && cap <= 5 ? cap : 3;
}

function formatRelativeTime(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
}

async function resolveValidLanguageForCase(
  caseId: string | null | undefined,
  requested?: SupportedLanguage
): Promise<SupportedLanguage> {
  if (!caseId) return requested || 'javascript';
  const db = getDb();
  const [cRow] = await db
    .select()
    .from(schema.cases)
    .where(eq(schema.cases.id, caseId))
    .limit(1);
  const avail: SupportedLanguage[] =
    cRow && Array.isArray(cRow.availableLanguages) && cRow.availableLanguages.length > 0
      ? cRow.availableLanguages
      : ['javascript'];
  if (requested && avail.includes(requested)) return requested;
  return avail[0];
}

export async function loadPartySnapshot(
  code: string,
  currentUserId?: string,
  currentHandle?: string,
  opts: { includeMessages?: boolean; includeHistory?: boolean } = {}
) {
  const includeMessages = opts.includeMessages !== false;
  const includeHistory = opts.includeHistory === true;
  const db = getDb();
  const [party] = await db
    .select()
    .from(schema.parties)
    .where(eq(schema.parties.code, code))
    .limit(1);
  if (!party) return null;

  const [members, messages, historyRows] = await Promise.all([
    db
      .select()
      .from(schema.partyMembers)
      .where(eq(schema.partyMembers.partyCode, code))
      .orderBy(asc(schema.partyMembers.joinedAt)),
    includeMessages
      ? db
          .select()
          .from(schema.partyMessages)
          .where(eq(schema.partyMessages.partyCode, code))
          .orderBy(asc(schema.partyMessages.createdAt))
          .limit(60)
      : Promise.resolve([]),
    includeHistory && currentUserId
      ? db
          .select()
          .from(schema.partyHistory)
          .where(eq(schema.partyHistory.userId, currentUserId))
          .orderBy(desc(schema.partyHistory.createdAt))
          .limit(10)
      : Promise.resolve([]),
  ]);

  const mapMember = (m: (typeof members)[number]) => ({
    id: m.id,
    handle: m.handle,
    team: m.team,
    role: m.role,
    elo: m.elo,
    ready: m.ready,
    status: m.status,
    score: m.score,
    passedTests: m.passedTests,
    totalTests: m.totalTests,
    solveTimeSec: m.solveTimeSec,
    runtimeMs: m.runtimeMs,
    steps: m.steps,
    eloDelta: m.eloDelta,
    isYou: currentUserId ? m.userId === currentUserId || m.handle === currentHandle : false,
  });

  return {
    code: party.code,
    hostId: party.hostId,
    mode: party.mode,
    timerMinutes: party.timerMinutes,
    caseId: party.caseId,
    language: party.language,
    status: party.status,
    winnerTeam: party.winnerTeam,
    startedAt: party.startedAt ? party.startedAt.toISOString() : null,
    endsAt: party.endsAt ? party.endsAt.toISOString() : null,
    alpha: members.filter((m) => m.team === 'ALPHA').map(mapMember),
    bravo: members.filter((m) => m.team === 'BRAVO').map(mapMember),
    messages: messages.map((msg) => ({
      id: msg.id,
      senderHandle: msg.senderHandle,
      senderTeam: msg.senderTeam,
      content: msg.content,
      createdAt: msg.createdAt.toISOString(),
      timeLabel: new Date(msg.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    })),
    history: historyRows.map((h) => ({
      id: h.id,
      result: h.result,
      mode: h.mode,
      language: h.language,
      caseTitle: h.caseTitle,
      team: h.team,
      duration: h.duration,
      when: formatRelativeTime(h.createdAt),
      delta: h.delta,
    })),
  };
}

partiesRoutes.get('/', requireAuth, async (c) => {
  const user = c.get('user')!;
  const db = getDb();

  // Prefer the user's currently active party membership (WAITING or IN_PROGRESS)
  const myMemberships = await db
    .select({
      partyCode: schema.partyMembers.partyCode,
      status: schema.parties.status,
    })
    .from(schema.partyMembers)
    .innerJoin(schema.parties, eq(schema.partyMembers.partyCode, schema.parties.code))
    .where(eq(schema.partyMembers.userId, user.id))
    .orderBy(desc(schema.partyMembers.joinedAt))
    .limit(5);

  const activeMembership = myMemberships.find(
    (m) => m.status === 'WAITING' || m.status === 'IN_PROGRESS'
  );

  let targetCode = activeMembership?.partyCode;
  if (!targetCode) {
    const [latest] = await db
      .select({ code: schema.parties.code })
      .from(schema.parties)
      .where(eq(schema.parties.status, 'WAITING'))
      .orderBy(desc(schema.parties.updatedAt))
      .limit(1);
    targetCode = latest?.code;
  }

  if (!targetCode) return c.json({ party: null });
  const snapshot = await loadPartySnapshot(targetCode, user.id, user.handle, {
    includeMessages: false,
    includeHistory: true,
  });
  return c.json({ party: snapshot });
});

partiesRoutes.get('/history', requireAuth, async (c) => {
  const user = c.get('user')!;
  const { limit, offset } = parsePagination(c, 20, 100);
  const page = await queryUserPartyHistory({ userId: user.id, limit, offset });
  return c.json({ history: page.items, ...page });
});

partiesRoutes.get('/:code', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const snapshot = await loadPartySnapshot(code, user.id, user.handle);
  if (!snapshot) return c.json({ error: `Party room ${code} not found` }, 404);

  const isMember =
    snapshot.alpha.some((m) => m.isYou) || snapshot.bravo.some((m) => m.isYou);
  const access = canAccessPartyLobby(snapshot.status, isMember);
  if (!access.ok) {
    return c.json(
      {
        error: access.reason,
        locked: true,
        status: snapshot.status,
      },
      409
    );
  }

  return c.json({ party: snapshot, lobbyAction: access.action });
});

partiesRoutes.post('/', requireAuth, zValidator('json', createPartySchema), async (c) => {
  const user = c.get('user')!;
  const body = c.req.valid('json');
  const db = getDb();
  const code = `CA-${nanoid(4).toUpperCase()}`;

  const caseId = body?.caseId || null;
  if (!caseId) {
    return c.json({ error: 'Selecting a case is required to create a party room.' }, 400);
  }
  const [selectedCaseRow] = await db
    .select({ id: schema.cases.id, visibility: schema.cases.visibility })
    .from(schema.cases)
    .where(eq(schema.cases.id, caseId))
    .limit(1);
  if (!selectedCaseRow) {
    return c.json({ error: 'Selected case not found.' }, 404);
  }
  if (selectedCaseRow.visibility !== 'PUBLIC') {
    return c.json(
      { error: 'Private cases cannot be selected for open Party rooms. Please choose a Public case.' },
      403
    );
  }
  const mode = body?.mode || '3v3';
  const timerMinutes = body?.timerMinutes || 20;
  const language = await resolveValidLanguageForCase(caseId, body?.language);

  const [stats] = await db
    .select()
    .from(schema.userStats)
    .where(eq(schema.userStats.userId, user.id))
    .limit(1);

  const initialTeam = pickRandomAvailableTeam(0, 0, getTeamCap(mode)) || 'ALPHA';

  await db.insert(schema.parties).values({
    code,
    hostId: user.id,
    mode,
    timerMinutes,
    caseId,
    language,
    status: 'WAITING',
  });

  await db.insert(schema.partyMembers).values({
    id: `pm_${nanoid(10)}`,
    partyCode: code,
    userId: user.id,
    handle: user.handle,
    team: initialTeam,
    role: 'Host',
    elo: stats?.rating ?? 1400,
    ready: true,
    status: 'WAITING',
  });

  const snapshot = await loadPartySnapshot(code, user.id, user.handle);
  return c.json({ party: snapshot }, 201);
});

// Production Join Party Logic:
// - Rejects if room doesn't exist, already started/finished, or all seats are filled
// - Assigns joining user to a RANDOM team (ALPHA or BRAVO) that still has an empty seat
partiesRoutes.post(
  '/join',
  requireAuth,
  zValidator('json', z.object({ code: z.string().min(3).max(20) })),
  async (c) => {
    const user = c.get('user')!;
    const code = c.req.valid('json').code.trim().toUpperCase();
    const db = getDb();

    const [party] = await db
      .select()
      .from(schema.parties)
      .where(eq(schema.parties.code, code))
      .limit(1);
    if (!party) return c.json({ error: `Party room ${code} not found` }, 404);

    if (party.status !== 'WAITING') {
      const [existingMember] = await db
        .select({ id: schema.partyMembers.id })
        .from(schema.partyMembers)
        .where(and(eq(schema.partyMembers.partyCode, code), eq(schema.partyMembers.userId, user.id)))
        .limit(1);

      if (existingMember && party.status === 'IN_PROGRESS') {
        const snapshot = await loadPartySnapshot(code, user.id, user.handle);
        return c.json(
          {
            error: `Party room ${code} has already started. Returning you to the live match.`,
            redirectTo: 'arena',
            party: snapshot,
          },
          409
        );
      }

      return c.json(
        {
          error:
            party.status === 'IN_PROGRESS'
              ? `Party room ${code} has already started. New players cannot join the waiting room.`
              : `Party room ${code} has already finished.`,
          locked: true,
          status: party.status,
        },
        409
      );
    }

    const members = await db
      .select()
      .from(schema.partyMembers)
      .where(eq(schema.partyMembers.partyCode, code));

    const existing = members.find((m) => m.userId === user.id);
    if (!existing) {
      const teamCap = getTeamCap(party.mode);
      const alphaCount = members.filter((m) => m.team === 'ALPHA').length;
      const bravoCount = members.filter((m) => m.team === 'BRAVO').length;

      const assignedTeam = pickRandomAvailableTeam(alphaCount, bravoCount, teamCap);
      if (!assignedTeam) {
        return c.json(
          { error: `Party room ${code} is full (${teamCap * 2}/${teamCap * 2} seats taken).` },
          409
        );
      }

      const [stats] = await db
        .select()
        .from(schema.userStats)
        .where(eq(schema.userStats.userId, user.id))
        .limit(1);

      const isFirstMember = members.length === 0;
      await db.insert(schema.partyMembers).values({
        id: `pm_${nanoid(10)}`,
        partyCode: code,
        userId: user.id,
        handle: user.handle,
        team: assignedTeam,
        role: isFirstMember ? 'Host' : 'Member',
        elo: stats?.rating ?? 1400,
        ready: isFirstMember,
        status: 'WAITING',
      });

      if (isFirstMember) {
        await db
          .update(schema.parties)
          .set({ hostId: user.id, updatedAt: new Date() })
          .where(eq(schema.parties.code, code));
      }
    }

    const snapshot = await loadPartySnapshot(code, user.id, user.handle);
    const joinedMember =
      snapshot?.alpha.find((m) => m.isYou) || snapshot?.bravo.find((m) => m.isYou) || null;
    if (joinedMember) {
      const { isYou: _ignore, ...memberDelta } = joinedMember;
      partyBus.publish({
        type: 'PLAYER_JOINED',
        code,
        timestamp: new Date().toISOString(),
        excludeUserId: user.id,
        data: { member: memberDelta, hostId: snapshot?.hostId ?? null },
      });
    }

    return c.json({ party: snapshot });
  }
);

partiesRoutes.post('/:code/leave', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const db = getDb();

  const [leaving] = await db
    .delete(schema.partyMembers)
    .where(and(eq(schema.partyMembers.partyCode, code), eq(schema.partyMembers.userId, user.id)))
    .returning({ id: schema.partyMembers.id, handle: schema.partyMembers.handle });

  // If host left, promote next remaining member
  const remaining = await db
    .select()
    .from(schema.partyMembers)
    .where(eq(schema.partyMembers.partyCode, code))
    .orderBy(asc(schema.partyMembers.joinedAt));

  let newHostId: string | null = null;
  let newHostMemberId: string | null = null;
  if (remaining.length > 0 && !remaining.some((m) => m.role === 'Host')) {
    const nextHost = remaining[0];
    newHostId = nextHost.userId;
    newHostMemberId = nextHost.id;
    await db
      .update(schema.partyMembers)
      .set({ role: 'Host' })
      .where(eq(schema.partyMembers.id, nextHost.id));
    await db
      .update(schema.parties)
      .set({ hostId: nextHost.userId, updatedAt: new Date() })
      .where(eq(schema.parties.code, code));
  }

  partyBus.publish({
    type: 'PLAYER_LEFT',
    code,
    timestamp: new Date().toISOString(),
    excludeUserId: user.id,
    data: {
      id: leaving?.id ?? null,
      handle: leaving?.handle ?? user.handle,
      newHostId,
      newHostMemberId,
    },
  });

  return c.json({ ok: true });
});

partiesRoutes.patch('/:code', requireAuth, zValidator('json', updatePartySchema), async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const body = c.req.valid('json');
  const db = getDb();

  const [party] = await db
    .select()
    .from(schema.parties)
    .where(eq(schema.parties.code, code))
    .limit(1);
  if (!party) return c.json({ error: 'Party not found' }, 404);
  if (party.hostId && party.hostId !== user.id) {
    return c.json({ error: 'Only the party host can modify room settings.' }, 403);
  }

  const nextCaseId = body.caseId !== undefined ? body.caseId : party.caseId;
  if (body.caseId !== undefined && body.caseId !== null) {
    const [selectedCaseRow] = await db
      .select({ id: schema.cases.id, visibility: schema.cases.visibility })
      .from(schema.cases)
      .where(eq(schema.cases.id, body.caseId))
      .limit(1);
    if (!selectedCaseRow) {
      return c.json({ error: 'Selected case not found.' }, 404);
    }
    if (selectedCaseRow.visibility !== 'PUBLIC') {
      return c.json(
        { error: 'Private cases cannot be selected for open Party rooms. Please choose a Public case.' },
        403
      );
    }
  }
  const nextLanguage = await resolveValidLanguageForCase(
    nextCaseId,
    body.language ?? (party.language as SupportedLanguage)
  );
  const nextMode = body.mode ?? party.mode;
  const nextTimer = body.timerMinutes ?? party.timerMinutes;
  const nextStatus = body.status ?? party.status;

  await db
    .update(schema.parties)
    .set({
      mode: nextMode,
      timerMinutes: nextTimer,
      caseId: nextCaseId,
      language: nextLanguage,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(schema.parties.code, code));

  const delta = {
    mode: nextMode,
    timerMinutes: nextTimer,
    caseId: nextCaseId,
    language: nextLanguage,
    status: nextStatus,
  };

  partyBus.publish({
    type: 'SETTINGS_UPDATED',
    code,
    timestamp: new Date().toISOString(),
    excludeUserId: user.id,
    data: delta,
  });

  return c.json({ ok: true, settings: delta });
});

partiesRoutes.post('/:code/team', requireAuth, zValidator('json', teamSwitchSchema), async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const { team } = c.req.valid('json');
  const db = getDb();

  const [party] = await db
    .select()
    .from(schema.parties)
    .where(eq(schema.parties.code, code))
    .limit(1);
  if (!party) return c.json({ error: 'Party not found' }, 404);
  if (party.status !== 'WAITING') {
    return c.json({ error: 'Cannot switch teams once the match has started.' }, 409);
  }

  const members = await db
    .select()
    .from(schema.partyMembers)
    .where(eq(schema.partyMembers.partyCode, code));

  const teamCap = getTeamCap(party.mode);
  const existing = members.find((m) => m.userId === user.id);
  const targetCount = members.filter((m) => m.team === team && m.userId !== user.id).length;

  if (targetCount >= teamCap) {
    return c.json({ error: `Team ${team === 'ALPHA' ? 'Alpha' : 'Bravo'} is already full.` }, 409);
  }

  let memberId = existing?.id ?? `pm_${nanoid(10)}`;
  let createdMember: Record<string, unknown> | null = null;
  if (existing) {
    await db
      .update(schema.partyMembers)
      .set({ team })
      .where(eq(schema.partyMembers.id, existing.id));
  } else {
    const [stats] = await db
      .select({ rating: schema.userStats.rating })
      .from(schema.userStats)
      .where(eq(schema.userStats.userId, user.id))
      .limit(1);
    const role = members.length === 0 ? 'Host' : 'Member';
    const elo = stats?.rating ?? 1400;
    await db.insert(schema.partyMembers).values({
      id: memberId,
      partyCode: code,
      userId: user.id,
      handle: user.handle,
      team,
      role,
      elo,
      ready: false,
      status: 'WAITING',
    });
    createdMember = {
      id: memberId,
      handle: user.handle,
      team,
      role,
      elo,
      ready: false,
      status: 'WAITING',
      score: 0,
      passedTests: 0,
      totalTests: 0,
      eloDelta: 0,
    };
  }

  const delta = { id: memberId, team, ...(createdMember ? { member: createdMember } : {}) };
  partyBus.publish({
    type: 'TEAM_UPDATED',
    code,
    timestamp: new Date().toISOString(),
    excludeUserId: user.id,
    data: delta,
  });

  return c.json({ ok: true, ...delta });
});

partiesRoutes.post('/:code/ready', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const db = getDb();

  const [party] = await db
    .select({ status: schema.parties.status })
    .from(schema.parties)
    .where(eq(schema.parties.code, code))
    .limit(1);
  if (!party) return c.json({ error: 'Party not found' }, 404);
  if (party.status !== 'WAITING') {
    return c.json({ error: 'Cannot change ready status after the match has started.' }, 409);
  }

  const [existing] = await db
    .select({ id: schema.partyMembers.id, ready: schema.partyMembers.ready })
    .from(schema.partyMembers)
    .where(and(eq(schema.partyMembers.partyCode, code), eq(schema.partyMembers.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json({ error: 'Join the party before toggling ready status.' }, 403);
  }

  const nextReady = !existing.ready;
  await db
    .update(schema.partyMembers)
    .set({ ready: nextReady })
    .where(eq(schema.partyMembers.id, existing.id));

  const delta = { id: existing.id, ready: nextReady };
  partyBus.publish({
    type: 'READY_UPDATED',
    code,
    timestamp: new Date().toISOString(),
    excludeUserId: user.id,
    data: delta,
  });

  return c.json({ ok: true, ...delta });
});

// Start Match (Host-only, server-side timestamped countdown + SSE delta broadcast)
partiesRoutes.post('/:code/start', requireAuth, async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const db = getDb();

  const [party] = await db
    .select()
    .from(schema.parties)
    .where(eq(schema.parties.code, code))
    .limit(1);
  if (!party) return c.json({ error: 'Party not found' }, 404);
  if (party.hostId && party.hostId !== user.id) {
    return c.json({ error: 'Only the party host can start the match.' }, 403);
  }
  if (!party.caseId) {
    return c.json({ error: 'Select a debugging case before starting.' }, 400);
  }

  const members = await db
    .select({ team: schema.partyMembers.team, ready: schema.partyMembers.ready })
    .from(schema.partyMembers)
    .where(eq(schema.partyMembers.partyCode, code));

  const alphaMembers = members.filter((m) => m.team === 'ALPHA');
  const bravoMembers = members.filter((m) => m.team === 'BRAVO');
  const readiness = canStartPartyMatch(alphaMembers, bravoMembers);
  if (!readiness.ok) {
    return c.json({ error: readiness.reason }, 409);
  }

  const now = new Date();
  const endsAt = new Date(now.getTime() + party.timerMinutes * 60 * 1000);

  await db
    .update(schema.parties)
    .set({
      status: 'IN_PROGRESS',
      startedAt: now,
      endsAt,
      updatedAt: now,
    })
    .where(eq(schema.parties.code, code));

  await db
    .update(schema.partyMembers)
    .set({ status: 'IN_PROGRESS', score: 0, passedTests: 0, solveTimeSec: null })
    .where(eq(schema.partyMembers.partyCode, code));

  const delta = {
    code,
    status: 'IN_PROGRESS',
    startedAt: now.toISOString(),
    endsAt: endsAt.toISOString(),
    caseId: party.caseId,
    language: party.language,
  };
  partyBus.publish({
    type: 'MATCH_STARTED',
    code,
    timestamp: now.toISOString(),
    data: delta,
  });

  return c.json({ ok: true, party: delta });
});

// Waiting Room Chat (Text & Emojis Only, Persisted in Supabase + Real-Time SSE Broadcast)
partiesRoutes.get('/:code/chat', requireAuth, async (c) => {
  const code = c.req.param('code').toUpperCase();
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.partyMessages)
    .where(eq(schema.partyMessages.partyCode, code))
    .orderBy(asc(schema.partyMessages.createdAt))
    .limit(100);

  return c.json({
    messages: rows.map((msg) => ({
      id: msg.id,
      senderHandle: msg.senderHandle,
      senderTeam: msg.senderTeam,
      content: msg.content,
      createdAt: msg.createdAt.toISOString(),
      timeLabel: new Date(msg.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    })),
  });
});

partiesRoutes.post(
  '/:code/chat',
  requireAuth,
  zValidator('json', chatMessageSchema),
  async (c) => {
    const user = c.get('user')!;
    const code = c.req.param('code').toUpperCase();
    const { content } = c.req.valid('json');
    const cleanText = sanitizeChatText(content);
    if (!cleanText) {
      return c.json({ error: 'Only plain text and emojis are allowed in chat.' }, 400);
    }

    const db = getDb();
    const [party] = await db
      .select()
      .from(schema.parties)
      .where(eq(schema.parties.code, code))
      .limit(1);
    if (!party) return c.json({ error: 'Party room not found' }, 404);

    const [member] = await db
      .select()
      .from(schema.partyMembers)
      .where(and(eq(schema.partyMembers.partyCode, code), eq(schema.partyMembers.userId, user.id)))
      .limit(1);

    if (!member) {
      return c.json({ error: 'Only party members can chat in this room.' }, 403);
    }

    const senderTeam = member.team || 'ALPHA';
    const [created] = await db
      .insert(schema.partyMessages)
      .values({
        id: `msg_${nanoid(12)}`,
        partyCode: code,
        userId: user.id,
        senderHandle: user.handle,
        senderTeam,
        content: cleanText,
      })
      .returning();

    const dto = {
      id: created.id,
      senderHandle: created.senderHandle,
      senderTeam: created.senderTeam,
      content: created.content,
      createdAt: created.createdAt.toISOString(),
      timeLabel: new Date(created.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    // Compact wire format for SSE chat delta (not echoed back to sender)
    const compactChat = {
      id: created.id,
      h: created.senderHandle,
      t: created.senderTeam,
      c: created.content,
      ts: created.createdAt.getTime(),
    };

    partyBus.publish({
      type: 'CHAT_MESSAGE',
      code,
      timestamp: created.createdAt.toISOString(),
      excludeUserId: user.id,
      data: compactChat,
    });

    return c.json({ message: dto }, 201);
  }
);

partiesRoutes.post('/:code/finish', requireAuth, zValidator('json', finishPartySchema), async (c) => {
  const user = c.get('user')!;
  const code = c.req.param('code').toUpperCase();
  const body = c.req.valid('json');
  const db = getDb();

  await db
    .update(schema.partyMembers)
    .set({
      status: body.outcome === 'WIN' ? 'SOLVED' : 'TIMED_OUT',
      eloDelta: body.eloDelta,
    })
    .where(and(eq(schema.partyMembers.partyCode, code), eq(schema.partyMembers.userId, user.id)));

  await db.insert(schema.partyHistory).values({
    id: `pm_${nanoid(10)}`,
    userId: user.id,
    partyCode: code,
    result: body.outcome,
    mode: body.mode,
    language: body.language,
    caseTitle: body.caseTitle,
    team: body.team,
    duration: body.duration,
    delta: `${body.eloDelta >= 0 ? '+' : ''}${body.eloDelta} ELO`,
  });

  await db
    .update(schema.userStats)
    .set({
      rating: sql`GREATEST(0, ${schema.userStats.rating} + ${body.eloDelta})`,
      xp: sql`${schema.userStats.xp} + ${body.xpEarned}`,
      partyWins:
        body.outcome === 'WIN'
          ? sql`${schema.userStats.partyWins} + 1`
          : schema.userStats.partyWins,
      partyLosses:
        body.outcome === 'LOSS'
          ? sql`${schema.userStats.partyLosses} + 1`
          : schema.userStats.partyLosses,
      updatedAt: new Date(),
    })
    .where(eq(schema.userStats.userId, user.id));

  // Compute aggregate team scores from real DB party_members rows
  const members = await db
    .select()
    .from(schema.partyMembers)
    .where(eq(schema.partyMembers.partyCode, code));

  const alphaScore = members
    .filter((m) => m.team === 'ALPHA')
    .reduce((sum, m) => sum + (m.score || 0), 0);
  const bravoScore = members
    .filter((m) => m.team === 'BRAVO')
    .reduce((sum, m) => sum + (m.score || 0), 0);
  const winnerTeam = alphaScore > bravoScore ? 'ALPHA' : bravoScore > alphaScore ? 'BRAVO' : 'DRAW';

  await db
    .update(schema.parties)
    .set({
      status: 'FINISHED',
      winnerTeam,
      updatedAt: new Date(),
    })
    .where(eq(schema.parties.code, code));

  const snapshot = await loadPartySnapshot(code, user.id, user.handle, {
    includeMessages: false,
    includeHistory: false,
  });
  partyBus.publish({
    type: 'MATCH_FINISHED',
    code,
    timestamp: new Date().toISOString(),
    data: { code, status: 'FINISHED', winnerTeam },
  });

  return c.json({ ok: true, party: snapshot });
});

// Real-time Server-Sent Events stream for Party Room (Delta-Only Events + Comment Keepalive)
partiesRoutes.get('/:code/stream', async (c) => {
  const code = c.req.param('code').toUpperCase();
  const user = c.get('user');
  const skipInit = c.req.query('skipInit') === '1';

  const db = getDb();
  const [partyRow] = await db
    .select({ code: schema.parties.code, status: schema.parties.status })
    .from(schema.parties)
    .where(eq(schema.parties.code, code))
    .limit(1);
  if (!partyRow) {
    return c.json({ error: `Party room ${code} not found` }, 404);
  }

  let isMember = false;
  if (user?.id) {
    const [mem] = await db
      .select({ id: schema.partyMembers.id })
      .from(schema.partyMembers)
      .where(and(eq(schema.partyMembers.partyCode, code), eq(schema.partyMembers.userId, user.id)))
      .limit(1);
    isMember = Boolean(mem);
  }
  const access = canAccessPartyLobby(partyRow.status, isMember);
  if (!access.ok) {
    return c.json({ error: access.reason, locked: true, status: partyRow.status }, 409);
  }

  const initial = skipInit
    ? null
    : await loadPartySnapshot(code, user?.id, user?.handle, {
        includeMessages: true,
        includeHistory: false,
      });

  return streamSSE(c, async (stream) => {
    if (initial) {
      await stream.writeSSE({
        event: 'ROOM_STATE_SYNC',
        data: JSON.stringify(initial),
      });
    } else {
      await stream.write(':connected\n\n');
    }

    const unsubscribe = partyBus.subscribe(code, async (event) => {
      if (event.excludeUserId && user?.id && event.excludeUserId === user.id) {
        return;
      }
      try {
        await stream.writeSSE({
          event: event.type,
          data: JSON.stringify(event.data),
        });
      } catch {
        unsubscribe();
      }
    });

    // Minimal SSE comment keepalive (5 bytes vs JSON ping event)
    const heartbeat = setInterval(async () => {
      try {
        await stream.write(':ka\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 30000);

    stream.onAbort(() => {
      clearInterval(heartbeat);
      unsubscribe();
    });

    await new Promise<void>((resolve) => {
      stream.onAbort(() => resolve());
    });
  });
});
