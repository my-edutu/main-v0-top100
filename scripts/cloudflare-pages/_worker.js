// Advanced-mode Pages Worker. The ASSETS binding is provided by Pages Direct Upload.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.protocol === 'http:') {
      url.protocol = 'https:'
      return Response.redirect(url.href, 308)
    }
    const response = await env.ASSETS.fetch(request)
    if (request.method !== 'GET' || !response.ok || !response.headers.get('Content-Type')?.includes('text/html')) {
      return response
    }
    // Social crawlers should fetch the card that shipped with this deployment.
    // Search canonicals still identify the editorial home of each page.
    return new HTMLRewriter().on('meta[property="og:image"], meta[name="twitter:image"]', {
      element(element) { element.setAttribute('content', url.origin + '/og-home.png') },
    }).transform(response)
  },
}
