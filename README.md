# GymPlate

**MyFitnessPal rebuilt for lifters.** A mobile-first web app that replicates MyFitnessPal's core food tracking and adds gym-specific features: Fuel → Performance insights, a smoothed bodyweight trend with calorie-adjustment suggestions, progress photos by phase, and pre/post-workout meal timing with a supplement checklist.

MIS325 project by Mason Panelo.

**▶ Live app: https://gymplate-mu.vercel.app/**
Test account: `grader@gymplate.app` / `123456` (8 weeks of sample data loaded)

## Features

| | Feature | Where |
|---|---|---|
| Replicated | Account and goal setup (Mifflin-St Jeor calories, macro targets) | `/onboarding`, `/settings` |
| Replicated | Food diary by meal, "Goal − Food + Exercise = Remaining" | `/diary` |
| Replicated | Food search (USDA FoodData Central + Open Food Facts), recent foods, custom foods, quick add, edit/delete | Diary → Add food |
| Replicated | Exercise log with calories burned | `/train` |
| Replicated | Weight log with chart | `/progress` |
| Advanced | Bulk / cut / maintain phases with target rate | `/settings` |
| Advanced | Key-lift top sets, estimated 1RM (Epley), PR badges | `/train` |
| Advanced | Smoothed trend weight, weekly rate, ±100–200 kcal adjustment suggestions | `/progress` |
| Advanced | Fuel → Performance insights (lift vs. carbs/calories/protein in the 24–48 h before) | `/insights` |
| Advanced | Progress photos by phase with side-by-side compare | `/progress` → Photos |
| Advanced | Pre/post-workout meal tags and a one-tap supplement checklist | `/diary`, `/` |

## Tech

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Auth, Postgres with row-level security, Storage) · Recharts · Lucide icons. Visual design tokens came from the ui-ux-pro-max skill (dark "athletic" style, Barlow / Barlow Condensed), and chart colors were checked with a color-blindness palette validator.

## Setup

### 1. Supabase (once)
1. In your Supabase project, open **SQL Editor → New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. This creates the tables, security policies, and the private `progress-photos` storage bucket.
2. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email" so test accounts can log in right away.

### 2. Environment variables
Create `.env.local` (never commit it):

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
USDA_API_KEY=your-key   # optional; free at https://fdc.nal.usda.gov/api-key-signup (falls back to DEMO_KEY)
```

Without the Supabase variables, the app runs in **demo mode**: everything works, but data is saved only in the browser.

### 3. Run
```
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests for the calculations and food-data parsing
```

### 4. Deploy (Vercel)
Import the GitHub repo in Vercel, add the same three environment variables under **Settings → Environment Variables**, and deploy.

> Free Supabase projects pause after about a week of inactivity. Log in to the app (or the Supabase dashboard) at least every few days until grades are posted.

## Demo data
**Settings → Load sample data** fills the account with 8 weeks of realistic food, workouts, weigh-ins and supplement check-offs, so the trend chart and Insights have enough data to demo.

## Project structure
```
src/app/(app)/        signed-in screens: Home, Diary, Train, Progress, Insights, Settings
src/app/api/foods/    server route that queries USDA + Open Food Facts (keeps the API key private)
src/lib/calc.ts       all formulas: targets, e1RM, trend weight, weekly rate, suggestions, insights
src/lib/store/        data layer: Supabase backend + in-browser demo backend (same interface)
supabase/schema.sql   database tables, row-level security, storage bucket
tests/                unit tests (npm test)
```
