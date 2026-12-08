import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';

export interface AppUserRecord {
  id: string;
  clerkId: string;
  email: string;
  name: string | null;
  phone: string | null;
  city: string | null;
  role: string;
  lastLoginAt: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AppSessionRecord {
  id: string;
  userId: string;
  sessionToken: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface AnalysisHistoryRecord {
  id: string;
  userId: string;
  type: string;
  inputContent: string;
  riskScore: number;
  riskLevel: string;
  scamCategory: string;
  confidence: number;
  reasons: unknown;
  safetyAdvice: unknown;
  summary: string;
  createdAt: Date;
}

export interface ScamReportRecord {
  id: string;
  userId: string;
  scamType: string;
  targetIdentifier: string;
  description: string;
  screenshotUrl: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  user?: { name: string | null; email: string; city: string | null } | null;
}

export interface ScamBlacklistRecord {
  id: string;
  targetType: string;
  target: string;
  riskScore: number;
  status: string;
  addedBy: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserFeedbackRecord {
  id: string;
  userId: string | null;
  name: string;
  location: string;
  rating: number;
  category: string;
  comment: string;
  verified: boolean;
  createdAt: Date;
}

export interface LocalCredentialRecord {
  userId: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PasswordResetTokenRecord {
  tokenHash: string;
  userId: string;
  email: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

interface OfflineStoreState {
  users: Map<string, AppUserRecord>;
  sessions: Map<string, AppSessionRecord>;
  localCredentials: Map<string, LocalCredentialRecord>;
  passwordResetTokens: Map<string, PasswordResetTokenRecord>;
  analyses: AnalysisHistoryRecord[];
  reports: ScamReportRecord[];
  blacklist: ScamBlacklistRecord[];
  feedbacks: UserFeedbackRecord[];
}

export function hashLocalPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyLocalPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = scryptSync(password, salt, 64);
    if (expectedBuf.length !== derivedBuf.length) return false;
    return timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}

function createSeededOfflineState(): OfflineStoreState {
  const now = new Date();
  const demoUser: AppUserRecord = {
    id: '00000000-0000-4000-8000-000000000001',
    clerkId: 'seed-community-reporter',
    email: 'community@safebank.local',
    name: 'Community Guardian',
    phone: null,
    city: 'Ahmedabad, Gujarat',
    role: 'user',
    lastLoginAt: now,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const guardianDemoUser: AppUserRecord = {
    id: '00000000-0000-4000-8000-000000000002',
    clerkId: 'local-guardian-demo',
    email: 'guardian@safebank.local',
    name: 'Guardian Demo User',
    phone: null,
    city: 'Ahmedabad, Gujarat',
    role: 'user',
    lastLoginAt: now,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const adminDemoUser: AppUserRecord = {
    id: '00000000-0000-4000-8000-000000000003',
    clerkId: 'local-admin-demo',
    email: 'admin@safebank.local',
    name: 'SafeBank Security Admin',
    phone: null,
    city: 'Gandhinagar, Gujarat',
    role: 'admin',
    lastLoginAt: now,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const users = new Map<string, AppUserRecord>([
    [demoUser.id, demoUser],
    [guardianDemoUser.id, guardianDemoUser],
    [adminDemoUser.id, adminDemoUser],
  ]);

  const localCredentials = new Map<string, LocalCredentialRecord>([
    [
      guardianDemoUser.email,
      {
        userId: guardianDemoUser.id,
        email: guardianDemoUser.email,
        passwordHash: hashLocalPassword('SafeBank@2026'),
        createdAt: now,
        updatedAt: now,
      },
    ],
    [
      adminDemoUser.email,
      {
        userId: adminDemoUser.id,
        email: adminDemoUser.email,
        passwordHash: hashLocalPassword('Admin@2026'),
        createdAt: now,
        updatedAt: now,
      },
    ],
  ]);

  const blacklist: ScamBlacklistRecord[] = [
    {
      id: 'bl-seed-1',
      targetType: 'UPI VPA',
      target: 'sbi-kyc-verify@ybl',
      riskScore: 98,
      status: 'Blocked',
      addedBy: 'system',
      notes: 'Impersonates SBI KYC verification portal',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bl-seed-2',
      targetType: 'Phishing Domain',
      target: 'http://sbi-kyc-update.com',
      riskScore: 96,
      status: 'Blocked',
      addedBy: 'system',
      notes: 'Credential harvesting domain',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bl-seed-3',
      targetType: 'Fake Officer Phone',
      target: '+91 90000 00193',
      riskScore: 94,
      status: 'Blocked',
      addedBy: 'system',
      notes: 'Reported vishing caller ID',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const reports: ScamReportRecord[] = [
    {
      id: 'rep-seed-101',
      userId: demoUser.id,
      scamType: 'SMS Phishing',
      targetIdentifier: 'http://sbi-kyc-update.com',
      description: 'PAN card blockage alert SMS with shortened phishing link',
      screenshotUrl: null,
      status: 'Pending Review',
      createdAt: now,
      updatedAt: now,
      user: { name: 'Ramesh Patel', email: demoUser.email, city: 'Ahmedabad' },
    },
    {
      id: 'rep-seed-102',
      userId: demoUser.id,
      scamType: 'WhatsApp Lottery',
      targetIdentifier: 'win-prize.in/claim',
      description: 'KBC lottery message requesting processing fee via UPI',
      screenshotUrl: null,
      status: 'Pending Review',
      createdAt: now,
      updatedAt: now,
      user: { name: 'Sunita Patel', email: demoUser.email, city: 'Surat' },
    },
  ];

  const feedbacks: UserFeedbackRecord[] = [
    {
      id: 'fb-seed-1',
      userId: null,
      name: 'Bhavesh Patel',
      location: 'Ahmedabad, Gujarat',
      rating: 5,
      category: 'SMS Phishing Shield',
      comment:
        'Detected a fake SBI account block SMS within 2 seconds and prevented phishing credential loss.',
      verified: true,
      createdAt: now,
    },
    {
      id: 'fb-seed-2',
      userId: null,
      name: 'Sunita Mehta',
      location: 'Surat, Gujarat',
      rating: 5,
      category: 'Voice Call Analyzer',
      comment:
        'Accurate diagnosis of a lottery vishing call. Regional language alerts are very clear for senior citizens.',
      verified: true,
      createdAt: now,
    },
    {
      id: 'fb-seed-3',
      userId: null,
      name: 'Vikram Jadeja',
      location: 'Rajkot, Gujarat',
      rating: 5,
      category: 'WhatsApp Checker',
      comment:
        'OLX QR code scam detection works reliably and flags malicious APK attachments immediately.',
      verified: true,
      createdAt: now,
    },
  ];

  return {
    users,
    sessions: new Map(),
    localCredentials,
    passwordResetTokens: new Map(),
    analyses: [],
    reports,
    blacklist,
    feedbacks,
  };
}

function createOfflineDbClient(state: OfflineStoreState) {
  return {
    $queryRaw: async (_strings?: TemplateStringsArray, ..._values: unknown[]) => [{ ok: 1 }],
    user: {
      findUnique: async ({ where }: { where: { id?: string; clerkId?: string; email?: string } }) => {
        for (const u of state.users.values()) {
          if (where.id && u.id === where.id) return u;
          if (where.clerkId && u.clerkId === where.clerkId) return u;
          if (where.email && u.email.toLowerCase() === where.email.toLowerCase()) return u;
        }
        return null;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { clerkId?: string; email?: string };
        create: Partial<AppUserRecord> & { clerkId: string; email: string };
        update: Partial<AppUserRecord>;
      }) => {
        let existing: AppUserRecord | null = null;
        for (const u of state.users.values()) {
          if (
            (where.clerkId && u.clerkId === where.clerkId) ||
            (where.email && u.email.toLowerCase() === where.email.toLowerCase())
          ) {
            existing = u;
            break;
          }
        }
        const now = new Date();
        if (existing) {
          const updated: AppUserRecord = {
            ...existing,
            ...update,
            updatedAt: now,
          };
          state.users.set(existing.id, updated);
          return updated;
        }
        const created: AppUserRecord = {
          id: randomUUID(),
          clerkId: create.clerkId,
          email: create.email,
          name: create.name ?? null,
          phone: create.phone ?? null,
          city: create.city ?? null,
          role: create.role ?? 'user',
          lastLoginAt: create.lastLoginAt ?? now,
          isActive: create.isActive ?? true,
          createdAt: now,
          updatedAt: now,
        };
        state.users.set(created.id, created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id?: string; clerkId?: string };
        data: Partial<AppUserRecord>;
      }) => {
        for (const u of state.users.values()) {
          if ((where.id && u.id === where.id) || (where.clerkId && u.clerkId === where.clerkId)) {
            const updated = { ...u, ...data, updatedAt: new Date() };
            state.users.set(u.id, updated);
            return updated;
          }
        }
        throw new Error('User not found');
      },
    },
    userSession: {
      findUnique: async ({
        where,
      }: {
        where: { id?: string; sessionToken?: string };
      }) => {
        if (where.sessionToken) {
          return state.sessions.get(where.sessionToken) ?? null;
        }
        if (where.id) {
          for (const s of state.sessions.values()) {
            if (s.id === where.id) return s;
          }
        }
        return null;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { sessionToken: string };
        create: {
          userId: string;
          sessionToken: string;
          ipAddress?: string | null;
          userAgent?: string | null;
          expiresAt: Date;
        };
        update: Partial<AppSessionRecord>;
      }) => {
        const existing = state.sessions.get(where.sessionToken);
        const now = new Date();
        if (existing) {
          const updated = { ...existing, ...update };
          state.sessions.set(where.sessionToken, updated);
          return updated;
        }
        const created: AppSessionRecord = {
          id: randomUUID(),
          userId: create.userId,
          sessionToken: create.sessionToken,
          ipAddress: create.ipAddress ?? null,
          userAgent: create.userAgent ?? null,
          expiresAt: create.expiresAt,
          revokedAt: null,
          createdAt: now,
        };
        state.sessions.set(where.sessionToken, created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id?: string; sessionToken?: string };
        data: Partial<AppSessionRecord>;
      }) => {
        if (where.sessionToken) {
          const existing = state.sessions.get(where.sessionToken);
          if (!existing) throw new Error('Session not found');
          const updated = { ...existing, ...data };
          state.sessions.set(where.sessionToken, updated);
          return updated;
        }
        if (where.id) {
          for (const [token, s] of state.sessions.entries()) {
            if (s.id === where.id) {
              const updated = { ...s, ...data };
              state.sessions.set(token, updated);
              return updated;
            }
          }
        }
        throw new Error('Session not found');
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { userId?: string; sessionToken?: string; revokedAt?: null };
        data: Partial<AppSessionRecord>;
      }) => {
        let count = 0;
        for (const [token, s] of state.sessions.entries()) {
          if (where.sessionToken && s.sessionToken !== where.sessionToken) continue;
          if (where.userId && s.userId !== where.userId) continue;
          if (where.revokedAt === null && s.revokedAt !== null) continue;
          state.sessions.set(token, { ...s, ...data });
          count += 1;
        }
        return { count };
      },
    },
    analysisHistory: {
      findMany: async ({
        where,
        take,
      }: {
        where?: { userId?: string };
        orderBy?: unknown;
        take?: number;
      }) => {
        const filtered = state.analyses
          .filter((item) => (!where?.userId ? true : item.userId === where.userId))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return typeof take === 'number' ? filtered.slice(0, take) : filtered;
      },
      create: async ({
        data,
      }: {
        data: Omit<AnalysisHistoryRecord, 'id' | 'createdAt'>;
      }) => {
        const created: AnalysisHistoryRecord = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
        };
        state.analyses.unshift(created);
        return created;
      },
      deleteMany: async ({ where }: { where: { id: string; userId: string } }) => {
        const before = state.analyses.length;
        state.analyses = state.analyses.filter(
          (item) => !(item.id === where.id && item.userId === where.userId)
        );
        return { count: before - state.analyses.length };
      },
    },
    scamReport: {
      findMany: async ({
        where,
        take,
      }: {
        where?: { userId?: string; status?: string };
        include?: unknown;
        orderBy?: unknown;
        take?: number;
      }) => {
        const filtered = state.reports
          .filter((r) => {
            if (where?.userId && r.userId !== where.userId) return false;
            if (where?.status && r.status !== where.status) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((r) => {
            const owner = state.users.get(r.userId);
            return {
              ...r,
              user: r.user ?? (owner ? { name: owner.name, email: owner.email, city: owner.city } : null),
            };
          });
        return typeof take === 'number' ? filtered.slice(0, take) : filtered;
      },
      create: async ({
        data,
      }: {
        data: {
          userId: string;
          scamType: string;
          targetIdentifier: string;
          description: string;
          screenshotUrl?: string | null;
          status?: string;
        };
      }) => {
        const now = new Date();
        const owner = state.users.get(data.userId);
        const created: ScamReportRecord = {
          id: randomUUID(),
          userId: data.userId,
          scamType: data.scamType,
          targetIdentifier: data.targetIdentifier,
          description: data.description,
          screenshotUrl: data.screenshotUrl ?? null,
          status: data.status ?? 'Pending Review',
          createdAt: now,
          updatedAt: now,
          user: owner ? { name: owner.name, email: owner.email, city: owner.city } : null,
        };
        state.reports.unshift(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<ScamReportRecord>;
      }) => {
        const idx = state.reports.findIndex((r) => r.id === where.id);
        if (idx === -1) throw new Error('Report not found');
        const updated = {
          ...state.reports[idx],
          ...data,
          updatedAt: new Date(),
        };
        state.reports[idx] = updated;
        return updated;
      },
    },
    scamBlacklist: {
      findMany: async ({
        where,
        take,
      }: {
        where?: { status?: string };
        orderBy?: unknown;
        take?: number;
      }) => {
        const filtered = state.blacklist
          .filter((b) => (!where?.status ? true : b.status === where.status))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return typeof take === 'number' ? filtered.slice(0, take) : filtered;
      },
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { target: string };
        create: {
          targetType: string;
          target: string;
          riskScore?: number;
          status?: string;
          addedBy?: string | null;
          notes?: string | null;
        };
        update: Partial<ScamBlacklistRecord>;
      }) => {
        const now = new Date();
        const idx = state.blacklist.findIndex((b) => b.target === where.target);
        if (idx !== -1) {
          const updated = { ...state.blacklist[idx], ...update, updatedAt: now };
          state.blacklist[idx] = updated;
          return updated;
        }
        const created: ScamBlacklistRecord = {
          id: randomUUID(),
          targetType: create.targetType,
          target: create.target,
          riskScore: create.riskScore ?? 95,
          status: create.status ?? 'Blocked',
          addedBy: create.addedBy ?? null,
          notes: create.notes ?? null,
          createdAt: now,
          updatedAt: now,
        };
        state.blacklist.unshift(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<ScamBlacklistRecord>;
      }) => {
        const idx = state.blacklist.findIndex((b) => b.id === where.id);
        if (idx === -1) throw new Error('Blacklist entry not found');
        const updated = { ...state.blacklist[idx], ...data, updatedAt: new Date() };
        state.blacklist[idx] = updated;
        return updated;
      },
    },
    userFeedback: {
      findMany: async ({ take }: { orderBy?: unknown; take?: number }) => {
        const sorted = [...state.feedbacks].sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        );
        return typeof take === 'number' ? sorted.slice(0, take) : sorted;
      },
      create: async ({
        data,
      }: {
        data: {
          userId?: string | null;
          name: string;
          location: string;
          rating: number;
          category: string;
          comment: string;
          verified?: boolean;
        };
      }) => {
        const created: UserFeedbackRecord = {
          id: randomUUID(),
          userId: data.userId ?? null,
          name: data.name,
          location: data.location,
          rating: data.rating,
          category: data.category,
          comment: data.comment,
          verified: data.verified ?? true,
          createdAt: new Date(),
        };
        state.feedbacks.unshift(created);
        return created;
      },
    },
  };
}

function buildPrismaMySqlClient(): PrismaClient {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for live MySQL PrismaClient');
  }

  const parsed = new URL(databaseUrl);
  const sslMode = (process.env.MYSQL_SSL_MODE || 'REQUIRED').toUpperCase();
  const caCert = process.env.MYSQL_SSL_CA
    ? process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n')
    : undefined;

  const adapter = new PrismaMariaDb({
    host: parsed.hostname,
    port: Number(parsed.port || '3306'),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, '') || 'safebank_db',
    connectionLimit: Number(process.env.MYSQL_POOL_LIMIT || '5'),
    ...(sslMode !== 'DISABLED'
      ? {
          ssl: {
            rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false',
            ...(caCert ? { ca: caCert } : {}),
          },
        }
      : {}),
  });

