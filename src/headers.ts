/** The caller's headers with one more set: a request that names its own
 * content type keeps the caller's auth and tracing headers rather than
 * replacing them. */
export function withHeader(
  headers: HeadersInit | undefined,
  name: string,
  value: string,
) {
  const merged = new Headers(headers)
  merged.set(name, value)
  return merged
}
