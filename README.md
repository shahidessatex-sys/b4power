# B4 Power

B4 Power is a gym-operations dashboard and downloadable Android app. It keeps the member roster, check-ins, membership fees, and WhatsApp follow-ups in a private workspace shared between the website and the Android app. Visitors can explore illustrative records without signing in; sample records are not saved or added to new workspaces.

## Getting started

1. In the deployed dashboard, select **Sign in → Create a workspace** and confirm your email.
2. Open **Settings** to set your gym name and time zone. Fees default to Pakistani rupees (PKR), and you can choose another currency before you add members. Add an optional HTTPS payment link if you already accept online payments elsewhere.
3. Add members, record check-ins, and record payments after you receive them. Check-ins are limited to one per member per day. Recording a payment adds it to the ledger and extends the membership by one month, or one day for day passes. The extension starts from the current due date or the payment date, whichever is later.
4. Under **Reminders**, review upcoming and overdue dues. For members who have provided a phone number and opted in, you can open a prefilled message in WhatsApp and send it yourself.

B4 Power does not automatically charge payment methods, verify payments made on external sites, or send WhatsApp messages in the background.

## Android

After deployment, choose **Android App → Download APK** from the sidebar, or **Settings → Download APK**. Open the APK on your Android device, then sign in with the same account. This is an internet-connected app for Android 6.0 or newer with an up-to-date system WebView. It is distributed directly, not through the Play Store. The download is signed per deployment without a persistent signing key. Routine web-app updates appear in the existing app; to install a newly signed APK over an older one, first uninstall the old app. Workspace records remain on the server.

## Development

The browser client uses ES modules, plain CSS, esbuild, and Netlify Identity. Hono serves the API on Netlify Server, using Drizzle and Netlify Database (Postgres). The Android app is a Java WebView wrapper for the HTTPS deployment. The Netlify build packages and verifies the signed APK alongside the static dashboard. Netlify applies the included database migration on deployment.

Run the web frontend and Netlify Server locally with Node.js 24 and the Netlify CLI:

```sh
npm ci
npm run build
npm run dev
```

Open `http://localhost:8889`. The sample dashboard works locally; confirm email authentication and live workspace functionality on a deployed site. Local builds do not package the APK.
