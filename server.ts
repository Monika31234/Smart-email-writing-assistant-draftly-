import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  createDraft,
  deleteDraftForOwner,
  duplicateDraftForOwner,
  getDraftByIdForOwner,
  listDraftsByOwner,
  updateDraftForOwner,
} from './src/db/drafts.ts';
import { type AuthRequest, requireAuth } from './src/middleware/auth.ts';
import {
  PROFESSIONAL_EMAIL_EXAMPLES,
  TONE_SELECTION_GUIDE,
  WRITING_TIP_CARDS,
} from './src/data/writingTips.ts';
import {
  clearScannedEmailsForOwner,
  countScannedEmailsByOwner,
  disconnectGmailConnection,
  findExistingScannedMessageIds,
  getGmailConnectionByOwner,
  getScanJobByOwner,
  getScannedEmailsByIdsForOwner,
  INBOX_CATEGORIES,
  type InboxCategoryType,
  insertScannedEmails,
  listScannedEmailsByOwner,
  markEmailsNotSpam,
  markEmailsTrashedForOwner,
  updateEmailManualCategory,
  upsertGmailConnection,
  upsertScanJob,
} from './src/db/inbox.ts';
import {
  classifyEmailBatchWithAI,
  fetchUnreadMessageDetailsBatch,
  getDecryptedGmailToken,
  GmailApiError,
  hasActiveGmailToken,
  listUnreadMessageIdsPage,
  moveMessagesToGmailTrash,
  removeGmailTokenFromVault,
  revokeGoogleToken,
  storeEncryptedGmailToken,
  verifyGmailTokenAndProfile,
} from './src/lib/gmailInboxService.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

const VALID_ROLES = new Set([
  'Professor / Faculty',
  'Faculty',
  'Faculty Member',
  'HOD',
  'Club Member',
  'Club Coordinator',
  'Administrative Staff',
  'University Administration',
  'External Sponsor',
  'Hiring Manager',
  'Colleague',
  'Client',
  'Other',
]);

const VALID_TONES = new Set([
  'Formal',
  'Respectful',
  'Polite',
  'Friendly',
  'Professional',
  'Persuasive',
  'Urgent',
  'Casual',
  'Confident',
  'Enthusiastic',
  'Apologetic',
]);

const VALID_LANGUAGES = new Set([
  'English',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Arabic',
  'Japanese',
  'Chinese',
]);

const VALID_REPLY_INTENTIONS = new Set([
  'Accept',
  'Decline',
  'Request More Information',
  'Thank You',
  'Apologize',
  'Follow Up',
  'Confirm Meeting',
  'Custom Reply',
]);

const SUBJECT_STYLES = [
  'Professional',
  'Formal',
  'Friendly',
  'Catchy',
  'Short and Clear',
] as const;

const VALID_TRANSFORM_ACTIONS = new Set([
  'rewrite',
  'improve',
  'grammar',
  'tone',
  'shorten',
  'expand',
  'subject',
  'translate',
  'subject_lines',
]);

function buildMockSubjectLines(body: string, subject: string, language: string) {
  const snippet = (subject || body.split(/[.!?\n]/)[0] || 'Email Update')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 48);
  const langSuffix = language !== 'English' ? ` (${language})` : '';
  return [
    { style: 'Professional', subject: `Regarding: ${snippet}${langSuffix}` },
    { style: 'Formal', subject: `Official Communication: ${snippet}${langSuffix}` },
    { style: 'Friendly', subject: `Quick note about ${snippet}${langSuffix}` },
    { style: 'Catchy', subject: `Important update on ${snippet}${langSuffix}` },
    { style: 'Short and Clear', subject: `${snippet}${langSuffix}` },
  ];
}

function buildMockReply(params: {
  receivedEmail: string;
  replyIntention: string;
  tone: string;
  additionalContext: string;
  language: string;
  alternative: boolean;
}) {
  const snippet = params.receivedEmail.trim().split(/[.!?\n]/)[0]?.slice(0, 64) || 'your email';
  const closing =
    params.tone === 'Casual' || params.tone === 'Friendly'
      ? 'Best,\n[Your Name]'
      : 'Sincerely,\n[Your Name]';
  const contextLine = params.additionalContext.trim()
    ? `\n\nAdditional details: ${params.additionalContext.trim()}`
    : '';
  const altPrefix = params.alternative ? 'Thank you for reaching out. ' : 'I hope you are doing well. ';
  const langNote = params.language !== 'English' ? `[Mock ${params.language} Draft] ` : '';

  const intentionLines: Record<string, string> = {
    Accept: 'I am pleased to confirm and accept the details outlined in your message.',
    Decline: 'Thank you for considering me; however, I will need to respectfully decline at this time.',
    'Request More Information':
      'Could you please share a few more details so I can review everything thoroughly before proceeding?',
    'Thank You': 'Thank you very much for your message, time, and thoughtful support.',
    Apologize: 'I sincerely apologize for any inconvenience caused and appreciate your patience.',
    'Follow Up': 'I wanted to kindly follow up on your previous message and check on the next steps.',
    'Confirm Meeting': 'This message confirms our upcoming meeting as discussed.',
    'Custom Reply': 'Thank you for your note regarding this matter.',
  };

  const mainLine = intentionLines[params.replyIntention] || intentionLines['Custom Reply'];
  return {
    subject: `${langNote}Re: ${snippet}`,
    body: `Dear [Sender Name],\n\n${altPrefix}${mainLine}${contextLine}\n\nPlease let me know if you need anything else from my side.\n\n${closing}`,
    generation_mode: 'Mock Generator (Demo)' as const,
    is_mock: true,
  };
}

