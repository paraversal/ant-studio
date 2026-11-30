import { describe, expect, it } from 'vitest';
import { routeEdge } from './edges';

describe('routeEdge', () => {
	it('keeps close vertical arrows monotonic without S-looping backwards', () => {
		// Reproduces two stacked cards inside a Phase Pane (PANE_ROW_GAP = 18) with different widths.
		const top = { x: 12, y: 38, width: 150, height: 63 };
		const bottom = { x: 12, y: 119, width: 164, height: 63 };

		const curve = routeEdge(top, bottom);

		expect(curve.start.y).toBeLessThan(curve.cp1.y);
		expect(curve.cp1.y).toBeLessThan(curve.cp2.y);
		expect(curve.cp2.y).toBeLessThan(curve.end.y);
		// Control points stay strictly inside the gap between the cards, and close stacked cards align straight.
		expect(curve.cp1.y).toBeLessThanOrEqual(bottom.y);
		expect(curve.cp2.y).toBeGreaterThanOrEqual(top.y + top.height);
		expect(curve.start.x).toBe(curve.end.x);
	});

	it('uses diagonal anchor routing instead of tight horizontal elbows on steep drops', () => {
		const lowerLeft = { x: 0, y: 300, width: 150, height: 64 };
		const upperRight = { x: 190, y: 60, width: 166, height: 80 };

		const curve = routeEdge(lowerLeft, upperRight);
		// Should enter smoothly along the diagonal chord rather than forcing a horizontal end tangent.
		const endTangentY = curve.end.y - curve.cp2.y;
		expect(endTangentY).toBeLessThan(-10);
	});

	it('keeps tight column-gap vertical arrows (10px gap) non-inverted', () => {
		const top = { x: 0, y: 0, width: 120, height: 63 };
		const bottom = { x: 0, y: 73, width: 160, height: 63 };

		const curve = routeEdge(top, bottom);

		expect(curve.start.y).toBeLessThan(curve.cp1.y);
		expect(curve.cp1.y).toBeLessThan(curve.cp2.y);
		expect(curve.cp2.y).toBeLessThan(curve.end.y);
		expect(curve.start.x).toBe(curve.end.x);
	});

	it('keeps close horizontal arrows monotonic without S-looping backwards', () => {
		const left = { x: 0, y: 0, width: 140, height: 64 };
		const right = { x: 156, y: 6, width: 140, height: 64 };

		const curve = routeEdge(left, right);

		expect(curve.start.x).toBeLessThan(curve.cp1.x);
		expect(curve.cp1.x).toBeLessThan(curve.cp2.x);
		expect(curve.cp2.x).toBeLessThan(curve.end.x);
		expect(curve.cp1.x).toBeLessThanOrEqual(right.x);
		expect(curve.cp2.x).toBeGreaterThanOrEqual(left.x + left.width);
	});

	it('separates close parallel edges laterally without twisting arrowheads', () => {
		const top = { x: 0, y: 0, width: 140, height: 63 };
		const bottom = { x: 0, y: 81, width: 140, height: 63 };

		const first = routeEdge(top, bottom, -12);
		const second = routeEdge(top, bottom, 12);

		expect(first.start.x).toBeLessThan(second.start.x);
		expect(first.end.x).toBe(first.cp2.x);
		expect(second.end.x).toBe(second.cp2.x);
		expect(first.cp2.y).toBeLessThan(first.end.y);
	});

	it('bounds back-edge arc on short chords and avoids inverted overlapping anchors', () => {
		const right = { x: 148, y: 0, width: 140, height: 64 };
		const left = { x: 0, y: 0, width: 140, height: 64 };

		const shortBack = routeEdge(right, left);
		const chordLen = Math.hypot(
			shortBack.end.x - shortBack.start.x,
			shortBack.end.y - shortBack.start.y
		);
		expect(chordLen).toBeGreaterThan(0);

		const overlappingA = { x: 0, y: 0, width: 140, height: 64 };
		const overlappingB = { x: 100, y: 10, width: 140, height: 64 };
		const overlapCurve = routeEdge(overlappingA, overlappingB);
		expect(overlapCurve.end.x).toBeGreaterThan(overlapCurve.start.x);
	});
});
