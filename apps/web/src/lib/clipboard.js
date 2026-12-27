/** Copies text. Resolves to false when the browser refuses or has no clipboard, so callers can say so. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
