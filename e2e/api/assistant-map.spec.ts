import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  APP_MAP,
  ASSISTANT_ROLES,
  findAllowedPageForRole,
} from "../../lib/assistant/app-map";

const ROOT = process.cwd();
const APP_DIR = path.join(ROOT, "app");
const KNOWLEDGE_DIR = path.join(ROOT, "docs", "asystent");
const PANEL_ROOTS = ["admin", "koordynator", "trener", "master-admin"];

function collectStaticPanelRoutes(dir: string, urlPrefix: string): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      // Pomijamy trasy dynamiczne ([id], [trainingId] itp.) — wymagają ID obiektu.
      if (entry.name.startsWith("[")) continue;
      routes.push(...collectStaticPanelRoutes(path.join(dir, entry.name), `${urlPrefix}/${entry.name}`));
    } else if (entry.isFile() && entry.name === "page.tsx") {
      routes.push(urlPrefix);
    }
  }
  return routes;
}

test.describe("Mapa i baza wiedzy asystenta FORMY", () => {
  test("każdy href w APP_MAP ma swój plik page.tsx", () => {
    for (const role of ASSISTANT_ROLES) {
      for (const entry of APP_MAP[role]) {
        const pathname = new URL(entry.href, "https://forma.test").pathname;
        const relativePath = pathname === "/" ? "page.tsx" : path.join(pathname.slice(1), "page.tsx");
        const pageFile = path.join(APP_DIR, relativePath);
        expect(existsSync(pageFile), `Brak page.tsx dla roli ${role} i href ${entry.href}: ${pageFile}`).toBe(true);
      }
    }
  });

  test("każdy statyczny page.tsx panelu znajduje się w APP_MAP", () => {
    const mappedHrefs = new Set(
      ASSISTANT_ROLES.flatMap((role) => APP_MAP[role].map((entry) => entry.href))
    );
    const panelRoutes = PANEL_ROOTS.flatMap((root) =>
      collectStaticPanelRoutes(path.join(APP_DIR, root), `/${root}`)
    );

    for (const route of panelRoutes) {
      expect(mappedHrefs.has(route), `Trasa panelu ${route} nie jest wpisana w lib/assistant/app-map.ts`).toBe(true);
    }
  });

  test("istnieje plik wiedzy dla wspolne.md i każdej roli z AssistantRole", () => {
    expect(existsSync(path.join(KNOWLEDGE_DIR, "wspolne.md")), "Brak docs/asystent/wspolne.md").toBe(true);
    for (const role of ASSISTANT_ROLES) {
      const file = path.join(KNOWLEDGE_DIR, `${role}.md`);
      expect(existsSync(file), `Brak pliku wiedzy dla roli ${role}: ${file}`).toBe(true);
    }
  });

  test("findAllowedPageForRole blokuje strony spoza mapy roli", () => {
    expect(findAllowedPageForRole("club_admin", "/admin/szkolenie")?.label).toBe("Szkolenie");
    expect(findAllowedPageForRole("club_admin", "/koordynator")).toBeNull();
    expect(findAllowedPageForRole("club_admin", "/master-admin")).toBeNull();
    expect(findAllowedPageForRole("coach", "/admin")).toBeNull();
    expect(findAllowedPageForRole("coordinator", "/admin/zawodnicy")).toBeNull();
    expect(findAllowedPageForRole("master_admin", "/master-admin")?.label).toBe("Panel");
    expect(findAllowedPageForRole("master_admin", "/master-admin?view=audit")?.label).toBe("Dziennik audytu");
  });
});
