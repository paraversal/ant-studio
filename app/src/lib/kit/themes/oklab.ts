// kit:themes@1.1.0 — library file, do not edit. Update with: kit update themes
export type Rgb = [number, number, number];

const linear = (value: number): number => {
	const channel = value / 255;
	return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
};

const byte = (value: number): number => {
	const channel = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
	return Math.round(Math.min(1, Math.max(0, channel)) * 255);
};

export function parseHex(hex: string): Rgb | null {
	const match = /^#([0-9a-f]{6})$/i.exec(hex);
	if (!match?.[1]) return null;
	const value = Number.parseInt(match[1], 16);
	return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function toOklab([r8, g8, b8]: Rgb): Rgb {
	const [r, g, b] = [linear(r8), linear(g8), linear(b8)];
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
	];
}

export function fromOklab([L, A, B]: Rgb): Rgb {
	const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
	const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
	const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
	return [
		byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
		byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
		byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
	];
}

/** A hex or computed `rgb()` / `rgba()` / `color(srgb …)` value. */
export function parseColour(value: string): Rgb | null {
	const hex = parseHex(value.trim());
	if (hex) return hex;
	const numbers = value.match(/-?[\d.]+(?:e-?\d+)?/gi)?.map(Number);
	if (!numbers || numbers.length < 3) return null;
	const scale = value.trim().startsWith('color(') ? 255 : 1;
	return [numbers[0]! * scale, numbers[1]! * scale, numbers[2]! * scale];
}

export function mixHex(from: string, to: string, t: number): string {
	if (t <= 0) return from.toLowerCase();
	if (t >= 1) return to.toLowerCase();
	const a = parseColour(from);
	const b = parseColour(to);
	if (!a || !b) return t < 0.5 ? from : to;
	const x = toOklab(a);
	const y = toOklab(b);
	const rgb = fromOklab([0, 1, 2].map((index) => x[index]! + (y[index]! - x[index]!) * t) as Rgb);
	return `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}
