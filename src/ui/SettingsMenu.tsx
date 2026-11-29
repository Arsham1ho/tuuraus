import { useEffect, useRef, useState } from "react";
import { useT, type Lang } from "../i18n.js";
import { Icon } from "./Icon.js";
import { Segmented } from "./Segmented.js";

/** One button in the header for the rarely used settings: language, theme, reset. */
export function SettingsMenu({ lang, setLang, theme, toggleTheme, onReset }: {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  onReset: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button type="button" className="btn ghost icon-btn" aria-haspopup="true" aria-expanded={open} aria-label={t.settings} title={t.settings} onClick={() => setOpen(!open)}>
        <Icon name="settings" size={18} />
      </button>
      {open && (
        <div className="menu-pop glass" role="group" aria-label={t.settings}>
          <div className="menu-row">
            <span>{t.language}</span>
            <Segmented ariaLabel="Kieli / Language" value={lang} onChange={setLang} options={[{ value: "fi", label: "FI" }, { value: "en", label: "EN" }]} />
          </div>
          <div className="menu-row">
            <span>{t.darkMode}</span>
            <button type="button" role="switch" aria-checked={theme === "dark"} aria-label={t.darkMode} className="switch" onClick={toggleTheme}><span /></button>
          </div>
          <button type="button" className="menu-item" onClick={() => { setOpen(false); onReset(); }}>{t.reset}</button>
        </div>
      )}
    </div>
  );
}
