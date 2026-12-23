// Limit the mesh instances and collision samples, independent of the actual population.
export const CROWD_SAMPLE_LIMIT = 96
export function sampleCount(count: bigint) {
  return count >= BigInt(CROWD_SAMPLE_LIMIT) ? CROWD_SAMPLE_LIMIT : Number(count)
}