function buildMockTransform(params: {
  action: string;
  subject: string;
  body: string;
  tone: string;
  language: string;
}) {
  const cleanBody = params.body.trim();
  const cleanSubject = params.subject.trim();
  const tone = params.tone.trim() || 'Professional';
  const language = params.language.trim() || 'English';

  if (params.action === 'subject_lines') {
    const subjectLines = buildMockSubjectLines(cleanBody, cleanSubject, language);
    return {
      subject: subjectLines[0].subject,
      body: cleanBody,
      subjectLines,
      improvements: [
        'Generated 5 subject line options across Professional, Formal, Friendly, Catchy, and Short and Clear styles.',
      ],
      generation_mode: 'Mock Generator (Demo)' as const,
      is_mock: true,
    };
  }

  // Basic deterministic cleanups for mock grammar/rewrite
  let transformedBody = cleanBody
    .replace(/\bi\b/g, 'I')
    .replace(/\bplz\b|\bpls\b/gi, 'please')
    .replace(/\bthx\b/gi, 'thank you')
    .replace(/\bu\b/gi, 'you')
    .replace(/\bur\b/gi, 'your')
    .replace(/[ \t]{2,}/g, ' ');

  let transformedSubject = cleanSubject || 'Follow-Up Regarding Academic / Campus Matter';
  const improvements: string[] = [];

  switch (params.action) {
    case 'grammar':
      improvements.push(
        'Corrected informal abbreviations and standalone pronoun capitalization.',
        'Normalized spacing and punctuation across sentences.'
      );
      break;
    case 'translate':
      transformedBody = `[Mock ${language} Translation Preview]\n\n${transformedBody}`;
      transformedSubject = `[${language}] ${transformedSubject}`;
      improvements.push(
        `Prepared ${language} demo preview while preserving original context and ${tone} tone.`,
        'Connect an active Gemini API key for full native natural-language translation.'
      );
      break;
    case 'shorten': {
      const sentences = transformedBody
        .split(/(?<=[.!?])\s+/)
        .filter(Boolean);
      transformedBody =
        sentences.length > 3
          ? `${sentences.slice(0, 2).join(' ')}\n\n${sentences[sentences.length - 1]}`
          : transformedBody;
      improvements.push(
        'Condensed extra phrasing while preserving the core request.',
        'Improved quick scannability for busy recipients.'
      );
      break;
    }
    case 'expand':
      transformedBody = `${transformedBody}\n\nPlease let me know if any additional context or supporting documents would be helpful ahead of our discussion. I sincerely appreciate your time and consideration.`;
      improvements.push(
        'Added helpful follow-up context and a clearer closing invitation.',
        'Expanded supporting detail while preserving your original message.'
      );
      break;
    case 'subject':
      transformedSubject = cleanBody
        ? `${cleanBody.split(/[.!?\n]/)[0].trim().slice(0, 62)}`
        : transformedSubject;
      improvements.push('Generated a concise, inbox-ready subject line from your email body.');
      break;
    case 'tone':
      improvements.push(
        `Adjusted phrasing and cadence toward a ${tone} tone.`,
        'Preserved all original facts without inventing details.'
      );
      break;
    default:
      improvements.push(
        'Refined sentence flow, clarity, and overall readability.',
        'Ensured polite professional structure and grammar.'
      );
      break;
  }

  return {
    subject: transformedSubject,
    body: transformedBody,
    improvements,
    generation_mode: 'Mock Generator (Demo)' as const,
    is_mock: true,
  };
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildMockDraft(params: {
  recipientRole: string;
  purpose: string;
  tone: string;
  keyPoints: string;
  language: string;
}) {
  const role = params.recipientRole.trim();
  const purpose = params.purpose.trim();
  const tone = params.tone.trim();
  const keyPoints = params.keyPoints.trim();
  const langPrefix = params.language !== 'English' ? `[Mock ${params.language} Draft] ` : '';

  const greeting =
    role.toLowerCase().includes('faculty') ||
    role.toLowerCase().includes('professor') ||
    role.toLowerCase().includes('hod') ||
    role.toLowerCase().includes('admin')
      ? `Respected ${role},`
      : role.toLowerCase().includes('club') && tone.toLowerCase() === 'casual'
        ? `Hi Team,`
        : `Dear ${role},`;

  const closing =
    tone.toLowerCase() === 'casual' || tone.toLowerCase() === 'friendly'
      ? 'Best,\n[Your Name]'
      : 'Sincerely,\n[Your Name]\n[Roll Number / Club Role]';

  const pointsSection = keyPoints
    ? `\n\nKey details for your reference:\n${keyPoints
        .split(/\n|·|,/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => `- ${s.replace(/^[-•*]\s*/, '')}`)
        .join('\n')}`
    : '';

  const subject = `${langPrefix}${purpose.slice(0, 72)}${purpose.length > 72 ? '...' : ''}`;
  const body = `${greeting}\n\nI hope this message finds you well. I am writing regarding: ${purpose}.${pointsSection}\n\nPlease let me know your availability or feedback at your convenience. Thank you for your time and support.\n\n${closing}`;

  return {
    subject,
    body,
    generation_mode: 'Mock Generator (Demo)' as const,
    is_mock: true,
  };
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const raw = err.message;
    if (raw.startsWith('{') && raw.includes('"message"')) {
      try {
        const parsed = JSON.parse(raw) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          return parsed.error.message.split('\n')[0];
        }
      } catch {
        // ignore JSON parse fallback
      }
    }
    return raw;
  }
  return 'An unexpected error occurred.';
}

function parseCleanedJson<T>(text: string | undefined): T | null {
  let raw = (text ?? '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start) {
      raw = raw.slice(start, end + 1);
      return JSON.parse(raw) as T;
    }
    throw new Error('Invalid JSON returned by AI model.');
  }
}

