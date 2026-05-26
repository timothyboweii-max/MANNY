# Claude Code: Build Instructions

You are building NYCBuildings.ai's customer-facing search bar product. Read `SPEC.md` first for context, then follow this document for phase-by-phase execution.

## Your operating principles for this build

1. **Read before you write.** At the start of every phase, read the files listed in that phase's "Inputs" section.
2. **Verify before you continue.** Each phase has a "Verification" checklist. Don't move to the next phase until those checks pass.
3. **Ask only when you have to.** If the spec answers a question, follow the spec. If it doesn't and the answer matters, ask.
4. **Test as you go.** Run `npm run dev` after each phase and verify the change works in the browser. Don't accumulate untested code.
5. **Keep the spec rules visible in user-facing output.** Specifically: never use the word "plans," never name private residential occupants, always cite sources, distinguish facts from inference.

## Environment setup

Before Phase 1, the user has these credentials ready in their `.env.local`:

```
ANTHROPIC_API_KEY=sk-ant-...
NEXT_PUBLIC_SUPABASE_URL=https://haynkhzwzkcbigpdgynq.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

Never commit `.env.local`. The `.gitignore` already excludes it.

## Phase 1: Project scaffolding

**Goal:** A Next.js 14 app with TypeScript, App Router, and Tailwind that renders a search input on the home page.

**Inputs to read:**
- `SPEC.md`
- The existing skeleton files in `app/` and `lib/` (they're already in place — extend them, don't recreate)

**Tasks:**
1. Initialize the Next.js project. The `package.json`, `tsconfig.json`, `tailwind.config.ts`, and `next.config.js` are already in the repo — verify them and run `npm install`.
2. Implement `app/page.tsx` with the search input as described in SPEC.md.
3. Implement `app/layout.tsx` with the NYCBuildings.ai wordmark and the global styles.
4. Make the four example queries clickable — clicking populates the input.
5. Style with Tailwind: large centered input, generous whitespace, serif typography for the answer area (Charter or Iowan Old Style, fall back to Georgia).

**Verification:**
- `npm run dev` runs without errors
- localhost:3000 shows the search page
- All four example queries are visible and click-to-populate works
- Mobile responsive (test at 375px width)

**Do NOT do yet:**
- Backend logic
- Authentication
- Streaming
- API calls

## Phase 2: Authentication

**Goal:** Magic-link email login via Supabase Auth.

**Inputs to read:**
- `sql/migrations/001_app_tables.sql`
- `lib/supabase.ts`

**Tasks:**
1. Apply the migration in `sql/migrations/001_app_tables.sql` to the Supabase project (the user will run this manually via the Supabase SQL editor — provide the exact command).
2. Implement `lib/supabase.ts` with both server-side and client-side Supabase clients.
3. Implement `app/components/AuthButton.tsx`: shows "Sign in" if logged out, the user's email and "Sign out" if logged in.
4. Implement the sign-in modal: an email input that calls `supabase.auth.signInWithOtp()`.
5. Implement `app/auth/callback/route.ts` to handle the magic link callback and redirect to the home page.
6. On successful auth, ensure a row exists in `app_users` for the user's email (use `upsert`).

**Verification:**
- Clicking "Sign in" shows an email modal
- Submitting the modal sends a magic link to the email
- Clicking the link signs the user in and redirects to home
- A row appears in `app_users`
- "Sign out" works and clears the session

## Phase 3: API endpoint with mock streaming

**Goal:** A POST `/api/query` endpoint that streams SSE events for status, tokens, and done.

**Inputs to read:**
- `lib/types.ts` (defines the event shapes)
- `app/components/AnswerStream.tsx` (the client streaming consumer)

**Tasks:**
1. Implement `app/api/query/route.ts` with these requirements:
   - POST only, returns 405 for other methods
   - Requires authenticated session, returns 401 otherwise
   - Accepts `{ question: string, session_id?: string }`
   - Returns `text/event-stream`
   - Emits a `status` event with `{ stage: "parsing" }` then `{ stage: "retrieving" }` then `{ stage: "synthesizing" }`
   - Emits 30-50 `token` events with words of a fake response like "This is a placeholder response from the NYCBuildings.ai engine. Real synthesis coming in Phase 6."
   - Emits a `done` event at the end
2. Implement `app/components/AnswerStream.tsx` to consume the stream and render tokens as they arrive.
3. Wire `app/page.tsx` so that submitting the search input opens an `EventSource` to `/api/query` and streams the response.

**Verification:**
- Typing a question and pressing enter shows status indicators streaming in
- Fake response tokens animate into the answer area
- Network tab shows `text/event-stream` content type
- Unauthenticated requests return 401

## Phase 4: Intent parsing

**Goal:** The endpoint calls Claude Haiku with `prompts/intent_parser.md` and produces a structured retrieval plan.

**Inputs to read:**
- `prompts/intent_parser.md`
- `lib/intent.ts` (skeleton in place — fill it in)
- `lib/anthropic.ts`

**Tasks:**
1. Implement `lib/anthropic.ts` exporting an `anthropic` client instance using the SDK.
2. Implement `lib/intent.ts` exporting `parseIntent(question: string): Promise<IntentPlan>`:
   - Loads `prompts/intent_parser.md` (use Node's `fs/promises` and `path.join(process.cwd(), 'prompts', 'intent_parser.md')`)
   - Calls Anthropic API with `claude-haiku-4-5-20251001`, the loaded markdown as system, and the question as user message
   - Parses the JSON response, validates it against the IntentPlan type
   - Returns the parsed plan, falls back to `building_lookup` on parse error
3. Update `app/api/query/route.ts` to call `parseIntent` after auth, emit a status event with `{ stage: "parsing" }` before the call, and a token event echoing the parsed template name after.
4. Log the parsed intent to console for debugging.

**Verification:**
- "What's happening at 660 Fifth Avenue?" logs `{ template: "building_lookup", parameters: { bin: "660 Fifth Avenue" } }`
- "Find me an interior designer in Tribeca" logs `{ template: "directory_search", parameters: { search_phrase: "interior designer", field_label: "INTERIOR DESIGNER:", ntas: ["Tribeca-Civic Center"] } }`
- The status event reaches the client before the token events

## Phase 5: Retrieval

**Goal:** The endpoint executes the right SQL template against Supabase based on the intent plan.

**Inputs to read:**
- `sql/templates/*.sql` (all six files)
- `lib/retrieval.ts` (skeleton in place)

**Tasks:**
1. Implement `lib/retrieval.ts` exporting `retrieve(plan: IntentPlan): Promise<RetrievalResult>`:
   - For `building_lookup`: if `bin` is a 7-digit number, use as-is. Otherwise treat as address and look up BIN via `buildings.address ILIKE '%addr%'` (return first match).
   - For each template, load the SQL file from `sql/templates/` and execute with `supabase.rpc` or raw `.from()` calls. **Note:** Supabase JS client doesn't run arbitrary SQL — you'll need to either (a) translate each template into PostgREST query builder calls, or (b) create Postgres functions that wrap each template and call them via `.rpc()`. **Use option (b) — create Postgres functions named `nycb_template_N` for each template** and call them via supabase.rpc.
2. Update `app/api/query/route.ts` to call `retrieve(plan)` after intent parsing, emit a status event with `{ stage: "retrieving", documents_found: result.documents.length }`, and pass the retrieved documents to the next step.

**Critical SQL execution note:** Supabase's JS client cannot execute raw arbitrary SQL strings safely. The migration file `sql/migrations/002_template_functions.sql` defines six Postgres functions wrapping the six templates. Apply that migration, then call them via `supabase.rpc('nycb_building_lookup', { bin: '1034520' })`.

**Verification:**
- "What's happening at 660 Fifth Avenue?" retrieves 5 documents and logs them
- "Find me a landscape architect on the UES" retrieves 8 ranked documents
- An empty BIN (non-existent address) returns gracefully with documents_found: 0
- All ten test queries from `docs/definition_of_done.md` retrieve at least one document

## Phase 6: Synthesis

**Goal:** Retrieved documents fed to Claude Sonnet 4.6 produce the streamed sourced answer.

**Inputs to read:**
- `prompts/synthesizer.md`
- `lib/synthesis.ts` (skeleton in place)

**Tasks:**
1. Implement `lib/synthesis.ts` exporting `synthesize({ question, plan, documents, onToken })`:
   - Loads `prompts/synthesizer.md`
   - Constructs the user message per the synthesizer prompt's expected format
   - Calls Anthropic streaming API with `claude-sonnet-4-6` (verify exact model identifier)
   - For each streamed token, calls `onToken(text)`
   - Returns total token counts and computed cost when done
2. Update `app/api/query/route.ts` to call `synthesize` after retrieval, emit status `{ stage: "synthesizing" }`, then stream tokens through, then emit done with usage.
3. Parse citations like `(BIN X, job_no Y, filing_number Z)` from the streamed text and emit `source` events as they appear.

**Verification:**
- All ten test queries return well-formed, sourced answers in 10-15 seconds
- Citations appear inline in the answer text
- No use of the word "plans"
- Residential occupants are referred to by role, not name
- Cost per query is logged

## Phase 7: Query logging and follow-up suggestions

**Goal:** Persist every query to `app_queries`. Render follow-up suggestions as buttons.

**Tasks:**
1. After synthesis completes in `/api/query`, INSERT a row in `app_queries` with all fields (see `sql/migrations/001_app_tables.sql` for schema).
2. Parse follow-up suggestions from the synthesizer's `You could also ask:` section.
3. Emit them as a `followup` event before `done`.
4. Render follow-up buttons in `AnswerStream.tsx` — clicking submits as a new query.

**Verification:**
- Every query produces a row in `app_queries` with non-null cost_usd
- Three follow-up suggestions render after each answer
- Clicking a follow-up triggers a new query

## Phase 8: Polish

**Goal:** Ship-quality UI.

**Tasks (in priority order):**
1. Loading skeleton during "Searching the corpus..."
2. Source citation pills — small bordered badges, click to open side panel with the source document excerpt
3. "New question" button that resets state
4. Error handling — show friendly message on API errors
5. Rate limiting at 5 queries/minute per user (Vercel KV or in-memory if no KV)
6. Typography polish: serif answer text, sans-serif UI, generous line height
7. Footer: "Built by NYCBuildings.ai — Sourced to NYC public records"

**Verification:**
- All ten test queries work end-to-end in production-quality UI
- Mobile responsive
- No console errors

## Phase 9: Deploy

User-driven. Push to main, configure Vercel env vars, test live URL.

## Phase 10: Billing

**Defer until first paying customer.** See SPEC.md for the rough scope.

## Style and code conventions

- TypeScript strict mode
- Functional React components with hooks
- Server components by default, client components only when needed
- Tailwind utility classes, no styled-components or CSS modules
- Async/await over .then() chains
- Throw errors, don't return error tuples — let Next.js error boundaries catch them
- No console.log in production paths — use a logger if needed (just `console.error` for now)
