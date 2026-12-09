# Smart Email Writing Assistant

A full-stack SaaS web application built for college students and campus club coordinators to generate, edit, save, duplicate, and organize professional email drafts—without ever sending emails automatically.

## Features

- **Home Overview**: Project overview, live draft preview card, workflow steps, and student benefits.
- **Compose & Draft Editor**:
  - Recipient Role selector (`Faculty`, `Club Member`, `Administrative Staff`, `External Sponsor`, `Professor`, `HOD`, `Club Coordinator`, `University Administration`, `Other`).
  - Mandatory Email Purpose validation (rejects null, empty, and whitespace-only purpose with HTTP 400 `"Draft generation rejected: Purpose is required."`).
  - Desired Tone selector (`Formal`, `Respectful`, `Persuasive`, `Urgent`, `Casual`, `Polite`, `Friendly`, `Professional`).
  - Optional Key Points input.
  - Editable Subject & Body fields, Regenerate, Copy Email, Save/Update Draft, and Clear Draft confirmation modal.
- **Saved Drafts**: Authenticated per-user library backed by PostgreSQL with search, View, Open & Edit, Duplicate, and Delete confirmation.
- **Writing Tips**: Academic email etiquette cards, Tone Selection Guide, and interactive examples that load directly into Compose.

## AI Generation Mode

- **External API (Gemini)**: Uses `@google/genai` (`gemini-4-hydrogen`) strictly on the server via `process.env.GEMINI_API_KEY`. Returns structured `{ subject, body, generation_mode: "External API" }` JSON.
- **Mock Generator (Demo Fallback)**: Clearly labelled as `Mock Generator (Demo)` whenever mock mode is toggled or `GEMINI_API_KEY` is unavailable. Mock output is never labelled as AI-generated.

## Database Storage & Ownership Isolation

PostgreSQL tables managed via Drizzle ORM (`src/db/schema.ts`):

- `users`: `id`, `uid`, `email`, `display_name`, `created_at`
- `drafts`: `id` (UUID PK), `owner_id` (VARCHAR(50) NOT NULL), `recipient_role` (VARCHAR(100)), `purpose` (TEXT), `tone` (VARCHAR(50)), `key_points` (TEXT, nullable), `subject` (VARCHAR(255)), `body` (TEXT), `updated_at` (TIMESTAMP)

All `/api/drafts` endpoints verify Firebase Google Sign-In ID tokens via `requireAuth` (`src/middleware/auth.ts`) and enforce `owner_id === req.user.uid` on every read, create, update, duplicate, and delete query.

## Setup & Commands

1. Install dependencies: `npm install`
2. Configure environment variables (`GEMINI_API_KEY`, `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`).
3. Start development server: `npm run dev`
4. Type-check & build: `npm run lint && npm run build`
