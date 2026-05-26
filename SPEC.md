# NYCBuildings.ai Search Bar — Complete Build Spec

> The product is a single search bar that answers natural-language questions about NYC buildings, sourced to public agency records.

## One-sentence summary

A logged-in user types a question. The system parses intent, retrieves relevant documents from a corpus of ~8M indexed NYC building records via Supabase, synthesizes a sourced answer with Claude, and streams it back in 5-10 seconds.

## Architecture

```
User types question
   ↓
POST /api/query (Next.js API route, Edge or Node runtime)
   ↓
Step 1: Intent parsing → Claude Haiku 4.5 with prompts/intent_parser.md
   ↓ returns JSON: { template, parameters, ntas, max_results, ... }
Step 2: Retrieval → SQL template from sql/templates/ executed against Supabase
   ↓ returns rows: [{ bin, job_no, filing_number, ocr_text, ... }]
Step 3: Synthesis → Claude Sonnet 4.6 with prompts/synthesizer.md
   ↓ streams sourced answer with inline citations
Step 4: Log → INSERT into app_queries
   ↓
Client renders streaming response
```

## Tech stack

- **Framework:** Next.js 14 with App Router and TypeScript
- **Styling:** Tailwind CSS
- **Auth:** Supabase Auth (magic link email)
- **Database:** Supabase project `haynkhzwzkcbigpdgynq`
- **LLM:** Anthropic API (Haiku 4.5 + Sonnet 4.6)
- **Hosting:** Vercel
- **Streaming:** Server-Sent Events via the Anthropic streaming API

## Database posture

- The NYCBuildings.ai corpus lives in the existing Supabase project. The application is **read-only** against existing tables (buildings, unified_plans, violations, dob_now_job_applications, etc.)
- The application creates **new tables prefixed `app_`** for its own state: `app_users`, `app_queries`
- All cross-corpus searches use the working FTS index `idx_unified_plans_ocr_fts_gin` on `unified_plans.ocr_fts`
- Geographic filters use the `nta` column on `dob_now_job_applications` — never use BBL range filters

## Critical product rules

1. **Never use the word "plans" in user-facing output.** Use "documents," "filings," "the public record," "agency records."

2. **Residential occupant suppression.** Never name private individuals appearing as residents, homeowners, or tenants. Refer to them by role: "the homeowner," "the unit owner." Licensed professionals (architects, engineers, contractors) and commercial principals may be named.

3. **Do not reproduce design content from drawings.** Architectural drawings filed with NYC DOB are public agency records, but the creative content (room programs, spatial layouts, material specifications, fixture schedules, dimensional details) is the copyrighted work of the architect under the Architectural Works Copyright Protection Act. NYCBuildings.ai surfaces facts ABOUT projects (architect, owner, dates, costs, scope category) but does NOT reconstruct the design content of the drawings themselves. The rule of thumb: the user should learn enough to know that a project exists, who designed it, what it cost, when it was filed, and what category of work it represents — but not enough to reconstruct the architect's design. See `docs/design_ip_boundary.md` for the full rule set.

4. **Every factual claim must cite its source** as `(BIN X, job_no Y, filing_number Z)` inline. No claim without a citation.

5. **Distinguish documented facts from inference.** "The public record shows X" vs "this likely suggests Y." Never present inference as documented fact.

6. **No invented information.** If the documents don't answer the question, say so explicitly.

7. **Amalgamate when possible.** A real-world construction project is almost never a single filing. The synthesizer collapses three patterns into projects: (a) the job series of I1+S+A+P+B+Z filings sharing one job number, (b) parallel trade filings (multiple jobs at the same BIN filed on the same day for different trades), and (c) multi-BIN building clusters (one physical building spanning multiple BINs). Surface projects, not filings. See `docs/amalgamation.md` for the full rule set.

## File map

```
nycbuildings-search/
├── README.md                          ← How to run this project
├── SPEC.md                            ← This file
├── CLAUDE.md                          ← Instructions for Claude Code
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── next.config.js
├── .env.example                       ← Environment variable template
├── .gitignore
│
├── app/
│   ├── layout.tsx                     ← Root layout
│   ├── page.tsx                       ← Search bar home page
│   ├── globals.css                    ← Tailwind imports
│   ├── api/
│   │   └── query/
│   │       └── route.ts               ← The single API endpoint
│   ├── auth/
│   │   └── callback/
│   │       └── route.ts               ← Magic link callback
│   └── components/
│       ├── SearchInput.tsx
│       ├── AnswerStream.tsx
│       ├── SourceCitation.tsx
│       └── AuthButton.tsx
│
├── lib/
│   ├── supabase.ts                    ← Supabase client setup
│   ├── anthropic.ts                   ← Anthropic client setup
│   ├── orchestrator.ts                ← The query orchestration logic
│   ├── intent.ts                      ← Intent parsing
│   ├── retrieval.ts                   ← Template execution
│   ├── synthesis.ts                   ← Synthesis with streaming
│   └── types.ts                       ← Shared TypeScript types
│
├── prompts/
│   ├── intent_parser.md               ← System prompt for Haiku
│   └── synthesizer.md                 ← System prompt for Sonnet
│
├── sql/
│   ├── migrations/
│   │   └── 001_app_tables.sql         ← app_users, app_queries
│   └── templates/
│       ├── 01_building_lookup.sql
│       ├── 02_party_search.sql
│       ├── 03_pattern_detection.sql
│       ├── 04_comparison.sql
│       ├── 05_specific_question.sql
│       └── 06_directory_search.sql
│
├── docs/
│   ├── neighborhoods.md               ← NTA mapping reference
│   ├── architecture.md                ← System diagram & flow
│   └── definition_of_done.md          ← Ten test queries
│
└── public/
    └── favicon.ico
```

## The ten test queries (definition of done)

The product is "ready for REBNY" when these all return correct, sourced, well-formed answers in under 12 seconds each:

1. What's happening at 660 Fifth Avenue?
2. Find me a landscape architect on the Upper East Side.
3. Show me the open violations at 109 West 24th Street.
4. What's being built at 25 Water Street?
5. Who's the architect on the Motek Cafe filing at 60 West 57th Street?
6. Find me an interior designer working in Tribeca.
7. What are the major renovations underway at 220 Central Park South?
8. Who owns 10 Harrison Street and what's their filing history?
9. Find every Zara location in Manhattan filed in the last two years.
10. Compare the LL11 compliance posture of 345 West 14th Street and 109 West 24th Street.

## Phase plan (for the Claude Code build)

See `CLAUDE.md` for phase-by-phase instructions. Each phase produces a verifiable deliverable.

- Phase 1: Project scaffolding
- Phase 2: Authentication
- Phase 3: API endpoint with mock streaming
- Phase 4: Intent parsing (real Claude call)
- Phase 5: Retrieval (SQL templates)
- Phase 6: Synthesis (real answer streaming)
- Phase 7: Query logging and follow-ups
- Phase 8: UI polish
- Phase 9: Deploy to production
- Phase 10: Billing (deferred until first customer)
