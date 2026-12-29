import { isDefinitiveFailure, timeout } from './fetchUtils.ts'

const RETRY_DELAYS_MS = [1000, 3000]
// bounded, since a view reports itself loading until the answer comes
const ATTEMPT_TIMEOUT_MS = 20_000

/**
 * Runs a request, asking again twice, at 1 s and 3 s, after a failure that may
 * pass: a 5xx, a rate limit, a dropped connection, or an attempt that ran past
 * 20 s. Any other 4xx, whose answer asking again cannot change, and the
 * caller's own abort are thrown at once. One dropped RCSB request would
 * otherwise leave a fusion construct mapped onto its partner, or a structure
 * list empty, for the whole session.
 */
export async function withRetries<T>(
  request: (signal: AbortSignal) => Promise<T>,
  caller?: AbortSignal | null,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const deadline = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS)
    try {
      return await request(
        caller ? AbortSignal.any([caller, deadline]) : deadline,
      )
    } catch (e) {
      const delay = RETRY_DELAYS_MS[attempt]
      if (delay === undefined || isDefinitiveFailure(e) || caller?.aborted) {
        throw e
      }
      await timeout(delay, caller ?? undefined)
    }
  }
}
