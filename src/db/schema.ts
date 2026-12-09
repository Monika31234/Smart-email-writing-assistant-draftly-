import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: varchar('uid', { length: 50 }).notNull().unique(),
  email: varchar('email', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 120 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const drafts = pgTable('drafts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: varchar('owner_id', { length: 50 }).notNull(),
  recipientRole: varchar('recipient_role', { length: 100 }).notNull(),
  purpose: text('purpose').notNull(),
  tone: varchar('tone', { length: 50 }).notNull(),
  keyPoints: text('key_points'),
  subject: varchar('subject', { length: 255 }).notNull(),
  body: text('body').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const gmailConnections = pgTable('gmail_connections', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: varchar('owner_id', { length: 50 }).notNull().unique(),
  gmailEmail: varchar('gmail_email', { length: 255 }).notNull(),
  grantedScope: varchar('granted_scope', { length: 64 }).default('readonly').notNull(),
  aiConsent: boolean('ai_consent').default(false).notNull(),
  status: varchar('status', { length: 30 }).default('connected').notNull(),
  connectedAt: timestamp('connected_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const inboxScanJobs = pgTable('inbox_scan_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: varchar('owner_id', { length: 50 }).notNull().unique(),
  status: varchar('status', { length: 30 }).default('idle').notNull(),
  totalEstimated: integer('total_estimated').default(0).notNull(),
  scannedCount: integer('scanned_count').default(0).notNull(),
  nextPageToken: text('next_page_token'),
  aiMode: varchar('ai_mode', { length: 30 }).default('gemini').notNull(),
  lastError: text('last_error'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const scannedEmails = pgTable(
  'scanned_emails',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: varchar('owner_id', { length: 50 }).notNull(),
    gmailMessageId: varchar('gmail_message_id', { length: 128 }).notNull(),
    threadId: varchar('thread_id', { length: 128 }),
    senderName: varchar('sender_name', { length: 255 }).notNull(),
    senderEmail: varchar('sender_email', { length: 255 }).notNull(),
    subject: varchar('subject', { length: 500 }).notNull(),
    snippet: text('snippet').notNull(),
    bodyPreview: text('body_preview').notNull(),
    receivedAt: timestamp('received_at').notNull(),
    gmailLabels: text('gmail_labels').default('[]').notNull(),
    category: varchar('category', { length: 50 }).notNull(),
    confidence: integer('confidence').default(80).notNull(),
    explanation: text('explanation').notNull(),
    spamSignals: text('spam_signals').default('[]').notNull(),
    suspiciousLinks: text('suspicious_links').default('[]').notNull(),
    manualCategory: varchar('manual_category', { length: 50 }),
    markedNotSpam: boolean('marked_not_spam').default(false).notNull(),
    trashedInGmail: boolean('trashed_in_gmail').default(false).notNull(),
    trashedAt: timestamp('trashed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('scanned_emails_owner_msg_idx').on(table.ownerId, table.gmailMessageId),
  ]
);

export type UserRecord = typeof users.$inferSelect;
export type DraftRecord = typeof drafts.$inferSelect;
export type NewDraftRecord = typeof drafts.$inferInsert;
export type GmailConnectionRecord = typeof gmailConnections.$inferSelect;
export type InboxScanJobRecord = typeof inboxScanJobs.$inferSelect;
export type ScannedEmailRecord = typeof scannedEmails.$inferSelect;
