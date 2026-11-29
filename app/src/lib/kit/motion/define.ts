// kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion
export type Strength = 'regular' | 'playful' | 'big' | 'skip';

export type MotionIdea = {
	/** The app-facing name, e.g. `press`. */
	code: string;
	label: string;
	strengths: readonly Strength[];
	full: Strength;
	reduced: Strength;
};

export type MotionChoices = {
	ideas: Readonly<Record<string, MotionIdea>>;
	order: readonly string[];
};

type MotionInput = Record<
	string,
	{
		code: string;
		label: string;
		strengths?: readonly Strength[];
		full: Strength;
		reduced: Strength;
	}
>;

const DEFAULT_STRENGTHS: readonly Strength[] = ['regular', 'playful'];

/**
 * Validate and freeze an app's motion table. Called once by the owned
 * `src/lib/motion/choices.ts`; components only ever see the result through `level()`.
 */
export function defineMotion(input: MotionInput): MotionChoices {
	const ideas: Record<string, MotionIdea> = {};
	const order: string[] = [];
	const codes = new Set<string>();

	for (const [name, idea] of Object.entries(input)) {
		if (!name.trim()) throw new Error('motion: an idea needs a name');
		if (!idea.code.trim()) throw new Error(`motion: ${name} needs a code`);
		if (codes.has(idea.code)) throw new Error(`motion: duplicate code ${idea.code}`);
		codes.add(idea.code);
		const strengths = [...(idea.strengths ?? DEFAULT_STRENGTHS)];
		if (strengths.length === 0) throw new Error(`motion: ${name} needs a strength`);
		if (!strengths.includes(idea.full))
			throw new Error(`motion: ${name} full pick ${idea.full} is not a strength`);
		if (!strengths.includes(idea.reduced))
			throw new Error(`motion: ${name} reduced pick ${idea.reduced} is not a strength`);
		ideas[name] = {
			code: idea.code,
			label: idea.label,
			strengths,
			full: idea.full,
			reduced: idea.reduced
		};
		order.push(name);
	}
	if (order.length === 0) throw new Error('motion: the table is empty');

	return {
		ideas: Object.freeze(ideas),
		order: Object.freeze(order)
	};
}
