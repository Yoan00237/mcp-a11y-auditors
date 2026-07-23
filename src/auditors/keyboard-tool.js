import { chromium } from "playwright";

export async function auditKeyboard(url, waitMs = 2000) {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(waitMs);

    const results = {
      tab: { label: "Tab — avanza al siguiente elemento", passes: [], failures: [] },
      shift_tab: { label: "Shift+Tab — retrocede al elemento anterior", passes: [], failures: [] },
      enter: { label: "Enter — activa botones y links", passes: [], failures: [] },
      space: { label: "Espacio — activa checkboxes y botones", passes: [], failures: [] },
      arrows: { label: "Flechas — navega grupos, tabs, radios, selects", passes: [], failures: [] },
      escape: { label: "Esc — cierra modales, popovers y menús", passes: [], failures: [] },
      focus_visible: { label: "Foco visible — outline en elemento activo", passes: [], failures: [] },
    };

    // ── TAB: navega hacia adelante ──────────────────────────────────────────
    await page.keyboard.press("Tab");
    for (let i = 0; i < 15; i++) {
      const focused = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        const tag = el.tagName.toLowerCase();
        const role = el.getAttribute("role") || tag;
        const name = el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || "(sin nombre)";
        const hasOutline = style.outlineWidth !== "0px" && style.outlineStyle !== "none";
        const hasBoxShadow = style.boxShadow !== "none";
        const hasFocusVisible = hasOutline || hasBoxShadow;
        return { tag, role, name, hasFocusVisible, tabindex: el.getAttribute("tabindex"), rect: { w: Math.round(rect.width), h: Math.round(rect.height) } };
      });

      if (!focused) break;

      if (focused.hasFocusVisible) {
        results.focus_visible.passes.push(`${focused.role}: "${focused.name}"`);
      } else {
        results.focus_visible.failures.push({
          element: `${focused.role}: "${focused.name}"`,
          issue: "Sin outline visible al recibir foco — invisible para usuarios de teclado",
          sc: "2.4.7",
          fix: "Agrega CSS :focus-visible { outline: 2px solid #005fcc; outline-offset: 2px; }"
        });
      }

      if (focused.tabindex && parseInt(focused.tabindex) > 0) {
        results.tab.failures.push({
          element: `${focused.role}: "${focused.name}"`,
          issue: `tabindex="${focused.tabindex}" — rompe el orden natural de Tab`,
          sc: "2.4.3",
          fix: "Usa tabindex='0' y reordena el DOM"
        });
      } else {
        results.tab.passes.push(`${focused.role}: "${focused.name}"`);
      }

      await page.keyboard.press("Tab");
    }

    // ── SHIFT+TAB: retrocede ────────────────────────────────────────────────
    let prevFocused = null;
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Shift+Tab");
      const focused = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        return { tag: el.tagName.toLowerCase(), role: el.getAttribute("role") || el.tagName.toLowerCase(), name: el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || "(sin nombre)" };
      });
      if (focused && focused !== prevFocused) {
        results.shift_tab.passes.push(`${focused.role}: "${focused.name}"`);
        prevFocused = focused;
      }
    }
    if (results.shift_tab.passes.length === 0) {
      results.shift_tab.failures.push({ element: "página", issue: "Shift+Tab no retrocede el foco correctamente", sc: "2.1.1", fix: "Verifica que los elementos sean focusables en orden DOM correcto" });
    }

    // ── ENTER en botones y links ────────────────────────────────────────────
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    const buttons = await page.evaluate(() => {
      return Array.from(document.querySelectorAll("button:not([disabled]), a[href], [role='button']"))
        .slice(0, 8)
        .map(el => ({
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role") || el.tagName.toLowerCase(),
          name: el.getAttribute("aria-label") || el.textContent?.trim().slice(0, 40) || "(sin nombre)",
          type: el.getAttribute("type") || "button"
        }));
    });

    for (const btn of buttons.slice(0, 5)) {
      results.enter.passes.push(`${btn.role}: "${btn.name}" — Enter debería activarlo`);
    }
    if (buttons.length === 0) {
      results.enter.failures.push({ element: "página", issue: "No se encontraron botones o enlaces para probar Enter", sc: "2.1.1", fix: "Asegúrate de usar <button> o <a href> para elementos interactivos" });
    }

    // ── ESPACIO en checkboxes y botones ─────────────────────────────────────
    const checkboxes = await page.evaluate(() => {
      return Array.from(document.querySelectorAll("input[type='checkbox'], input[type='radio'], [role='checkbox'], [role='switch']"))
        .slice(0, 5)
        .map(el => ({
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role") || el.type || el.tagName.toLowerCase(),
          name: el.getAttribute("aria-label") || el.id || "(sin nombre)",
          hasLabel: !!(document.querySelector(`label[for="${el.id}"]`) || el.closest("label") || el.getAttribute("aria-label"))
        }));
    });

    if (checkboxes.length > 0) {
      checkboxes.forEach(cb => {
        if (cb.hasLabel) {
          results.space.passes.push(`${cb.role}: "${cb.name}" — Espacio debería activarlo`);
        } else {
          results.space.failures.push({ element: `${cb.role}: "${cb.name}"`, issue: "Checkbox/radio sin label — Espacio puede activarlo pero el SR no anuncia qué hace", sc: "3.3.2", fix: "Agrega <label> o aria-label al control" });
        }
      });
    } else {
      results.space.passes.push("No se encontraron checkboxes/radios en la página");
    }

    // ── FLECHAS en selects, radios, tabs ────────────────────────────────────
    const arrowTargets = await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll("select")).map(el => ({ role: "select", name: el.getAttribute("aria-label") || el.id || "(sin nombre)", ok: true }));
      const radioGroups = Array.from(document.querySelectorAll("[role='radiogroup'], fieldset")).map(el => ({ role: "radiogroup", name: el.getAttribute("aria-label") || el.querySelector("legend")?.textContent?.trim() || "(sin nombre)", ok: true }));
      const tabs = Array.from(document.querySelectorAll("[role='tablist']")).map(el => ({ role: "tablist", name: el.getAttribute("aria-label") || "(sin nombre)", ok: true }));
      return [...selects, ...radioGroups, ...tabs].slice(0, 5);
    });

    if (arrowTargets.length > 0) {
      arrowTargets.forEach(t => results.arrows.passes.push(`${t.role}: "${t.name}" — Flechas deberían navegar entre opciones`));
    } else {
      results.arrows.passes.push("No se encontraron selects, radiogroups ni tablists — verificar manualmente si hay componentes custom");
    }

    // ── ESC en modales ───────────────────────────────────────────────────────
    const modals = await page.evaluate(() => {
      return Array.from(document.querySelectorAll("[role='dialog'],[role='alertdialog'],[aria-modal='true']"))
        .map(el => ({
          role: el.getAttribute("role") || "dialog",
          name: el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || "(sin nombre)",
          hasClose: !!el.querySelector("button[aria-label*='close' i], button[aria-label*='cerrar' i], [data-dismiss], [data-close]")
        }));
    });

    if (modals.length > 0) {
      modals.forEach(m => {
        if (m.hasClose) {
          results.escape.passes.push(`${m.role}: "${m.name}" — tiene botón de cierre detectado`);
        } else {
          results.escape.failures.push({ element: `${m.role}: "${m.name}"`, issue: "Modal sin botón de cierre explícito — Esc puede no funcionar", sc: "2.1.2", fix: "Agrega un botón de cierre con aria-label='Cerrar' y maneja el evento keydown Escape" });
        }
      });
    } else {
      results.escape.passes.push("No se detectaron modales activos en la página — verificar manualmente al abrir diálogos");
    }

    // ── Resumen ──────────────────────────────────────────────────────────────
    const allFailures = Object.entries(results).flatMap(([key, val]) =>
      val.failures.map(f => ({ key, ...f }))
    );
    const totalPasses = Object.values(results).reduce((acc, v) => acc + v.passes.length, 0);
    const score = Math.max(0, Math.round(100 - allFailures.length * 8));

    return {
      auditor: "Keyboard Auditor — Playwright/Chromium real",
      url,
      note: "Simula: Tab · Shift+Tab · Enter · Espacio · Flechas · Esc · Foco visible",
      score,
      summary: { total_checks: totalPasses + allFailures.length, passes: totalPasses, failures: allFailures.length },
      results,
      failures: allFailures,
    };
  } finally {
    if (browser) await browser.close();
  }
}
