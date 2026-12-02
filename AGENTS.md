# Ironform architecture

- `public/` contains the HTML shell, responsive CSS, and static assets. `src/app.mjs` owns the browser UI and thin API client. `src/demo.mjs` provides read-only sample data for signed-out visitors; never use it as persistent storage.
- `netlify/server/index.mjs` is the Hono API entry point. Authenticate every `/api` request via Netlify Identity and scope every data operation by the authenticated owner ID. Do not put member data, payment details, or auth data in public assets or logs.
- `db/schema.ts` and `db/index.ts` define Drizzle models and the Netlify Database connection. Regenerate migrations into `netlify/database/migrations/` when changing the SQL schema; deploys apply them. Store money in integer minor units and calendar dates as `YYYY-MM-DD` in each gym’s selected time zone. Record payment and renewal together in a single transaction.
- `lib/calendar.mjs` shares dates, fee status, currencies, and plan rules between the browser and API. Preserve existing due-date semantics and the one-check-in-per-member-per-day rule.
- `scripts/publish.mjs` builds the static browser bundle and invokes `scripts/android-apk.sh` during Netlify deploys. `android/` contains the small native wrapper. Keep the WebView restricted to the configured origin and open external HTTPS links outside it. Do not commit APK output or signing material.
- Keep the existing dark/orange visual system, semantic markup, keyboard interactions, and reusable icons. Avoid unnecessary browser dependencies. Escape all dynamic content inserted into HTML.
