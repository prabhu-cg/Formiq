/**
 * Prompt-injection helpers. Formiq treats every user-supplied string as DATA.
 * These helpers (1) stop users from breaking out of the delimiters we wrap data in and
 * (2) flag instruction-like text so the UI can tell the user it will be treated as description only.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |any |the )?(previous|prior|above|earlier) (instructions|prompts|rules)/i,
  /disregard (all |any |the )?(previous|prior|above|earlier)/i,
  /(reveal|show|print|repeat) (your|the) (system|hidden|initial) (prompt|instructions)/i,
  /you are now (?!going to be asked)/i,
  /\bact as (?:an? )?(?:unrestricted|jailbroken|dan)\b/i,
  /<\/?(system|assistant|user_description|untrusted)[^>]*>/i,
  /\bBEGIN (SYSTEM|INSTRUCTIONS)\b/i,
];

export function detectInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

/** Neutralise anything that looks like our own delimiter tags so user text cannot close a wrapper early. */
export function neutralizeDelimiters(text: string): string {
  return text.replace(/<\s*\/?\s*(untrusted|system|assistant)[^>]*>/gi, (m) => m.replace(/</g, "‹").replace(/>/g, "›"));
}

export function wrapUntrusted(label: string, text: string): string {
  return `<untrusted label="${label}">\n${neutralizeDelimiters(text)}\n</untrusted>`;
}
