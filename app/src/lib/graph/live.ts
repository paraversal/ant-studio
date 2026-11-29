/** One rule for the version poll and an app mutation: never overwrite typing. */
export type ReloadDecision = 'ignore' | 'reload' | 'prompt';

export function reloadDecision(
	lastVersion: number | null,
	nextVersion: number,
	dirty: boolean
): ReloadDecision {
	if (lastVersion === null || nextVersion === lastVersion) return 'ignore';
	return dirty ? 'prompt' : 'reload';
}
