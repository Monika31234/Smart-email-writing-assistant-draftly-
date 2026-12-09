import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import { gmailConnections, inboxScanJobs, scannedEmails } from './schema.ts';

export const INBOX_CATEGORIES = [
  'Primary',
  'Work & Business',
  'Personal',
  'Promotions',
  'Social',
  'Updates',
  'Finance & Bills',
  'Important',
  'Spam',
  'Suspicious / Phishing',
] as const;

export type InboxCategoryType = (typeof INBOX_CATEGORIES)[number];

export interface UpsertGmailConnectionInput {
  ownerId: string;
  gmailEmail: string;
  grantedScope: string;
  aiConsent: boolean;
  status: 'connected' | 'disconnected';
}

export interface UpsertScannedEmailInput {
  ownerId: string;
  gmailMessageId: string;
  threadId?: string | null;
  senderName: string;
  senderEmail: string;
  subject: string;
  snippet: string;
  bodyPreview: string;
  receivedAt: Date;
  gmailLabels: string[];
  category: InboxCategoryType;
  confidence: number;
  explanation: string;
  spamSignals: string[];
  suspiciousLinks: string[];
}

export async function getGmailConnectionByOwner(ownerId: string) {
  const rows = await db
    .select()
    .from(gmailConnections)
    .where(eq(gmailConnections.ownerId, ownerId))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertGmailConnection(input: UpsertGmailConnectionInput) {
  const now = new Date();
  const rows = await db
    .insert(gmailConnections)
    .values({
      ownerId: input.ownerId,
      gmailEmail: input.gmailEmail,
      grantedScope: input.grantedScope,
      aiConsent: input.aiConsent,
      status: input.status,
      connectedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: gmailConnections.ownerId,
      set: {
        gmailEmail: input.gmailEmail,
        grantedScope: input.grantedScope,
        aiConsent: input.aiConsent,
        status: input.status,
        updatedAt: now,
      },
    })
    .returning();
  return rows[0];
}

export async function disconnectGmailConnection(ownerId: string) {
  const now = new Date();
  const rows = await db
    .update(gmailConnections)
    .set({
      status: 'disconnected',
      grantedScope: 'none',
      updatedAt: now,
    })
    .where(eq(gmailConnections.ownerId, ownerId))
    .returning();
  return rows[0] ?? null;
}

export async function getScanJobByOwner(ownerId: string) {
  const rows = await db
    .select()
    .from(inboxScanJobs)
    .where(eq(inboxScanJobs.ownerId, ownerId))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertScanJob(input: {
  ownerId: string;
  status: 'idle' | 'scanning' | 'paused' | 'completed' | 'error';
  totalEstimated?: number;
  scannedCount?: number;
  nextPageToken?: string | null;
  aiMode?: 'gemini' | 'local';
  lastError?: string | null;
}) {
  const now = new Date();
  const existing = await getScanJobByOwner(input.ownerId);

  if (!existing) {
    const rows = await db
      .insert(inboxScanJobs)
      .values({
        ownerId: input.ownerId,
        status: input.status,
        totalEstimated: input.totalEstimated ?? 0,
        scannedCount: input.scannedCount ?? 0,
        nextPageToken: input.nextPageToken ?? null,
        aiMode: input.aiMode ?? 'gemini',
        lastError: input.lastError ?? null,
        startedAt: now,
        updatedAt: now,
      })
      .returning();
    return rows[0];
  }

  const rows = await db
    .update(inboxScanJobs)
    .set({
      status: input.status,
      ...(input.totalEstimated !== undefined ? { totalEstimated: input.totalEstimated } : {}),
      ...(input.scannedCount !== undefined ? { scannedCount: input.scannedCount } : {}),
      ...(input.nextPageToken !== undefined ? { nextPageToken: input.nextPageToken } : {}),
      ...(input.aiMode !== undefined ? { aiMode: input.aiMode } : {}),
      ...(input.lastError !== undefined ? { lastError: input.lastError } : {}),
      updatedAt: now,
    })
    .where(eq(inboxScanJobs.ownerId, input.ownerId))
    .returning();
  return rows[0];
}

export async function findExistingScannedMessageIds(
  ownerId: string,
  gmailMessageIds: string[]
): Promise<Set<string>> {
  if (gmailMessageIds.length === 0) return new Set();
  const rows = await db
    .select({ gmailMessageId: scannedEmails.gmailMessageId })
    .from(scannedEmails)
    .where(
      and(
        eq(scannedEmails.ownerId, ownerId),
        inArray(scannedEmails.gmailMessageId, gmailMessageIds)
      )
    );
  return new Set(rows.map((r) => r.gmailMessageId));
}

export async function insertScannedEmails(items: UpsertScannedEmailInput[]) {
  if (items.length === 0) return [];
  const rows = await db
    .insert(scannedEmails)
    .values(
      items.map((item) => ({
        ownerId: item.ownerId,
        gmailMessageId: item.gmailMessageId,
        threadId: item.threadId ?? null,
        senderName: item.senderName.slice(0, 255),
        senderEmail: item.senderEmail.slice(0, 255),
        subject: item.subject.slice(0, 500),
        snippet: item.snippet,
        bodyPreview: item.bodyPreview,
        receivedAt: item.receivedAt,
        gmailLabels: JSON.stringify(item.gmailLabels),
        category: item.category,
        confidence: Math.max(0, Math.min(100, Math.round(item.confidence))),
        explanation: item.explanation,
        spamSignals: JSON.stringify(item.spamSignals),
        suspiciousLinks: JSON.stringify(item.suspiciousLinks),
      }))
    )
    .onConflictDoNothing({
      target: [scannedEmails.ownerId, scannedEmails.gmailMessageId],
    })
    .returning();
  return rows;
}

export async function listScannedEmailsByOwner(ownerId: string) {
  return await db
    .select()
    .from(scannedEmails)
    .where(and(eq(scannedEmails.ownerId, ownerId), eq(scannedEmails.trashedInGmail, false)))
    .orderBy(desc(scannedEmails.receivedAt));
}

export async function countScannedEmailsByOwner(ownerId: string): Promise<number> {
  const rows = await db
    .select({ id: scannedEmails.id })
    .from(scannedEmails)
    .where(eq(scannedEmails.ownerId, ownerId));
  return rows.length;
}

export async function updateEmailManualCategory(params: {
  id: string;
  ownerId: string;
  category: InboxCategoryType;
  markNotSpam?: boolean;
}) {
  const rows = await db
    .update(scannedEmails)
    .set({
      manualCategory: params.category,
      category: params.category,
      ...(params.markNotSpam !== undefined ? { markedNotSpam: params.markNotSpam } : {}),
    })
    .where(and(eq(scannedEmails.id, params.id), eq(scannedEmails.ownerId, params.ownerId)))
    .returning();
  return rows[0] ?? null;
}

export async function markEmailsNotSpam(params: {
  ids: string[];
  ownerId: string;
  newCategory: InboxCategoryType;
}) {
  if (params.ids.length === 0) return [];
  return await db
    .update(scannedEmails)
    .set({
      manualCategory: params.newCategory,
      category: params.newCategory,
      markedNotSpam: true,
    })
    .where(and(eq(scannedEmails.ownerId, params.ownerId), inArray(scannedEmails.id, params.ids)))
    .returning();
}

export async function getScannedEmailsByIdsForOwner(ids: string[], ownerId: string) {
  if (ids.length === 0) return [];
  return await db
    .select()
    .from(scannedEmails)
    .where(and(eq(scannedEmails.ownerId, ownerId), inArray(scannedEmails.id, ids)));
}

export async function markEmailsTrashedForOwner(ids: string[], ownerId: string) {
  if (ids.length === 0) return [];
  return await db
    .update(scannedEmails)
    .set({
      trashedInGmail: true,
      trashedAt: new Date(),
    })
    .where(and(eq(scannedEmails.ownerId, ownerId), inArray(scannedEmails.id, ids)))
    .returning();
}

export async function clearScannedEmailsForOwner(ownerId: string) {
  await db.delete(scannedEmails).where(eq(scannedEmails.ownerId, ownerId));
  await db.delete(inboxScanJobs).where(eq(inboxScanJobs.ownerId, ownerId));
}
