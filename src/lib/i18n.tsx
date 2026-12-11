import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
export type Language = "en" | "ml";
const LanguageContext = createContext({ language: "en" as Language, setLanguage: (_: Language) => {}, t: (text: string) => text });
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLang] = useState<Language>("en");
  const [mlDict, setMlDict] = useState<Record<string, string> | null>(null);
  useEffect(() => { if (localStorage.getItem("bhaibiz.language") === "ml") setLang("ml"); }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    if (language === "ml") {
      if (!mlDict) {
        void import("./translations").then((mod) => setMlDict(mod.ml));
      }
      if (!document.getElementById("bb-ml-font")) {
        const link = document.createElement("link");
        link.id = "bb-ml-font";
        link.rel = "stylesheet";
        link.href = "https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;500;600;700&display=swap";
        document.head.appendChild(link);
      }
    }
  }, [language, mlDict]);
  const setLanguage = useCallback((value: Language) => { localStorage.setItem("bhaibiz.language", value); setLang(value); }, []);
  const t = useCallback((text: string) => (language === "ml" && mlDict ? mlDict[text] ?? text : text), [language, mlDict]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export const useLanguage = () => useContext(LanguageContext);
export const useT = () => useLanguage().t;