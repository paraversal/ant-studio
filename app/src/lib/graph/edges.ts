export type Box = {
	x: number;
	y: number;
	width: number;
	height: number;
};

export type Point = {
	x: number;
	y: number;
};

export type RoutedCurve = {
	start: Point;
	cp1: Point;
	cp2: Point;
	end: Point;
	d: string;
	midX: number;
	midY: number;
};

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

/** Ray-cast from a box center toward `toward`, stopping `pad` pixels outside the border. */
export function boxAnchor(box: Box, toward: Point, pad = 2): Point {
	const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	const dx = toward.x - at.x;
	const dy = toward.y - at.y;
	const length = Math.hypot(dx, dy) || 1;
	const ux = dx / length;
	const uy = dy / length;
	const halfW = box.width / 2 + pad;
	const halfH = box.height / 2 + pad;
	const t = Math.min(
		Math.abs(ux) < 0.0001 ? Infinity : halfW / Math.abs(ux),
		Math.abs(uy) < 0.0001 ? Infinity : halfH / Math.abs(uy)
	);
	return { x: at.x + ux * t, y: at.y + uy * t };
}

/** Compute a smooth cubic Bezier curve between two node boxes without short-gap S-loop overshoot. */
export function routeEdge(fromBox: Box, toBox: Box, parallelOffset = 0): RoutedCurve {
	const cFrom = { x: fromBox.x + fromBox.width / 2, y: fromBox.y + fromBox.height / 2 };
	const cTo = { x: toBox.x + toBox.width / 2, y: toBox.y + toBox.height / 2 };
	const dx = cTo.x - cFrom.x;
	const dy = cTo.y - cFrom.y;
	const horizGap = toBox.x - (fromBox.x + fromBox.width);
	const vertGap = toBox.y - (fromBox.y + fromBox.height);
	const horizSpan = horizGap - 2 * Math.min(2, Math.max(0, horizGap) * 0.25);
	const vertSpan = vertGap - 2 * Math.min(2, Math.max(0, vertGap) * 0.25);

	let start: Point;
	let end: Point;
	let cp1: Point;
	let cp2: Point;

	if (
		horizGap > 2 &&
		(Math.abs(dy) <= 24 || (Math.abs(dx) >= Math.abs(dy) && horizSpan >= Math.abs(dy) * 0.25))
	) {
		const pad = Math.min(2, horizGap * 0.25);
		const startX = fromBox.x + fromBox.width + pad;
		const endX = toBox.x - pad;
		const span = endX - startX;
		const maxShift = Math.max(0, Math.min(fromBox.height, toBox.height) * 0.3);
		const shift = clamp(parallelOffset * 0.6, -maxShift, maxShift);

		const overlapTop = Math.max(fromBox.y, toBox.y);
		const overlapBottom = Math.min(fromBox.y + fromBox.height, toBox.y + toBox.height);
		const alignOverlap = span < 36 && overlapBottom - overlapTop >= 24;
		const overlapY = (overlapTop + overlapBottom) / 2;

		start = { x: startX, y: (alignOverlap ? overlapY : cFrom.y) + shift };
		end = { x: endX, y: (alignOverlap ? overlapY : cTo.y) + shift };
		const tension = Math.min(120, Math.max(1, span * 0.45));
		cp1 = { x: start.x + tension, y: start.y };
		cp2 = { x: end.x - tension, y: end.y };
	} else if (
		vertGap > 2 &&
		(Math.abs(dx) <= 24 || (Math.abs(dy) > Math.abs(dx) && vertSpan >= Math.abs(dx) * 0.25))
	) {
		const pad = Math.min(2, vertGap * 0.25);
		const startY = fromBox.y + fromBox.height + pad;
		const endY = toBox.y - pad;
		const span = endY - startY;
		const maxShift = Math.max(0, Math.min(fromBox.width, toBox.width) * 0.3);
		const shift = clamp(parallelOffset * 0.6, -maxShift, maxShift);

		const overlapLeft = Math.max(fromBox.x, toBox.x);
		const overlapRight = Math.min(fromBox.x + fromBox.width, toBox.x + toBox.width);
		const alignOverlap = span < 36 && overlapRight - overlapLeft >= 24;
		const overlapX = (overlapLeft + overlapRight) / 2;

		start = { x: (alignOverlap ? overlapX : cFrom.x) + shift, y: startY };
		end = { x: (alignOverlap ? overlapX : cTo.x) + shift, y: endY };
		const bow = Math.abs(dx) < 24 && span > 90 ? 28 : 0;
		const tensionY = Math.min(80, Math.max(1, span * 0.45));
		cp1 = { x: start.x + bow, y: start.y + tensionY };
		cp2 = { x: end.x + bow, y: end.y - tensionY };
	} else {
		start = boxAnchor(fromBox, cTo, 2);
		end = boxAnchor(toBox, cFrom, 2);
		if ((end.x - start.x) * dx + (end.y - start.y) * dy <= 0) {
			start = boxAnchor(fromBox, cTo, 0);
			end = boxAnchor(toBox, cFrom, 0);
			if ((end.x - start.x) * dx + (end.y - start.y) * dy <= 0) {
				start = cFrom;
				end = cTo;
			}
		}
		const chordX = end.x - start.x;
		const chordY = end.y - start.y;
		const len = Math.hypot(chordX, chordY) || 1;
		const nx = -chordY / len;
		const ny = chordX / len;
		const rawArc = (dx < -16 ? 26 : 0) + parallelOffset;
		const maxArc = len * 0.35;
		const arc = Math.abs(rawArc) > maxArc ? Math.sign(rawArc) * maxArc : rawArc;
		cp1 = { x: start.x + chordX * 0.3 + nx * arc, y: start.y + chordY * 0.3 + ny * arc };
		cp2 = { x: start.x + chordX * 0.7 + nx * arc, y: start.y + chordY * 0.7 + ny * arc };
	}

	return {
		start,
		cp1,
		cp2,
		end,
		d: `M ${start.x} ${start.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${end.x} ${end.y}`,
		midX: 0.125 * start.x + 0.375 * cp1.x + 0.375 * cp2.x + 0.125 * end.x,
		midY: 0.125 * start.y + 0.375 * cp1.y + 0.375 * cp2.y + 0.125 * end.y
	};
}
