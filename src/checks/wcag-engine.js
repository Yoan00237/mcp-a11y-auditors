import { JSDOM } from "jsdom";
import axe from "axe-core";

export const SC_MAP = {
  // ── Perceptible ────────────────────────────────────────────────────────────
  "1.1.1": { label: "Non-text Content", level: "A", rules: ["image-alt","input-image-alt","object-alt","role-img-alt","svg-img-alt"] },
  "1.2.1": { label: "Audio-only and Video-only", level: "A", rules: [], partial: true },
  "1.2.2": { label: "Captions (Prerecorded)", level: "A", rules: [], partial: true },
  "1.2.3": { label: "Audio Description or Media Alternative", level: "A", rules: [], partial: true },
  "1.2.5": { label: "Audio Description (Prerecorded)", level: "AA", rules: [], partial: true },
  "1.3.1": { label: "Info and Relationships", level: "A", rules: ["aria-required-children","aria-required-parent","aria-roles","definition-list","dlitem","heading-order","label","list","listitem","table-duplicate-name","td-headers-attr","th-has-data-cells"] },
  "1.3.2": { label: "Meaningful Sequence", level: "A", rules: [] },
  "1.3.3": { label: "Sensory Characteristics", level: "A", rules: [], partial: true },
  "1.3.4": { label: "Orientation", level: "AA", rules: [] },
  "1.3.5": { label: "Identify Input Purpose", level: "AA", rules: ["autocomplete-valid"] },
  "1.4.1": { label: "Use of Color", level: "A", rules: [], partial: true },
  "1.4.2": { label: "Audio Control", level: "A", rules: [], partial: true },
  "1.4.3": { label: "Contrast (Minimum)", level: "AA", rules: ["color-contrast"] },
  "1.4.4": { label: "Resize Text", level: "AA", rules: [] },
  "1.4.5": { label: "Images of Text", level: "AA", rules: [] },
  "1.4.10": { label: "Reflow", level: "AA", rules: [] },
  "1.4.11": { label: "Non-text Contrast", level: "AA", rules: ["focus-visible"] },
  "1.4.12": { label: "Text Spacing", level: "AA", rules: [] },
  "1.4.13": { label: "Content on Hover or Focus", level: "AA", rules: [] },
  // ── Operable ───────────────────────────────────────────────────────────────
  "2.1.1": { label: "Keyboard", level: "A", rules: ["accesskeys","frame-focusable-content","scrollable-region-focusable"] },
  "2.1.2": { label: "No Keyboard Trap", level: "A", rules: [] },
  "2.1.4": { label: "Character Key Shortcuts", level: "A", rules: [] },
  "2.2.1": { label: "Timing Adjustable", level: "A", rules: [], partial: true },
  "2.2.2": { label: "Pause, Stop, Hide", level: "A", rules: [], partial: true },
  "2.3.1": { label: "Three Flashes or Below Threshold", level: "A", rules: [], partial: true },
  "2.4.1": { label: "Bypass Blocks", level: "A", rules: ["bypass","skip-link"] },
  "2.4.2": { label: "Page Titled", level: "A", rules: ["document-title"] },
  "2.4.3": { label: "Focus Order", level: "A", rules: ["focus-order-semantics","tabindex"] },
  "2.4.4": { label: "Link Purpose (In Context)", level: "A", rules: ["link-name","duplicate-id-active"] },
  "2.4.5": { label: "Multiple Ways", level: "AA", rules: [] },
  "2.4.6": { label: "Headings and Labels", level: "AA", rules: ["empty-heading","label","heading-order"] },
  "2.4.7": { label: "Focus Visible", level: "AA", rules: [] },
  "2.4.11": { label: "Focus Not Obscured (Minimum)", level: "AA", rules: [] },
  "2.5.1": { label: "Pointer Gestures", level: "A", rules: [], partial: true },
  "2.5.3": { label: "Label in Name", level: "A", rules: ["label-content-name-mismatch"] },
  "2.5.7": { label: "Dragging Movements", level: "AA", rules: [], partial: true },
  "2.5.8": { label: "Target Size (Minimum)", level: "AA", rules: [] },
  // ── Understandable ─────────────────────────────────────────────────────────
  "3.1.1": { label: "Language of Page", level: "A", rules: ["html-has-lang","html-lang-valid"] },
  "3.1.2": { label: "Language of Parts", level: "AA", rules: ["valid-lang"] },
  "3.2.1": { label: "On Focus", level: "A", rules: [] },
  "3.2.2": { label: "On Input", level: "A", rules: [] },
  "3.2.3": { label: "Consistent Navigation", level: "AA", rules: [], partial: true },
  "3.2.4": { label: "Consistent Identification", level: "AA", rules: [], partial: true },
  "3.2.6": { label: "Consistent Help", level: "A", rules: [], partial: true },
  "3.3.1": { label: "Error Identification", level: "A", rules: ["aria-allowed-attr","aria-valid-attr-value"] },
  "3.3.2": { label: "Labels or Instructions", level: "A", rules: ["label","label-content-name-mismatch","select-name"] },
  "3.3.3": { label: "Error Suggestion", level: "AA", rules: [], partial: true },
  "3.3.4": { label: "Error Prevention", level: "AA", rules: [], partial: true },
  "3.3.7": { label: "Redundant Entry", level: "A", rules: [] },
  "3.3.8": { label: "Accessible Authentication", level: "AA", rules: [] },
  // ── Robust ────────────────────────────────────────────────────────────────
  "4.1.2": { label: "Name, Role, Value", level: "A", rules: ["aria-allowed-role","aria-hidden-body","aria-hidden-focus","aria-input-field-name","aria-required-attr","aria-toggle-field-name","button-name","frame-title","input-button-name"] },
  "4.1.3": { label: "Status Messages", level: "AA", rules: [] },
};

