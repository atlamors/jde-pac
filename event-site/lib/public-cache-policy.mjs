// A stale value is useful only within a finite window after a successful read.
// An unavailable result is authoritative and never resurrects older content.
export const MAX_STALE_MS=300_000;
export function usableCachedContent(result,now=Date.now()){
  return !!result&&!result.unavailable&&!!result.content&&Number.isFinite(result.checkedAt)&&now>=result.checkedAt&&now-result.checkedAt<=MAX_STALE_MS;
}
