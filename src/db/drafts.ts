import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { drafts } from './schema.ts';

export interface CreateDraftInput {
  ownerId: string;
  recipientRole: string;
  purpose: string;
  tone: string;
  keyPoints?: string | null;
  subject: string;
  body: string;
}

export async function listDraftsByOwner(ownerId: string) {
  try {
    return await db
      .select()
      .from(drafts)
      .where(eq(drafts.ownerId, ownerId))
      .orderBy(desc(drafts.updatedAt));
  } catch (error) {
    console.error('Database query failed in listDraftsByOwner:', error);
    throw new Error('Database query failed while loading drafts.', { cause: error });
  }
}

export async function getDraftByIdForOwner(id: string, ownerId: string) {
  try {
    const rows = await db
      .select()
      .from(drafts)
      .where(and(eq(drafts.id, id), eq(drafts.ownerId, ownerId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getDraftByIdForOwner:', error);
    throw new Error('Database query failed while retrieving draft.', { cause: error });
  }
}

export async function createDraft(input: CreateDraftInput) {
  try {
    const rows = await db
      .insert(drafts)
      .values({
        ownerId: input.ownerId,
        recipientRole: input.recipientRole,
        purpose: input.purpose,
        tone: input.tone,
        keyPoints: input.keyPoints ?? null,
        subject: input.subject,
        body: input.body,
        updatedAt: new Date(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database query failed in createDraft:', error);
    throw new Error('Database query failed while saving draft.', { cause: error });
  }
}

export async function updateDraftForOwner(
  id: string,
  ownerId: string,
  updates: { subject: string; body: string }
) {
  try {
    const rows = await db
      .update(drafts)
      .set({
        subject: updates.subject,
        body: updates.body,
        updatedAt: new Date(),
      })
      .where(and(eq(drafts.id, id), eq(drafts.ownerId, ownerId)))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateDraftForOwner:', error);
    throw new Error('Database query failed while updating draft.', { cause: error });
  }
}

export async function deleteDraftForOwner(id: string, ownerId: string) {
  try {
    const rows = await db
      .delete(drafts)
      .where(and(eq(drafts.id, id), eq(drafts.ownerId, ownerId)))
      .returning({ id: drafts.id });
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in deleteDraftForOwner:', error);
    throw new Error('Database query failed while deleting draft.', { cause: error });
  }
}

export async function duplicateDraftForOwner(id: string, ownerId: string) {
  try {
    const existing = await getDraftByIdForOwner(id, ownerId);
    if (!existing) return null;

    const copySubject = existing.subject.startsWith('[Copy] ')
      ? existing.subject.slice(0, 255)
      : `[Copy] ${existing.subject}`.slice(0, 255);

    return await createDraft({
      ownerId,
      recipientRole: existing.recipientRole,
      purpose: existing.purpose,
      tone: existing.tone,
      keyPoints: existing.keyPoints,
      subject: copySubject,
      body: existing.body,
    });
  } catch (error) {
    console.error('Database query failed in duplicateDraftForOwner:', error);
    throw new Error('Database query failed while duplicating draft.', { cause: error });
  }
}
