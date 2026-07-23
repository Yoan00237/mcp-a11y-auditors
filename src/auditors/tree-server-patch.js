import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { chromium } from "playwright";
import { auditKeyboard } from "./keyboard-tool.js";

export async function startTreeServer() {
  const server = new McpServer({ name: "mcp-a11y-tree", version: "3.0.0" });

  server.tool("audit_url",
    { url: z.string(), waitMs: z.number().optional().default(2000) },
    async ({ url, waitMs }) => {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: "networkidle" });
        await page.waitForTimeout(waitMs);
        const issues = [];
        const lang = await page.evaluate(() => document.documentElement.getAttribute("lang"));
        if (!lang) issues.push({ sc: "3.1.1", impact: "critical", description: "Página sin lang — SR usará idioma del sistema", fix: 'Agrega lang="es" al <html>.' });
        const title = await page.title();
        if (!title?.trim()) issues.push({ sc: "2.4.2", impact: "serious", description: "Página sin título", fix: "Agrega <title> descriptivo." });
        const imgIssues = await page.evaluate(() => Array.from(document.querySelectorAll("img")).filter(img => !img.getAttribute("alt") && img.getAttribute("alt") !== "").map(img => ({ src: img.src?.slice(-50) })));
        imgIssues.forEach(img => issues.push({ sc: "1.1.1", impact: "critical", description: `Imagen sin alt: ...${img.src}`, fix: "Agrega alt descriptivo." }));
        const btnIssues = await page.evaluate(() => Array.from(document.querySelectorAll("button, [role='button']")).filter(btn => !btn.textContent?.trim() && !btn.getAttribute("aria-label") && !btn.getAttribute("aria-labelledby")).map(btn => ({ html: btn.outerHTML?.slice(0, 100) })));
        btnIssues.forEach(btn => issues.push({ sc: "4.1.2", impact: "critical", description: `Botón sin nombre: ${btn.html}`, fix: "Agrega aria-label o texto visible." }));
        const inputIssues = await page.evaluate(() => Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button'])")).filter(input => { const id = input.id; return !( (id && document.querySelector(`label[for="${id}"]`)) || input.getAttribute("aria-label") || input.getAttribute("aria-labelledby") || input.closest("label")); }).map(input => ({ type: input.type, name: input.name || input.id || "(sin id)" })));
        inputIssues.forEach(input => issues.push({ sc: "3.3.2", impact: "critical", description: `Input [type="${input.type}" name="${input.name}"] sin label`, fix: "Agrega <label> o aria-label." }));
        const headings = await page.evaluate(() => Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).map(h => ({ level: parseInt(h.tagName[1]), text: h.textContent?.trim().slice(0, 60) })));
        for (let i = 1; i < headings.length; i++) if (headings[i].level - headings[i-1].level > 1) issues.push({ sc: "2.4.6", impact: "moderate", description: `Salto h${headings[i-1].level}→h${headings[i].level}: "${headings[i].text}"`, fix: "No saltes niveles de heading." });
        const landmarks = await page.evaluate(() => { const f = []; if (document.querySelector("main,[role='main']")) f.push("main"); if (document.querySelector("nav,[role='navigation']")) f.push("navigation"); if (document.querySelector("header,[role='banner']")) f.push("banner"); if (document.querySelector("footer,[role='contentinfo']")) f.push("contentinfo"); return f; });
        if (!landmarks.includes("main")) issues.push({ sc: "2.4.1", impact: "serious", description: "Sin landmark <main>", fix: "Agrega <main> o role='main'." });
        if (!landmarks.includes("navigation")) issues.push({ sc: "2.4.1", impact: "moderate", description: "Sin landmark <nav>", fix: "Agrega <nav> o role='navigation'." });
        let ariaSnapshot = null;
        try { ariaSnapshot = await page.locator("body").ariaSnapshot({ timeout: 5000 }); } catch(_) {}
        const score = Math.max(0, Math.round(100 - issues.length * 4));
        return { content: [{ type: "text", text: JSON.stringify({ auditor: "Accessibility Tree Auditor — Playwright/Chromium", url, title, lang: lang || "FALTA", score, page_info: { headings: headings.length, landmarks, images_without_alt: imgIssues.length, buttons_without_name: btnIssues.length, inputs_without_label: inputIssues.length }, summary: { total: issues.length, critical: issues.filter(i=>i.impact==="critical").length, serious: issues.filter(i=>i.impact==="serious").length, moderate: issues.filter(i=>i.impact==="moderate").length }, issues, aria_snapshot_preview: ariaSnapshot?.slice(0, 500) || "No disponible" }, null, 2) }] };
      } finally { if (browser) await browser.close(); }
    }
  );

  server.tool("audit_keyboard",
    { url: z.string().describe("URL a auditar con teclado"), waitMs: z.number().optional().default(2000) },
    async ({ url, waitMs }) => {
      const result = await auditKeyboard(url, waitMs);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.tool("simulate_sr_navigation",
    { url: z.string(), mode: z.enum(["tab","headings","landmarks","forms"]) },
    async ({ url, mode }) => {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: "networkidle" });
        const sequence = await page.evaluate((mode) => {
          const results = [];
          let elements = [];
          if (mode === "headings") elements = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"));
          else if (mode === "landmarks") elements = Array.from(document.querySelectorAll("main,nav,header,footer,aside,[role='main'],[role='navigation'],[role='banner'],[role='contentinfo'],[role='search']"));
          else if (mode === "forms") elements = Array.from(document.querySelectorAll("input:not([type='hidden']),select,textarea,button"));
          else elements = Array.from(document.querySelectorAll("a[href],button,input:not([type='hidden']),select,textarea,[tabindex='0']"));
          elements.forEach(el => {
            const tag = el.tagName.toLowerCase();
            const role = el.getAttribute("role") || tag;
            const text = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 60);
            const level = el.tagName.match(/H(\d)/) ? el.tagName[1] : null;
            results.push({ role: level ? `heading h${level}` : role, name: text || "(sin nombre)", announcement: level ? `"${text}" — encabezado nivel ${level}` : text ? `"${text}" — ${role}` : `${role} sin nombre`, problem: !text });
          });
          return results;
        }, mode);
        const problems = sequence.filter(s => s.problem);
        return { content: [{ type: "text", text: JSON.stringify({ auditor: "SR Navigation Simulator", url, mode, total_stops: sequence.length, problems_found: problems.length, navigation_sequence: sequence.slice(0, 50), problems }, null, 2) }] };
      } finally { if (browser) await browser.close(); }
    }
  );

  server.tool("snapshot_tree",
    { url: z.string(), filter_role: z.string().optional() },
    async ({ url }) => {
      let browser;
      try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: "networkidle" });
        const snapshot = await page.locator("body").ariaSnapshot({ timeout: 5000 });
        return { content: [{ type: "text", text: JSON.stringify({ url, aria_snapshot: snapshot?.slice(0, 3000) }, null, 2) }] };
      } finally { if (browser) await browser.close(); }
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("✓ Accessibility Tree Auditor v3 (con audit_keyboard) MCP server running\n");
}
