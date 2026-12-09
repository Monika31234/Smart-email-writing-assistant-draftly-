import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { INBOX_CATEGORIES, type InboxCategoryType } from '../db/inbox.ts';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const MODEL_NAME = 'gemini-4-hydrogen';

// Derive a 32-byte AES-256 key from env or ephemeral server-only random key
const SERVER_VAULT_SECRET = process.env.TOKEN_ENCRYPTION_KEY
  ? crypto.createHash('sha256').update(process.env.TOKEN_ENCRYPTION_KEY).digest()
  : crypto.randomBytes(32);

interface EncryptedTokenEntry {
  ivHex: string;
  tagHex: string;
  cipherHex: string;
  grantedModify: boolean;
  storedAt: number;
}

// Server-side encrypted OAuth token vault keyed by Firebase uid (never persisted in plaintext or sent to client)
const encryptedTokenVault = new Map<string, EncryptedTokenEntry>();

export function storeEncryptedGmailToken(
  ownerId: string,
  accessToken: string,
  grantedModify: boolean
): void {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SERVER_VAULT_SECRET, iv);
  const encrypted = Buffer.concat([cipher.update(accessToken, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  encryptedTokenVault.set(ownerId, {
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    cipherHex: encrypted.toString('hex'),
    grantedModify,
    storedAt: Date.now(),
  });
}

export function getDecryptedGmailToken(ownerId: string): {
  accessToken: string;
  grantedModify: boolean;
} | null {
  const entry = encryptedTokenVault.get(ownerId);
  if (!entry) return null;

  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      SERVER_VAULT_SECRET,
      Buffer.from(entry.ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(entry.tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(entry.cipherHex, 'hex')),
      decipher.final(),
    ]);
    return {
      accessToken: decrypted.toString('utf8'),
      grantedModify: entry.grantedModify,
    };
  } catch {
    encryptedTokenVault.delete(ownerId);
    return null;
  }
}

export function hasActiveGmailToken(ownerId: string): boolean {
  return encryptedTokenVault.has(ownerId);
}

export function removeGmailTokenFromVault(ownerId: string): void {
  encryptedTokenVault.delete(ownerId);
}

export class GmailApiError extends Error {
  statusCode: number;
  code: 'GMAIL_REAUTH_REQUIRED' | 'MODIFY_SCOPE_REQUIRED' | 'RATE_LIMITED' | 'GMAIL_ERROR';

  constructor(
    message: string,
    statusCode: number,
    code: 'GMAIL_REAUTH_REQUIRED' | 'MODIFY_SCOPE_REQUIRED' | 'RATE_LIMITED' | 'GMAIL_ERROR'
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function fetchGmailWithRetry(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const backoffDelays = [900, 2100];

  for (let attempt = 0; attempt <= backoffDelays.length; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init.headers || {}),
      },
    });

    if (res.status === 401) {
      throw new GmailApiError(
        'Gmail authorization expired. Please reconnect your Gmail account.',
        401,
        'GMAIL_REAUTH_REQUIRED'
      );
    }

    if (res.status === 403) {
      const errJson = (await res.json().catch(() => ({}))) as {
        error?: { message?: string; errors?: { reason?: string }[] };
      };
      const reason = errJson?.error?.errors?.[0]?.reason || '';
      const msg = errJson?.error?.message || 'Insufficient Gmail API permissions.';

      if (reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded') {
        if (attempt < backoffDelays.length) {
          await new Promise((r) => setTimeout(r, backoffDelays[attempt]));
          continue;
        }
        throw new GmailApiError(
          'Gmail rate limit reached. Pause briefly and resume scanning.',
          429,
          'RATE_LIMITED'
        );
      }

      if (/insufficient|permission|scope/i.test(msg) || reason === 'insufficientPermissions') {
        throw new GmailApiError(
          'Additional Gmail permission (gmail.modify) is required to move emails to Trash.',
          403,
          'MODIFY_SCOPE_REQUIRED'
        );
      }

      throw new GmailApiError(msg, 403, 'GMAIL_ERROR');
    }

    if (res.status === 429 || res.status === 503) {
      if (attempt < backoffDelays.length) {
        const retryAfter = Number(res.headers.get('Retry-After'));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 4000)
          : backoffDelays[attempt];
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }
      throw new GmailApiError(
        'Gmail API is temporarily busy. Please wait a moment and resume scanning.',
        429,
        'RATE_LIMITED'
      );
    }

    return res;
  }

  throw new GmailApiError('Gmail request failed after retries.', 502, 'GMAIL_ERROR');
}

