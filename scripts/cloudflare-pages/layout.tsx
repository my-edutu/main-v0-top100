import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { faqGroups, faqSchemaQuestions } from '../../lib/faq/directory'
import type { SiteImages } from './images'
import { Action, appOrigin, siteName, type PublicPage } from './pages'

const menu = [['Our work', '/what-we-do'], ['Programs', '/initiatives'], ['Magazine', '/magazine'], ['FAQ', '/faq']]

function Header({ current }: { current: string }) {
  return <header className="masthead"><div className="wrap mast-inner">
    <a className="brand" href="/" aria-label="Top100 Africa Future Leaders home">
      <img src="/assets/top100.webp" alt="Top100" width="70" height="36" /><span>Africa Future<br />Leaders</span>
    </a>
    <nav aria-label="Main navigation">{menu.map(([label, href]) =>
      <a key={href} aria-current={current === href ? 'page' : undefined} href={href}>{label}</a>
    )}</nav>
    <a className="nav-claim" href="/signup" aria-current={current === '/signup' ? 'page' : undefined}>Awardee signup <span aria-hidden="true">↗</span></a>
  </div></header>
}

function Footer() {
  return <footer><div className="wrap footer-inner">
    <div><a className="footer-brand" href="/">{siteName}</a><p>Recognition, learning and community programs across Africa.</p></div>
    <nav aria-label="More from Top100"><a href="/impacts">Impact reports</a><a href="/get-started">Get involved</a><a href="/partnership">Partnerships</a>
      <a href={appOrigin + '/legal/privacy'}>Privacy</a><a href={appOrigin + '/legal/terms'}>Terms</a><a href="mailto:partnership@top100afl.com">Contact</a></nav>
  </div></footer>
}

function schema(page: PublicPage, origin: string) {
  const home = origin + '/'
  const url = new URL(page.path, origin).href
  const org = { '@id': appOrigin + '/#organization' }
  const site = { '@id': home + '#website' }
  const breadcrumbs = page.path === '/' ? undefined : { '@id': url + '#breadcrumbs' }
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', ...org, name: siteName, url: appOrigin + '/', logo: appOrigin + '/icons/top100-africa-192.png' },
    { '@type': 'WebSite', ...site, name: siteName, url: home, publisher: org, inLanguage: 'en' },
    { '@type': page.schemaType ?? 'WebPage', '@id': url + '#webpage', url, name: page.title, description: page.description,
      isPartOf: site, publisher: org, inLanguage: 'en', breadcrumb: breadcrumbs,
      mainEntity: page.schemaType === 'FAQPage' ? faqSchemaQuestions(faqGroups) : undefined },
    ...(breadcrumbs ? [{ '@type': 'BreadcrumbList', ...breadcrumbs, itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: home },
      { '@type': 'ListItem', position: 2, name: page.title, item: url },
    ] }] : []),
  ] }
}

export function renderPage(page: PublicPage | null, images: SiteImages, origin: string, cssPath: string, verification?: string) {
  const url = page && new URL(page.path, origin).href
  const title = page?.path === '/' ? page.title : (page?.title ?? 'Page not found') + ' | ' + siteName
  const description = page?.description ?? 'Return to Top100 Africa Future Leaders or find the awardee signup page.'
  const shareImage = origin + '/og-home.png'
  return '<!doctype html>' + renderToStaticMarkup(<html lang="en"><head>
    <meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title><meta name="description" content={description} />
    <link rel="stylesheet" href={cssPath} /><link rel="icon" href="/favicon-32x32.png" type="image/png" />
    {page && url && <>
      <link rel="canonical" href={url} />
      <meta property="og:type" content="website" /><meta property="og:site_name" content={siteName} />
      <meta property="og:title" content={title} /><meta property="og:description" content={description} /><meta property="og:url" content={url} />
      <meta property="og:image" content={shareImage} /><meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" /><meta property="og:image:alt" content="Top100 Africa Future Leaders award presentation" />
      <meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content={title} /><meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={shareImage} /><meta name="twitter:image:alt" content="Top100 Africa Future Leaders award presentation" />
      {page.path === '/' && verification && <meta name="google-site-verification" content={verification} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema(page, origin)).replace(/</g, '\\u003c') }} />
    </>}
  </head><body>
    <a className="skip" href="#main">Skip to content</a><Header current={page?.path ?? ''} />
    <main className="wrap" id="main">{page ? page.content(images) : <section className="intro compact"><div>
      <h1>Page not found</h1><p className="lead">This address may have changed. You can return home or look up your awardee record.</p>
      <div className="actions"><Action href="/">Go to the homepage</Action><Action plain href="/signup">Awardee signup</Action></div>
    </div></section>}</main><Footer />
  </body></html>)
}
