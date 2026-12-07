# Folio Text Analyzer

Folio reads ten passages together and returns one AI analysis covering their shared themes, tone, and key takeaways. The app caps the analysis at **100 words**.

## How to use Folio

1. Enter **10 passages**, with **150–250 words** in each. The editor counts words as you type.
2. Run one free analysis as a guest. You can read the result on the page.
3. Sign in to run more analyses. The **History** tab shows analyses and source passages saved while you were signed in.

## Run it locally

You’ll need **Node.js 24**, a **Supabase project** with email/password authentication, and a **Gemini API key**.

### 1. Install dependencies

```sh
npm ci
```

### 2. Set up the database

In the Supabase SQL editor, run these migrations in order.

1. [Create submissions, passages, and access policies](supabase/migrations/001_reading_room.sql)
2. [Create guest trial tracking](supabase/migrations/002_guest_trials.sql)

In Supabase Auth, set the **Site URL** to the app’s URL. Use `http://localhost:3000` for local development. If you keep email verification enabled for public signup, configure an SMTP provider in Supabase.

### 3. Add environment variables

Copy [`.env.example`](.env.example) to `.env.local` and fill in the values.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The project’s Supabase publishable key |
| `SUPABASE_SECRET_KEY` | The project’s Supabase secret key |
| `GEMINI_API_KEY` | Your Google AI Studio API key |
| `GEMINI_MODEL` | A model ID your Gemini project can use, such as `gemini-3.1-flash-lite` |

Keep the Supabase secret and Gemini key on the server. Git ignores `.env.local`.

### 4. Start Folio

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Passage word counts and the 100-word analysis limit |
| `npm run build` | The production Next.js build |
| `npm run test:browser` | The editor, sign-in dialog, history, and Swagger layouts in Chromium, Firefox, and WebKit |

For browser tests, install the test browsers with `npx playwright install`. Start Folio with `npm run dev -- --port 3125` in another terminal, or set `FOLIO_TEST_URL` to an already running instance.

- Set `FOLIO_TEST_GUEST=1` to test a real guest analysis and confirm that sign-in is required afterward.
- Set `FOLIO_TEST_EMAIL` and `FOLIO_TEST_PASSWORD` for a dedicated test account to check sign-in, AI analysis, saved history, and sign-out. Each enabled analysis flow calls Gemini once.

## How it’s built

- **Next.js** runs the editor and API routes. The server validates every submission and enforces the output limit.
- **Gemini** generates the combined analysis. The server calls Gemini using the API key.
- **Supabase Auth and Postgres** manage accounts and submission history. Each signed-in submission and its ten passages are saved in one transaction. Row-level security limits history access to the account that owns it.
- **Vercel** hosts the live app. To deploy your own copy, import the repository as a Next.js project, add the five environment variables, and deploy. Redeploy after changing environment variables.

## Assumptions

1. Words are separated by whitespace. The 150–250 word range includes both endpoints.
2. Each browser gets one completed guest analysis with cookies enabled, subject to a shared network limit. Guest results appear on the page and signed-in results are saved to history.
