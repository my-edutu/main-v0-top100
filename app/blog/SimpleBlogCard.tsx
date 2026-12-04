import Link from "next/link";
import BlogCover from "@/components/BlogCover";
import type { ResolvedPost } from "@/lib/posts";
import { resolveStoryCoverCandidates } from "@/lib/story-covers";

export function SimpleBlogCard({ post, index }: { post: ResolvedPost; index: number }) {
  const [cover, ...fallbacks] = resolveStoryCoverCandidates(post, index);
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex h-full items-center gap-3 rounded-xl border border-stone-200 bg-white p-2 hover:border-orange-300 focus-visible:outline-2 focus-visible:outline-orange-700"
    >
      <div className="size-20 shrink-0 overflow-hidden rounded-lg sm:size-24">
        <BlogCover imageUrl={cover} fallbackImageUrls={fallbacks} title={post.title} alt="" sizes="(min-width: 640px) 96px, 80px" />
      </div>
      <div className="min-w-0 pr-1">
        <h3 className="line-clamp-3 text-base font-semibold leading-tight text-stone-950 group-hover:underline">{post.title}</h3>
        {post.readTime > 0 && <p className="mt-1 text-xs text-stone-600">{post.readTime} min read</p>}
      </div>
    </Link>
  );
}