function serializeEl(el) {
  const attrs = Array.from(el.attributes||[]).slice(0,4).map(a=>`${a.name}="${a.value}"`).join(" ");
  const inner = (el.textContent||"").trim().slice(0,50);
  return `<${el.tagName?.toLowerCase()} ${attrs}>${inner?"…":""}</${el.tagName?.toLowerCase()}>`;
}

function customChecks(dom, auditorType) {
  const findings = [];
  const doc = dom.window.document;

  // ── 1.2.1 Audio/Video solo ────────────────────────────────────────────────
  doc.querySelectorAll("video,audio").forEach(el => {
    const hasTrack = !!el.querySelector("track[kind='captions'],track[kind='descriptions'],track[kind='subtitles']");
    const hasTranscript = !!(el.getAttribute("aria-describedby") || doc.querySelector(`[id="${el.getAttribute("aria-describedby")}"]`));
    if (!hasTrack && !hasTranscript) {
      findings.push({ sc: "1.2.1", impact: "serious", partial: true,
        description: `<${el.tagName.toLowerCase()}> sin pista de texto ni transcripción detectada`,
        element: serializeEl(el),
        fix: "Agrega <track kind='captions' src='subtitulos.vtt'> o un enlace a la transcripción." });
    }
  });

  // ── 1.2.2 Subtítulos pregrabados ─────────────────────────────────────────
  doc.querySelectorAll("video").forEach(el => {
    const hasCaptions = !!el.querySelector("track[kind='captions'],track[kind='subtitles']");
    if (!hasCaptions) {
      findings.push({ sc: "1.2.2", impact: "serious", partial: true,
        description: "Video sin pista de subtítulos/captions",
        element: serializeEl(el),
        fix: "Agrega <track kind='captions' src='captions.vtt' srclang='es' label='Español'>." });
    }
  });

  // ── 1.3.2 Meaningful Sequence ────────────────────────────────────────────
  doc.querySelectorAll("[style]").forEach(el => {
    const s = el.getAttribute("style")||"";
    if ((s.includes("position:absolute")||s.includes("position: absolute")||s.includes("position:fixed")||s.includes("position: fixed")) && (el.textContent||"").trim().length>10)
      findings.push({ sc:"1.3.2", impact:"moderate", description:"Elemento con position absolute/fixed con texto — el orden DOM puede diferir del orden visual", element:serializeEl(el), fix:"Verifica que el orden del DOM coincida con el orden lógico de lectura." });
    if (s.includes("order:") || s.includes("order: "))
      findings.push({ sc:"1.3.2", impact:"moderate", description:"CSS order detectado — el cursor del SR sigue el DOM, no el orden visual", element:serializeEl(el), fix:"Reordena los elementos en el DOM en lugar de usar CSS order." });
  });

  // ── 1.3.4 Orientación ────────────────────────────────────────────────────
  const metaTags = Array.from(doc.querySelectorAll("meta[name='viewport']"));
  metaTags.forEach(meta => {
    const content = meta.getAttribute("content")||"";
    if (content.includes("orientation=landscape") || content.includes("orientation=portrait"))
      findings.push({ sc:"1.3.4", impact:"serious", description:`Meta viewport fuerza orientación "${content}" — usuarios con dispositivo fijo no podrán rotar`, element:serializeEl(meta), fix:"Elimina la restricción de orientación del meta viewport." });
  });
  doc.querySelectorAll("style").forEach(styleEl => {
    const css = styleEl.textContent||"";
    if (css.includes("orientation:landscape") || css.includes("orientation:portrait"))
      findings.push({ sc:"1.3.4", impact:"serious", description:"CSS detectado que fuerza una orientación específica", element:"<style>", fix:"Elimina las reglas CSS que fuercen orientación." });
  });

  // ── 1.4.1 Uso del color ───────────────────────────────────────────────────
  doc.querySelectorAll("a").forEach(el => {
    const s = doc.defaultView?.getComputedStyle?.(el);
    const text = (el.textContent||"").trim();
    if (text && !el.querySelector("img") && !el.getAttribute("aria-label")) {
      const hasUnderline = !s || s.textDecoration?.includes("underline");
      if (!hasUnderline && !el.getAttribute("aria-describedby"))
        findings.push({ sc:"1.4.1", impact:"moderate", partial:true, description:`Enlace "${text.slice(0,40)}" puede depender solo del color para diferenciarse del texto normal`, element:serializeEl(el), fix:"Asegura que los enlaces tengan subrayado u otro indicador visual además del color." });
    }
  });

  // ── 1.4.2 Control de audio ────────────────────────────────────────────────
  doc.querySelectorAll("audio[autoplay], video[autoplay]").forEach(el => {
    findings.push({ sc:"1.4.2", impact:"serious", partial:true,
      description:`<${el.tagName.toLowerCase()} autoplay> — reproduce automáticamente sin control visible`,
      element:serializeEl(el), fix:"Agrega controles visibles o elimina autoplay. Si debe reproducirse, permite pausarlo en los primeros 3 segundos." });
  });

  // ── 1.4.4 Redimensionar texto ─────────────────────────────────────────────
  doc.querySelectorAll("[style*='font-size']").forEach(el => {
    const s = el.getAttribute("style")||"";
    const match = s.match(/font-size:\s*(\d+)px/);
    if (match && parseInt(match[1]) < 16)
      findings.push({ sc:"1.4.4", impact:"moderate", description:`font-size: ${match[1]}px en línea — texto pequeño con px fijo no se redimensiona bien al 200% de zoom`, element:serializeEl(el), fix:"Usa unidades relativas: rem, em, o % en lugar de px para el font-size." });
  });

  // ── 1.4.5 Imágenes de texto ───────────────────────────────────────────────
  doc.querySelectorAll("img").forEach(el => {
    const alt = (el.getAttribute("alt")||"").toLowerCase();
    const src = (el.getAttribute("src")||"").toLowerCase();
    const textPatterns = ["banner","texto","text","title","headline","heading","label","button","cta"];
    if (textPatterns.some(p => alt.includes(p) || src.includes(p)))
      findings.push({ sc:"1.4.5", impact:"moderate", description:`Imagen posiblemente con texto como imagen: "${el.getAttribute("src")?.split("/").pop()}"`, element:serializeEl(el), fix:"Reemplaza imágenes de texto con texto real estilizado con CSS." });
  });

  // ── 1.4.10 Reflow ─────────────────────────────────────────────────────────
  doc.querySelectorAll("[style*='width'], table, [style*='min-width']").forEach(el => {
    const s = el.getAttribute("style")||"";
    const match = s.match(/(?:min-)?width:\s*(\d+)px/);
    if (match && parseInt(match[1]) > 300)
      findings.push({ sc:"1.4.10", impact:"moderate", description:`Elemento con width fija de ${match[1]}px — puede causar scroll horizontal en pantallas de 320px`, element:serializeEl(el), fix:"Usa max-width con unidades relativas o min(100%, Xpx) en lugar de width fija." });
    if (el.tagName === "TABLE" && !el.getAttribute("role"))
      findings.push({ sc:"1.4.10", impact:"moderate", description:"Tabla de datos sin scroll horizontal — puede romperse en 320px", element:serializeEl(el), fix:"Envuelve la tabla en <div style='overflow-x:auto'> para habilitar scroll horizontal." });
  });

  // ── 1.4.12 Espaciado de texto ─────────────────────────────────────────────
  doc.querySelectorAll("[style*='line-height'],[style*='letter-spacing'],[style*='word-spacing']").forEach(el => {
    const s = el.getAttribute("style")||"";
    if (s.includes("!important") && (s.includes("line-height")||s.includes("letter-spacing")))
      findings.push({ sc:"1.4.12", impact:"moderate", description:"Espaciado de texto con !important — puede romper el layout cuando el usuario sobreescribe estilos de texto", element:serializeEl(el), fix:"Evita !important en propiedades de espaciado de texto. Usa unidades relativas." });
  });

  // ── 1.4.13 Contenido al pasar cursor ─────────────────────────────────────
  doc.querySelectorAll("[title]:not(input):not(select):not(textarea)").forEach(el => {
    if ((el.getAttribute("title")||"").length > 0)
      findings.push({ sc:"1.4.13", impact:"minor", partial:true, description:`Tooltip via atributo title en <${el.tagName.toLowerCase()}> — no es accesible con teclado ni touch`, element:serializeEl(el), fix:"Reemplaza title con un tooltip custom accesible que responda a hover y focus, y que no desaparezca al mover el cursor sobre él." });
  });

  // ── 2.1.2 Sin trampa de teclado ───────────────────────────────────────────
  doc.querySelectorAll('[role="dialog"],[role="alertdialog"]').forEach(el => {
    if (!el.querySelector('[aria-label*="close" i], [aria-label*="cerrar" i], button'))
      findings.push({ sc:"2.1.2", impact:"critical", description:"Dialog sin mecanismo de cierre — posible trampa de teclado", element:serializeEl(el), fix:"Agrega botón de cierre con aria-label='Cerrar' y maneja Escape." });
  });

  // ── 2.1.4 Atajos de teclado ───────────────────────────────────────────────
  doc.querySelectorAll("[accesskey]").forEach(el => {
    const key = el.getAttribute("accesskey");
    const hasDisableOption = !!doc.querySelector("[aria-keyshortcuts],[data-shortcut-disable]");
    if (!hasDisableOption)
      findings.push({ sc:"2.1.4", impact:"moderate", description:`accesskey="${key}" — atajo de una sola tecla sin mecanismo para desactivarlo`, element:serializeEl(el), fix:"Permite desactivar o reasignar el atajo, o requiere modificador (Ctrl+, Alt+)." });
  });

  // ── 2.2.1 Tiempo ajustable ────────────────────────────────────────────────
  doc.querySelectorAll("meta[http-equiv='refresh']").forEach(el => {
    const content = el.getAttribute("content")||"";
    const seconds = parseInt(content.split(";")[0]);
    if (seconds < 72000)
      findings.push({ sc:"2.2.1", impact:"serious", partial:true, description:`Meta refresh de ${seconds} segundos — redirige automáticamente sin opción de extender`, element:serializeEl(el), fix:"Elimina el meta refresh o muestra un aviso con opción de extender/cancelar." });
  });

  // ── 2.2.2 Pausar, detener, ocultar ───────────────────────────────────────
  doc.querySelectorAll("[class*='carousel'],[class*='slider'],[class*='marquee'],[class*='auto-play'],[class*='autoplay']").forEach(el => {
    const hasPause = !!el.querySelector("button[aria-label*='pause' i],button[aria-label*='stop' i],button[aria-label*='pausar' i],button[aria-label*='detener' i]");
    if (!hasPause)
      findings.push({ sc:"2.2.2", impact:"serious", partial:true, description:`Componente "${el.className.split(" ")[0]}" con movimiento automático sin botón de pausa`, element:serializeEl(el), fix:"Agrega botón de pausa/stop con aria-label='Pausar' accesible por teclado." });
  });

  // ── 2.3.1 Tres destellos ─────────────────────────────────────────────────
  doc.querySelectorAll("[class*='flash'],[class*='blink'],[class*='strobe']").forEach(el => {
    findings.push({ sc:"2.3.1", impact:"serious", partial:true, description:`Elemento con posible efecto de destello: clase "${el.className.split(" ")[0]}"`, element:serializeEl(el), fix:"Verifica que la animación no destelle más de 3 veces por segundo. Usa prefers-reduced-motion." });
  });

  // ── 2.4.5 Múltiples formas ────────────────────────────────────────────────
  const hasNav = !!doc.querySelector("nav,[role='navigation']");
  const hasSearch = !!doc.querySelector("[role='search'],input[type='search']");
  if (!hasNav && !hasSearch)
    findings.push({ sc:"2.4.5", impact:"moderate", description:"Sin landmark de navegación ni buscador", element:"<body>", fix:"Provee al menos dos formas de encontrar contenido: nav+search, nav+sitemap, etc." });

  // ── 2.4.7 Foco visible ────────────────────────────────────────────────────
  const cssWithOutlineNone = Array.from(doc.querySelectorAll("style")).some(s => (s.textContent||"").includes("outline: none")||(s.textContent||"").includes("outline:none")||(s.textContent||"").includes("outline: 0")||(s.textContent||"").includes("outline:0"));
  if (cssWithOutlineNone)
    findings.push({ sc:"2.4.7", impact:"serious", description:"CSS global con outline:none u outline:0 — elimina el indicador de foco de todos los elementos interactivos", element:"<style>", fix:"Reemplaza con *:focus-visible { outline: 2px solid #005fcc; outline-offset: 2px; }" });

  // ── 2.4.11 Foco no obstruido ──────────────────────────────────────────────
  doc.querySelectorAll("[style*='position:fixed'],[style*='position: fixed'],[class*='sticky'],[class*='fixed-top'],[class*='navbar-fixed']").forEach(el => {
    const zIndex = parseInt((el.getAttribute("style")||"").match(/z-index:\s*(\d+)/)?.[1]||"0");
    if (zIndex > 10 || el.className.includes("sticky") || el.className.includes("fixed"))
      findings.push({ sc:"2.4.11", impact:"moderate", description:`Elemento fijo/sticky con z-index alto puede ocultar el foco de elementos detrás: ${el.tagName.toLowerCase()}`, element:serializeEl(el), fix:"Asegura que el elemento enfocado nunca quede completamente oculto detrás de headers fijos. Usa scroll-padding-top." });
  });

  // ── 2.5.3 Etiqueta en nombre ──────────────────────────────────────────────
  doc.querySelectorAll("button,a,[role='button'],[role='link']").forEach(el => {
    const visibleText = (el.textContent||"").trim().toLowerCase();
    const ariaLabel = (el.getAttribute("aria-label")||"").toLowerCase();
    if (ariaLabel && visibleText && !ariaLabel.includes(visibleText) && visibleText.length > 2)
      findings.push({ sc:"2.5.3", impact:"serious", description:`aria-label "${ariaLabel}" no contiene el texto visible "${visibleText}" — el SR de voz no podrá activarlo`, element:serializeEl(el), fix:`El aria-label debe contener el texto visible. Ej: aria-label="${visibleText} — información adicional".` });
  });

  // ── 2.5.8 Tamaño del objetivo ─────────────────────────────────────────────
  doc.querySelectorAll("a,button,[role='button'],[role='link'],[role='checkbox'],[role='radio']").forEach(el => {
    const style = el.getAttribute("style")||"";
    const wMatch = style.match(/width:\s*(\d+)px/);
    const hMatch = style.match(/height:\s*(\d+)px/);
    if (wMatch && hMatch) {
      const w = parseInt(wMatch[1]), h = parseInt(hMatch[1]);
      if (w < 24 || h < 24)
        findings.push({ sc:"2.5.8", impact:"moderate", description:`Elemento interactivo de ${w}×${h}px — menor al mínimo de 24×24px (WCAG 2.2)`, element:serializeEl(el), fix:"Aumenta el tamaño del target a mínimo 24×24px, o asegura que no haya otros targets a menos de 24px de distancia." });
    }
  });

  // ── 3.2.1 Al recibir foco ────────────────────────────────────────────────
  doc.querySelectorAll("[onfocus]").forEach(el => {
    const h = el.getAttribute("onfocus")||"";
    if (["location","href","navigate","redirect","submit(","open(","modal"].some(p=>h.toLowerCase().includes(p)))
      findings.push({ sc:"3.2.1", impact:"serious", description:`onfocus="${h}" puede causar cambio de contexto al enfocar`, element:serializeEl(el), fix:"No uses onfocus para navegar o abrir modales. Usa onclick." });
  });

  // ── 3.2.2 Al recibir entrada ─────────────────────────────────────────────
  doc.querySelectorAll("select[onchange]").forEach(el => {
    const h = el.getAttribute("onchange")||"";
    if (h.includes("location")||h.includes("href")||h.includes("navigate"))
      findings.push({ sc:"3.2.2", impact:"serious", description:`select onchange navega automáticamente — sin advertencia para usuarios de SR`, element:serializeEl(el), fix:"Agrega un botón 'Ir' separado en lugar de navegar al cambiar el select." });
  });

  // ── 3.2.6 Ayuda constante ────────────────────────────────────────────────
  const hasSupportLink = !!doc.querySelector("a[href*='help' i],a[href*='support' i],a[href*='ayuda' i],a[href*='soporte' i],[aria-label*='help' i],[aria-label*='ayuda' i]");
  const hasContactInfo = !!doc.querySelector("a[href^='tel:'],a[href^='mailto:']");
  if (!hasSupportLink && !hasContactInfo)
    findings.push({ sc:"3.2.6", impact:"minor", partial:true, description:"No se detectó enlace de ayuda, soporte o contacto en la página", element:"<body>", fix:"Incluye un enlace consistente a ayuda o contacto en la misma ubicación en todas las páginas." });

  // ── 3.3.1 Identificación de errores ──────────────────────────────────────
  doc.querySelectorAll("input[required],select[required],textarea[required]").forEach(el => {
    const id = el.getAttribute("id");
    const hasError = id && !!doc.querySelector(`[aria-describedby*="${id}"],[aria-errormessage*="${id}"]`);
    const hasAriaRequired = el.getAttribute("aria-required")==="true" || el.hasAttribute("required");
    if (!hasAriaRequired && !hasError)
      findings.push({ sc:"3.3.1", impact:"moderate", description:`Campo requerido sin aria-required="true" ni mensaje de error asociado`, element:serializeEl(el), fix:'Agrega aria-required="true" y asocia mensajes de error con aria-describedby.' });
  });

  // ── 3.3.3 Sugerencias de error ────────────────────────────────────────────
  doc.querySelectorAll("[aria-invalid='true']").forEach(el => {
    const id = el.getAttribute("id")||"";
    const errorEl = id ? doc.querySelector(`[aria-describedby*="${id}"],[aria-errormessage*="${id}"]`) : null;
    const errorText = errorEl ? (errorEl.textContent||"").trim() : "";
    if (!errorText || errorText.length < 5)
      findings.push({ sc:"3.3.3", impact:"moderate", partial:true, description:`Campo con aria-invalid="true" sin mensaje de error descriptivo`, element:serializeEl(el), fix:"Agrega aria-describedby apuntando a un elemento con texto que explique cómo corregir el error." });
  });

  // ── 3.3.4 Prevención de errores ───────────────────────────────────────────
  doc.querySelectorAll("form").forEach(form => {
    const hasLegal = form.querySelector("input[type='checkbox'][name*='terms' i],input[type='checkbox'][name*='terminos' i],input[type='checkbox'][name*='legal' i]");
    const hasConfirm = form.querySelector("button[type='submit'][aria-label*='confirm' i],button[type='submit'][aria-label*='confirmar' i]");
    const isFinancial = !!(form.getAttribute("action")||"").match(/pay|pago|checkout|compra|purchase/i) || !!(form.innerHTML||"").match(/tarjeta|credit.?card|payment/i);
    if (isFinancial && !hasLegal && !hasConfirm)
      findings.push({ sc:"3.3.4", impact:"serious", partial:true, description:"Formulario de pago sin confirmación ni opción de revisar antes de enviar", element:serializeEl(form), fix:"Agrega paso de confirmación, opción de revisar/editar, o checkbox de términos antes del submit final." });
  });

  // ── 3.3.7 Entrada redundante ──────────────────────────────────────────────
  const emailInputs = doc.querySelectorAll("input[type='email']");
  if (emailInputs.length > 1) {
    const hasAutoComplete = Array.from(emailInputs).every(i=>i.hasAttribute("autocomplete"));
    if (!hasAutoComplete)
      findings.push({ sc:"3.3.7", impact:"moderate", description:"Múltiples campos de email sin autocomplete — el usuario puede tener que escribirlo varias veces", element:"<form>", fix:'Agrega autocomplete="email" a todos los campos de email.' });
  }

  // ── 3.3.8 Autenticación accesible ────────────────────────────────────────
  doc.querySelectorAll("input[type='text'][name*='captcha' i],canvas,[class*='captcha'],[id*='captcha'],[class*='recaptcha']").forEach(el => {
    const hasAudio = !!doc.querySelector("button[aria-label*='audio' i],[href*='audio' i]");
    if (!hasAudio)
      findings.push({ sc:"3.3.8", impact:"serious", description:"CAPTCHA detectado sin alternativa de audio — usuarios con discapacidad visual no pueden completarlo", element:serializeEl(el), fix:"Provee una alternativa de audio al CAPTCHA visual, o usa un método de autenticación accesible (magic link, passkey)." });
  });

  // ── 4.1.2 Name, Role, Value ──────────────────────────────────────────────
  doc.querySelectorAll("[role]").forEach(el => {
    if (el.getAttribute("role")==="text")
      findings.push({ sc:"4.1.2", impact:"minor", description:'role="text" no es un rol ARIA válido', element:serializeEl(el), fix:"Elimina role=text o usa un elemento semántico." });
  });
  doc.querySelectorAll("div[aria-label],span[aria-label]").forEach(el => {
    if (!el.getAttribute("role") && !el.hasAttribute("tabindex"))
      findings.push({ sc:"4.1.2", impact:"moderate", description:"aria-label en div/span sin role — VoiceOver/Safari lo ignora silenciosamente", element:serializeEl(el), fix:"Agrega un role significativo junto al aria-label." });
  });
  doc.querySelectorAll("button:not([disabled]),[role='button']").forEach(el => {
    const name=(el.getAttribute("aria-label")||el.textContent||"").trim();
    if (!name) findings.push({ sc:"4.1.2", impact:"critical", description:"Botón sin nombre accesible", element:serializeEl(el), fix:"Agrega aria-label o texto visible al botón." });
  });

  // ── 4.1.3 Status Messages ─────────────────────────────────────────────────
  const statusSelectors=['[class*="toast"]','[class*="alert"]','[class*="notification"]','[class*="snackbar"]','[class*="message"]','[class*="success"]','[class*="error"]','[class*="warning"]','[class*="status"]'];
  statusSelectors.forEach(sel => {
    doc.querySelectorAll(sel).forEach(el => {
      const role=el.getAttribute("role");
      const hasLive=el.hasAttribute("aria-live")||["alert","status","log"].includes(role);
      if (!hasLive)
        findings.push({ sc:"4.1.3", impact:"serious", description:`Elemento "${el.className.split(" ")[0]}" parece mensaje de estado sin aria-live`, element:serializeEl(el), fix:'Agrega role="alert" para errores urgentes o aria-live="polite" role="status" para confirmaciones.' });
    });
  });
  doc.querySelectorAll('[class*="spinner"],[class*="loader"],[class*="loading"]').forEach(el => {
    if (!el.hasAttribute("aria-live") && el.getAttribute("role")!=="status")
      findings.push({ sc:"4.1.3", impact:"moderate", description:"Spinner sin aria-live — el SR no anuncia que algo está cargando", element:serializeEl(el), fix:'Agrega role="status" aria-live="polite" aria-label="Cargando..."' });
  });

  // ── 3.1.1 Idioma ─────────────────────────────────────────────────────────
  const htmlEl=doc.querySelector("html");
  if (htmlEl) {
    const lang=htmlEl.getAttribute("lang");
    if (!lang||lang.trim()==="")
      findings.push({ sc:"3.1.1", impact:"critical", description:"<html> sin atributo lang — el SR usará el idioma del sistema", element:"<html>", fix:'Agrega lang="es" al elemento html.' });
    else {
      const valid=["es","en","fr","de","pt","it","nl","pl","ru","zh","ja","ko","ar","ca","eu","gl","he","hi","id","ms","sv","da","fi","no","tr","uk"];
      if (!valid.includes(lang.split("-")[0].toLowerCase()))
        findings.push({ sc:"3.1.1", impact:"serious", description:`lang="${lang}" no es BCP 47 válido`, element:`<html lang="${lang}">`, fix:'Usa lang="es" para español.' });
    }
  }

  // ── 3.1.2 Idioma por partes ───────────────────────────────────────────────
  const pageLang=(htmlEl?.getAttribute("lang")||"").split("-")[0].toLowerCase();
  const enWords=["save","cancel","delete","edit","search","login","logout","home","back","next","menu","close","submit","upload","download","settings","profile"];
  const esWords=["guardar","cancelar","eliminar","editar","buscar","inicio","siguiente","menú","cerrar","enviar","descargar","ajustes"];
  doc.querySelectorAll("button,a,label,h1,h2,h3").forEach(el => {
    const text=(el.textContent||"").trim().toLowerCase();
    if (!el.hasAttribute("lang") && text.length>2 && text.length<30) {
      const isEn=enWords.some(w=>text===w);
      const isEs=esWords.some(w=>text===w);
      if (pageLang==="es"&&isEn&&!isEs)
        findings.push({ sc:"3.1.2", impact:"moderate", description:`Texto en inglés "${el.textContent.trim()}" sin lang="en"`, element:serializeEl(el), fix:`Agrega lang="en" al elemento.` });
    }
  });

  // ── 1.3.5 Identify Input Purpose ─────────────────────────────────────────
  const nameHints={"name":"name","nombre":"name","firstname":"given-name","lastname":"family-name","email":"email","correo":"email","phone":"tel","telefono":"tel","address":"street-address","city":"address-level2","zip":"postal-code","country":"country"};
  doc.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='checkbox']):not([type='radio'])").forEach(el => {
    const type=(el.getAttribute("type")||"text").toLowerCase();
    const name=(el.getAttribute("name")||el.getAttribute("id")||"").toLowerCase();
    if (!el.hasAttribute("autocomplete")) {
      const hint=Object.entries(nameHints).find(([k])=>name.includes(k));
      if (hint||["email","tel","url"].includes(type))
        findings.push({ sc:"1.3.5", impact:"moderate", description:`Input [name="${el.getAttribute("name")||""}"] sin autocomplete`, element:serializeEl(el), fix:`Agrega autocomplete="${hint?hint[1]:type}".` });
    }
  });

  // ── Heurísticas por auditor ───────────────────────────────────────────────
  if (auditorType==="voiceover") voiceOverDesktopHeuristics(doc,findings);
  else if (auditorType==="voiceover-ios") voiceOverIOSHeuristics(doc,findings);
  else if (auditorType==="nvda") nvdaHeuristics(doc,findings);
  else if (auditorType==="jaws") jawsHeuristics(doc,findings);
  else if (auditorType==="talkback") talkbackHeuristics(doc,findings);
  else if (auditorType==="narrator") narratorHeuristics(doc,findings);
  else virtualHeuristics(doc,findings);

  return findings;
}

