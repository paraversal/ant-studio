// kit:desktop@1.1.0 — library file, do not edit. Update with: kit update desktop
/** Write text to the clipboard, with a selection fallback for older webviews. */
export async function copyText(text: string): Promise<void> {
	if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(text);
		return;
	}
	if (typeof document === 'undefined') throw new Error('The clipboard is not available.');
	const area = document.createElement('textarea');
	area.value = text;
	area.setAttribute('readonly', 'true');
	area.style.cssText = 'position:fixed;left:-1000px;top:0;opacity:0';
	document.body.append(area);
	area.select();
	const copied = document.execCommand('copy');
	area.remove();
	if (!copied) throw new Error('The clipboard is not available.');
}

export async function readText(): Promise<string> {
	if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
		throw new Error('The clipboard is not available.');
	}
	return navigator.clipboard.readText();
}