export async function verifyGmailTokenAndProfile(accessToken: string): Promise<{
  email: string;
  hasReadonly: boolean;
  hasModify: boolean;
}> {
  const [tokenInfoRes, profileRes] = await Promise.all([
    fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`),
    fetchGmailWithRetry(`${GMAIL_API_BASE}/profile`, accessToken),
  ]);

  if (!profileRes.ok) {
    const errText = await profileRes.text().catch(() => '');
    throw new GmailApiError(
      errText || 'Unable to verify connected Gmail profile.',
      profileRes.status,
      profileRes.status === 401 ? 'GMAIL_REAUTH_REQUIRED' : 'GMAIL_ERROR'
    );
  }

  const profileData = (await profileRes.json()) as { emailAddress?: string };
  let scopeStr = '';
  if (tokenInfoRes.ok) {
    const tokenInfo = (await tokenInfoRes.json()) as { scope?: string };
    scopeStr = tokenInfo.scope || '';
  }

  const hasModify = scopeStr.includes('gmail.modify') || scopeStr.includes('mail.google.com');
  const hasReadonly =
    hasModify ||
    scopeStr.includes('gmail.readonly') ||
    scopeStr === '';

  return {
    email: profileData.emailAddress || 'Connected Gmail Account',
    hasReadonly,
    hasModify,
  };
}

export async function revokeGoogleToken(accessToken: string): Promise<void> {
  try {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  } catch {
    // Ignore network revocation failures while clearing local session vault
  }
}

export async function listUnreadMessageIdsPage(params: {
  accessToken: string;
  pageToken?: string | null;
  maxResults?: number;
}): Promise<{
  messageIds: string[];
  nextPageToken: string | null;
  resultSizeEstimate: number;
}> {
  const query = new URLSearchParams({
    q: 'is:unread',
    maxResults: String(params.maxResults ?? 25),
  });
  if (params.pageToken) {
    query.set('pageToken', params.pageToken);
  }

  const res = await fetchGmailWithRetry(
    `${GMAIL_API_BASE}/messages?${query.toString()}`,
    params.accessToken
  );

  if (!res.ok) {
    throw new GmailApiError('Failed to fetch unread message list from Gmail.', res.status, 'GMAIL_ERROR');
  }

  const data = (await res.json()) as {
    messages?: { id: string; threadId?: string }[];
    nextPageToken?: string;
    resultSizeEstimate?: number;
  };

  return {
    messageIds: Array.isArray(data.messages) ? data.messages.map((m) => m.id) : [],
    nextPageToken: data.nextPageToken || null,
    resultSizeEstimate: typeof data.resultSizeEstimate === 'number' ? data.resultSizeEstimate : 0,
  };
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

interface GmailRawMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: { name: string; value: string }[];
    mimeType?: string;
    body?: { data?: string };
    parts?: GmailPayloadPart[];
  };
}

function decodeBase64Url(encoded?: string): string {
  if (!encoded) return '';
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|br|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractBodyText(payload?: GmailRawMessage['payload']): {
  plainText: string;
  rawLinks: string[];
} {
  if (!payload) return { plainText: '', rawLinks: [] };
  const plainChunks: string[] = [];
  const htmlChunks: string[] = [];

  const walk = (part: GmailPayloadPart) => {
    const mime = (part.mimeType || '').toLowerCase();
    if (mime === 'text/plain' && part.body?.data) {
      plainChunks.push(decodeBase64Url(part.body.data));
    } else if (mime === 'text/html' && part.body?.data) {
      htmlChunks.push(decodeBase64Url(part.body.data));
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) walk(child);
    }
  };

  walk(payload);

  const combinedRaw = htmlChunks.join('\n') + '\n' + plainChunks.join('\n');
  const urlMatches = combinedRaw.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  const uniqueLinks = Array.from(new Set(urlMatches.map((u) => u.slice(0, 180)))).slice(0, 12);

  const chosenText = plainChunks.length
    ? plainChunks.join('\n\n').replace(/\s+\n/g, '\n').trim()
    : stripHtmlToPlainText(htmlChunks.join('\n\n'));

  return {
    plainText: chosenText.slice(0, 2200),
    rawLinks: uniqueLinks,
  };
}

function parseFromHeader(rawFrom: string): { senderName: string; senderEmail: string } {
  const cleaned = rawFrom.trim();
  const angleMatch = cleaned.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (angleMatch) {
    const name = (angleMatch[1] || '').trim() || angleMatch[2].split('@')[0];
    return { senderName: name, senderEmail: angleMatch[2].trim().toLowerCase() };
  }
  const emailMatch = cleaned.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch) {
    return {
      senderName: emailMatch[0].split('@')[0],
      senderEmail: emailMatch[0].toLowerCase(),
    };
  }
  return { senderName: cleaned || 'Unknown Sender', senderEmail: 'unknown@sender' };
}

export interface ParsedGmailUnreadEmail {
  gmailMessageId: string;
  threadId: string | null;
  senderName: string;
  senderEmail: string;
  replyToEmail: string | null;
  subject: string;
  snippet: string;
  bodyPreview: string;
  receivedAt: Date;
  gmailLabels: string[];
  hasListUnsubscribe: boolean;
  extractedLinks: string[];
  preSignals: string[];
  suspiciousLinks: string[];
}

const SUSPICIOUS_TLDS = /\.(xyz|top|click|tk|ml|ga|cf|gq|work|zip|mov|loan|bid)(\/|$)/i;
const SHORTENER_DOMAINS = /(bit\.ly|tinyurl\.com|t\.co|rb\.gy|ow\.ly|is\.gd|cutt\.ly)/i;
const IP_URL_REGEX = /^https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/i;
const PHISHING_PHRASES = [
  /verify your account/i,
  /account (has been )?suspended/i,
  /urgent action required/i,
  /confirm your password/i,
  /unusual sign[- ]in/i,
  /claim your (prize|reward|lottery|inheritance)/i,
  /wire transfer/i,
  /gift card/i,
  /crypto giveaway/i,
  /update payment immediately/i,
];
const BRAND_IMPERSONATION_WORDS = ['paypal', 'amazon', 'apple', 'microsoft', 'google', 'netflix', 'bank', 'irs'];

function computeDeterministicSignals(email: {
  senderName: string;
  senderEmail: string;
  replyToEmail: string | null;
  subject: string;
  bodyPreview: string;
  hasListUnsubscribe: boolean;
  extractedLinks: string[];
}): { preSignals: string[]; suspiciousLinks: string[] } {
  const preSignals: string[] = [];
  const suspiciousLinks: string[] = [];

  const fromDomain = email.senderEmail.split('@')[1] || '';
  const replyDomain = email.replyToEmail?.split('@')[1] || '';

  if (replyDomain && fromDomain && replyDomain !== fromDomain) {
    preSignals.push(`Reply-To domain (${replyDomain}) differs from sender domain (${fromDomain})`);
  }

  const lowerName = email.senderName.toLowerCase();
  for (const brand of BRAND_IMPERSONATION_WORDS) {
    if (
      lowerName.includes(brand) &&
      fromDomain &&
      !fromDomain.includes(brand) &&
      /(gmail\.com|yahoo\.com|hotmail\.com|outlook\.com)$/i.test(fromDomain)
    ) {
      preSignals.push(`Sender display name mentions "${brand}" from free webmail domain (${fromDomain})`);
      break;
    }
  }

  for (const url of email.extractedLinks) {
    if (IP_URL_REGEX.test(url)) {
      suspiciousLinks.push(url);
      preSignals.push('Contains raw IP-address URL');
    } else if (SUSPICIOUS_TLDS.test(url)) {
      suspiciousLinks.push(url);
      preSignals.push('Contains high-risk domain TLD link');
    } else if (SHORTENER_DOMAINS.test(url)) {
      suspiciousLinks.push(url);
    } else if (url.startsWith('http://')) {
      suspiciousLinks.push(url);
    }
  }

  const combinedText = `${email.subject}\n${email.bodyPreview}`;
  for (const rx of PHISHING_PHRASES) {
    if (rx.test(combinedText)) {
      preSignals.push(`Matches phishing/urgency pattern: ${rx.source.replace(/\\s\*/g, ' ')}`);
      break;
    }
  }

  if (email.hasListUnsubscribe) {
    preSignals.push('Has List-Unsubscribe header (typical newsletter/promotion)');
  }

  return {
    preSignals: Array.from(new Set(preSignals)).slice(0, 6),
    suspiciousLinks: Array.from(new Set(suspiciousLinks)).slice(0, 6),
  };
}

export async function fetchUnreadMessageDetailsBatch(params: {
  accessToken: string;
  messageIds: string[];
}): Promise<ParsedGmailUnreadEmail[]> {
  const results: ParsedGmailUnreadEmail[] = [];
  const concurrency = 4;

  for (let i = 0; i < params.messageIds.length; i += concurrency) {
    const slice = params.messageIds.slice(i, i + concurrency);
    const fetched = await Promise.all(
      slice.map(async (id) => {
        const res = await fetchGmailWithRetry(
          `${GMAIL_API_BASE}/messages/${encodeURIComponent(id)}?format=full`,
          params.accessToken
        );
        if (!res.ok) return null;
        const raw = (await res.json()) as GmailRawMessage;
        const headers = raw.payload?.headers || [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

        const fromParsed = parseFromHeader(getHeader('From'));
        const replyToRaw = getHeader('Reply-To');
        const replyToEmail = replyToRaw ? parseFromHeader(replyToRaw).senderEmail : null;
        const subject = getHeader('Subject').trim() || '(No Subject)';
        const dateMs = Number(raw.internalDate);
        const receivedAt = Number.isFinite(dateMs) && dateMs > 0
          ? new Date(dateMs)
          : new Date(getHeader('Date') || Date.now());
        const hasListUnsubscribe = Boolean(getHeader('List-Unsubscribe'));
        const { plainText, rawLinks } = extractBodyText(raw.payload);
        const snippet = (raw.snippet || plainText.slice(0, 220)).trim();
        const bodyPreview = plainText || snippet || '(Empty message body)';

        const { preSignals, suspiciousLinks } = computeDeterministicSignals({
          senderName: fromParsed.senderName,
          senderEmail: fromParsed.senderEmail,
          replyToEmail,
          subject,
          bodyPreview,
          hasListUnsubscribe,
          extractedLinks: rawLinks,
        });

        return {
          gmailMessageId: raw.id,
          threadId: raw.threadId || null,
          senderName: fromParsed.senderName,
          senderEmail: fromParsed.senderEmail,
          replyToEmail,
          subject,
          snippet,
          bodyPreview,
          receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
          gmailLabels: Array.isArray(raw.labelIds) ? raw.labelIds : ['UNREAD'],
          hasListUnsubscribe,
          extractedLinks: rawLinks,
          preSignals,
          suspiciousLinks,
        } satisfies ParsedGmailUnreadEmail;
      })
    );

    for (const item of fetched) {
      if (item) results.push(item);
    }
  }

  return results;
}

export interface ClassifiedEmailResult {
  gmailMessageId: string;
  category: InboxCategoryType;
  confidence: number;
  explanation: string;
  spamSignals: string[];
}

export function classifyEmailLocally(email: ParsedGmailUnreadEmail): ClassifiedEmailResult {
  const lowerSubject = email.subject.toLowerCase();
  const lowerBody = email.bodyPreview.toLowerCase();
  const combined = `${lowerSubject} ${lowerBody}`;
  const labels = new Set(email.gmailLabels);

  const hasPhishingSignal = email.preSignals.some((s) =>
    /spoof|phishing|ip-address|high-risk|mentions/i.test(s)
  );
  if (hasPhishingSignal || (email.suspiciousLinks.length > 0 && /verify|suspend|password|otp|urgent/i.test(combined))) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Suspicious / Phishing',
      confidence: 91,
      explanation:
        email.preSignals[0] ||
        'Contains suspicious link patterns or urgent account verification phrasing.',
      spamSignals: email.preSignals.length ? email.preSignals : ['Phishing indicator detected'],
    };
  }

  if (
    labels.has('SPAM') ||
    /congratulations.*winner|claim.*prize|100% free|act now.*limited|guaranteed income|viagra|casino/i.test(
      combined
    )
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Spam',
      confidence: 88,
      explanation: 'Matches unsolicited spam or deceptive promotional patterns without legitimate context.',
      spamSignals: ['Unsolicited spam phrasing'],
    };
  }

  if (
    /invoice|receipt|payment|statement|transaction|bank|emi|billing|refund|tax|salary/i.test(combined)
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Finance & Bills',
      confidence: 86,
      explanation: 'References billing, receipts, invoices, or financial account activity.',
      spamSignals: [],
    };
  }

  if (
    labels.has('CATEGORY_SOCIAL') ||
    /(linkedin|instagram|facebook|twitter|x\.com|discord|github|youtube)/i.test(email.senderEmail)
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Social',
      confidence: 84,
      explanation: 'Notification or activity update from a social or community platform.',
      spamSignals: [],
    };
  }

  if (
    labels.has('CATEGORY_PROMOTIONS') ||
    email.hasListUnsubscribe ||
    /(% off|discount|sale|offer|newsletter|subscribe|promo|deal)/i.test(combined)
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Promotions',
      confidence: 83,
      explanation:
        'Routine marketing, discount offer, or newsletter with standard unsubscribe metadata (not classified as spam).',
      spamSignals: [],
    };
  }

  if (
    labels.has('IMPORTANT') ||
    /(deadline|urgent|action required|interview|exam|submission|final reminder)/i.test(lowerSubject)
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Important',
      confidence: 85,
      explanation: 'Time-sensitive or high-priority message flagged by subject urgency or Gmail importance.',
      spamSignals: [],
    };
  }

  if (
    /(meeting|project|proposal|client|team|faculty|university|campus|hr|hiring|resume|sprint|review)/i.test(
      combined
    )
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Work & Business',
      confidence: 82,
      explanation: 'Related to professional, academic, project, or workplace communication.',
      spamSignals: [],
    };
  }

  if (
    labels.has('CATEGORY_UPDATES') ||
    /(order|shipped|delivery|tracking|ticket|confirmation|alert|security|notification)/i.test(combined)
  ) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Updates',
      confidence: 80,
      explanation: 'Automated status notification, shipping confirmation, or service update.',
      spamSignals: [],
    };
  }

  if (/@(gmail\.com|yahoo\.com|icloud\.com|outlook\.com)$/i.test(email.senderEmail)) {
    return {
      gmailMessageId: email.gmailMessageId,
      category: 'Personal',
      confidence: 76,
      explanation: 'Direct personal email from an individual address.',
      spamSignals: [],
    };
  }

  return {
    gmailMessageId: email.gmailMessageId,
    category: 'Primary',
    confidence: 75,
    explanation: 'General inbox message requiring normal review.',
    spamSignals: [],
  };
}

export async function classifyEmailBatchWithAI(params: {
  emails: ParsedGmailUnreadEmail[];
  aiMode: 'gemini' | 'local';
  aiClient: GoogleGenAI | null;
}): Promise<ClassifiedEmailResult[]> {
  if (params.emails.length === 0) return [];

  if (params.aiMode === 'local' || !params.aiClient) {
    return params.emails.map(classifyEmailLocally);
  }

  const validCategorySet = new Set<string>(INBOX_CATEGORIES);

  const systemInstruction = `You are Draftly's Smart Inbox Categorization & Security Analyst.
Classify each unread email accurately into EXACTLY ONE of these 10 categories:
- "Primary"
- "Work & Business"
- "Personal"
- "Promotions"
- "Social"
- "Updates"
- "Finance & Bills"
- "Important"
- "Spam"
- "Suspicious / Phishing"

CRITICAL DISTINCTION RULES:
1. Distinguish ordinary "Promotions" (legitimate newsletters, store discounts, SaaS updates with unsubscribe headers) from actual "Spam" (unsolicited junk, deceptive offers, scams, misleading subjects, fake prize claims). Do NOT automatically classify every promotional email as Spam.
2. Flag as "Suspicious / Phishing" whenever you detect sender impersonation, Reply-To mismatch, urgent credential/OTP/password requests, wire/gift-card scams, or suspicious IP/lookalike URLs.
3. Return one entry per input gmailMessageId with:
   - category (exact string from the 10 allowed categories)
   - confidence (integer 0 to 100)
   - explanation (1 concise sentence explaining why)
   - spamSignals (array of short signal phrases; empty [] for legitimate non-spam emails).`;

  const payloadForAi = params.emails.map((e) => ({
    gmailMessageId: e.gmailMessageId,
    senderName: e.senderName,
    senderEmail: e.senderEmail,
    replyToEmail: e.replyToEmail,
    subject: e.subject,
    gmailLabels: e.gmailLabels,
    hasListUnsubscribe: e.hasListUnsubscribe,
    preDetectedSignals: e.preSignals,
    suspiciousLinks: e.suspiciousLinks,
    preview: e.bodyPreview.slice(0, 700),
  }));

  try {
    const response = await params.aiClient.models.generateContent({
      model: MODEL_NAME,
      contents: `Classify these ${payloadForAi.length} unread emails:\n${JSON.stringify(payloadForAi)}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classifications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  gmailMessageId: { type: Type.STRING },
                  category: { type: Type.STRING },
                  confidence: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  spamSignals: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['gmailMessageId', 'category', 'confidence', 'explanation', 'spamSignals'],
              },
            },
          },
          required: ['classifications'],
        },
      },
    });

    const rawText = (response.text || '').trim();
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    const jsonSlice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
    const parsed = JSON.parse(jsonSlice) as {
      classifications?: Array<{
        gmailMessageId?: string;
        category?: string;
        confidence?: number;
        explanation?: string;
        spamSignals?: string[];
      }>;
    };

    const byId = new Map<string, ClassifiedEmailResult>();
    for (const item of parsed.classifications || []) {
      if (!item.gmailMessageId) continue;
      const cat =
        item.category && validCategorySet.has(item.category.trim())
          ? (item.category.trim() as InboxCategoryType)
          : 'Primary';
      byId.set(item.gmailMessageId, {
        gmailMessageId: item.gmailMessageId,
        category: cat,
        confidence:
          typeof item.confidence === 'number'
            ? Math.max(20, Math.min(99, Math.round(item.confidence)))
            : 82,
        explanation:
          item.explanation?.trim() || 'Categorized based on sender, subject, and message preview.',
        spamSignals: Array.isArray(item.spamSignals)
          ? item.spamSignals.filter((s): s is string => typeof s === 'string').slice(0, 5)
          : [],
      });
    }

    return params.emails.map((email) => byId.get(email.gmailMessageId) || classifyEmailLocally(email));
  } catch (err) {
    console.warn('Gemini batch classification fallback to deterministic analyzer:', err);
    return params.emails.map(classifyEmailLocally);
  }
}

export async function moveMessagesToGmailTrash(params: {
  accessToken: string;
  gmailMessageIds: string[];
}): Promise<{ trashedIds: string[]; failedCount: number }> {
  const trashedIds: string[] = [];
  let failedCount = 0;

  for (const msgId of params.gmailMessageIds) {
    // Strictly move to TRASH via Gmail messages.trash (NEVER permanently delete)
    const res = await fetchGmailWithRetry(
      `${GMAIL_API_BASE}/messages/${encodeURIComponent(msgId)}/trash`,
      params.accessToken,
      { method: 'POST' }
    );
    if (res.ok) {
      trashedIds.push(msgId);
    } else {
      failedCount++;
    }
  }

  return { trashedIds, failedCount };
}
