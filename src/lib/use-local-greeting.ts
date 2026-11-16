import { useEffect, useState } from "react";
import { greetingLabel, greetingPeriodForHour, nextGreetingBoundary, type GreetingLanguage } from "@/lib/greeting";

/** Keeps the greeting correct across noon/18:00 and when a suspended tab regains focus. */
export function useLocalGreeting(lang: GreetingLanguage = "en"): string {
  const read = () => greetingPeriodForHour(new Date().getHours());
  const [period, setPeriod] = useState(read);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => setPeriod(read());
    const schedule = () => {
      update();
      const delay = Math.max(50, nextGreetingBoundary(new Date()).getTime() - Date.now() + 50);
      timer = setTimeout(schedule, delay);
    };
    const onReturn = () => { if (document.visibilityState === "visible") update(); };
    schedule();
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);

  return greetingLabel(period, lang);
}
