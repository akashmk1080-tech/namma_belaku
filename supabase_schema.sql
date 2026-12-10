-- ==============================================================================
-- NAMMA BELAKU (ನಮ್ಮ ಬೆಳಕು) — CLEAN PRODUCTION SUPABASE SQL BACKEND SCHEMA
-- ==============================================================================
-- INSTRUCTIONS:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard
-- 2. Select your project -> Go to "SQL Editor" on the left menu.
-- 3. Click "New query", paste this entire script, and click "Run" (Green button).
-- 4. It will return: "Success. No rows returned".
-- ==============================================================================

-- 1. Clean up any previous broken tables or old mock data
DROP TABLE IF EXISTS public.reports CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.app_releases CASCADE;

-- 2. Create Users Table (Stores user profile & credentials for sign in)
CREATE TABLE public.users (
    id TEXT PRIMARY KEY,
    name TEXT,
    full_name TEXT,
    email TEXT,
    phone TEXT,
    password TEXT,                             -- Stores user password (min 8 chars)
    role TEXT NOT NULL DEFAULT 'PUBLIC' CHECK (role IN ('PUBLIC', 'BBMP', 'KEB')),
    ward TEXT DEFAULT 'Ward 112 - Indiranagar',
    department TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure password column exists if table is not dropped
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password TEXT;

-- 3. Create Reports Table (Real Citizen Defect Reports)
CREATE TABLE public.reports (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    severity TEXT DEFAULT 'Medium' CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Restored', 'Resolved')),
    jurisdiction TEXT DEFAULT 'UNASSIGNED' CHECK (jurisdiction IN ('BBMP', 'KEB', 'UNASSIGNED')),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    address TEXT NOT NULL,
    pole_number TEXT,
    image_url TEXT,
    media_url TEXT,
    media_type TEXT CHECK (media_type IN ('image', 'video')),
    media_duration_seconds INTEGER,
    user_id TEXT,
    user_name TEXT,
    user_email TEXT,
    assigned_officer TEXT,
    restored_by TEXT,
    restored_at TIMESTAMPTZ,
    officer_remarks TEXT,
    citizen_confirmed BOOLEAN DEFAULT FALSE,
    citizen_confirmed_at TIMESTAMPTZ,
    ai_analysis JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS media_url TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS media_type TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS media_duration_seconds INTEGER;

-- 4. Create App Releases Table (In-App Auto-Update System)
CREATE TABLE public.app_releases (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    version TEXT NOT NULL,                        -- e.g. '1.1.0'
    version_code INTEGER NOT NULL,               -- e.g. 2
    title TEXT NOT NULL,                          -- e.g. 'New Streetlight Theme & Splash Update'
    release_notes TEXT,                          -- Bullet points shown to users
    apk_url TEXT NOT NULL,                        -- Direct APK download link
    is_mandatory BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Automatic Timestamp Update Trigger
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_users_updated_at ON public.users;
CREATE TRIGGER trigger_users_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_reports_updated_at ON public.reports;
CREATE TRIGGER trigger_reports_updated_at
BEFORE UPDATE ON public.reports
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. High-Performance Search & Filter Indexes
CREATE INDEX IF NOT EXISTS idx_reports_jurisdiction ON public.reports(jurisdiction);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_user_id ON public.reports(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON public.reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone);
CREATE INDEX IF NOT EXISTS idx_app_releases_version_code ON public.app_releases(version_code DESC);

-- 7. Enable Row Level Security (RLS) & Idempotent Policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;

-- Users policies
DROP POLICY IF EXISTS "Allow select on users" ON public.users;
CREATE POLICY "Allow select on users" ON public.users FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow all on users" ON public.users;
CREATE POLICY "Allow all on users" ON public.users FOR ALL USING (true) WITH CHECK (true);

-- Reports policies
DROP POLICY IF EXISTS "Allow select on reports" ON public.reports;
CREATE POLICY "Allow select on reports" ON public.reports FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow all on reports" ON public.reports;
CREATE POLICY "Allow all on reports" ON public.reports FOR ALL USING (true) WITH CHECK (true);

-- App Releases policies
DROP POLICY IF EXISTS "Public read app releases" ON public.app_releases;
CREATE POLICY "Public read app releases" ON public.app_releases FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow manage app releases" ON public.app_releases;
CREATE POLICY "Allow manage app releases" ON public.app_releases FOR ALL USING (true);

-- 8. Add Reports to Realtime Publication Safely
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
  WHEN undefined_object THEN
    NULL;
  WHEN OTHERS THEN
    NULL;
END $$;

-- 9. Defect Photos Storage Bucket (Public Read for BBMP/KEB Officers)
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('report-photos', 'report-photos', true)
  ON CONFLICT (id) DO UPDATE SET public = true;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;

-- 10. Initial Feed Announcement & App Release
INSERT INTO public.app_releases (
    version,
    version_code,
    title,
    release_notes,
    apk_url,
    is_mandatory
) VALUES (
    '1.3.0',
    4,
    '🚀 Namma Belaku v1.3 — Gemini AI Gatekeeper & Tactical Radar',
    '• 🤖 Gemini AI Vision 3.5 Engine: Instant civic verification & non-electrical object filtering
• 🎯 Tactical 360° Rotating Radar with real-time hazard HUD
• 🌙 Authentic streetlight night visuals & native splash screen
• ⚡ Seamless in-app update installer & one-tap restart',
    'https://files.catbox.moe/zjwni6.apk',
    false
) ON CONFLICT (id) DO UPDATE SET apk_url = 'https://files.catbox.moe/zjwni6.apk';

INSERT INTO public.reports (
    title,
    category,
    description,
    severity,
    status,
    jurisdiction,
    latitude,
    longitude,
    address,
    user_name
) VALUES (
    '📢 NEW UPDATE: Namma Belaku v1.1 is Ready!',
    'Streetlight Off',
    'A major UI update with night-sky streetlight visuals, native splash screen, and smooth animations is now available. Download the update file from your administrator to apply.',
    'Low',
    'Restored',
    'BBMP',
    12.9716,
    77.5946,
    'Bengaluru Civic Portal',
    'BBMP / BESCOM Admin'
);
