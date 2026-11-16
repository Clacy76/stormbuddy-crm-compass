import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { setThemeMode, subscribeAppearance } from "@/lib/appearance";

const STORAGE_KEY = "stormbuddy-theme";
const THEME_ATTR = "data-theme";

/**
 * Applies the visitor's stored theme before first paint.
 * Uses a data attribute rather than a class so React never owns the attribute and
 * hydration does not report a mismatch.
 */
export const themeBootstrap = `try{var t=localStorage.getItem("${STORAGE_KEY}");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.setAttribute("${THEME_ATTR}",d?"dark":"light");}catch(e){}`;

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const read = () => setDark(document.documentElement.getAttribute(THEME_ATTR) === "dark");
    read();
    return subscribeAppearance(read);
  }, []);

  const toggle = () => setThemeMode(dark ? "light" : "dark");

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={className}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