  return new PrismaClient({ adapter });
}

export type SafeBankDbClient = ReturnType<typeof createOfflineDbClient>;

declare global {
  var __safebankPrisma: PrismaClient | undefined;
  var __safebankOfflineState: OfflineStoreState | undefined;
  var __safebankOfflineDb: SafeBankDbClient | undefined;
}

export function isUsingLiveDatabase(): boolean {
  const hasDbUrl = Boolean(
    process.env.DATABASE_URL &&
      !process.env.DATABASE_URL.includes('placeholder')
  );
  const inTest =
    (process.env.NODE_ENV === 'test' || process.env.SAFEBANK_TEST_MODE === 'enabled') &&
    process.env.USE_REAL_DB_IN_TEST !== 'true';
  return hasDbUrl && !inTest;
}

export function getDb(): SafeBankDbClient {
  if (isUsingLiveDatabase()) {
    if (!globalThis.__safebankPrisma) {
      globalThis.__safebankPrisma = buildPrismaMySqlClient();
    }
    return globalThis.__safebankPrisma as unknown as SafeBankDbClient;
  }

  if (!globalThis.__safebankOfflineState) {
    globalThis.__safebankOfflineState = createSeededOfflineState();
  }
  if (!globalThis.__safebankOfflineDb) {
    globalThis.__safebankOfflineDb = createOfflineDbClient(globalThis.__safebankOfflineState);
  }
  return globalThis.__safebankOfflineDb;
}

