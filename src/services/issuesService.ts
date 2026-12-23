import { supabase, createClerkSupabaseClient } from '../lib/supabaseClient';

export type UserRole = 'PUBLIC' | 'BBMP' | 'KEB';

export type IssueStatus = 'Pending' | 'In Progress' | 'Restored' | 'Resolved';

export interface Issue {
  id: string;
  title: string;
  category:
    | 'Streetlight Off'
    | 'Broken Pole'
    | 'Sparking Wire'
    | 'Dim Light'
    | 'Exposed Wiring'
    | 'Transformer Hazard';
  description: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  status: IssueStatus;
  jurisdiction: 'BBMP' | 'KEB' | 'UNASSIGNED';
  latitude: number;
  longitude: number;
  address: string;
  pole_number?: string;
  image_url?: string;
  media_url?: string;
  media_type?: 'image' | 'video';
  media_duration_seconds?: number;
  user_id?: string;
  user_name?: string;
  user_email?: string;
  assigned_officer?: string;
  restored_by?: string;
  restored_at?: string;
  citizen_confirmed?: boolean;
  citizen_confirmed_at?: string;
  ai_analysis?: {
    hazardNote?: string;
    detectedAt?: string;
  };
  created_at: string;
  updated_at?: string;
}

// 7-day SLA resolution check: if un-resolved after 7 days, escalates to Higher Officer
export function getIssueAgeDays(createdAt: string): number {
  const createdTime = new Date(createdAt).getTime();
  const diffMs = Date.now() - createdTime;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function isIssueEscalated(issue: Issue): boolean {
  if (issue.status === 'Resolved') return false;
  return getIssueAgeDays(issue.created_at) >= 7;
}

export function getEscalationAuthority(jurisdiction: Issue['jurisdiction']): string {
  if (jurisdiction === 'BBMP') {
    return 'BBMP Executive Engineer (EE Electrical) & Chief Engineer';
  }
  if (jurisdiction === 'KEB') {
    return 'BESCOM Superintending Engineer (SE) & Divisional Vigilance';
  }
  return 'Joint Civic Authority (BBMP / BESCOM Zonal Head)';
}

export const SUPABASE_SQL_SCHEMA = `-- Namma Belaku SQL Schema for Supabase
-- Run this in your Supabase Dashboard -> SQL Editor

DROP TABLE IF EXISTS public.reports CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

CREATE TABLE public.users (
    id TEXT PRIMARY KEY,
    name TEXT,
    full_name TEXT,
    email TEXT,
    phone TEXT,
    password TEXT,
    role TEXT NOT NULL DEFAULT 'PUBLIC' CHECK (role IN ('PUBLIC', 'BBMP', 'KEB')),
    ward TEXT DEFAULT 'Ward 112 - Indiranagar',
    department TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password TEXT;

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

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_users_updated_at
BEFORE UPDATE ON public.users
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER trigger_reports_updated_at
BEFORE UPDATE ON public.reports
FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX idx_reports_jurisdiction ON public.reports(jurisdiction);
CREATE INDEX idx_reports_status ON public.reports(status);
CREATE INDEX idx_reports_user_id ON public.reports(user_id);
CREATE INDEX idx_reports_created_at ON public.reports(created_at DESC);
CREATE INDEX idx_users_role ON public.users(role);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow select on users" ON public.users FOR SELECT USING (true);
CREATE POLICY "Allow all on users" ON public.users FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow select on reports" ON public.reports FOR SELECT USING (true);
CREATE POLICY "Allow all on reports" ON public.reports FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('report-photos', 'report-photos', true)
  ON CONFLICT (id) DO UPDATE SET public = true;
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;
`;

// Local cache for offline resilience - starts 100% clean with NO fake data
let localIssuesStore: Issue[] = [];

// Haversine formula to compute distance in kilometers between two GPS coordinates
export function computeHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10; // 1 decimal place (e.g. 2.4 km)
}

export async function fetchIssues(clerkToken?: string | null): Promise<Issue[]> {
  try {
    const client = clerkToken ? createClerkSupabaseClient(clerkToken) : supabase;
    const { data, error } = await client
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Supabase fetch reports notice:', error.message);
      return localIssuesStore;
    }

    if (data) {
      const remoteIssues: Issue[] = data.map((row: any) => ({
        id: String(row.id),
        title: row.title || '',
        category: row.category || 'Streetlight Off',
        description: row.description || '',
        severity: row.severity || 'Medium',
        status: row.status || 'Pending',
        jurisdiction: row.jurisdiction || 'UNASSIGNED',
        latitude: Number(row.latitude) || 0,
        longitude: Number(row.longitude) || 0,
        address: row.address || '',
        pole_number: row.pole_number || undefined,
        image_url: row.image_url || undefined,
        media_url: row.media_url || row.image_url || undefined,
        media_type: row.media_type || (row.image_url ? 'image' : undefined),
        media_duration_seconds: row.media_duration_seconds || undefined,
        user_id: row.user_id || undefined,
        user_name: row.user_name || undefined,
        user_email: row.user_email || undefined,
        assigned_officer: row.assigned_officer || undefined,
        restored_by: row.restored_by || undefined,
        restored_at: row.restored_at || undefined,
        officer_remarks: row.officer_remarks || undefined,
        citizen_confirmed: Boolean(row.citizen_confirmed),
        citizen_confirmed_at: row.citizen_confirmed_at || undefined,
        ai_analysis: row.ai_analysis || undefined,
        created_at: row.created_at || new Date().toISOString(),
        updated_at: row.updated_at || undefined,
      }));
      // Preserve any locally-created issues not yet synced to Supabase
      const unsyncedLocal = localIssuesStore.filter((i) => i.id.startsWith('belaku-'));
      const merged = [...unsyncedLocal, ...remoteIssues];
      localIssuesStore = merged;
      return merged;
    }

    return [];
  } catch (err) {
    console.warn('Supabase offline, using local store:', err);
    return localIssuesStore;
  }
}

