# Upload the Top100 public site

Upload `output/cloudflare-pages/top100-africa-future-leaders.zip` as a **Cloudflare Pages Direct Upload** project. The ZIP contains finished HTML, images, a stylesheet, sitemap, robots file, redirects and the HTTPS Worker at its root. Upload the ZIP as delivered. The dashboard accepts ZIP files and deploys the included `_worker.js`. [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

1. In Cloudflare **Workers & Pages**, choose **Create application**, select **Pages**, then choose the option to upload assets directly.
2. Create the project with its own Pages address. Drag in the ZIP and deploy.
3. Open the production Pages address. Visit `/signup.html`, which resolves to `/signup`. Submit a name to continue to the awardee claim on `https://top100afl.com/signup`. The main app handles record selection, verification, passwords and admin review. Its companion source change prefills the name after the next Dokploy release.
4. Open `/robots.txt`, `/sitemap.xml`, `/og-home.png` and a missing URL. The missing URL should return HTTP 404. An HTTP request to an existing page should redirect to HTTPS with its path and query intact.

The ten packaged pages cover the homepage, signup, applications, programs, Project100, impact reports, the magazine archive, partnerships, the organisation’s work and FAQ. Their text and images work without browser JavaScript. Account services, current listings, full reports and awardee records open on the official site. Reserve the existing apex domain for Dokploy, which serves these services. The upload uses a separate Pages hostname.

## Canonical URLs and social previews

The default ZIP identifies `https://top100afl.com` as the canonical origin. Its robots file points to the main site’s full sitemap. The packaged XML lists the ten corresponding canonical URLs. Submit the **main site’s full sitemap** for the Top100 domain property. The Pages Worker serves the packaged Open Graph image from the hostname the visitor shared. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)

To publish this edition as the canonical version on an **independent public hostname**, set `TOP100_PAGES_ORIGIN` to that hostname’s full HTTPS origin when rebuilding. The sitemap, robots file, canonicals and structured data then use that address. Member services still use the official Dokploy app.

## Rebuild from the repository

With the repository’s npm dependencies and the `zip` command installed, run the following from the project root.

```sh
npm run build:cloudflare-pages
```

The builder assembles an explicit list of public files in a fresh directory. It reads the existing program, FAQ and magazine data and compresses the project’s photographs into responsive WebP sizes. It replaces the finished ZIP only after a successful local build.

## Release checks on 4 December 2026

The ZIP contains 38 files and is 939,372 bytes. A crawl from the homepage reached all ten sitemap entries, checked 161 internal links and fragments, and validated the dimensions and alt text of 26 image elements. All 27 HTTPS destinations responded, including the membership and application handoffs. The custom error page returned HTTP 404 in the preview.

Chrome rendered all ten pages and the error page at widths of 320, 390, 768 and 1440 pixels with JavaScript disabled. The signup form passed browser validation and handed the entered name to the official signup URL. A local Cloudflare Worker runtime check confirmed the HTTPS redirect preserves paths and queries and the social image resolves on the shared hostname.

| Local Lighthouse mobile run | Performance | Accessibility | SEO | Largest contentful paint | Cumulative layout shift | Total blocking time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Homepage | 100 | 100 | 100 | 1.7 s | 0 | 0 ms |
| Awardee signup | 100 | 100 | 100 | 1.4 s | 0 | 0 ms |

These are lab results for the extracted files. The live Dokploy site’s Search Console report, updated 3 December, classified 455 URLs as poor on both mobile and desktop. On mobile, the awardee-profile group had a 5.6 s LCP across 441 URLs and the application group had a 7.9 s LCP across 14 URLs. The companion app changes stream secondary profile content and render the application carousel on the server. The previous live application response was about 4.16 MB uncompressed. Recheck these groups after the Dokploy release and the next field-data collection period. [Search Console Core Web Vitals](https://search.google.com/search-console/core-web-vitals?resource_id=sc-domain%3Atop100afl.com)

## Google Search Console

On 4 December 2026, Search Console identified the signed-in account as a **verified owner** of the `top100afl.com` domain property. The official sitemap was submitted and Google reported **Sitemap processed successfully**, with **1,598 discovered pages**. After the Dokploy release, inspect the live `/signup` URL and its selected canonical. [Ownership settings](https://search.google.com/search-console/settings?resource_id=sc-domain%3Atop100afl.com) · [Sitemaps report](https://search.google.com/search-console/sitemaps?resource_id=sc-domain%3Atop100afl.com)

Google fetched the public site’s robots file. It reported one ignored directive on the Cloudflare-managed `Content-Signal` line. The authentication error in the domain-wide robots report belongs to `supabase.top100afl.com`, the protected database host. The ZIP’s public robots file allows crawling and points to the canonical sitemap. [Domain robots report](https://search.google.com/search-console/settings/robots-txt?resource_id=sc-domain%3Atop100afl.com)

For a separate Pages URL-prefix property, the builder accepts the real Google-issued HTML tag value in `GOOGLE_SITE_VERIFICATION`. Set it before rebuilding, upload that ZIP on the property’s exact HTTPS hostname, then complete verification in Search Console. Domain properties use DNS verification. Keep existing ownership records in place. [Google verification methods](https://support.google.com/webmasters/answer/9008080)
