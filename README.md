# Namma Belaku (ನಮ್ಮ ಬೆಳಕು)

**BESCOM • BBMP Civic Streetlight & Electrical Issue Reporter**

A cross-platform **Expo (React Native + Web)** application for Bengaluru citizens and civic officers (BBMP / KEB) to report, verify, track, and resolve streetlight and electrical hazards.

## Key Features
- **3 Role-Based Portals:** Citizen (`PUBLIC`), BBMP Officer (`BBMP`), and KEB/BESCOM Officer (`KEB`) with Clerk OTP/Password authentication and Supabase persistence.
- **Gemini AI Vision Gatekeeper & Triage:** Automatically verifies uploaded defect photos, filters out non-electrical images, and provides AI-assisted safety/authority triage (`Ask Belaku AI`).
- **Live GPS & Tactical Radar:** Auto-detects street address and ward, and gives officers a radius-filtered (`2–50 km`) incident feed with escalation tracking.
- **Responsive Desktop & Mobile UI:** Full-bleed night streetlight theme, centered desktop web layout (`localhost`), and floating glassmorphism tab bar.

## Tech Stack
- **Frontend:** Expo SDK 58, React Native, React Native Web, TypeScript
- **Auth:** Clerk (`@clerk/clerk-expo`)
- **Backend & Storage:** Supabase (`@supabase/supabase-js`)
- **AI:** Google Gemini (`@google/genai`)

## Run Locally
```bash
cd namma_belaku
npm install
npx expo start --web   # Web preview on http://localhost:8081
npx expo start         # Mobile preview via Expo Go
```
