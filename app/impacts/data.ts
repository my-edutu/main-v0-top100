import { getAwardees } from "@/lib/awardees"
import { galleryImages } from "@/lib/gallery-data"
import { getHomepagePosts } from "@/lib/posts/server"
import { resolveSupabasePortrait } from "@/lib/media/remote-image-source"

export async function getImpactPageData() {
  const [awardees, posts] = await Promise.all([getAwardees(), getHomepagePosts()])
  const spotlightAwardees = awardees
    .filter(person => person.is_public === true && person.slug)
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)))
    .map(({ slug, name, country, avatar_url }) => ({ slug, name, country: country ?? null, avatar_url: resolveSupabasePortrait(avatar_url) }))
  const stories = posts.slice(0, 3)
  const moments = galleryImages.slice(0, 6)

  return { spotlightAwardees, stories, moments }
}