// ── VoiceOver macOS ───────────────────────────────────────────────────────────
function voiceOverDesktopHeuristics(doc,findings){
  if(["main","nav","aside","header","footer"].filter(s=>!!doc.querySelector(s)).length<2)
    findings.push({sc:"2.4.1",impact:"moderate",auditor:"VoiceOver macOS",description:"Menos de 2 landmarks — Rotor de VoiceOver queda vacío",element:"<body>",fix:"Usa main, nav, header y footer como landmarks."});
}

// ── VoiceOver iOS ─────────────────────────────────────────────────────────────
function voiceOverIOSHeuristics(doc,findings){
  // iOS VoiceOver usa gestos táctiles — botones muy pequeños son intocables
  doc.querySelectorAll("button,a,[role='button']").forEach(el=>{
    const s=el.getAttribute("style")||"";
    const wM=s.match(/width:\s*(\d+)px/),hM=s.match(/height:\s*(\d+)px/);
    if(wM&&hM&&(parseInt(wM[1])<44||parseInt(hM[1])<44))
      findings.push({sc:"2.5.8",impact:"serious",auditor:"VoiceOver iOS",description:`Elemento ${parseInt(wM[1])}×${parseInt(hM[1])}px — iOS requiere mínimo 44×44px para gestos táctiles`,element:serializeEl(el),fix:"Aumenta el área táctil a mínimo 44×44px (Apple HIG) usando padding o min-height/min-width."});
  });
  // iOS VoiceOver: aria-label en imágenes decorativas debe ser vacío, no ausente
  doc.querySelectorAll("img[role='presentation'],img[aria-hidden='true']").forEach(el=>{
    if(el.getAttribute("alt")===null)
      findings.push({sc:"1.1.1",impact:"moderate",auditor:"VoiceOver iOS",description:"Imagen decorativa sin alt='' — VoiceOver iOS puede anunciar el nombre del archivo",element:serializeEl(el),fix:'Agrega alt="" a imágenes decorativas. No las omitas en iOS.'});
  });
  // iOS: inputs sin inputmode en móvil muestran teclado incorrecto
  doc.querySelectorAll("input[type='tel'],input[type='number']").forEach(el=>{
    if(!el.hasAttribute("inputmode"))
      findings.push({sc:"1.3.5",impact:"moderate",auditor:"VoiceOver iOS",description:"Input numérico/teléfono sin inputmode — iOS puede mostrar el teclado equivocado",element:serializeEl(el),fix:'Agrega inputmode="numeric" o inputmode="tel" para mostrar el teclado correcto en iOS.'});
  });
  if(["main","nav","aside","header","footer"].filter(s=>!!doc.querySelector(s)).length<2)
    findings.push({sc:"2.4.1",impact:"moderate",auditor:"VoiceOver iOS",description:"Sin landmarks — VoiceOver iOS Rotor no puede navegar por secciones",element:"<body>",fix:"Usa main, nav, header y footer."});
}

