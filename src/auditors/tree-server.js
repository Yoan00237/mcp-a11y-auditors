import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { chromium } from "playwright";
import { auditKeyboard } from "./keyboard-tool.js";

const MODE_DESCRIPTIONS = {
  tab: "Navegación secuencial con Tab — orden real del accessibility tree",
  headings: "Navegación por headings — tecla H en NVDA, Rotor en VoiceOver",
  landmarks: "Navegación por landmarks — Rotor VoiceOver / tecla D NVDA / tecla R Narrator",
  forms: "Modo formulario — NVDA Forms Mode / VoiceOver Forms",
};

// ── Parsea el ariaSnapshot string a nodos estructurados ──────────────────────
// ariaSnapshot devuelve YAML-like: "- role \"name\"\n  - child..."
function parseAriaSnapshot(text) {
  const lines = text.split("\n");
  const nodes = [];
  for (const line of lines) {
    const indent = line.search(/\S/);
    const content = line.trim();
    if (!content || content.startsWith("#")) continue;
    // Match: - role "name" or - role or - text: value
    const m = content.match(/^-\s+(\w[\w-]*)\s*(?:"([^"]*)")?(?:\s*\[level=(\d+)\])?/);
    if (m) {
      nodes.push({
        indent,
        role: m[1] || "",
        name: m[2] || "",
        level: m[3] ? parseInt(m[3]) : null,
        hasName: !!(m[2] && m[2].trim()),
        raw: content,
      });
    }
  }
  return nodes;
}

// ── Filtra nodos por modo de navegación ──────────────────────────────────────
const ROLE_FILTERS = {
  tab: new Set(["button","link","textbox","checkbox","radio","combobox","listbox","slider","spinbutton","switch","menuitem","tab"]),
  headings: new Set(["heading"]),
  landmarks: new Set(["main","navigation","banner","contentinfo","complementary","search","form","region"]),
  forms: new Set(["textbox","combobox","checkbox","radio","listbox","button","spinbutton","switch"]),
};

// ── Construye el anuncio como lo haría un SR ──────────────────────────────────
function buildAnnouncement(node) {
  const { role, name, level, hasName } = node;
  const displayName = hasName ? `"${name}"` : "(sin nombre)";
  if (role === "heading") return `${displayName} — encabezado nivel ${level || "?"}`;
  if (role === "textbox") return hasName ? `${displayName} — editar texto` : "editar texto (sin etiqueta)";
  if (role === "button") return hasName ? `${displayName} — botón` : "botón (sin nombre)";
  if (role === "link") return hasName ? `${displayName} — enlace` : "enlace (sin nombre)";
  if (role === "checkbox") return `${displayName} — casilla`;
  if (["main","navigation","banner","contentinfo"].includes(role)) return `región: ${role}${name ? ` "${name}"` : ""}`;
  return `${displayName} — ${role}`;
}

