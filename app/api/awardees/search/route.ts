import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { legacySelfServiceEnabled } from '@/lib/legacy-self-service'
import { CLAIM_DIRECTORY_PAGE_SIZE, normalizeClaimDirectorySearch, toIlikePattern } from '@/lib/claim-directory-search'

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url)
        const query = normalizeClaimDirectorySearch(searchParams.get('q'))

        if (!query) {
            return Response.json({ awardees: [] })
        }

        const supabase = createAdminClient()
        if (!(await legacySelfServiceEnabled(supabase))) {
            return Response.json({ message: 'Profile editing has moved to the member dashboard.' }, { status: 404 })
        }

        // Search for ALL awardees by name (case-insensitive)
        // Include non-public awardees since they should still be able to edit their profile
        const { data, error } = await supabase
            .from('awardees')
            .select('id, name, slug, avatar_url, country, headline')
            .ilike('name', toIlikePattern(query))
            .order('name', { ascending: true })
            .order('id', { ascending: true })
            .limit(CLAIM_DIRECTORY_PAGE_SIZE + 1)

        if (error) {
            console.error('Error searching awardees:', error)
            return Response.json({
                awardees: [],
                error: 'Search failed'
            }, { status: 500 })
        }

        const matches = (data ?? []).slice(0, CLAIM_DIRECTORY_PAGE_SIZE)
        return Response.json({
            awardees: matches,
            total: matches.length,
            hasMore: (data?.length ?? 0) > matches.length,
        })
    } catch (error) {
        console.error('Error in awardees search:', error)
        return Response.json({
            awardees: [],
            error: 'Search failed'
        }, { status: 500 })
    }
}