// ── NVDA ─────────────────────────────────────────────────────────────────────
function nvdaHeuristics(doc,findings){
  const h=doc.querySelectorAll("h1,h2,h3,h4,h5,h6"),p=doc.querySelectorAll("p");
  if(p.length>10&&h.length<2)
    findings.push({sc:"2.4.6",impact:"moderate",auditor:"NVDA",description:`Solo ${h.length} heading(s) para ${p.length} párrafos — tecla H de NVDA no puede navegar`,element:"<body>",fix:"Agrega headings descriptivos."});
  doc.querySelectorAll("[aria-live]").forEach(el=>{
    if(!el.hasAttribute("aria-label")&&!el.getAttribute("role"))
      findings.push({sc:"4.1.2",impact:"minor",auditor:"NVDA",description:"aria-live sin label ni role — NVDA anuncia sin contexto",element:serializeEl(el),fix:"Agrega aria-label o role=status/alert."});
  });
}

// ── JAWS ─────────────────────────────────────────────────────────────────────
function jawsHeuristics(doc,findings){
  // JAWS: tables sin summary o caption pierden contexto
  doc.querySelectorAll("table").forEach(el=>{
    const hasCaption=!!el.querySelector("caption");
    const hasSummary=el.hasAttribute("summary")||el.hasAttribute("aria-label")||el.hasAttribute("aria-labelledby");
    if(!hasCaption&&!hasSummary)
      findings.push({sc:"1.3.1",impact:"moderate",auditor:"JAWS",description:"Tabla sin <caption> ni aria-label — JAWS no puede identificar su propósito",element:serializeEl(el),fix:"Agrega <caption>Nombre descriptivo</caption> o aria-label a la tabla."});
  });
  // JAWS: frames/iframes sin title
  doc.querySelectorAll("iframe,frame").forEach(el=>{
    if(!el.getAttribute("title")&&!el.getAttribute("aria-label"))
      findings.push({sc:"4.1.2",impact:"serious",auditor:"JAWS",description:"iframe sin title — JAWS lo anuncia como 'frame sin título'",element:serializeEl(el),fix:'Agrega title="Descripción del contenido" al iframe.'});
  });
  // JAWS: links con misma URL y diferente texto
  const linkMap={};
  doc.querySelectorAll("a[href]").forEach(el=>{
    const href=el.getAttribute("href")||"";
    const text=(el.textContent||"").trim();
    if(!linkMap[href])linkMap[href]=[];
    if(text)linkMap[href].push(text);
  });
  Object.entries(linkMap).forEach(([href,texts])=>{
    if(texts.length>1&&new Set(texts).size>1)
      findings.push({sc:"2.4.4",impact:"moderate",auditor:"JAWS",description:`URL "${href.slice(-40)}" tiene múltiples enlaces con textos diferentes: ${[...new Set(texts)].join(", ")}`,element:`<a href="${href}">`,fix:"Usa el mismo texto para enlaces que van al mismo destino."});
  });
  // JAWS: listas de definición incorrectas
  doc.querySelectorAll("dl").forEach(el=>{
    const children=Array.from(el.children);
    const invalidChildren=children.filter(c=>!["dt","dd","div","script","template"].includes(c.tagName.toLowerCase()));
    if(invalidChildren.length>0)
      findings.push({sc:"1.3.1",impact:"moderate",auditor:"JAWS",description:"<dl> con elementos hijos inválidos — JAWS puede anunciarlos incorrectamente",element:serializeEl(el),fix:"Los hijos directos de <dl> deben ser <dt> o <dd>."});
  });
}

