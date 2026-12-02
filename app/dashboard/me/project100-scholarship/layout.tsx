import type { ReactNode } from "react";
import { Project100DataProvider } from "../../_components/project100/impact-data";
import { Project100LanguageProvider } from "../../_components/project100/language";

export default function Project100Layout({ children }: { children: ReactNode }) {
  return (
    <Project100LanguageProvider>
      <Project100DataProvider>{children}</Project100DataProvider>
    </Project100LanguageProvider>
  );
}
