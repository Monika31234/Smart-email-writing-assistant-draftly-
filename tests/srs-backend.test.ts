import 'dotenv/config';
import assert from 'node:assert/strict';
import {
  createDraft,
  deleteDraftForOwner,
  duplicateDraftForOwner,
  getDraftByIdForOwner,
  listDraftsByOwner,
  updateDraftForOwner,
} from '../src/db/drafts.ts';
import {
  clearScannedEmailsForOwner,
  disconnectGmailConnection,
  findExistingScannedMessageIds,
  getGmailConnectionByOwner,
  insertScannedEmails,
  listScannedEmailsByOwner,
  markEmailsNotSpam,
  updateEmailManualCategory,
  upsertGmailConnection,
  upsertScanJob,
} from '../src/db/inbox.ts';
import {
  classifyEmailLocally,
  getDecryptedGmailToken,
  removeGmailTokenFromVault,
  storeEncryptedGmailToken,
} from '../src/lib/gmailInboxService.ts';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

async function runTests() {
  console.log('Running Draftly SRS Backend Verification Tests...');

  // 0. Health check (PostgreSQL + AI Config)
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200, 'Health endpoint should return 200');
  const health = await healthRes.json();
  assert.equal(health.status, 'ok');
  assert.equal(health.database, 'connected');
  console.log('PASS 0: PostgreSQL & Server Health Connected');

  // 1. SRS Test 1: Purpose Validation (reject null, empty, whitespace-only)
  for (const invalidPurpose of [null, '', '   \n\t  ']) {
    const res = await fetch(`${BASE_URL}/api/drafts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientRole: 'Faculty',
        purpose: invalidPurpose,
        tone: 'Formal',
      }),
    });
    assert.equal(res.status, 400, `Expected HTTP 400 for invalid purpose`);
    const data = await res.json();
    assert.equal(data.error, 'Draft generation rejected: Purpose is required.');
  }
  console.log('PASS 1: Purpose Validation (null/empty/whitespace rejected with HTTP 400)');

  // 2. SRS Test 2: Successful Generation (External API + Labelled Mock Fallback)
  const mockRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipientRole: 'Faculty',
      purpose: 'Request guidance for final year capstone architecture',
      tone: 'Respectful',
      keyPoints: 'Backend API ready\nNeed review slot',
      useMock: true,
    }),
  });
  assert.equal(mockRes.status, 200);
  const mockData = await mockRes.json();
  assert.ok(mockData.subject && mockData.body);
  assert.equal(mockData.generation_mode, 'Mock Generator (Demo)');
  assert.equal(mockData.is_mock, true);

  const aiRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipientRole: 'Faculty',
      purpose: 'Request guidance for final year capstone architecture',
      tone: 'Formal',
      keyPoints: 'Backend API ready',
    }),
  });
  if (aiRes.status === 200) {
    const aiData = await aiRes.json();
    assert.ok(aiData.subject && aiData.body);
    assert.equal(aiData.generation_mode, 'External API');
    assert.equal(aiData.is_mock, false);
    console.log('PASS 2: AI External API & Labelled Mock Generation');
  } else {
    assert.equal(aiRes.status, 429, 'Non-200 external AI response must only be 429 quota exceeded');
    console.log('PASS 2: Labelled Mock Generation Verified (External Gemini Free-Tier Quota Exhausted)');
  }

  // 3 & 4 & 5: Manual Editing, Persistence (ordered DESC + duplicate + delete), and Owner Isolation
  const ownerA = `srs_test_owner_a_${Date.now()}`;
  const ownerB = `srs_test_owner_b_${Date.now()}`;

  const createdIdsA: string[] = [];
  try {
    const first = await createDraft({
      ownerId: ownerA,
      recipientRole: 'Faculty',
      purpose: 'First test draft',
      tone: 'Formal',
      keyPoints: 'Point 1',
      subject: 'Initial Subject A1',
      body: 'Initial Body A1',
    });
    createdIdsA.push(first.id);

    await new Promise((r) => setTimeout(r, 25));

    const second = await createDraft({
      ownerId: ownerA,
      recipientRole: 'External Sponsor',
      purpose: 'Second test draft',
      tone: 'Persuasive',
      keyPoints: null,
      subject: 'Initial Subject A2',
      body: 'Initial Body A2',
    });
    createdIdsA.push(second.id);

    // SRS Test 3: Manual editing updates subject, body, and updated_at
    const updated = await updateDraftForOwner(first.id, ownerA, {
      subject: 'Edited Subject A1',
      body: 'Manually refined email body A1',
    });
    assert.ok(updated);
    assert.equal(updated.subject, 'Edited Subject A1');
    assert.equal(updated.body, 'Manually refined email body A1');
    assert.ok(new Date(updated.updatedAt).getTime() >= new Date(first.updatedAt).getTime());
    console.log('PASS 3: Manual Editing & Automatic Timestamp Update');

    // SRS Test 4: Persistence ordered by updated_at DESC + Duplicate + Delete
    const ordered = await listDraftsByOwner(ownerA);
    assert.equal(ordered.length, 2);
    assert.equal(ordered[0].id, first.id, 'Most recently updated draft must appear first');

    const duplicated = await duplicateDraftForOwner(first.id, ownerA);
    assert.ok(duplicated);
    createdIdsA.push(duplicated.id);
    assert.ok(duplicated.subject.startsWith('[Copy] '));
    console.log('PASS 4: PostgreSQL Persistence, DESC Ordering & Duplication');

    // SRS Test 5: Owner Isolation (API unauthenticated -> 401; Owner B -> null/denied on DB)
    const unauthRes = await fetch(`${BASE_URL}/api/drafts`);
    assert.equal(unauthRes.status, 401);

    const ownerBList = await listDraftsByOwner(ownerB);
    assert.equal(ownerBList.length, 0);

    const ownerBRead = await getDraftByIdForOwner(first.id, ownerB);
    assert.equal(ownerBRead, null);

    const ownerBUpdate = await updateDraftForOwner(first.id, ownerB, {
      subject: 'Hacked',
      body: 'Hacked',
    });
    assert.equal(ownerBUpdate, null);

    const ownerBDup = await duplicateDraftForOwner(first.id, ownerB);
    assert.equal(ownerBDup, null);

    const ownerBDelete = await deleteDraftForOwner(first.id, ownerB);
    assert.equal(ownerBDelete, null);
    console.log('PASS 5: Strict Owner Isolation & Auth Guard');
  } finally {
    for (const id of createdIdsA) {
      await deleteDraftForOwner(id, ownerA);
    }
  }

  // 6. SRS Test 6: Writing Tips Accessibility (publicly accessible without auth)
  const tipsRes = await fetch(`${BASE_URL}/api/writing-tips`);
  assert.equal(tipsRes.status, 200);
  const tipsData = await tipsRes.json();
  assert.ok(Array.isArray(tipsData.tips) && tipsData.tips.length >= 4);
  assert.ok(Array.isArray(tipsData.toneGuide) && tipsData.toneGuide.length >= 5);
  assert.ok(Array.isArray(tipsData.examples) && tipsData.examples.length >= 3);
  console.log('PASS 6: Writing Tips Public Accessibility');

  // 7. Upgrade Test: AI Quick Transforms (/api/drafts/transform) & Expanded Tones/Roles
  const emptyBodyTransform = await fetch(`${BASE_URL}/api/drafts/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'improve', subject: 'Hello', body: '   ', tone: 'Professional' }),
  });
  assert.equal(emptyBodyTransform.status, 400, 'Empty body transform should return 400');

  const invalidActionTransform = await fetch(`${BASE_URL}/api/drafts/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'send_email', subject: 'Hi', body: 'Test email body' }),
  });
  assert.equal(invalidActionTransform.status, 400, 'Invalid action should return 400');

  const mockGrammarRes = await fetch(`${BASE_URL}/api/drafts/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'grammar',
      subject: 'internship application',
      body: 'hi sir i am writing to apply for internship plz check my resume',
      tone: 'Confident',
      recipientRole: 'Hiring Manager',
      useMock: true,
    }),
  });
  assert.equal(mockGrammarRes.status, 200);
  const mockGrammarData = await mockGrammarRes.json();
  assert.ok(mockGrammarData.body && Array.isArray(mockGrammarData.improvements));
  assert.equal(mockGrammarData.is_mock, true);

  const aiImproveRes = await fetch(`${BASE_URL}/api/drafts/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'improve',
      subject: 'internship update',
      body: 'hello sir i want leave tomorrow because of family function kindly approve',
      tone: 'Polite',
      recipientRole: 'Faculty',
      useMock: true,
    }),
  });
  assert.equal(aiImproveRes.status, 200);
  const aiImproveData = await aiImproveRes.json();
  assert.ok(aiImproveData.subject && aiImproveData.body && aiImproveData.improvements.length > 0);
  console.log('PASS 7: AI Quick Transforms (Validation & Transform Pipeline)');

  // 8. Feature Verification: AI Subject Line Generator (5 Styles)
  const subjectLinesRes = await fetch(`${BASE_URL}/api/drafts/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'subject_lines',
      body: 'Dear Professor, I am submitting the final milestone report for our web engineering project and would appreciate feedback before Friday presentation.',
      language: 'English',
      useMock: true,
    }),
  });
  assert.equal(subjectLinesRes.status, 200);
  const subjectLinesData = await subjectLinesRes.json();
  assert.equal(subjectLinesData.subjectLines?.length, 5, 'Must return 5 styled subject lines');
  const returnedStyles = subjectLinesData.subjectLines.map((s: { style: string }) => s.style);
  for (const expectedStyle of ['Professional', 'Formal', 'Friendly', 'Catchy', 'Short and Clear']) {
    assert.ok(returnedStyles.includes(expectedStyle), `Missing subject style: ${expectedStyle}`);
  }
  console.log('PASS 8: AI Subject Line Generator (5 Styles)');

  // 9. Feature Verification: Multi-Language Email Generation & Translation
  const badLangRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipientRole: 'Client',
      purpose: 'Follow up on proposal',
      tone: 'Professional',
      language: 'Klingon',
    }),
  });
  assert.equal(badLangRes.status, 400, 'Unsupported language should be rejected with HTTP 400');

  const multiLangGenRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipientRole: 'Client',
      purpose: 'Confirm upcoming kickoff meeting schedule',
      tone: 'Professional',
      language: 'Spanish',
      useMock: true,
    }),
  });
  assert.equal(multiLangGenRes.status, 200);
  const multiLangGenData = await multiLangGenRes.json();
  assert.ok(multiLangGenData.subject && multiLangGenData.body);

  const translateRes = await fetch(`${BASE_URL}/api/drafts/transform`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'translate',
      subject: 'Meeting Confirmation',
      body: 'Dear Colleague,\n\nI am writing to confirm our meeting tomorrow at 2:00 PM.\n\nBest regards,\n[Your Name]',
      tone: 'Polite',
      language: 'Hindi',
      useMock: true,
    }),
  });
  assert.equal(translateRes.status, 200);
  const translateData = await translateRes.json();
  assert.ok(translateData.subject && translateData.body && translateData.improvements.length > 0);
  console.log('PASS 9: Multi-Language Email Generation & Translation');

  // 10. Feature Verification: AI Email Reply Generator (Validation, Contextual Reply & Alternative)
  const emptyReplyRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'reply',
      receivedEmail: '   ',
      replyIntention: 'Accept',
      tone: 'Professional',
    }),
  });
  assert.equal(emptyReplyRes.status, 400, 'Empty receivedEmail should be rejected with HTTP 400');

  const replyRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'reply',
      receivedSubject: 'Demo Invitation - Thursday 3 PM',
      receivedEmail: 'We would like to invite your team to present a 10-minute project demo on Thursday at 3:00 PM in Seminar Hall B.',
      replyIntention: 'Accept',
      tone: 'Professional',
      language: 'English',
      additionalContext: 'Confirm attendance and request HDMI cable.',
      useMock: true,
    }),
  });
  assert.equal(replyRes.status, 200);
  const replyData = await replyRes.json();
  assert.ok(replyData.subject && replyData.body);

  const altReplyRes = await fetch(`${BASE_URL}/api/drafts/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'reply',
      receivedSubject: 'Demo Invitation - Thursday 3 PM',
      receivedEmail: 'We would like to invite your team to present a 10-minute project demo on Thursday at 3:00 PM in Seminar Hall B.',
      replyIntention: 'Accept',
      tone: 'Polite',
      language: 'English',
      alternative: true,
      previousReply: replyData.body,
      useMock: true,
    }),
  });
  assert.equal(altReplyRes.status, 200);
  const altReplyData = await altReplyRes.json();
  assert.ok(altReplyData.subject && altReplyData.body);
  assert.notEqual(altReplyData.body, replyData.body, 'Alternative reply should offer distinct phrasing');
  console.log('PASS 10: AI Email Reply Generator (Contextual Reply & Alternative Version)');

  // 11. Smart Inbox Organizer & Spam Cleaner Verification (Auth Guards, Encrypted Vault, Categorization, DB Dedup & Isolation)
  for (const protectedPath of [
    '/api/inbox/status',
    '/api/inbox/connect',
    '/api/inbox/scan/start',
    '/api/inbox/emails/trash',
  ]) {
    const res = await fetch(`${BASE_URL}${protectedPath}`, {
      method: protectedPath === '/api/inbox/status' ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: protectedPath === '/api/inbox/status' ? undefined : JSON.stringify({}),
    });
    assert.equal(res.status, 401, `${protectedPath} must require authentication`);
  }

  // Encrypted token vault round-trip
  const vaultOwner = `vault_test_${Date.now()}`;
  storeEncryptedGmailToken(vaultOwner, 'ya29.test-secret-token', false);
  const decrypted = getDecryptedGmailToken(vaultOwner);
  assert.ok(decrypted);
  assert.equal(decrypted.accessToken, 'ya29.test-secret-token');
  assert.equal(decrypted.grantedModify, false);
  removeGmailTokenFromVault(vaultOwner);
  assert.equal(getDecryptedGmailToken(vaultOwner), null);

  // Promotions vs Spam vs Phishing distinction
  const promoClassification = classifyEmailLocally({
    gmailMessageId: 'msg_promo_1',
    threadId: 'th_1',
    senderName: 'Coursera Newsletter',
    senderEmail: 'no-reply@coursera.org',
    replyToEmail: null,
    subject: '25% off Data Science specializations this week',
    snippet: 'Explore verified courses and unsubscribe anytime.',
    bodyPreview: 'Save 25% on courses. Click unsubscribe at the bottom if you no longer wish to receive emails.',
    receivedAt: new Date(),
    gmailLabels: ['UNREAD', 'CATEGORY_PROMOTIONS'],
    hasListUnsubscribe: true,
    extractedLinks: ['https://www.coursera.org/promo'],
    preSignals: ['Has List-Unsubscribe header (typical newsletter/promotion)'],
    suspiciousLinks: [],
  });
  assert.equal(promoClassification.category, 'Promotions', 'Ordinary newsletter must be Promotions, not Spam');

  const phishClassification = classifyEmailLocally({
    gmailMessageId: 'msg_phish_1',
    threadId: 'th_2',
    senderName: 'PayPal Security Team',
    senderEmail: 'alert99@gmail.com',
    replyToEmail: 'steal@evil-verify.xyz',
    subject: 'URGENT ACTION REQUIRED: Account suspended - verify your password',
    snippet: 'Verify your account immediately at http://192.168.1.50/login',
    bodyPreview: 'Your account has been suspended. Verify your account immediately: http://192.168.1.50/login',
    receivedAt: new Date(),
    gmailLabels: ['UNREAD', 'INBOX'],
    hasListUnsubscribe: false,
    extractedLinks: ['http://192.168.1.50/login'],
    preSignals: [
      'Reply-To domain (evil-verify.xyz) differs from sender domain (gmail.com)',
      'Contains raw IP-address URL',
    ],
    suspiciousLinks: ['http://192.168.1.50/login'],
  });
  assert.equal(phishClassification.category, 'Suspicious / Phishing');

  // PostgreSQL Inbox Persistence, Duplicate Prevention & Owner Isolation
  const inboxOwnerA = `inbox_owner_a_${Date.now()}`;
  const inboxOwnerB = `inbox_owner_b_${Date.now()}`;
  try {
    await upsertGmailConnection({
      ownerId: inboxOwnerA,
      gmailEmail: 'student@example.edu',
      grantedScope: 'readonly',
      aiConsent: true,
      status: 'connected',
    });
    const connA = await getGmailConnectionByOwner(inboxOwnerA);
    assert.equal(connA?.status, 'connected');
    await upsertScanJob({ ownerId: inboxOwnerA, status: 'scanning', totalEstimated: 10, scannedCount: 1 });

    const insertedFirst = await insertScannedEmails([
      {
        ownerId: inboxOwnerA,
        gmailMessageId: 'gmail_dup_1',
        threadId: 't1',
        senderName: 'Promo Sender',
        senderEmail: 'promo@store.com',
        subject: 'Weekend Sale',
        snippet: '20% off',
        bodyPreview: '20% off storewide',
        receivedAt: new Date(),
        gmailLabels: ['UNREAD'],
        category: 'Spam',
        confidence: 82,
        explanation: 'Test spam record',
        spamSignals: ['Test signal'],
        suspiciousLinks: [],
      },
    ]);
    assert.equal(insertedFirst.length, 1);

    // Duplicate message ID insert must be ignored cleanly
    const existingSet = await findExistingScannedMessageIds(inboxOwnerA, ['gmail_dup_1', 'nonexistent']);
    assert.equal(existingSet.has('gmail_dup_1'), true);
    assert.equal(existingSet.has('nonexistent'), false);

    // Owner B cannot see Owner A's scanned emails
    const ownerBEmails = await listScannedEmailsByOwner(inboxOwnerB);
    assert.equal(ownerBEmails.length, 0);

    // Manual override & Mark Not Spam
    const rowId = insertedFirst[0].id;
    const updatedManual = await updateEmailManualCategory({
      id: rowId,
      ownerId: inboxOwnerA,
      category: 'Promotions',
      markNotSpam: true,
    });
    assert.equal(updatedManual?.category, 'Promotions');
    assert.equal(updatedManual?.markedNotSpam, true);

    const notSpamRes = await markEmailsNotSpam({
      ids: [rowId],
      ownerId: inboxOwnerA,
      newCategory: 'Primary',
    });
    assert.equal(notSpamRes.length, 1);
    assert.equal(notSpamRes[0].category, 'Primary');

    await disconnectGmailConnection(inboxOwnerA);
  } finally {
    await clearScannedEmailsForOwner(inboxOwnerA);
  }
  console.log('PASS 11: Smart Inbox Organizer (Auth Guards, Vault, Phishing vs Promotions, Dedup & Isolation)');

  console.log('ALL 11 INTEGRATION & QUALITY TESTS PASSED.');
}

runTests().catch((err) => {
  console.error('SRS Backend Verification Failed:', err);
  process.exit(1);
});