export async function uploadIssueMedia(
  uri: string,
  mediaType: 'image' | 'video',
  clerkToken?: string | null
): Promise<string | undefined> {
  try {
    const response = await fetch(uri);
    const buffer = await response.arrayBuffer();
    const extension = mediaType === 'video' ? 'mp4' : 'jpg';
    const fileName = `defect_${Date.now()}_${Math.floor(Math.random() * 1000)}.${extension}`;
    const client = clerkToken ? createClerkSupabaseClient(clerkToken) : supabase;

    const { data, error } = await client.storage
      .from('report-photos')
      .upload(fileName, buffer, {
        contentType: mediaType === 'video' ? 'video/mp4' : 'image/jpeg',
        upsert: true,
      });

    if (!error && data) {
      const { data: publicData } = client.storage
        .from('report-photos')
        .getPublicUrl(fileName);
      return publicData?.publicUrl;
    }

    console.warn('Issue media upload notice:', error?.message);
  } catch (err) {
    console.warn('Issue media upload fallback:', err);
  }
  return undefined;
}

export async function createIssue(
  issueData: Omit<Issue, 'id' | 'created_at'>,
  clerkToken?: string | null
): Promise<Issue> {
  const tempId = `belaku-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const newIssue: Issue = {
    ...issueData,
    id: tempId,
    created_at: new Date().toISOString(),
  };

  localIssuesStore = [newIssue, ...localIssuesStore];

  try {
    const client = clerkToken ? createClerkSupabaseClient(clerkToken) : supabase;
    const corePayload = {
      title: newIssue.title,
      category: newIssue.category,
      description: newIssue.description,
      severity: newIssue.severity,
      status: newIssue.status,
      jurisdiction: newIssue.jurisdiction,
      latitude: newIssue.latitude,
      longitude: newIssue.longitude,
      address: newIssue.address,
      pole_number: newIssue.pole_number,
      image_url: newIssue.image_url,
      user_id: newIssue.user_id,
      user_name: newIssue.user_name,
      user_email: newIssue.user_email,
      assigned_officer: newIssue.assigned_officer,
      ai_analysis: newIssue.ai_analysis,
    };

    let { data, error } = await client
      .from('reports')
      .insert([
        {
          ...corePayload,
          media_url: newIssue.media_url,
          media_type: newIssue.media_type,
          media_duration_seconds: newIssue.media_duration_seconds,
        },
      ])
      .select();

    // Retry with core columns if the Supabase schema doesn't have media_* columns yet
    if (error) {
      console.warn('Supabase createIssue notice (retrying core columns):', error.message);
      const retry = await client.from('reports').insert([corePayload]).select();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.warn('Supabase createIssue notice:', error.message);
    } else if (data && data[0]) {
      const remoteId = String(data[0].id);
      newIssue.id = remoteId;
      localIssuesStore = localIssuesStore.map((i) =>
        i.id === tempId ? { ...i, id: remoteId } : i
      );
    }
  } catch (err) {
    console.warn('Supabase insert notice, retained locally:', err);
  }

  return newIssue;
}

export async function updateIssueStatus(
  id: string,
  newStatus: IssueStatus,
  options?: {
    officerName?: string;
    citizenConfirmed?: boolean;
    remarks?: string;
  },
  clerkToken?: string | null
): Promise<void> {
  const now = new Date().toISOString();
  localIssuesStore = localIssuesStore.map((issue) => {
    if (issue.id !== id) return issue;
    const updated: Issue = {
      ...issue,
      status: newStatus,
      updated_at: now,
    };
    if (newStatus === 'Restored') {
      updated.restored_by = options?.officerName || issue.assigned_officer || 'Duty Lineman';
      updated.restored_at = now;
    } else if (newStatus === 'Resolved') {
      updated.citizen_confirmed = options?.citizenConfirmed ?? true;
      updated.citizen_confirmed_at = now;
    }
    return updated;
  });

  try {
    const client = clerkToken ? createClerkSupabaseClient(clerkToken) : supabase;
    const updatePayload: Record<string, any> = {
      status: newStatus,
      updated_at: now,
    };
    if (newStatus === 'Restored' && options?.officerName) {
      updatePayload.officer_remarks = options.remarks || `Restored & certified safe by ${options.officerName}`;
    }
    await client
      .from('reports')
      .update(updatePayload)
      .eq('id', id);
  } catch (err) {
    console.warn('Supabase update notice:', err);
  }
}

export async function claimIssueJurisdiction(
  id: string,
  jurisdiction: 'BBMP' | 'KEB',
  officerName: string,
  clerkToken?: string | null
): Promise<void> {
  localIssuesStore = localIssuesStore.map((issue) =>
    issue.id === id
      ? {
          ...issue,
          jurisdiction,
          assigned_officer: officerName,
          status: issue.status === 'Pending' ? 'In Progress' : issue.status,
        }
      : issue
  );

  try {
    const client = clerkToken ? createClerkSupabaseClient(clerkToken) : supabase;
    await client
      .from('reports')
      .update({
        jurisdiction,
        assigned_officer: officerName,
        status: 'In Progress',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
  } catch (err) {
    console.warn('Supabase claim jurisdiction notice:', err);
  }
}
