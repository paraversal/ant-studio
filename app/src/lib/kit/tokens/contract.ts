// kit:tokens@1.0.0 — library file, do not edit. Update with: kit update tokens
export type TokenKind =
	| 'color'
	| 'font'
	| 'weight'
	| 'size'
	| 'line-height'
	| 'space'
	| 'radius'
	| 'line'
	| 'shadow'
	| 'duration'
	| 'easing'
	| 'layout';

export type TokenDefinition = {
	name: string;
	kind: TokenKind;
	doc: string;
};

export const tokens: readonly TokenDefinition[] = [
	{ name: '--color-bg', kind: 'color', doc: 'window and page background' },
	{ name: '--color-bg-inset', kind: 'color', doc: 'wells, sidebars, code blocks' },
	{ name: '--color-surface', kind: 'color', doc: 'cards and panels' },
	{ name: '--color-surface-raised', kind: 'color', doc: 'menus, popovers, toasts, hovered rows' },
	{ name: '--color-border', kind: 'color', doc: 'dividers and outlines' },
	{ name: '--color-selection', kind: 'color', doc: 'selected text and selected row background' },
	{ name: '--color-fg', kind: 'color', doc: 'body text' },
	{ name: '--color-fg-muted', kind: 'color', doc: 'labels and secondary values' },
	{
		name: '--color-fg-subtle',
		kind: 'color',
		doc: 'placeholders and disabled text, never body copy'
	},
	{
		name: '--color-accent',
		kind: 'color',
		doc: 'the one selected or active thing, and the primary action'
	},
	{ name: '--color-on-accent', kind: 'color', doc: 'text and icons drawn on an accent fill' },
	{ name: '--color-link', kind: 'color', doc: 'hyperlinks' },
	{ name: '--color-info', kind: 'color', doc: 'informational results and status' },
	{ name: '--color-success', kind: 'color', doc: 'successful results and status' },
	{ name: '--color-warning', kind: 'color', doc: 'warnings and status' },
	{ name: '--color-error', kind: 'color', doc: 'errors and destructive status' },
	{ name: '--color-field', kind: 'color', doc: 'input fill' },
	{ name: '--color-series-1', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-2', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-3', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-4', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-5', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-6', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-7', kind: 'color', doc: 'data fill, never text' },
	{ name: '--color-series-8', kind: 'color', doc: 'data fill, never text' },
	{ name: '--font-ui', kind: 'font', doc: 'the one self-hosted typeface' },
	{ name: '--weight-regular', kind: 'weight', doc: 'body weight' },
	{ name: '--weight-strong', kind: 'weight', doc: 'labels and emphasis' },
	{ name: '--text-xs', kind: 'size', doc: 'labels, metadata and dense controls' },
	{ name: '--text-sm', kind: 'size', doc: 'body text and controls' },
	{ name: '--text-md', kind: 'size', doc: 'lead paragraphs and larger controls' },
	{ name: '--text-lg', kind: 'size', doc: 'section headings' },
	{ name: '--text-xl', kind: 'size', doc: 'page titles' },
	{ name: '--text-2xl', kind: 'size', doc: 'the one display number or title' },
	{ name: '--leading-tight', kind: 'line-height', doc: 'headings and single-line labels' },
	{ name: '--leading-body', kind: 'line-height', doc: 'body copy' },
	{ name: '--space-1', kind: 'space', doc: '4 px: hairline gaps' },
	{ name: '--space-2', kind: 'space', doc: '8 px: label to field' },
	{ name: '--space-3', kind: 'space', doc: '12 px: inside a control' },
	{ name: '--space-4', kind: 'space', doc: '16 px: between fields' },
	{ name: '--space-5', kind: 'space', doc: '20 px: section padding' },
	{ name: '--space-6', kind: 'space', doc: '24 px: between groups' },
	{ name: '--space-8', kind: 'space', doc: '32 px: section breaks' },
	{ name: '--space-10', kind: 'space', doc: '40 px: page gutters' },
	{ name: '--space-12', kind: 'space', doc: '48 px: large section breaks' },
	{ name: '--space-16', kind: 'space', doc: '64 px: the largest gap' },
	{ name: '--radius-s', kind: 'radius', doc: 'small marks and tags' },
	{ name: '--radius-m', kind: 'radius', doc: 'rows and small panels' },
	{ name: '--radius-l', kind: 'radius', doc: 'panels and sheets' },
	{ name: '--radius-field', kind: 'radius', doc: 'inputs and buttons' },
	{ name: '--radius-pill', kind: 'radius', doc: 'pills and round controls' },
	{ name: '--line', kind: 'line', doc: 'one-pixel rule' },
	{ name: '--focus-width', kind: 'line', doc: 'focus ring width' },
	{
		name: '--shadow-over-image',
		kind: 'shadow',
		doc: 'shadow for text over an image; never for cards'
	},
	{ name: '--motion-instant', kind: 'duration', doc: 'presses and small state changes' },
	{ name: '--motion-quick', kind: 'duration', doc: 'fades and small arrivals' },
	{ name: '--motion-normal', kind: 'duration', doc: 'panels, rows and pages' },
	{ name: '--motion-slow', kind: 'duration', doc: 'bars, stamps and the big moments' },
	{ name: '--ease-out', kind: 'easing', doc: 'things arriving' },
	{ name: '--ease-in', kind: 'easing', doc: 'things leaving' },
	{ name: '--spring-soft', kind: 'easing', doc: 'pills, panels and receipts' },
	{ name: '--spring-bouncy', kind: 'easing', doc: 'presses, checks and stamps' },
	{ name: '--sidebar-width', kind: 'layout', doc: 'the shell sidebar' },
	{ name: '--panel-width', kind: 'layout', doc: 'the right-hand panel' },
	{ name: '--content-padding', kind: 'layout', doc: 'the main content gutter' }
];

export const colorTokens = tokens.filter((token) => token.kind === 'color');
