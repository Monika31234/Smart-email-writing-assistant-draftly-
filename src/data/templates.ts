import type { EmailTone, RecipientRole } from '../types/email.ts';

export type TemplateCategory = 'Career' | 'Academic' | 'Workplace' | 'Business';

export interface EmailTemplateItem {
  id: string;
  title: string;
  category: TemplateCategory;
  description: string;
  recipientRole: RecipientRole;
  tone: EmailTone;
  defaultPurpose: string;
  placeholderKeyPoints: string;
  popular?: boolean;
}

export const EMAIL_TEMPLATES: EmailTemplateItem[] = [
  {
    id: 'tpl-job-application',
    title: 'Job Application Email',
    category: 'Career',
    description: 'Apply for a full-time or graduate role with a structured introduction and value summary.',
    recipientRole: 'Hiring Manager',
    tone: 'Professional',
    defaultPurpose: 'Apply for the [Job Title] position and share relevant skills and resume',
    placeholderKeyPoints:
      'Role applied for: [Job Title]\nKey skills/experience: [2-3 relevant strengths]\nAttached: Resume and portfolio link',
    popular: true,
  },
  {
    id: 'tpl-leave-request',
    title: 'Leave Request Email',
    category: 'Academic',
    description: 'Request academic or workplace leave clearly while noting dates and coverage.',
    recipientRole: 'Professor',
    tone: 'Polite',
    defaultPurpose: 'Request leave of absence from classes/work for specified dates',
    placeholderKeyPoints:
      'Leave dates: [Start Date] to [End Date]\nReason: [Medical / Family / Personal]\nPlan to catch up on missed work or labs',
    popular: true,
  },
  {
    id: 'tpl-meeting-request',
    title: 'Meeting Request Email',
    category: 'Academic',
    description: 'Schedule a focused 1-on-1 or project review meeting with proposed time slots.',
    recipientRole: 'Faculty',
    tone: 'Respectful',
    defaultPurpose: 'Request a 15-minute meeting to discuss project progress and next steps',
    placeholderKeyPoints:
      'Topic: [Project / Agenda]\nPreferred time windows: [2-3 options]\nPreferred format: In-person or online',
    popular: true,
  },
  {
    id: 'tpl-follow-up',
    title: 'Follow-up Email',
    category: 'Career',
    description: 'Politely check in after an application, meeting, or unanswered request.',
    recipientRole: 'Hiring Manager',
    tone: 'Polite',
    defaultPurpose: 'Follow up politely on an earlier email or application submitted last week',
    placeholderKeyPoints:
      'Previous email/interview date: [Date]\nReaffirm continued interest\nOffer to share any extra details needed',
    popular: true,
  },
  {
    id: 'tpl-thank-you',
    title: 'Thank You Email',
    category: 'Career',
    description: 'Express sincere gratitude after mentorship, an interview, or event support.',
    recipientRole: 'Professor',
    tone: 'Friendly',
    defaultPurpose: 'Thank recipient for their time, guidance, or mentorship',
    placeholderKeyPoints:
      'Specific help or meeting appreciated\nOne key takeaway you found valuable\nClosing note on next steps',
  },
  {
    id: 'tpl-apology',
    title: 'Apology Email',
    category: 'Academic',
    description: 'Acknowledge a missed deadline or error professionally and state corrective action.',
    recipientRole: 'Faculty',
    tone: 'Apologetic',
    defaultPurpose: 'Apologize sincerely for a delay or oversight and share corrective steps',
    placeholderKeyPoints:
      'Acknowledge the issue without excuses\nAction already taken to fix it\nCommitment to prevent future delays',
  },
  {
    id: 'tpl-business-inquiry',
    title: 'Business Inquiry Email',
    category: 'Business',
    description: 'Reach out to companies, vendors, or sponsors regarding collaborations or services.',
    recipientRole: 'External Sponsor',
    tone: 'Persuasive',
    defaultPurpose: 'Inquire about partnership or sponsorship opportunities for our upcoming initiative',
    placeholderKeyPoints:
      'Brief overview of organization/event\nSpecific partnership or service inquiry\nInvite a short introductory call',
  },
  {
    id: 'tpl-internship-application',
    title: 'Internship Application Email',
    category: 'Career',
    description: 'Pitch your skills, coursework, and enthusiasm for a summer or semester internship.',
    recipientRole: 'Hiring Manager',
    tone: 'Enthusiastic',
    defaultPurpose: 'Apply for an internship opportunity and highlight relevant technical projects',
    placeholderKeyPoints:
      'Degree & graduation year: [Course / Year]\nKey projects or coursework\nAvailability period and attached resume',
    popular: true,
  },
  {
    id: 'tpl-resignation',
    title: 'Resignation Email',
    category: 'Workplace',
    description: 'Submit formal notice to step down from a role or club position on good terms.',
    recipientRole: 'Club Coordinator',
    tone: 'Formal',
    defaultPurpose: 'Submit formal resignation from my current role and offer transition support',
    placeholderKeyPoints:
      'Role stepping down from\nFinal active date: [Last Day]\nOffer to hand over documents or train replacement',
  },
  {
    id: 'tpl-complaint',
    title: 'Complaint Email',
    category: 'Academic',
    description: 'Report a campus, facility, or service issue constructively and request resolution.',
    recipientRole: 'Administrative Staff',
    tone: 'Formal',
    defaultPurpose: 'Report an unresolved issue and request prompt review and resolution',
    placeholderKeyPoints:
      'Clear factual description of the issue\nDate/location/reference ID\nRequested resolution or follow-up',
  },
  {
    id: 'tpl-invitation',
    title: 'Invitation Email',
    category: 'Business',
    description: 'Invite speakers, guests, faculty, or peers to a campus workshop or ceremony.',
    recipientRole: 'External Sponsor',
    tone: 'Enthusiastic',
    defaultPurpose: 'Invite guest or speaker to attend and participate in our upcoming event',
    placeholderKeyPoints:
      'Event name, date, and venue\nWhy their presence or session matters\nRSVP deadline',
    popular: true,
  },
  {
    id: 'tpl-appreciation',
    title: 'Appreciation Email',
    category: 'Workplace',
    description: 'Recognize a teammate, club volunteer, or colleague for standout effort.',
    recipientRole: 'Club Member',
    tone: 'Friendly',
    defaultPurpose: 'Appreciate recipient for their dedication and outstanding contribution',
    placeholderKeyPoints:
      'Specific task or event they supported\nPositive impact on the team\nWarm encouragement for future work',
  },
];
