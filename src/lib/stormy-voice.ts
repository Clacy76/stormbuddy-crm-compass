/** Stormy's speaking voice and language. Per-user browser preference; the server re-checks against these lists. */
export const STORMY_VOICES = [
  { id: "marin", label: "Marin", style: "Female · warm (default)" },
  { id: "coral", label: "Coral", style: "Female · bright" },
  { id: "shimmer", label: "Shimmer", style: "Female · soft" },
  { id: "cedar", label: "Cedar", style: "Male · calm" },
  { id: "ash", label: "Ash", style: "Male · clear" },
  { id: "echo", label: "Echo", style: "Male · deep" },
  { id: "verse", label: "Verse", style: "Male · expressive" },
  { id: "sage", label: "Sage", style: "Neutral · even" },
] as const;

export const STORMY_LANGUAGES = [
  { id: "en", label: "English", prompt: "" },
  { id: "es", label: "Español (Spanish)", prompt: "Always speak and reply in Spanish (Latin American), even if the user speaks English, unless they ask you to switch. Keep names, addresses and numbers accurate." },
  { id: "auto", label: "Match the speaker", prompt: "Reply in the same language the user is speaking (for example English or Spanish)." },
] as const;

export type StormyVoiceId = (typeof STORMY_VOICES)[number]["id"];
export type StormyLanguageId = (typeof STORMY_LANGUAGES)[number]["id"];
export const VOICE_PREF_KEY = "stormy-voice-pref";

export function resolveVoice(v: unknown): StormyVoiceId {
  return STORMY_VOICES.find((x) => x.id === v)?.id ?? "marin";
}
export function resolveLanguage(l: unknown): StormyLanguageId {
  return STORMY_LANGUAGES.find((x) => x.id === l)?.id ?? "en";
}
export function languageInstruction(l: unknown): string {
  return STORMY_LANGUAGES.find((x) => x.id === resolveLanguage(l))!.prompt;
}
export function readVoicePref(): { voice: StormyVoiceId; language: StormyLanguageId } {
  try {
    const p = JSON.parse(localStorage.getItem(VOICE_PREF_KEY) ?? "{}");
    return { voice: resolveVoice(p.voice), language: resolveLanguage(p.language) };
  } catch { return { voice: "marin", language: "en" }; }
}
