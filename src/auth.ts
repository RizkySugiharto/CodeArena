import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { getEnv } from './env.js';
import { getDb, schema } from './db/index.js';

function createDefaultHandle(name: string, email: string): string {
  const base = (name || email.split('@')[0] || 'solver')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 14);
  return `@${base || 'solver'}_${nanoid(4).toLowerCase()}`;
}

function createBetterAuthInstance() {
  const env = getEnv();
  const db = getDb();

  return betterAuth({
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
      trustedOrigins: [env.BETTER_AUTH_URL, ...(env.FRONTEND_URL ? [env.FRONTEND_URL] : [])],
      database: drizzleAdapter(db, {
        provider: 'pg',
        schema: {
          user: schema.user,
          session: schema.session,
          account: schema.account,
          verification: schema.verification,
        },
      }),
      socialProviders: {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
        github: {
          clientId: env.GITHUB_CLIENT_ID,
          clientSecret: env.GITHUB_CLIENT_SECRET,
        },
      },
      session: {
        cookieCache: {
          enabled: true,
          maxAge: 5 * 60,
        },
      },
      advanced: {
        defaultCookieAttributes: {
          httpOnly: true,
          sameSite: 'lax',
          secure: env.NODE_ENV === 'production',
        },
      },
      databaseHooks: {
        user: {
          create: {
            after: async (createdUser) => {
              const handle = createDefaultHandle(createdUser.name, createdUser.email);
              await db
                .update(schema.user)
                .set({ handle })
                .where(eq(schema.user.id, createdUser.id));

              await db
                .insert(schema.userStats)
                .values({
                  userId: createdUser.id,
                  rating: 1400,
                  xp: 0,
                  casesSolved: 0,
                  casesCreated: 0,
                  partyWins: 0,
                  partyLosses: 0,
                  currentStreak: 1,
                  longestStreak: 1,
                })
                .onConflictDoNothing();

              await db
                .insert(schema.userSettings)
                .values({
                  userId: createdUser.id,
                  theme: 'dark',
                  editorFontSize: 14,
                  traceSpeed: '1x',
                  highlightLeaks: true,
                  inlineVars: true,
                  allowInvites: 'EVERYONE',
                  publicProfile: true,
                })
                .onConflictDoNothing();

              // Auto-bind any pre-created email invites to this newly registered user
              const normalizedEmail = createdUser.email.trim().toLowerCase();
              const pendingEmailInvites = await db
                .select({
                  id: schema.caseInvites.id,
                  caseId: schema.caseInvites.caseId,
                  caseTitle: schema.cases.title,
                  creatorHandle: schema.cases.creatorHandle,
                })
                .from(schema.caseInvites)
                .innerJoin(schema.cases, eq(schema.caseInvites.caseId, schema.cases.id))
                .where(
                  and(
                    sql`lower(${schema.caseInvites.inviteeEmail}) = ${normalizedEmail}`,
                    isNull(schema.caseInvites.inviteeUserId),
                    eq(schema.caseInvites.status, 'PENDING')
                  )
                );

              for (const inv of pendingEmailInvites) {
                await db
                  .update(schema.caseInvites)
                  .set({
                    inviteeUserId: createdUser.id,
                    inviteeHandle: handle,
                  })
                  .where(eq(schema.caseInvites.id, inv.id));

                await db.insert(schema.notifications).values({
                  id: `notif_${nanoid(10)}`,
                  userId: createdUser.id,
                  type: 'PRIVATE CASE INVITE',
                  color: 'text-cyan-stack',
                  border: 'border-indigo-signal',
                  text: `${inv.creatorHandle} invited you to solve private case "${inv.caseTitle}".`,
                  actionLabel: 'Accept',
                  targetPage: 'case-overview',
                  targetCaseId: inv.caseId,
                  inviteId: inv.id,
                  unread: true,
                });
              }
            },
          },
        },
      },
  });
}

type CodeArenaAuth = ReturnType<typeof createBetterAuthInstance>;
let authInstance: CodeArenaAuth | null = null;

export function getAuth(): CodeArenaAuth {
  if (!authInstance) {
    authInstance = createBetterAuthInstance();
  }
  return authInstance;
}
