export type GreetingPeriod = "morning" | "afternoon" | "evening";
export type GreetingLanguage = "en" | "es";

/** Browser-local greeting periods: morning before noon, afternoon through 17:59, evening from 18:00. */
export function greetingPeriodForHour(hour: number): GreetingPeriod {
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) throw new RangeError("Hour must be between 0 and 23");
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export function greetingLabel(period: GreetingPeriod, lang: GreetingLanguage = "en"): string {
  if (lang === "es") return period === "morning" ? "Buenos días" : period === "afternoon" ? "Buenas tardes" : "Buenas noches";
  return period === "morning" ? "Good morning" : period === "afternoon" ? "Good afternoon" : "Good evening";
}

export function nextGreetingBoundary(now: Date): Date {
  const next = new Date(now);
  next.setHours(now.getHours() < 12 ? 12 : now.getHours() < 18 ? 18 : 24, 0, 0, 0);
  return next;
}