export function resetOfflineStoreForTests(): void {
  globalThis.__safebankOfflineState = createSeededOfflineState();
  globalThis.__safebankOfflineDb = createOfflineDbClient(globalThis.__safebankOfflineState);
}

function getOfflineAuthState(): OfflineStoreState {
  if (!globalThis.__safebankOfflineState) {
    globalThis.__safebankOfflineState = createSeededOfflineState();
  }
  return globalThis.__safebankOfflineState;
}

export function getLocalCredentialByEmail(email: string): LocalCredentialRecord | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  return getOfflineAuthState().localCredentials.get(normalized) ?? null;
}

export function upsertLocalCredential(
  userId: string,
  email: string,
  password: string
): LocalCredentialRecord {
  const normalized = email.trim().toLowerCase();
  const state = getOfflineAuthState();
  const existing = state.localCredentials.get(normalized);
  const now = new Date();
  const record: LocalCredentialRecord = {
    userId,
    email: normalized,
    passwordHash: hashLocalPassword(password),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  state.localCredentials.set(normalized, record);
  return record;
}

export function createLocalPasswordResetToken(
  userId: string,
  email: string,
  ttlMs = 15 * 60 * 1000
): { rawToken: string; expiresAt: Date } {
  const rawToken = randomBytes(24).toString('hex');
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  const state = getOfflineAuthState();
  state.passwordResetTokens.set(tokenHash, {
    tokenHash,
    userId,
    email: email.trim().toLowerCase(),
    expiresAt,
    usedAt: null,
    createdAt: now,
  });
  return { rawToken, expiresAt };
}

export function consumeLocalPasswordResetToken(
  rawToken: string
): PasswordResetTokenRecord | null {
  const trimmed = rawToken.trim();
  if (!trimmed) return null;
  const tokenHash = createHash('sha256').update(trimmed).digest('hex');
  const state = getOfflineAuthState();
  const record = state.passwordResetTokens.get(tokenHash);
  if (!record) return null;
  const now = new Date();
  if (record.usedAt !== null || record.expiresAt.getTime() <= now.getTime()) {
    return null;
  }
  const consumed: PasswordResetTokenRecord = {
    ...record,
    usedAt: now,
  };
  state.passwordResetTokens.set(tokenHash, consumed);
  return consumed;
}

export const db: SafeBankDbClient = new Proxy({} as SafeBankDbClient, {
  get(_target, prop) {
    const client = getDb();
    return client[prop as keyof SafeBankDbClient];
  },
});

export async function checkDatabaseHealth(): Promise<{
  mode: 'mysql' | 'offline-fallback';
  connected: boolean;
}> {
  if (!isUsingLiveDatabase()) {
    return { mode: 'offline-fallback', connected: true };
  }
  try {
    const client = getDb();
    await client.$queryRaw`SELECT 1`;
    return { mode: 'mysql', connected: true };
  } catch {
    return { mode: 'mysql', connected: false };
  }
}