// ── TalkBack Android ──────────────────────────────────────────────────────────
function talkbackHeuristics(doc,findings){
  // TalkBack: touch targets pequeños
  doc.querySelectorAll("a,button,[role='button'],[role='link']").forEach(el=>{
    const s=el.getAttribute("style")||"";
    const wM=s.match(/width:\s*(\d+)px/),hM=s.match(/height:\s*(\d+)px/);
    if(wM&&hM&&(parseInt(wM[1])<48||parseInt(hM[1])<48))
      findings.push({sc:"2.5.8",impact:"serious",auditor:"TalkBack",description:`Target ${parseInt(wM[1])}×${parseInt(hM[1])}px — Android Material Design recomienda mínimo 48×48px`,element:serializeEl(el),fix:"Aumenta el área táctil a mínimo 48×48px."});
  });
  // TalkBack: imágenes con alt genérico
  doc.querySelectorAll("img[alt]").forEach(el=>{
    const alt=(el.getAttribute("alt")||"").toLowerCase();
    const genericAlts=["image","imagen","photo","foto","picture","img","icon","icono","logo"];
    if(genericAlts.includes(alt))
      findings.push({sc:"1.1.1",impact:"moderate",auditor:"TalkBack",description:`alt="${alt}" es demasiado genérico — TalkBack lo anuncia sin contexto`,element:serializeEl(el),fix:"Describe el contenido o propósito específico de la imagen."});
  });
  // TalkBack: elementos interactivos sin role
  doc.querySelectorAll("div[onclick],span[onclick]").forEach(el=>{
    findings.push({sc:"4.1.2",impact:"critical",auditor:"TalkBack",description:`<${el.tagName.toLowerCase()} onclick> sin role — TalkBack no lo identifica como interactivo`,element:serializeEl(el),fix:'Agrega role="button" tabindex="0" y maneja keydown Enter/Space.'});
  });
  // TalkBack: viewport con user-scalable=no
  doc.querySelectorAll("meta[name='viewport']").forEach(el=>{
    const c=el.getAttribute("content")||"";
    if(c.includes("user-scalable=no")||c.includes("maximum-scale=1"))
      findings.push({sc:"1.4.4",impact:"serious",auditor:"TalkBack",description:"viewport con user-scalable=no — usuarios con baja visión no pueden hacer zoom en Android",element:serializeEl(el),fix:"Elimina user-scalable=no y maximum-scale=1 del meta viewport."});
  });
}

