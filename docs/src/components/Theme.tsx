import { useLayoutEffect, useState } from "react";
import { Icon } from "./Icon";

const options = [
  { mode: "light", label: "Light", icon: "sun" },
  { mode: "system", label: "System", icon: "monitor" },
  { mode: "dark", label: "Dark", icon: "moon" },
] as const;
type Mode = typeof options[number]["mode"];
const key = "foreign-views-theme";
const query = "(prefers-color-scheme: dark)";

export function Theme() {
  const [choice, setChoice] = useState<Mode>("system");
  useLayoutEffect(() => {
    function apply() {
      let mode: Mode = "system";
      try {
        const saved = localStorage.getItem(key);
        if (saved === "light" || saved === "dark") mode = saved;
      } catch { /* Local files may have no storage. */ }
      setChoice(mode);
    }
    apply();
    window.addEventListener("storage", apply);
    return () => window.removeEventListener("storage", apply);
  }, []);
  useLayoutEffect(() => {
    const media = matchMedia(query);
    function resolve() {
      document.documentElement.dataset.theme = choice === "system" ? media.matches ? "dark" : "light" : choice;
    }
    resolve();
    media.addEventListener("change", resolve);
    return () => media.removeEventListener("change", resolve);
  }, [choice]);

  return <div role="group" aria-label="Appearance" className="theme">
    {options.map(({ mode, label, icon }) =>
      <button key={mode} type="button" title={label} aria-label={label} aria-pressed={choice === mode}
        onClick={() => {
          setChoice(mode);
          try { localStorage.setItem(key, mode); } catch { /* Keep using the current tab. */ }
        }}>
        <Icon name={icon} />
      </button>)}
  </div>;
}
