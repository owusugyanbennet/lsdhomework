import app from '../server/index.js'

export default function handler(request, response) {
  const routedPath = request.query?.__path
  if (typeof routedPath === 'string' && routedPath.startsWith('/api/')) {
    const originalUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`)
    originalUrl.pathname = routedPath
    originalUrl.searchParams.delete('__path')
    request.url = `${originalUrl.pathname}${originalUrl.search}`
  }
  return app(request, response)
}