/** Which on-screen text is worth sending for translation: real words, not numbers, money, dates or IDs. */
export function shouldTranslate(s: string): boolean {
  const t = s.trim();
  if (t.length < 2 || t.length > 600) return false;
  if (!/[a-z]/i.test(t)) return false; // numbers, money, symbols
  if (/^[A-Z]{1,3}-?\d[\w-]*$/.test(t)) return false; // IDs like L-123, J-2207
  if (/^(https?:\/\/|www\.)\S+$/i.test(t) || /^\S+@\S+\.\S+$/.test(t)) return false; // links, emails
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(t)) return false; // dates
  return true;
}