// ── Narrator Windows ──────────────────────────────────────────────────────────
function narratorHeuristics(doc,findings){
  // Narrator: muy dependiente de landmark navigation
  const landmarks=["main","nav","aside","header","footer","section[aria-label]","[role='main']","[role='navigation']"];
  if(landmarks.filter(s=>!!doc.querySelector(s)).length<3)
    findings.push({sc:"2.4.1",impact:"serious",auditor:"Narrator",description:"Narrator depende fuertemente de landmarks para navegar — menos de 3 detectados",element:"<body>",fix:"Usa main, nav, header, footer y aside como landmarks semánticos."});
  // Narrator: headings son la principal forma de navegación
  const h=doc.querySelectorAll("h1,h2,h3,h4,h5,h6");
  if(h.length===0)
    findings.push({sc:"2.4.6",impact:"critical",auditor:"Narrator",description:"Sin headings en la página — Narrator no puede navegar por secciones",element:"<body>",fix:"Agrega estructura de headings h1→h2→h3."});
  // Narrator: botones con solo iconos
  doc.querySelectorAll("button").forEach(el=>{
    const hasIcon=el.querySelector("svg,img,[class*='icon'],[class*='fa-']");
    const text=(el.textContent||"").trim();
    const label=el.getAttribute("aria-label");
    if(hasIcon&&!text&&!label)
      findings.push({sc:"4.1.2",impact:"critical",auditor:"Narrator",description:"Botón con solo ícono sin aria-label — Narrator lo anuncia como 'botón'",element:serializeEl(el),fix:'Agrega aria-label="Nombre descriptivo" al botón con ícono.'});
  });
}