export async function startTreeServer() {
  const server = new McpServer({ name: "mcp-a11y-tree", version: "4.0.0" });

  // ─── audit_url ───────────────────────────────────────────────────────────────
  server.tool("audit_url",
    { url: z.string(), waitMs: z.number().optional().default(2000) },
    async ({ url, waitMs }) => {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(waitMs);

        const issues = [];

        const lang = await page.evaluate(() => document.documentElement.getAttribute("lang"));
        if (!lang) issues.push({ sc: "3.1.1", impact: "critical", description: "Página sin lang — SR usará idioma del sistema", fix: 'Agrega lang="es" al <html>.' });

        const title = await page.title();
        if (!title?.trim()) issues.push({ sc: "2.4.2", impact: "serious", description: "Página sin título", fix: "Agrega <title> descriptivo." });

        // ── Lee el ariaSnapshot REAL ─────────────────────────────────────────
        // Esto es lo que consume el SR — nombres computados por el browser
        let ariaText = "";
        try { ariaText = await page.locator("body").ariaSnapshot({ timeout: 5000 }); } catch(_) {}
        const ariaNodes = parseAriaSnapshot(ariaText);

        // Imágenes sin nombre en el accessibility tree
        const imgsWithoutName = ariaNodes.filter(n => n.role === "img" && !n.hasName);
        imgsWithoutName.forEach(() => issues.push({
          sc: "1.1.1", impact: "critical",
          description: "Imagen sin nombre en el accessibility tree (alt faltante o vacío)",
          fix: "Agrega alt descriptivo. alt='' para decorativas.",
        }));

        // Links sin nombre
        const linksWithoutName = ariaNodes.filter(n => n.role === "link" && !n.hasName);
        linksWithoutName.forEach(() => issues.push({
          sc: "2.4.4", impact: "serious",
          description: "Enlace sin nombre en el accessibility tree real",
          fix: "Agrega texto visible o aria-label al enlace.",
        }));

        // Botones sin nombre
        const btnsWithoutName = ariaNodes.filter(n => n.role === "button" && !n.hasName);
        btnsWithoutName.forEach(() => issues.push({
          sc: "4.1.2", impact: "critical",
          description: "Botón sin nombre en el accessibility tree real",
          fix: "Agrega aria-label o texto visible al botón.",
        }));

        // Inputs sin nombre (nombre computado por el browser — label for/aria-label/etc)
        const inputsWithoutName = ariaNodes.filter(n => n.role === "textbox" && !n.hasName);
        inputsWithoutName.forEach(() => issues.push({
          sc: "3.3.2", impact: "critical",
          description: "Campo de texto sin nombre en el accessibility tree real — el SR solo anuncia 'editar texto'",
          fix: "Agrega <label for='id'> asociado, aria-label o aria-labelledby.",
        }));

        // Headings
        const headings = ariaNodes.filter(n => n.role === "heading");
        for (let i = 1; i < headings.length; i++) {
          const prev = headings[i-1].level, curr = headings[i].level;
          if (prev && curr && curr - prev > 1) {
            issues.push({ sc: "2.4.6", impact: "moderate", description: `Salto de heading h${prev} → h${curr}: "${headings[i].name}"`, fix: "No saltes niveles de heading." });
          }
        }

        // Landmarks
        const landmarks = ariaNodes.filter(n => ROLE_FILTERS.landmarks.has(n.role)).map(n => n.role);
        if (!landmarks.includes("main")) issues.push({ sc: "2.4.1", impact: "serious", description: "Sin landmark <main> en el accessibility tree", fix: "Agrega <main> o role='main'." });
        if (!landmarks.includes("navigation")) issues.push({ sc: "2.4.1", impact: "moderate", description: "Sin landmark <nav> en el accessibility tree", fix: "Agrega <nav> o role='navigation'." });

        // Foco visible
        const hasOutlineNone = await page.evaluate(() => {
          try {
            return Array.from(document.styleSheets).some(ss =>
              Array.from(ss.cssRules || []).some(r => {
                const t = r.cssText || "";
                return t.includes("outline: none") || t.includes("outline:none") || t.includes("outline: 0") || t.includes("outline:0");
              })
            );
          } catch { return false; }
        });
        if (hasOutlineNone) issues.push({ sc: "2.4.7", impact: "serious", description: "CSS global con outline:none — foco invisible", fix: "*:focus-visible { outline: 2px solid #005fcc; outline-offset: 2px; }" });

        const score = Math.max(0, Math.round(100 - issues.length * 4));
        return { content: [{ type: "text", text: JSON.stringify({
          auditor: "Accessibility Tree Auditor v4 — Playwright/Chromium real",
          note: "Nombres computados por el browser con accname-1.1. Igual a lo que ve el SR.",
          url, title, lang: lang || "FALTA", score,
          page_info: {
            headings: headings.map(h => `h${h.level}: "${h.name}"`),
            landmarks,
            images_without_name: imgsWithoutName.length,
            links_without_name: linksWithoutName.length,
            buttons_without_name: btnsWithoutName.length,
            inputs_without_name: inputsWithoutName.length,
          },
          summary: { total: issues.length, critical: issues.filter(i=>i.impact==="critical").length, serious: issues.filter(i=>i.impact==="serious").length, moderate: issues.filter(i=>i.impact==="moderate").length },
          issues,
          aria_snapshot_preview: ariaText?.slice(0, 800) || "No disponible",
        }, null, 2) }] };
      } finally { if (browser) await browser.close(); }
    }
  );

  // ─── audit_keyboard ──────────────────────────────────────────────────────────
  server.tool("audit_keyboard",
    { url: z.string(), waitMs: z.number().optional().default(2000) },
    async ({ url, waitMs }) => {
      const result = await auditKeyboard(url, waitMs);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  // ─── simulate_sr_navigation — CORREGIDO ─────────────────────────────────────
  // ANTES: page.evaluate() con querySelector → leía el DOM, nombres incompletos
  // AHORA: page.locator().ariaSnapshot() → lee el accessibility tree real
  server.tool("simulate_sr_navigation",
    {
      url: z.string().describe("URL a simular"),
      mode: z.enum(["tab","headings","landmarks","forms"]),
      waitMs: z.number().optional().default(2000),
    },
    async ({ url, mode, waitMs }) => {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(waitMs);

        // ── Lee el accessibility tree REAL via ariaSnapshot ──────────────────
        // CORRECCIÓN: ariaSnapshot usa el mismo árbol que consume el SR
        // Los nombres están computados por el browser con accname-1.1
        // NO es el DOM crudo — es el nombre final que escucha el usuario
        let ariaText = "";
        try { ariaText = await page.locator("body").ariaSnapshot({ timeout: 5000 }); } catch(_) {}

        const allNodes = parseAriaSnapshot(ariaText);
        const filter = ROLE_FILTERS[mode];
        const sequence = allNodes
          .filter(n => filter.has(n.role))
          .map(node => ({
            role: node.level ? `heading h${node.level}` : node.role,
            name: node.name || "(sin nombre)",
            level: node.level,
            announcement: buildAnnouncement(node),
            hasName: node.hasName,
            problem: !node.hasName,
            problem_detail: !node.hasName
              ? `⚠ ${node.role} sin nombre accesible — el SR anunciaría solo "${node.role}"`
              : null,
          }));

        const problems = sequence.filter(s => s.problem);

        // Warnings adicionales para headings
        const warnings = [];
        if (mode === "headings") {
          const h1s = sequence.filter(s => s.level === 1);
          if (h1s.length > 1) warnings.push(`⚠ ${h1s.length}× h1 — solo debería haber uno por página`);
          for (let i = 1; i < sequence.length; i++) {
            const p = sequence[i-1].level, c = sequence[i].level;
            if (p && c && c - p > 1) warnings.push(`⚠ Salto h${p} → h${c}: "${sequence[i].name}"`);
          }
        }
        if (mode === "landmarks" && sequence.length === 0) {
          warnings.push("⚠ Sin landmarks detectados — VoiceOver Rotor y NVDA tecla D no pueden navegar por secciones");
        }

        return { content: [{ type: "text", text: JSON.stringify({
          auditor: "SR Navigation Simulator v4 — Accessibility Tree REAL",
          note: "CORREGIDO: usa ariaSnapshot() — mismo árbol que consume el SR. Nombres computados por el browser, no el DOM.",
          url, mode,
          description: MODE_DESCRIPTIONS[mode],
          total_stops: sequence.length,
          problems_found: problems.length,
          warnings,
          navigation_sequence: sequence.slice(0, 60),
          problems,
        }, null, 2) }] };
      } finally { if (browser) await browser.close(); }
    }
  );

  // ─── snapshot_tree ───────────────────────────────────────────────────────────
  server.tool("snapshot_tree",
    {
      url: z.string(),
      filter_role: z.string().optional().describe("Filtrar por rol: button, heading, textbox, img, link..."),
    },
    async ({ url, filter_role }) => {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });

        let ariaText = "";
        try { ariaText = await page.locator("body").ariaSnapshot({ timeout: 5000 }); } catch(_) {}

        const nodes = parseAriaSnapshot(ariaText);
        const filtered = filter_role ? nodes.filter(n => n.role === filter_role) : nodes.slice(0, 200);

        return { content: [{ type: "text", text: JSON.stringify({
          auditor: "Accessibility Tree Snapshot v4 — Playwright/Chromium real",
          note: "Árbol computado por el browser. Nombres calculados con accname-1.1.",
          url, filter: filter_role || "todos", total_nodes: filtered.length,
          tree: filtered,
          aria_snapshot_raw: ariaText?.slice(0, 3000),
        }, null, 2) }] };
      } finally { if (browser) await browser.close(); }
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("✓ Accessibility Tree Auditor v4 (ariaSnapshot — bug corregido) running\n");
}
