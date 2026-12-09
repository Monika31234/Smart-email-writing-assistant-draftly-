import type { EmailTone, RecipientRole } from '../types/email.ts';

export interface WritingTipCard {
  number: string;
  title: string;
  description: string;
  exampleLabel: string;
  exampleText: string;
}

export interface EmailExample {
  id: string;
  title: string;
  category: string;
  recipientRole: RecipientRole;
  tone: EmailTone;
  purpose: string;
  keyPoints: string;
  subject: string;
  preview: string;
}

export const WRITING_TIP_CARDS: WritingTipCard[] = [
  {
    number: '01',
    title: 'Lead with a clear subject',
    description:
      'Make your subject specific and easy to scan. It should summarize the exact reason for your email and include your course code or club name.',
    exampleLabel: 'Example:',
    exampleText:
      'Instead of "Question", try "CS-301 Lab 4 Submission Clarification — [Roll Number]".',
  },
  {
    number: '02',
    title: 'Keep it concise',
    description:
      'Respect the reader’s time. Use short paragraphs and put your most important request or question near the top of the email.',
    exampleLabel: 'Example:',
    exampleText:
      'Aim for 3–5 short paragraphs in most academic and campus coordination emails.',
  },
  {
    number: '03',
    title: 'Use the right tone',
    description:
      'Match your language to the recipient. Be formal and respectful with faculty or deans, persuasive with sponsors, and clear yet friendly with club peers.',
    exampleLabel: 'Example:',
    exampleText:
      'Use "Respected Professor" for faculty requests, and "Hi Team" for club volunteer updates.',
  },
  {
    number: '04',
    title: 'Proofread before sending',
    description:
      'Always verify recipient titles, dates, attachments, and grammar. Avoid SMS abbreviations like "plz", "u", or "asap" in academic correspondence.',
    exampleLabel: 'Example:',
    exampleText:
      'Read your edited draft out loud once to catch missing attachments or unclear deadlines.',
  },
  {
    number: '05',
    title: 'Use proper greetings & closings',
    description:
      'Open with an appropriate salutation and close politely with your full name, roll number, department, or campus club designation.',
    exampleLabel: 'Example:',
    exampleText:
      'Close faculty emails with "Sincerely, [Your Name], B.Tech CSE (3rd Year)" so they can identify you fast.',
  },
  {
    number: '06',
    title: 'Formal vs. informal clarity',
    description:
      'Never mix casual chat phrasing into official university applications. State facts plainly without exaggerating or inventing commitments.',
    exampleLabel: 'Example:',
    exampleText:
      'Replace "Hey sir, I really need extra time pls" with "I respectfully request a two-day extension due to overlapping exams."',
  },
];

export const TONE_SELECTION_GUIDE: {
  tone: EmailTone;
  bestFor: string;
  description: string;
}[] = [
  {
    tone: 'Formal',
    bestFor: 'HOD, Dean, University Administration',
    description: 'Structured, traditional academic phrasing with zero slang or contractions.',
  },
  {
    tone: 'Respectful',
    bestFor: 'Professors, Faculty Advisors',
    description: 'Polite and appreciative, ideal for extensions, leaves, and project guidance.',
  },
  {
    tone: 'Professional',
    bestFor: 'Placement Cell, Recruiters, External Contacts',
    description: 'Clear, confident, and action-oriented business communication.',
  },
  {
    tone: 'Persuasive',
    bestFor: 'External Sponsors, Alumni, Event Speakers',
    description: 'Highlights mutual value and clear benefits for partnerships or funding.',
  },
  {
    tone: 'Urgent',
    bestFor: 'Exam Clashes, Time-Sensitive Approvals',
    description: 'Direct and clear about deadlines while remaining courteous and factual.',
  },
  {
    tone: 'Casual',
    bestFor: 'Club Members, Student Volunteers',
    description: 'Warm and approachable for peer teamwork and campus event updates.',
  },
];

export const PROFESSIONAL_EMAIL_EXAMPLES: EmailExample[] = [
  {
    id: 'ex-1',
    title: 'Request Project Guidance from Faculty',
    category: 'Academic',
    recipientRole: 'Faculty',
    tone: 'Respectful',
    purpose: 'Request a 15-minute meeting to review final year project architecture and scope.',
    keyPoints:
      'Project topic: Smart Email Writing Assistant\nCurrent progress: UI wireframes and database schema ready\nRequest meeting slot this week',
    subject: 'Request for Project Guidance Meeting — Final Year Capstone',
    preview:
      'Dear Professor, I hope you are doing well. I am writing to respectfully request your guidance regarding our final year project...',
  },
  {
    id: 'ex-2',
    title: 'Campus TechFest Sponsorship Pitch',
    category: 'Campus Club',
    recipientRole: 'External Sponsor',
    tone: 'Persuasive',
    purpose: 'Invite an industry partner to sponsor our annual university coding hackathon.',
    keyPoints:
      'Expected student participation: 400+ developers\nBrand visibility across campus and digital banners\nOffer a 15-minute intro call',
    subject: 'Partnership Opportunity: Annual Campus Hackathon Sponsorship',
    preview:
      'Dear Partner Team, On behalf of the Computer Engineering Student Club, we are excited to invite your organization to collaborate...',
  },
  {
    id: 'ex-3',
    title: 'Auditorium Booking & Event Approval',
    category: 'Administration',
    recipientRole: 'Administrative Staff',
    tone: 'Formal',
    purpose: 'Request permission to reserve the main seminar hall for a student technical workshop.',
    keyPoints:
      'Workshop topic: Cloud & AI Fundamentals\nExpected attendees: 120 students\nFaculty advisor approval attached',
    subject: 'Permission Request for Seminar Hall Booking — Technical Workshop',
    preview:
      'Respected Administrative Officer, I am writing on behalf of our student club to request permission to reserve the seminar hall...',
  },
];