// ── Virtual SR ────────────────────────────────────────────────────────────────
function virtualHeuristics(doc,findings){
  doc.querySelectorAll("a img[alt=''], a img:not([alt])").forEach(el=>{
    const link=el.closest("a");
    if(!(link.textContent||"").trim())
      findings.push({sc:"1.1.1",impact:"critical",auditor:"Virtual",description:"Imagen en enlace con alt vacío y sin texto",element:serializeEl(link),fix:"Agrega alt descriptivo a la imagen."});
  });
  doc.querySelectorAll("[tabindex]").forEach(el=>{
    const val=parseInt(el.getAttribute("tabindex"),10);
    if(val>0)
      findings.push({sc:"2.4.3",impact:"moderate",auditor:"Virtual",description:`tabindex=${val} — cursor virtual sigue el DOM`,element:serializeEl(el),fix:"Usa tabindex=0 y reordena el DOM."});
  });
}

export async function runAudit(html, auditorType="virtual"){
  const dom=new JSDOM(html,{runScripts:"dangerously"});
  const scriptEl=dom.window.document.createElement("script");
  scriptEl.textContent=axe.source;
  dom.window.document.head.appendChild(scriptEl);

  let axeResults={violations:[],passes:[],incomplete:[]};
  try{
    axeResults=await new Promise((resolve,reject)=>{
      dom.window.axe.run(dom.window.document,{reporter:"v2",runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}},
        (err,res)=>(err?reject(err):resolve(res)));
    });
  }catch(_){}

  const customFindings=customChecks(dom,auditorType);
  const bySC={};
  for(const sc of Object.keys(SC_MAP)) bySC[sc]={...SC_MAP[sc],sc,violations:[],passes:0};
  for(const v of axeResults.violations||[]) for(const[sc,meta]of Object.entries(SC_MAP)) if(meta.rules.includes(v.id)) bySC[sc].violations.push({rule:v.id,impact:v.impact,description:v.description,help:v.help,nodes:v.nodes.slice(0,3).map(n=>({html:n.html?.slice(0,200),failureSummary:n.failureSummary}))});
  for(const f of customFindings) if(bySC[f.sc]) bySC[f.sc].violations.push({rule:"custom-heuristic",impact:f.impact,description:f.description,help:f.fix,partial:f.partial||false,auditorSpecific:f.auditor||null,nodes:[{html:f.element}]});
  for(const p of axeResults.passes||[]) for(const[sc,meta]of Object.entries(SC_MAP)) if(meta.rules.includes(p.id)) bySC[sc].passes++;

  const totalViolations=Object.values(bySC).reduce((acc,s)=>acc+s.violations.length,0);
  const criticalSCs=Object.values(bySC).filter(s=>s.violations.some(v=>v.impact==="critical"));
  const score=Math.max(0,Math.round(100-totalViolations*3-criticalSCs.length*6));

  return{
    auditor:auditorType,score,
    summary:{total_violations:totalViolations,critical_scs:criticalSCs.map(s=>s.sc),scs_with_violations:Object.values(bySC).filter(s=>s.violations.length>0).map(s=>s.sc)},
    results:bySC,
    axe_raw:{violations:axeResults.violations?.length??0,passes:axeResults.passes?.length??0}
  };
}
