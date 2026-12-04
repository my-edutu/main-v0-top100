import { getAllAwardeesForProof, getAwardees } from '@/lib/awardees'
import { Metadata } from 'next'
import AwardeesListClient from './AwardeesListClient'

import { ogMetadata } from '@/lib/og'
import { pageOg } from '@/lib/og-pages'

export const metadata: Metadata = {
    title: 'Top 100 Africa Future Leaders - Full Awardees List',
    description: 'Complete list of all Top 100 Africa Future Leaders awardees with their CGPA and country.',
    ...ogMetadata(pageOg('/awardees-list'), { url: '/awardees-list' }),
}

export const revalidate = 3600 // Revalidate every hour (static Excel doesn't change often)

export default async function AwardeesListPage() {
    // Fetch ALL awardees from the static Excel file for the table
    const [awardees, allDbAwardees] = await Promise.all([getAllAwardeesForProof(), getAwardees()])
    const featuredAwardees = allDbAwardees
        .filter(a => a.is_public === true && a.featured && a.slug)
        .slice(0, 5)
        .map(({ awardee_id, slug, name, avatar_url, country, cohort, field_of_study, bio }) =>
            ({ awardee_id, slug, name, avatar_url, country, cohort, field_of_study, bio }))

    // Sort by name alphabetically
    const sortedAwardees = [...awardees].sort((a, b) =>
        a.name.localeCompare(b.name)
    )

    return <AwardeesListClient awardees={sortedAwardees} featuredAwardees={featuredAwardees} />
}
