# WaitZero — Zero Wait Dining

WaitZero is Pakistan's waiterless restaurant pre-order platform built with **React + Vite**, **Gemini AI**, **Firebase Authentication**, **Cloud Firestore**, and **Google Maps Platform**.

## Google Technologies Used

1. **Gemini AI (`@google/genai`)** — Verifies Easypaisa/JazzCash advance payment screenshots (5 automated checks), estimates parallel kitchen prep times, and generates restaurant operational insights via `/api/gemini/*`.
2. **Firebase Authentication** — Google Sign-In with role-based onboarding for Customers, Restaurants, and Admin.
3. **Cloud Firestore** — Real-time database storing restaurants, menus, tables, bookings, non-PII slot reservations, reviews, announcements, and platform settings.
4. **Google Maps Platform (`@vis.gl/react-google-maps`)** — Places API (New) `PlaceAutocompleteElement`, `AdvancedMarker` map views, and Routes API `Route.computeRoutes` driving ETA & polylines.

## Environment Variables

Configure these environment variables locally (`.env.local`) or in **Vercel -> Project Settings -> Environment Variables**:

| Variable | Scope | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server (`/api/*`) | Google AI Studio Gemini API key (keep server-side only) |
| `VITE_GOOGLE_MAPS_API_KEY` | Client (`VITE_*`) | Google Maps Platform browser key (Maps JS, Places New, Routes API) |
| `GEMINI_MODEL` | Server (Optional) | Defaults to `gemini-4-hydrogen` |
| `APP_URL` | Server (Optional) | Public deployment URL |

> Firebase config defaults to `/firebase-applet-config.json` and can optionally be overridden via `VITE_FIREBASE_*` environment variables.

## Deploying to GitHub + Vercel

1. **Push to GitHub:**
   ```bash
   git init
   git add .
   git commit -m "Initial WaitZero release"
   git branch -M main
   git remote add origin <YOUR_GITHUB_REPO_URL>
   git push -u origin main
   ```
2. **Import into Vercel:**
   - Select your GitHub repository in Vercel (`vercel.json` is pre-configured).
   - Add **`GEMINI_API_KEY`** and **`VITE_GOOGLE_MAPS_API_KEY`** under **Settings -> Environment Variables**.
   - Deploy (`npm run build:client` builds `dist/`, and `/api/*.ts` runs as Vercel Serverless Functions).
3. **Enable Firebase Google Auth on Your Vercel Domain (Required):**
   - Open [Firebase Console](https://console.firebase.google.com/) -> project **`gen-lang-client-0517036021`**.
   - Go to **Authentication -> Settings -> Authorized domains -> Add domain**.
   - Add your Vercel URL (e.g., `your-project.vercel.app`) so Google Sign-In works cleanly without `auth/unauthorized-domain`.
4. **Verify Google Maps Key Referrers:**
   - If your Maps API key has HTTP referrer restrictions, add `https://your-project.vercel.app/*` in Google Cloud Credentials.

## Server Logs

- Local / Node runs (`npm run dev` or `npm start`) write structured JSON logs to `logs/waitzero.log` as well as stdout/stderr.
- Vercel deployments emit structured JSON logs automatically to **Vercel Runtime Logs**.
