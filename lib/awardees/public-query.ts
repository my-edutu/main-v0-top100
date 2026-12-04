import type { createClient } from '@/lib/supabase/server'

/** Keep the legacy API's field names while applying the directory's visibility rules. */
export function publicAwardeeQuery(db: Awaited<ReturnType<typeof createClient>>) {
  return db.from('awardee_directory')
    .select('id:awardee_id,name,slug,country,year,course:field_of_study,bio,avatar_url,image_url:avatar_url,headline,tagline,featured,is_public')
    .eq('is_public', true)
}
