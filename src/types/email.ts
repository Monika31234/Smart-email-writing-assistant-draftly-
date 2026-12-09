export type AppPage =
  | 'home'
  | 'dashboard'
  | 'compose'
  | 'reply'
  | 'subjects'
  | 'inbox'
  | 'templates'
  | 'drafts'
  | 'tips';

export type RecipientRole =
  | 'Faculty'
  | 'Club Member'
  | 'Administrative Staff'
  | 'External Sponsor'
  | 'Professor'
  | 'HOD'
  | 'Club Coordinator'
  | 'University Administration'
  | 'Hiring Manager'
  | 'Colleague'
  | 'Client'
  | 'Other';

export type EmailTone =
  | 'Professional'
  | 'Formal'
  | 'Friendly'
  | 'Casual'
  | 'Persuasive'
  | 'Confident'
  | 'Polite'
  | 'Enthusiastic'
  | 'Apologetic'
  | 'Respectful'
  | 'Urgent';

export type SupportedLanguage =
  | 'English'
  | 'Hindi'
  | 'Spanish'
  | 'French'
  | 'German'
  | 'Arabic'
  | 'Japanese'
  | 'Chinese';

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Arabic',
  'Japanese',
  'Chinese',
];

export type ReplyIntention =
  | 'Accept'
  | 'Decline'
  | 'Request More Information'
  | 'Thank You'
  | 'Apologize'
  | 'Follow Up'
  | 'Confirm Meeting'
  | 'Custom Reply';

export type ReplyTone =
  | 'Professional'
  | 'Formal'
  | 'Friendly'
  | 'Polite'
  | 'Confident'
  | 'Casual';

export type SubjectStyle =
  | 'Professional'
  | 'Formal'
  | 'Friendly'
  | 'Catchy'
  | 'Short and Clear';

export interface SubjectLineSuggestion {
  style: SubjectStyle;
  subject: string;
}

export type GenerationMode = 'External API' | 'Mock Generator (Demo)';

export type TransformAction =
  | 'rewrite'
  | 'improve'
  | 'grammar'
  | 'tone'
  | 'shorten'
  | 'expand'
  | 'subject'
  | 'translate'
  | 'subject_lines';

export interface DraftItem {
  id: string;
  ownerId: string;
  recipientRole: string;
  purpose: string;
  tone: string;
  keyPoints: string | null;
  subject: string;
  body: string;
  updatedAt: string;
}

export interface GenerateDraftResult {
  subject: string;
  body: string;
  generation_mode: GenerationMode;
  is_mock: boolean;
}

export interface TransformDraftResult {
  subject: string;
  body: string;
  improvements: string[];
  subjectLines?: SubjectLineSuggestion[];
  generation_mode: GenerationMode;
  is_mock: boolean;
}

export type InboxCategory =
  | 'Primary'
  | 'Work & Business'
  | 'Personal'
  | 'Promotions'
  | 'Social'
  | 'Updates'
  | 'Finance & Bills'
  | 'Important'
  | 'Spam'
  | 'Suspicious / Phishing';

export const INBOX_CATEGORIES_LIST: InboxCategory[] = [
  'Primary',
  'Important',
  'Work & Business',
  'Personal',
  'Finance & Bills',
  'Updates',
  'Promotions',
  'Social',
  'Spam',
  'Suspicious / Phishing',
];

export interface GmailConnectionState {
  connected: boolean;
  gmailEmail: string | null;
  grantedScope: 'none' | 'readonly' | 'readonly,modify';
  aiConsent: boolean;
  hasActiveToken: boolean;
  connectedAt: string | null;
}

export interface InboxScanState {
  status: 'idle' | 'scanning' | 'paused' | 'completed' | 'error';
  totalEstimated: number;
  scannedCount: number;
  remainingEstimate: number;
  aiMode: 'gemini' | 'local';
  hasMore: boolean;
  lastError: string | null;
  updatedAt: string | null;
}

export interface ScannedEmailItem {
  id: string;
  gmailMessageId: string;
  threadId: string | null;
  senderName: string;
  senderEmail: string;
  subject: string;
  snippet: string;
  bodyPreview: string;
  receivedAt: string;
  gmailLabels: string[];
  category: InboxCategory;
  confidence: number;
  explanation: string;
  spamSignals: string[];
  suspiciousLinks: string[];
  manualCategory: InboxCategory | null;
  markedNotSpam: boolean;
  trashedInGmail: boolean;
}