async function runStructuredGemini<T>(params: {
  ai: GoogleGenAI;
  prompt: string;
  systemInstruction: string;
  responseSchema: Record<string, unknown>;
  validate: (parsed: T) => boolean;
}): Promise<T> {
  const invoke = (withSchema: boolean) =>
    params.ai.models.generateContent({
      model: MODEL_NAME,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        ...(withSchema ? { responseSchema: params.responseSchema } : {}),
      },
    });

  const invokeWithRetry = async (withSchema: boolean) => {
    const delays = [900, 1800];
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await invoke(withSchema);
      } catch (err) {
        const msg = extractErrorMessage(err);
        if (/API_KEY_INVALID|PERMISSION_DENIED|NOT_FOUND|GenerateRequestsPerDay|\b400\b|\b403\b|\b404\b/i.test(msg)) {
          throw err;
        }
        if (attempt === delays.length) throw err;
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
    throw new Error('AI request failed after retries.');
  };

  const first = await invokeWithRetry(true);
  try {
    const parsed = parseCleanedJson<T>(first.text);
    if (parsed && params.validate(parsed)) return parsed;
  } catch {
    // fallback below without strict schema
  }

  console.warn('First Gemini attempt returned empty/invalid JSON, retrying without responseSchema:', {
    text: first.text,
    finishReason: first.candidates?.[0]?.finishReason,
  });

  const second = await invokeWithRetry(false);
  const retryParsed = parseCleanedJson<T>(second.text);
  if (retryParsed && params.validate(retryParsed)) return retryParsed;

  throw new Error('AI returned an unexpected or empty response. Please try again.');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute(sql`SELECT 1`);
      const aiConfigured = Boolean(getAiClient());
      return res.json({
        status: 'ok',
        database: 'connected',
        ai_configured: aiConfigured,
        generation_mode: aiConfigured ? 'External API' : 'Mock Generator (Demo)',
      });
    } catch (err) {
      return res.status(503).json({
        status: 'degraded',
        database: 'error',
        error: extractErrorMessage(err),
      });
    }
  });

  // Expose safe AI mode status without leaking secrets
  app.get('/api/config/status', (_req, res) => {
    const aiConfigured = Boolean(getAiClient());
    res.json({
      ai_configured: aiConfigured,
      generation_mode: aiConfigured ? 'External API' : 'Mock Generator (Demo)',
    });
  });

  // Public Writing Tips endpoint (accessible without authentication)
  app.get('/api/writing-tips', (_req, res) => {
    res.json({
      tips: WRITING_TIP_CARDS,
      toneGuide: TONE_SELECTION_GUIDE,
      examples: PROFESSIONAL_EMAIL_EXAMPLES,
    });
  });

  // Unified AI Email & Reply Generation Endpoint (Gemini External API or labelled Mock Fallback)
  const handleGenerate = async (req: express.Request, res: express.Response) => {
    try {
      const body = req.body ?? {};
      const mode = body.mode === 'reply' ? 'reply' : 'compose';
      const tone = body.tone ?? '';
      const language = typeof body.language === 'string' && body.language.trim() ? body.language.trim() : 'English';
      const useMock = body.useMock ?? body.use_mock ?? false;

      if (!VALID_LANGUAGES.has(language)) {
        return res.status(400).json({ error: `Unsupported output language: ${language}` });
      }

      const cleanTone =
        typeof tone === 'string' && tone.trim().length > 0
          ? tone.trim().slice(0, 50)
          : 'Professional';

      if (!VALID_TONES.has(cleanTone) && cleanTone.length < 2) {
        return res.status(400).json({ error: 'Invalid tone selection.' });
      }

      const ai = getAiClient();

      // Mode 1: AI Email Reply Generator
      if (mode === 'reply') {
        const receivedEmail = typeof body.receivedEmail === 'string' ? body.receivedEmail.trim() : '';
        const receivedSubject = typeof body.receivedSubject === 'string' ? body.receivedSubject.trim() : '';
        const replyIntention =
          typeof body.replyIntention === 'string' && body.replyIntention.trim()
            ? body.replyIntention.trim()
            : 'Custom Reply';
        const additionalContext =
          typeof body.additionalContext === 'string' ? body.additionalContext.trim() : '';
        const previousReply =
          typeof body.previousReply === 'string' ? body.previousReply.trim() : '';
        const alternative = Boolean(body.alternative);

        if (!receivedEmail) {
          return res.status(400).json({
            error: 'Please paste the received email content before generating a reply.',
          });
        }

        if (!VALID_REPLY_INTENTIONS.has(replyIntention)) {
          return res.status(400).json({ error: 'Invalid reply intention selected.' });
        }

        if (useMock === true || !ai) {
          return res.json(
            buildMockReply({
              receivedEmail,
              replyIntention,
              tone: cleanTone,
              additionalContext,
              language,
              alternative,
            })
          );
        }

        const languageRule =
          language === 'English'
            ? 'Write the reply subject and body in natural, idiomatic English.'
            : `Write BOTH the reply subject and email body completely and naturally in ${language} (using culturally appropriate honorifics, grammar, and natural phrasing — never a literal word-for-word translation).`;

        const replySystemInstruction = `You are the AI Email Reply engine for Draftly, a Smart Email Writing Assistant.
Read the received email carefully, understand who sent it, what they are asking or stating, and generate an accurate, context-aware reply.

RULES:
- Directly address the sender's message and match the exact Reply Intention: "${replyIntention}".
- Adopt the selected Tone: "${cleanTone}".
- ${languageRule}
- Incorporate all user-provided Additional Context/Instructions accurately without inventing dates, facts, promises, or personal details not supplied.
- Use clean placeholders like [Your Name] where personal info is missing.
- Structure the reply with an appropriate greeting, clear paragraph breaks separated by blank lines (\\n\\n), and a polite closing.
- Generate a fitting "Re: ..." subject line based on the received subject/email.${
          alternative
            ? '\n- IMPORTANT: Generate a fresh ALTERNATIVE version with noticeably different phrasing and sentence openings while keeping the same intent and facts.'
            : ''
        }`;

        const replyPrompt = [
          `RECEIVED EMAIL SUBJECT: ${receivedSubject || '(Not provided — infer from email body)'}`,
          `RECEIVED EMAIL BODY:\n${receivedEmail}`,
          `REPLY INTENTION: ${replyIntention}`,
          `DESIRED TONE: ${cleanTone}`,
          `OUTPUT LANGUAGE: ${language}`,
          `ADDITIONAL CONTEXT / INSTRUCTIONS: ${additionalContext || 'None provided'}`,
          previousReply
            ? `PREVIOUS DRAFT VERSION (create a distinct alternative phrasing):\n${previousReply}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const parsed = await runStructuredGemini<{ subject?: string; body?: string }>({
          ai,
          prompt: replyPrompt,
          systemInstruction: replySystemInstruction,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING, description: 'Reply email subject line' },
              body: { type: Type.STRING, description: 'Complete editable email reply body' },
            },
            required: ['subject', 'body'],
          },
          validate: (d) => typeof d.body === 'string' && d.body.trim().length > 0,
        });

        return res.json({
          subject: parsed.subject?.trim() || `Re: ${receivedSubject || 'Your Email'}`,
          body: parsed.body!.trim(),
          generation_mode: 'External API',
          is_mock: false,
        });
      }

      // Mode 2: Standard Compose Email Draft Generation
      const recipientRole = body.recipientRole ?? body.recipient_role ?? '';
      const purpose = body.purpose ?? '';
      const keyPoints = body.keyPoints ?? body.key_points ?? '';

      // Rule: Purpose is mandatory; reject null, empty, and whitespace-only.
      if (typeof purpose !== 'string' || purpose.trim().length === 0) {
        return res.status(400).json({
          error: 'Draft generation rejected: Purpose is required.',
        });
      }

      if (typeof recipientRole !== 'string' || recipientRole.trim().length === 0) {
        return res.status(400).json({
          error: 'Recipient role is required.',
        });
      }

      const cleanRole = recipientRole.trim().slice(0, 100);
      const cleanPurpose = purpose.trim();
      const cleanKeyPoints = typeof keyPoints === 'string' ? keyPoints.trim() : '';

      if (!VALID_ROLES.has(cleanRole) && cleanRole.length < 2) {
        return res.status(400).json({ error: 'Invalid recipient role.' });
      }

      if (useMock === true || !ai) {
        return res.json(
          buildMockDraft({
            recipientRole: cleanRole,
            purpose: cleanPurpose,
            tone: cleanTone,
            keyPoints: cleanKeyPoints,
            language,
          })
        );
      }

      const languageDirective =
        language === 'English'
          ? 'Write both the subject line and email body in natural English.'
          : `Write BOTH the subject line and the entire email body naturally and fluently in ${language}. Use culturally appropriate greetings, grammar, and professional/casual register for ${language} — do NOT produce literal word-for-word translations.`;

      const prompt = [
        'INPUT PARAMETERS:',
        `1. Recipient Role: ${cleanRole}`,
        `2. Email Purpose: ${cleanPurpose}`,
        `3. Desired Tone: ${cleanTone}`,
        `4. Key Points: ${cleanKeyPoints || 'None provided'}`,
        `5. Output Language: ${language}`,
      ].join('\n');

      const systemInstruction = `You are the AI engine for Draftly, a Smart Email Writing Assistant designed for students, club coordinators, and professionals.

Your task is to generate professional, clear, contextually relevant and editable email drafts.

RULES:
- Adapt language and formality according to the recipient role and selected tone.
- ${languageDirective}
- Generate a meaningful and concise subject line.
- Include an appropriate greeting, structured email body with clear paragraph breaks (separated by blank lines \\n\\n), and a polite closing with signature lines.
- Include all relevant key points provided by the user.
- Do not invent personal details, dates, roll numbers, or facts not provided—use clean placeholders like [Your Name] or [Date] where needed.
- Never send emails. Only generate drafts for users to review and edit.`;

      const parsed = await runStructuredGemini<{ subject?: string; body?: string }>({
        ai,
        prompt,
        systemInstruction,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subject: { type: Type.STRING, description: 'Generated email subject line' },
            body: {
              type: Type.STRING,
              description: 'Complete email body with greeting, structured body, and polite closing',
            },
          },
          required: ['subject', 'body'],
        },
        validate: (d) => typeof d.body === 'string' && d.body.trim().length > 0,
      });

      return res.json({
        subject: parsed.subject?.trim() || cleanPurpose.slice(0, 80),
        body: parsed.body!.trim(),
        generation_mode: 'External API',
        is_mock: false,
      });
    } catch (err) {
      console.error('Error in /api/drafts/generate:', err);
      const msg = extractErrorMessage(err);
      const isQuota = /RESOURCE_EXHAUSTED|quota|429/i.test(msg);
      return res.status(isQuota ? 429 : 502).json({
        error: msg,
      });
    }
  };

  app.post('/api/drafts/generate', handleGenerate);
  app.post('/api/generate', handleGenerate);

  // Unified Email Transformations (Rewrite, Improve, Grammar, Tone, Shorten, Expand, Subject, Translate, 5-Style Subject Lines)
  app.post('/api/drafts/transform', async (req, res) => {
    try {
      const payload = req.body ?? {};
      const action = typeof payload.action === 'string' ? payload.action.trim().toLowerCase() : '';
      const subject = typeof payload.subject === 'string' ? payload.subject.trim() : '';
      const body = typeof payload.body === 'string' ? payload.body.trim() : '';
      const tone =
        typeof payload.tone === 'string' && payload.tone.trim()
          ? payload.tone.trim().slice(0, 50)
          : 'Professional';
      const recipientRole =
        typeof payload.recipientRole === 'string' && payload.recipientRole.trim()
          ? payload.recipientRole.trim().slice(0, 100)
          : 'Recipient';
      const language =
        typeof payload.language === 'string' && payload.language.trim()
          ? payload.language.trim()
          : 'English';
      const useMock = payload.useMock ?? payload.use_mock ?? false;

      if (!VALID_TRANSFORM_ACTIONS.has(action)) {
        return res.status(400).json({ error: 'Invalid email transformation action.' });
      }

      if (!VALID_LANGUAGES.has(language)) {
        return res.status(400).json({ error: `Unsupported target language: ${language}` });
      }

      if (!body) {
        return res.status(400).json({
          error: 'Please enter or generate an email body first before using this AI tool.',
        });
      }

      const ai = getAiClient();
      if (useMock === true || !ai) {
        return res.json(buildMockTransform({ action, subject, body, tone, language }));
      }

      // Special structured action: 5-Style Subject Line Generator
      if (action === 'subject_lines') {
        const subjectPrompt = [
          `TARGET LANGUAGE: ${language}`,
          `CURRENT DRAFT SUBJECT (optional reference): ${subject || '(None)'}`,
          `EMAIL CONTENT:\n${body}`,
        ].join('\n\n');

        const subjectSystemInstruction = `You are the AI Subject Line Specialist for Draftly.
Analyze the email content carefully and generate exactly 5 distinct, accurate, click-worthy email subject lines in ${language}, one for each of these exact styles:
1. "Professional"
2. "Formal"
3. "Friendly"
4. "Catchy"
5. "Short and Clear"

RULES:
- Return all 5 items in the "subjectLines" array using the exact style names above.
- Keep every subject line faithful to the email's real context (never invent facts or clickbait claims not in the email).
- Write naturally in ${language}.`;

        const parsed = await runStructuredGemini<{
          subjectLines?: { style?: string; subject?: string }[];
        }>({
          ai,
          prompt: subjectPrompt,
          systemInstruction: subjectSystemInstruction,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjectLines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    style: { type: Type.STRING },
                    subject: { type: Type.STRING },
                  },
                  required: ['style', 'subject'],
                },
              },
            },
            required: ['subjectLines'],
          },
          validate: (d) => Array.isArray(d.subjectLines) && d.subjectLines.length > 0,
        });

        const normalized = SUBJECT_STYLES.map((styleName, idx) => {
          const match = parsed.subjectLines?.find(
            (item) => item.style?.trim().toLowerCase() === styleName.toLowerCase()
          );
          const fallbackItem = parsed.subjectLines?.[idx];
          const chosen =
            (match?.subject && match.subject.trim()) ||
            (fallbackItem?.subject && fallbackItem.subject.trim()) ||
            subject ||
            'Email Update';
          return { style: styleName, subject: chosen };
        });

        return res.json({
          subject: normalized[0].subject,
          body,
          subjectLines: normalized,
          improvements: [
            `Generated 5 tailored subject lines in ${language} across Professional, Formal, Friendly, Catchy, and Short and Clear styles.`,
          ],
          generation_mode: 'External API',
          is_mock: false,
        });
      }

      const languageConstraint =
        language === 'English'
          ? 'Keep/refine the email naturally in English unless the source text is explicitly in another language.'
          : `Write the resulting subject and body naturally and fluently in ${language} with proper grammar and cultural register (never literal word-for-word translation).`;

      const actionDirectiveMap: Record<string, string> = {
        rewrite: `Rewrite the email clearly while preserving the exact meaning and facts for ${recipientRole} in a ${tone} tone. ${languageConstraint}`,
        improve: `Improve the email's clarity, professionalism, sentence flow, and readability while keeping every fact accurate. ${languageConstraint}`,
        grammar: `Fix all grammar, spelling, punctuation, capitalization, and phrasing mistakes without changing the intended meaning or tone unnecessarily.`,
        tone: `Transform the email so its tone clearly matches "${tone}" while staying appropriate for ${recipientRole}. ${languageConstraint}`,
        shorten: `Shorten the email so it is concise, scannable, and direct while preserving key details, greeting, and closing. ${languageConstraint}`,
        expand: `Expand the email thoughtfully with clearer transitions, polite context, and structured paragraphs without inventing fake dates or facts. ${languageConstraint}`,
        subject: `Keep the email body unchanged and generate a concise, clear, high-impact subject line in ${language} that summarizes the email body accurately.`,
        translate: `Translate this email naturally into ${language}. Preserve the original meaning, context, greeting/closing etiquette, and a ${tone} tone. Never perform word-for-word literal translation; make grammar and sentence structure sound completely native in ${language}.`,
      };

      const systemInstruction = `You are the AI editing engine for Draftly, a Smart Email Writing Assistant.
Perform the requested editing operation carefully.
RULES:
- Never invent personal facts, dates, roll numbers, or commitments not present in the original draft.
- Preserve paragraph breaks separated by blank lines (\\n\\n).
- Never send emails; return editable draft text only.
- Return 2 to 4 brief, specific bullet-style strings in "improvements" explaining what was improved (grammar, clarity, sentence structure, translation fluency, professionalism, or readability).`;

      const prompt = [
        `OPERATION: ${actionDirectiveMap[action]}`,
        `TARGET RECIPIENT ROLE: ${recipientRole}`,
        `TARGET TONE: ${tone}`,
        `TARGET LANGUAGE: ${language}`,
        `CURRENT SUBJECT: ${subject || '(None)'}`,
        `CURRENT EMAIL BODY:\n${body}`,
      ].join('\n\n');

      const parsed = await runStructuredGemini<{
        subject?: string;
        body?: string;
        improvements?: string[];
      }>({
        ai,
        prompt,
        systemInstruction,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subject: { type: Type.STRING, description: 'Improved, translated, or generated subject line' },
            body: { type: Type.STRING, description: 'Transformed email body with blank-line paragraph breaks' },
            improvements: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'List of 2-4 specific improvements made',
            },
          },
          required: ['subject', 'body', 'improvements'],
        },
        validate: (d) =>
          (typeof d.body === 'string' && d.body.trim().length > 0) ||
          (action === 'subject' && typeof d.subject === 'string' && d.subject.trim().length > 0),
      });

      const nextBody =
        action === 'subject'
          ? body
          : typeof parsed.body === 'string' && parsed.body.trim()
            ? parsed.body.trim()
            : body;
      const nextSubject =
        typeof parsed.subject === 'string' && parsed.subject.trim()
          ? parsed.subject.trim()
          : subject;
      const improvements = Array.isArray(parsed.improvements)
        ? parsed.improvements.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 4)
        : ['Refined clarity, structure, and tone.'];

      return res.json({
        subject: nextSubject,
        body: nextBody,
        improvements,
        generation_mode: 'External API',
        is_mock: false,
      });
    } catch (err) {
      console.error('Error in /api/drafts/transform:', err);
      const msg = extractErrorMessage(err);
      const isQuota = /RESOURCE_EXHAUSTED|quota|429/i.test(msg);
      return res.status(isQuota ? 429 : 502).json({
        error: msg,
      });
    }
  });

  // Protected PostgreSQL CRUD Routes (strictly scoped by authenticated owner_id)
  app.get('/api/drafts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const rows = await listDraftsByOwner(uid);
      return res.json({ drafts: rows });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.get('/api/drafts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        return res.status(400).json({ error: 'Invalid draft ID format.' });
      }
      const draft = await getDraftByIdForOwner(id, uid);
      if (!draft) {
        return res.status(404).json({ error: 'Draft not found or access denied.' });
      }
      return res.json({ draft });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/drafts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const bodyPayload = req.body ?? {};
      const recipientRole = bodyPayload.recipientRole ?? bodyPayload.recipient_role ?? '';
      const purpose = bodyPayload.purpose ?? '';
      const tone = bodyPayload.tone ?? '';
      const keyPoints = bodyPayload.keyPoints ?? bodyPayload.key_points ?? null;
      const subject = bodyPayload.subject ?? '';
      const body = bodyPayload.body ?? '';

      if (typeof purpose !== 'string' || purpose.trim().length === 0) {
        return res.status(400).json({
          error: 'Draft generation rejected: Purpose is required.',
        });
      }
      if (typeof recipientRole !== 'string' || recipientRole.trim().length === 0) {
        return res.status(400).json({ error: 'Recipient role is required.' });
      }
      if (typeof tone !== 'string' || tone.trim().length === 0) {
        return res.status(400).json({ error: 'Tone is required.' });
      }
      if (
        typeof subject !== 'string' ||
        subject.trim().length === 0 ||
        typeof body !== 'string' ||
        body.trim().length === 0
      ) {
        return res.status(400).json({ error: 'Cannot save an empty draft. Subject and body are required.' });
      }

      const saved = await createDraft({
        ownerId: uid,
        recipientRole: recipientRole.trim().slice(0, 100),
        purpose: purpose.trim(),
        tone: tone.trim().slice(0, 50),
        keyPoints: typeof keyPoints === 'string' && keyPoints.trim() ? keyPoints.trim() : null,
        subject: subject.trim().slice(0, 255),
        body: body.trim(),
      });

      return res.status(201).json({ draft: saved });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  const handleUpdateDraft = async (req: AuthRequest, res: express.Response) => {
    try {
      const uid = req.user!.uid;
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        return res.status(400).json({ error: 'Invalid draft ID format.' });
      }
      const { subject = '', body = '' } = req.body ?? {};

      if (
        typeof subject !== 'string' ||
        subject.trim().length === 0 ||
        typeof body !== 'string' ||
        body.trim().length === 0
      ) {
        return res.status(400).json({ error: 'Subject and body cannot be empty.' });
      }

      const updated = await updateDraftForOwner(id, uid, {
        subject: subject.trim().slice(0, 255),
        body: body.trim(),
      });

      if (!updated) {
        return res.status(404).json({ error: 'Draft not found or access denied.' });
      }

      return res.json({ draft: updated });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  };

  app.put('/api/drafts/:id', requireAuth, handleUpdateDraft);
  app.patch('/api/drafts/:id', requireAuth, handleUpdateDraft);

  app.delete('/api/drafts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        return res.status(400).json({ error: 'Invalid draft ID format.' });
      }
      const deleted = await deleteDraftForOwner(id, uid);
      if (!deleted) {
        return res.status(404).json({ error: 'Draft not found or access denied.' });
      }
      return res.json({ deletedId: deleted.id });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/drafts/:id/duplicate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        return res.status(400).json({ error: 'Invalid draft ID format.' });
      }
      const duplicated = await duplicateDraftForOwner(id, uid);
      if (!duplicated) {
        return res.status(404).json({ error: 'Draft not found or access denied.' });
      }
      return res.status(201).json({ draft: duplicated });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  // =========================================================================
  // Smart Inbox Organizer & Spam Cleaner API Routes (Owner-Scoped & Auth'd)
  // =========================================================================
  const serializeScannedRow = (row: Awaited<ReturnType<typeof listScannedEmailsByOwner>>[number]) => {
    const parseArray = (val: string): string[] => {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
      } catch {
        return [];
      }
    };
    return {
      id: row.id,
      gmailMessageId: row.gmailMessageId,
      threadId: row.threadId,
      senderName: row.senderName,
      senderEmail: row.senderEmail,
      subject: row.subject,
      snippet: row.snippet,
      bodyPreview: row.bodyPreview,
      receivedAt: row.receivedAt instanceof Date ? row.receivedAt.toISOString() : String(row.receivedAt),
      gmailLabels: parseArray(row.gmailLabels),
      category: row.category as InboxCategoryType,
      confidence: row.confidence,
      explanation: row.explanation,
      spamSignals: parseArray(row.spamSignals),
      suspiciousLinks: parseArray(row.suspiciousLinks),
      manualCategory: (row.manualCategory as InboxCategoryType | null) ?? null,
      markedNotSpam: row.markedNotSpam,
      trashedInGmail: row.trashedInGmail,
    };
  };

  const buildInboxSnapshot = async (uid: string) => {
    const [conn, job, rows] = await Promise.all([
      getGmailConnectionByOwner(uid),
      getScanJobByOwner(uid),
      listScannedEmailsByOwner(uid),
    ]);

    const activeToken = hasActiveGmailToken(uid);
    const totalEstimated = job?.totalEstimated ?? 0;
    const scannedCount = job?.scannedCount ?? rows.length;

    return {
      connection: {
        connected: Boolean(conn && conn.status === 'connected'),
        gmailEmail: conn?.status === 'connected' ? conn.gmailEmail : null,
        grantedScope: (conn?.grantedScope as 'none' | 'readonly' | 'readonly,modify') || 'none',
        aiConsent: Boolean(conn?.aiConsent),
        hasActiveToken: activeToken,
        connectedAt: conn?.connectedAt ? new Date(conn.connectedAt).toISOString() : null,
      },
      scan: {
        status: (job?.status as 'idle' | 'scanning' | 'paused' | 'completed' | 'error') || 'idle',
        totalEstimated,
        scannedCount,
        remainingEstimate: Math.max(0, totalEstimated - scannedCount),
        aiMode: (job?.aiMode as 'gemini' | 'local') || 'gemini',
        hasMore: Boolean(job?.nextPageToken),
        lastError: job?.lastError ?? null,
        updatedAt: job?.updatedAt ? new Date(job.updatedAt).toISOString() : null,
      },
      emails: rows.map(serializeScannedRow),
    };
  };

  app.get('/api/inbox/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await buildInboxSnapshot(req.user!.uid);
      return res.json(snapshot);
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/connect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const payload = req.body ?? {};
      const accessToken = typeof payload.accessToken === 'string' ? payload.accessToken.trim() : '';
      const aiConsent = Boolean(payload.aiConsent);
      const aiMode = payload.aiMode === 'local' ? 'local' : 'gemini';

      if (!aiConsent) {
        return res.status(400).json({
          error: 'Explicit user consent is required before connecting Gmail and scanning messages.',
        });
      }
      if (!accessToken) {
        return res.status(400).json({
          error: 'Missing Gmail OAuth access token.',
        });
      }

      const verified = await verifyGmailTokenAndProfile(accessToken);
      const grantedScope = verified.hasModify ? 'readonly,modify' : 'readonly';

      storeEncryptedGmailToken(uid, accessToken, verified.hasModify);
      await upsertGmailConnection({
        ownerId: uid,
        gmailEmail: verified.email,
        grantedScope,
        aiConsent: true,
        status: 'connected',
      });

      const existingJob = await getScanJobByOwner(uid);
      await upsertScanJob({
        ownerId: uid,
        status: existingJob?.status === 'paused' ? 'paused' : existingJob?.status === 'completed' ? 'completed' : 'idle',
        aiMode,
        lastError: null,
      });

      const snapshot = await buildInboxSnapshot(uid);
      return res.json(snapshot);
    } catch (err) {
      if (err instanceof GmailApiError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/disconnect', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const clearData = Boolean(req.body?.clearData);
      const tokenEntry = getDecryptedGmailToken(uid);
      if (tokenEntry) {
        await revokeGoogleToken(tokenEntry.accessToken);
      }
      removeGmailTokenFromVault(uid);
      await disconnectGmailConnection(uid);
      if (clearData) {
        await clearScannedEmailsForOwner(uid);
      } else {
        await upsertScanJob({ ownerId: uid, status: 'paused' });
      }

      const snapshot = await buildInboxSnapshot(uid);
      return res.json(snapshot);
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/scan/start', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const tokenEntry = getDecryptedGmailToken(uid);
      if (!tokenEntry) {
        return res.status(401).json({
          error: 'Gmail session token is not active. Please reconnect your Gmail account.',
          code: 'GMAIL_REAUTH_REQUIRED',
        });
      }

      const reset = Boolean(req.body?.reset);
      const aiMode = req.body?.aiMode === 'local' ? 'local' : 'gemini';

      if (reset) {
        await clearScannedEmailsForOwner(uid);
      }

      const existing = await getScanJobByOwner(uid);
      await upsertScanJob({
        ownerId: uid,
        status: 'scanning',
        nextPageToken: reset ? null : existing?.nextPageToken ?? null,
        aiMode,
        lastError: null,
      });

      const snapshot = await buildInboxSnapshot(uid);
      return res.json(snapshot);
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/scan/batch', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const tokenEntry = getDecryptedGmailToken(uid);
      if (!tokenEntry) {
        return res.status(401).json({
          error: 'Gmail session expired. Please reconnect your Gmail account.',
          code: 'GMAIL_REAUTH_REQUIRED',
        });
      }

      const conn = await getGmailConnectionByOwner(uid);
      if (!conn || !conn.aiConsent) {
        return res.status(403).json({
          error: 'Consent is required before scanning and analyzing unread emails.',
        });
      }

      let job = await getScanJobByOwner(uid);
      if (!job) {
        job = await upsertScanJob({ ownerId: uid, status: 'scanning', aiMode: 'gemini' });
      }
      if (job.status === 'paused') {
        const snapshot = await buildInboxSnapshot(uid);
        return res.json({ ...snapshot, batchAdded: 0 });
      }

      const page = await listUnreadMessageIdsPage({
        accessToken: tokenEntry.accessToken,
        pageToken: job.nextPageToken,
        maxResults: 18,
      });

      const existingIds = await findExistingScannedMessageIds(uid, page.messageIds);
      const newIds = page.messageIds.filter((id) => !existingIds.has(id));

      let insertedCount = 0;
      if (newIds.length > 0) {
        const details = await fetchUnreadMessageDetailsBatch({
          accessToken: tokenEntry.accessToken,
          messageIds: newIds,
        });

        const classifications = await classifyEmailBatchWithAI({
          emails: details,
          aiMode: (job.aiMode as 'gemini' | 'local') || 'gemini',
          aiClient: getAiClient(),
        });
        const classById = new Map(classifications.map((c) => [c.gmailMessageId, c]));

        const toInsert = details.map((email) => {
          const c = classById.get(email.gmailMessageId);
          return {
            ownerId: uid,
            gmailMessageId: email.gmailMessageId,
            threadId: email.threadId,
            senderName: email.senderName,
            senderEmail: email.senderEmail,
            subject: email.subject,
            snippet: email.snippet,
            bodyPreview: email.bodyPreview,
            receivedAt: email.receivedAt,
            gmailLabels: email.gmailLabels,
            category: c?.category || 'Primary',
            confidence: c?.confidence ?? 80,
            explanation: c?.explanation || 'Categorized from unread email metadata and preview.',
            spamSignals: Array.from(new Set([...(c?.spamSignals || []), ...email.preSignals])),
            suspiciousLinks: email.suspiciousLinks,
          };
        });

        const inserted = await insertScannedEmails(toInsert);
        insertedCount = inserted.length;
      }

      const totalScannedNow = await countScannedEmailsByOwner(uid);
      const updatedEstimate = Math.max(
        job.totalEstimated || 0,
        page.resultSizeEstimate || 0,
        totalScannedNow
      );

      await upsertScanJob({
        ownerId: uid,
        status: page.nextPageToken ? 'scanning' : 'completed',
        totalEstimated: page.nextPageToken ? updatedEstimate : totalScannedNow,
        scannedCount: totalScannedNow,
        nextPageToken: page.nextPageToken,
        lastError: null,
      });

      const snapshot = await buildInboxSnapshot(uid);
      return res.json({
        ...snapshot,
        batchAdded: insertedCount,
      });
    } catch (err) {
      if (err instanceof GmailApiError) {
        await upsertScanJob({
          ownerId: req.user!.uid,
          status: err.code === 'RATE_LIMITED' ? 'paused' : 'error',
          lastError: err.message,
        }).catch(() => {});
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/scan/pause', requireAuth, async (req: AuthRequest, res) => {
    try {
      await upsertScanJob({ ownerId: req.user!.uid, status: 'paused' });
      const snapshot = await buildInboxSnapshot(req.user!.uid);
      return res.json(snapshot);
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/scan/resume', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      if (!hasActiveGmailToken(uid)) {
        return res.status(401).json({
          error: 'Gmail session expired. Please reconnect your Gmail account to resume.',
          code: 'GMAIL_REAUTH_REQUIRED',
        });
      }
      await upsertScanJob({ ownerId: uid, status: 'scanning', lastError: null });
      const snapshot = await buildInboxSnapshot(uid);
      return res.json(snapshot);
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.patch('/api/inbox/emails/:id/category', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = String(req.params.id);
      if (!isValidUuid(id)) {
        return res.status(400).json({ error: 'Invalid email record ID.' });
      }
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      if (!INBOX_CATEGORIES.includes(category as InboxCategoryType)) {
        return res.status(400).json({ error: 'Invalid category specified.' });
      }

      const markNotSpam =
        category !== 'Spam' && category !== 'Suspicious / Phishing' ? Boolean(req.body?.markNotSpam) : false;

      const updated = await updateEmailManualCategory({
        id,
        ownerId: uid,
        category: category as InboxCategoryType,
        ...(markNotSpam ? { markNotSpam: true } : {}),
      });

      if (!updated) {
        return res.status(404).json({ error: 'Email record not found or access denied.' });
      }
      return res.json({ email: serializeScannedRow(updated) });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/emails/not-spam', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.filter((x: unknown): x is string => typeof x === 'string' && isValidUuid(x))
        : [];
      const newCategory =
        typeof req.body?.newCategory === 'string' &&
        INBOX_CATEGORIES.includes(req.body.newCategory as InboxCategoryType) &&
        req.body.newCategory !== 'Spam' &&
        req.body.newCategory !== 'Suspicious / Phishing'
          ? (req.body.newCategory as InboxCategoryType)
          : 'Primary';

      if (ids.length === 0) {
        return res.status(400).json({ error: 'Select at least one email to mark as Not Spam.' });
      }

      const updated = await markEmailsNotSpam({ ids, ownerId: uid, newCategory });
      return res.json({
        updatedCount: updated.length,
        emails: updated.map(serializeScannedRow),
      });
    } catch (err) {
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  app.post('/api/inbox/emails/trash', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.filter((x: unknown): x is string => typeof x === 'string' && isValidUuid(x))
        : [];
      const confirmed = req.body?.confirmed === true;

      if (!confirmed) {
        return res.status(400).json({
          error: 'Explicit user confirmation is required before moving emails to Gmail Trash.',
        });
      }
      if (ids.length === 0) {
        return res.status(400).json({ error: 'Select at least one confirmed spam email.' });
      }

      const tokenEntry = getDecryptedGmailToken(uid);
      if (!tokenEntry) {
        return res.status(401).json({
          error: 'Gmail session expired. Please reconnect your Gmail account.',
          code: 'GMAIL_REAUTH_REQUIRED',
        });
      }

      if (!tokenEntry.grantedModify) {
        return res.status(403).json({
          error:
            'Your current Gmail connection is read-only. Grant Gmail Modify permission separately to move confirmed spam emails to Gmail Trash.',
          code: 'MODIFY_SCOPE_REQUIRED',
        });
      }

      const targetRecords = await getScannedEmailsByIdsForOwner(ids, uid);
      if (targetRecords.length === 0) {
        return res.status(404).json({ error: 'No matching emails found for your account.' });
      }

      const gmailIds = targetRecords.map((r) => r.gmailMessageId);
      const trashResult = await moveMessagesToGmailTrash({
        accessToken: tokenEntry.accessToken,
        gmailMessageIds: gmailIds,
      });

      const trashedDbIds = targetRecords
        .filter((r) => trashResult.trashedIds.includes(r.gmailMessageId))
        .map((r) => r.id);

      await markEmailsTrashedForOwner(trashedDbIds, uid);

      return res.json({
        trashedCount: trashedDbIds.length,
        failedCount: trashResult.failedCount,
        trashedIds: trashedDbIds,
      });
    } catch (err) {
      if (err instanceof GmailApiError) {
        return res.status(err.statusCode).json({ error: err.message, code: err.code });
      }
      return res.status(500).json({ error: extractErrorMessage(err) });
    }
  });

  // Catch-all for unknown /api routes so they return JSON 404 instead of SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Handle malformed JSON request bodies cleanly
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Email Writing Assistant running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
