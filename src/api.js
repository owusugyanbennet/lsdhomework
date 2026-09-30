export async function api(path, options = {}) {
  const headers = new Headers(options.headers)
  let body = options.body

  if (body !== undefined && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(body)
  }

  const response = await fetch(path, {
    ...options,
    headers,
    body,
    credentials: 'same-origin',
  })
  const result = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error || 'The server could not complete this request.')
  return result
}