# Folio

Folio reads ten passages together and saves one short analysis of their themes, tone and key takeaways. Each account has its own submission history.

## Local setup

1. Install Node.js 24 and run `npm ci`.
2. Create a Supabase project with email/password authentication. Run the [SQL migrations](supabase/migrations) in filename order in the project's SQL editor. Set the Auth Site URL to your app's origin for confirmation links.
3. Copy `.env.example` to `.env.local`. Set the project URL and publishable key from Supabase. Set `SUPABASE_SECRET_KEY` to the server-side project secret. Set `GEMINI_API_KEY` and `GEMINI_MODEL` to your Google AI Studio key and a text model available to that project's free tier.
4. Run `npm run dev` and open http://localhost:3000. Create an account, confirm your email if prompted, and sign in.

## Run and verify

- `npm test` checks input boundaries and the enforced output limit.
- Run `npx playwright install` once, then `npm run test:browser` to check layout and navigation in Chromium, Firefox, and WebKit. Set `FOLIO_TEST_URL` to the running app, or start it on port 3125. The signed-in test also needs `FOLIO_TEST_EMAIL` and `FOLIO_TEST_PASSWORD` for a dedicated account and makes one AI request.
- `npm run build` builds the production app. `npm start` serves it.
- Open `/docs` for interactive Swagger UI or `/api/openapi` for the specification. Sign in on the workspace to try protected submissions requests in Swagger.
- To deploy on Vercel, import this repository using the Next.js preset, configure all five environment variables, and deploy. Redeploy after changing public environment variables.

## Storage and security

Supabase Auth manages passwords. One user owns many submissions. Each submission has one analysis and ten ordered passages. PostgreSQL writes the batch in one transaction. Row-level security limits reads to the owner, and the server validates the caller's access token before invoking the save function. Gemini and the Supabase writer key are used only on the server.

## Assumptions

1. A word is a nonempty token separated by whitespace. Both 150 and 250 are accepted.
2. The guest trial allows one completed analysis per browser with cookies enabled, with an additional shared network limit. Guests see the result on the page, and signed-in analyses appear in history.
