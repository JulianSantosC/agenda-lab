// Reachable sums let us choose the oldest viable group without skipping an older
// request merely because a smaller group would be easier to assemble.
export function firstWaitlistGroup<Entry extends { attendees: number }>(entries: Entry[], minimum: number, capacity: number) {
  if (capacity < minimum) return [];
  const mask = (1n << BigInt(capacity + 1)) - 1n;
  const remaining = new Array<bigint>(entries.length + 1);
  remaining[entries.length] = 1n;
  for (let index = entries.length - 1; index >= 0; index--) {
    remaining[index] = (remaining[index + 1] | (remaining[index + 1] << BigInt(entries[index].attendees))) & mask;
  }
  const selected: Entry[] = [];
  let total = 0;
  for (const [index, entry] of entries.entries()) {
    const next = total + entry.attendees;
    if (next > capacity) continue;
    const needed = Math.max(0, minimum - next);
    const limit = (1n << BigInt(capacity - next - needed + 1)) - 1n;
    if (((remaining[index + 1] >> BigInt(needed)) & limit) === 0n) continue;
    selected.push(entry);
    total = next;
    if (total >= minimum) return selected;
  }
  return [];
}
