// In-memory tracking only. No client answers or files are persisted here.
const pending = new Map<symbol, string>()

export function setPendingClientUploads(
  tracker: symbol,
  root: string,
  active: boolean,
) {
  if (active) pending.set(tracker, root)
  else pending.delete(tracker)
}

export function clearPendingClientUploads(tracker: symbol) {
  pending.delete(tracker)
}

export function hasPendingClientUploads(root: string) {
  return [...pending.values()].includes(root)
}
