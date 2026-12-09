export interface QualityDimension {
  key: 'grammar' | 'readability' | 'clarity' | 'tone' | 'structure';
  label: string;
  score: number;
  note: string;
}

export interface EmailQualityReport {
  overallScore: number;
  gradeLabel: string;
  wordCount: number;
  sentenceCount: number;
  avgWordsPerSentence: number;
  dimensions: QualityDimension[];
  suggestions: string[];
}

const SLANG_WORDS = [
  'plz',
  'pls',
  'thx',
  'ty',
  'u',
  'ur',
  'asap',
  'gonna',
  'wanna',
  'kinda',
  'btw',
  'omg',
  'lol',
];

export function analyzeEmailQuality(
  subject: string,
  body: string,
  targetTone?: string
): EmailQualityReport | null {
  const cleanSubject = subject.trim();
  const cleanBody = body.trim();

  if (!cleanBody && !cleanSubject) {
    return null;
  }

  const words = cleanBody ? cleanBody.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const paragraphs = cleanBody
    ? cleanBody
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const sentences = cleanBody
    ? cleanBody
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : [];
  const sentenceCount = Math.max(sentences.length, cleanBody ? 1 : 0);
  const avgWordsPerSentence =
    sentenceCount > 0 ? Math.round((wordCount / sentenceCount) * 10) / 10 : 0;

  const suggestions: string[] = [];

  // 1. Grammar & Spelling Mechanics
  let grammarScore = 100;
  const slangFound: string[] = [];
  for (const w of words) {
    const normalized = w.toLowerCase().replace(/[^a-z]/g, '');
    if (SLANG_WORDS.includes(normalized) && !slangFound.includes(normalized)) {
      slangFound.push(normalized);
    }
  }
  if (slangFound.length > 0) {
    grammarScore -= Math.min(35, slangFound.length * 15);
    suggestions.push(
      `Replace informal shorthand (${slangFound.join(', ')}) with complete words.`
    );
  }
  if (/\s{2,}/.test(cleanBody.replace(/\n/g, ' '))) {
    grammarScore -= 8;
    suggestions.push('Remove extra consecutive spaces in the body text.');
  }
  if (/\bi\b/.test(cleanBody)) {
    grammarScore -= 12;
    suggestions.push('Capitalize standalone pronoun "I" throughout the email.');
  }
  const repeatedWordMatch = cleanBody.match(/\b([a-zA-Z]+)\s+\1\b/i);
  if (repeatedWordMatch) {
    grammarScore -= 15;
    suggestions.push(`Check repeated word "${repeatedWordMatch[1]}".`);
  }
  if (cleanBody.length > 0 && !/[.!?]$/.test(cleanBody.split('\n').pop()?.trim() || cleanBody)) {
    // Only minor nudge if closing line is not a signature name
    const lines = cleanBody.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length <= 2) {
      grammarScore -= 6;
    }
  }
  grammarScore = Math.max(25, Math.min(100, grammarScore));

  // 2. Readability
  let readabilityScore = 92;
  if (wordCount < 15) {
    readabilityScore = 55;
    suggestions.push('Add slightly more context so the recipient immediately understands your request.');
  } else if (avgWordsPerSentence > 28) {
    readabilityScore -= Math.min(30, Math.round((avgWordsPerSentence - 24) * 2));
    suggestions.push(
      `Average sentence length is ${avgWordsPerSentence} words; split long sentences for easier reading.`
    );
  } else if (avgWordsPerSentence >= 10 && avgWordsPerSentence <= 22) {
    readabilityScore = 96;
  }
  if (wordCount > 120 && paragraphs.length < 2) {
    readabilityScore -= 15;
    suggestions.push('Break long text into 2–4 short paragraphs separated by blank lines.');
  }
  readabilityScore = Math.max(25, Math.min(100, readabilityScore));

  // 3. Clarity
  let clarityScore = 90;
  if (!cleanSubject) {
    clarityScore -= 30;
    suggestions.push('Add a specific, concise subject line summarizing the email purpose.');
  } else if (cleanSubject.length < 12) {
    clarityScore -= 15;
    suggestions.push('Make your subject line more specific (aim for 25–65 characters).');
  } else if (cleanSubject.length > 90) {
    clarityScore -= 10;
    suggestions.push('Trim your subject line slightly so it fits cleanly in mobile inboxes.');
  }
  if (wordCount > 350) {
    clarityScore -= 12;
    suggestions.push('Consider shortening the email to keep the main request scannable.');
  }
  clarityScore = Math.max(25, Math.min(100, clarityScore));

  // 4. Professional Tone
  let toneScore = 90;
  const lowerBody = cleanBody.toLowerCase();
  const hasGreeting = /^(dear|respected|hello|hi|good morning|good afternoon|greetings)/i.test(
    cleanBody
  );
  const hasClosing =
    /(sincerely|regards|best|thank you|thanks|warmly|respectfully|yours truly)/i.test(lowerBody);

  if (!hasGreeting) {
    toneScore -= 15;
    suggestions.push('Open with a courteous greeting (e.g., "Dear Professor," or "Hello [Name],").');
  }
  if (!hasClosing) {
    toneScore -= 15;
    suggestions.push('End with a polite closing and your name/designation.');
  }
  if (cleanBody === cleanBody.toUpperCase() && wordCount > 5) {
    toneScore -= 35;
    suggestions.push('Avoid writing the email in all capital letters.');
  }
  if (targetTone && (targetTone === 'Formal' || targetTone === 'Professional') && /!{2,}/.test(cleanBody)) {
    toneScore -= 12;
    suggestions.push(`Avoid multiple exclamation marks when using a ${targetTone} tone.`);
  }
  toneScore = Math.max(25, Math.min(100, toneScore));

  // 5. Sentence Structure
  let structureScore = 90;
  const longSentences = sentences.filter((s) => s.split(/\s+/).length > 32).length;
  if (longSentences > 0) {
    structureScore -= Math.min(25, longSentences * 10);
  }
  if (paragraphs.length >= 3) {
    structureScore = Math.min(100, structureScore + 6);
  } else if (paragraphs.length === 1 && wordCount > 70) {
    structureScore -= 14;
  }
  structureScore = Math.max(30, Math.min(100, structureScore));

  const overallScore = Math.round(
    (grammarScore + readabilityScore + clarityScore + toneScore + structureScore) / 5
  );

  const gradeLabel =
    overallScore >= 90
      ? 'Excellent'
      : overallScore >= 78
        ? 'Strong'
        : overallScore >= 62
          ? 'Good — Minor Polish Recommended'
          : 'Needs Revision';

  if (suggestions.length === 0) {
    suggestions.push('Structure, greeting, readability, and tone look clear and ready for review.');
  }

  return {
    overallScore,
    gradeLabel,
    wordCount,
    sentenceCount,
    avgWordsPerSentence,
    dimensions: [
      {
        key: 'grammar',
        label: 'Grammar & Spelling',
        score: grammarScore,
        note: slangFound.length ? `Detected informal terms: ${slangFound.join(', ')}` : 'Clean mechanics',
      },
      {
        key: 'readability',
        label: 'Readability',
        score: readabilityScore,
        note: `${avgWordsPerSentence} avg words/sentence`,
      },
      {
        key: 'clarity',
        label: 'Clarity',
        score: clarityScore,
        note: cleanSubject ? `Subject length: ${cleanSubject.length} chars` : 'Missing subject',
      },
      {
        key: 'tone',
        label: 'Professional Tone',
        score: toneScore,
        note: hasGreeting && hasClosing ? 'Greeting & closing present' : 'Check greeting/closing',
      },
      {
        key: 'structure',
        label: 'Sentence Structure',
        score: structureScore,
        note: `${paragraphs.length} paragraph${paragraphs.length === 1 ? '' : 's'}`,
      },
    ],
    suggestions: suggestions.slice(0, 4),
  };
}
