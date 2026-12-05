export const PASSAGES = 10;
export const MIN_WORDS = 150;
export const MAX_WORDS = 250;

export function words(text) {
  return text.match(/\S+/gu) ?? [];
}

export function validate(passages) {
  if (!Array.isArray(passages) || passages.length !== PASSAGES) return 'Enter exactly 10 passages.';
  for (const [index, passage] of passages.entries()) {
    if (typeof passage !== 'string' || passage.length > 20000)
      return `Passage ${index + 1} must be text under 20,001 characters.`;
    const count = words(passage).length;
    if (count < MIN_WORDS || count > MAX_WORDS)
      return `Passage ${index + 1} has ${count} words. Enter 150–250 words.`;
  }
  return null;
}

export function limitAnalysis(text) {
  return words(text).slice(0, 100).join(' ');
}
