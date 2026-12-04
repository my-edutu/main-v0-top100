import { unstable_cache } from 'next/cache'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { gzipSync, gunzipSync } from 'node:zlib'
import meritList from '@/private/awardees/merit-list-2025.json'
import type { AwardeeDirectoryEntry } from '@/types/profile'
import { normalizeAwardeeEntry, type Awardee, type ProofAwardee } from './awardees-shared'

export * from './awardees-shared'

const AWARDEE_DIRECTORY_PAGE_SIZE = 500
const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)

const toSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')

function loadStaticAwardees(): Awardee[] {
  return meritList.map(({ name, country, department, cgpa, featured }, index) => normalizeAwardeeEntry({
    awardee_id: `excel-${index + 1}`,
    profile_id: null,
    slug: toSlug(name),
    name,
    email: null,
    country,
    current_school: null,
    field_of_study: department,
    bio: null,
    avatar_url: null,
    cover_image_url: null,
    headline: department,
    tagline: null,
    personal_email: null,
    phone: null,
    location: country,
    achievements: null,
    gallery: null,
    video_links: null,
    social_links: null,
    interests: null,
    cohort: '2025',
    metadata: { source: 'merit-list', row: index + 1 },
    cgpa,
    year: 2025,
    featured,
    created_at: null,
    updated_at: null,
    is_public: true,
    role: 'awardee',
    mentor: null,
    course: department,
    impact_projects: null,
    lives_impacted: null,
    awards_received: null,
    youtube_video_url: null,
  }))
}

const loadAwardeesDirectory = async (): Promise<Awardee[]> => {
    if (!hasServiceRoleKey) {
      const fallbackAwardees = loadStaticAwardees()
      if (fallbackAwardees.length === 0) {
        console.warn('Static awardees seed is empty; returning safe fallback')
      }
      return fallbackAwardees
    }

    try {
      // Shared public data must not inherit a visitor's session or read cookies.
      const supabase = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
      )

      // PostgREST caps each response at 1,000 rows by default. Fetch smaller
      // stable pages so profiles later in the alphabet are not silently lost.
      const data: AwardeeDirectoryEntry[] = []
      for (let offset = 0; ; offset += AWARDEE_DIRECTORY_PAGE_SIZE) {
        const { data: page, error } = await supabase
          .from('awardee_directory')
          .select('*')
          .order('name', { ascending: true })
          .order('awardee_id', { ascending: true })
          .range(offset, offset + AWARDEE_DIRECTORY_PAGE_SIZE - 1)

        if (error) {
          console.warn('Error fetching awardees from Supabase, using static seed:', error)
          return loadStaticAwardees()
        }

        const pageEntries = (page ?? []) as AwardeeDirectoryEntry[]
        data.push(...pageEntries)
        if (pageEntries.length < AWARDEE_DIRECTORY_PAGE_SIZE) break
      }

      return data.map(normalizeAwardeeEntry)
    } catch (error) {
      console.error('Error in getAwardees:', error)
      const fallbackAwardees = loadStaticAwardees()
      if (fallbackAwardees.length === 0) {
        console.warn('Static awardees seed is empty; returning safe fallback')
      }
      return fallbackAwardees
    }
}

// Cache the compressed representation: large imported biographies can exceed
// Next's 2 MB entry limit even though the directory compresses very well.
const getAwardeesCached = unstable_cache(
  async () => gzipSync(JSON.stringify(await loadAwardeesDirectory())).toString('base64'),
  ['awardees-directory-compressed-v2'],
  { revalidate: 600, tags: ['awardees'] },
)

export async function getAwardees(): Promise<Awardee[]> {
  return JSON.parse(gunzipSync(Buffer.from(await getAwardeesCached(), 'base64')).toString('utf8')) as Awardee[]
}

export async function getAllAwardeesForProof(): Promise<ProofAwardee[]> {
  return meritList.map(({ name, country, cgpa }, index) => ({
    id: `proof-${index + 1}`,
    name,
    country,
    cgpa,
    year: 2025,
  }))
}
