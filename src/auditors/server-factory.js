import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runAudit, SC_MAP } from "../checks/wcag-engine.js";

const AUDITOR_META = {
  voiceover: {
    name:"mcp-voiceover-auditor", version:"2.0.0",
    displayName:"VoiceOver Auditor (macOS + Safari)",
    platform:"macOS · iOS legacy · Safari",
    quirks:["aria-label en div/span sin role ignorado en Safari","role=text inválido","Rotor requiere 2+ landmarks","VoiceOver anuncia display:none diferente a aria-hidden","title attribute ignorado en Safari moderno"]
  },
  "voiceover-ios": {
    name:"mcp-voiceover-ios-auditor", version:"1.0.0",
    displayName:"VoiceOver iOS Auditor (iPhone/iPad + Safari móvil)",
    platform:"iOS · iPadOS · Safari móvil",
    quirks:["Touch targets mínimo 44×44px (Apple HIG)","Gestos de deslizar cambian el modo de interacción","inputmode incorrecto muestra teclado equivocado","Pinch-to-zoom bloqueado por user-scalable=no","VoiceOver iOS tiene comportamiento distinto al de macOS en tablas y formularios"]
  },
  nvda: {
    name:"mcp-nvda-auditor", version:"2.0.0",
    displayName:"NVDA Auditor (Windows + Firefox/Chrome)",
    platform:"Windows · Firefox · Chrome",
    quirks:["Browse mode: tecla H navega por headings — densidad crítica","aria-live sin role anuncia sin contexto","title como nombre de respaldo","tabindex positivo rompe cursor virtual","role=alert se anuncia inmediatamente en NVDA"]
  },
  jaws: {
    name:"mcp-jaws-auditor", version:"1.0.0",
    displayName:"JAWS Auditor (Windows + IE/Chrome)",
    platform:"Windows · Internet Explorer · Chrome",
    quirks:["Tablas sin caption o summary pierden contexto en JAWS","iframes sin title anunciados como 'frame sin título'","Links con misma URL y diferente texto confunden a JAWS","JAWS lee listas de definición (dl/dt/dd) de forma especial","JAWS Forms Mode activa en inputs — los atajos de teclado cambian"]
  },
  talkback: {
    name:"mcp-talkback-auditor", version:"1.0.0",
    displayName:"TalkBack Auditor (Android + Chrome)",
    platform:"Android · Chrome móvil",
    quirks:["Touch targets mínimo 48×48px (Material Design)","user-scalable=no bloquea zoom en Android","div/span con onclick sin role invisible para TalkBack","alt genérico (image, icon) no aporta contexto","TalkBack usa gestos de exploración táctil — orden DOM es crítico"]
  },
  narrator: {
    name:"mcp-narrator-auditor", version:"1.0.0",
    displayName:"Narrator Auditor (Windows)",
    platform:"Windows · Edge · Chrome",
    quirks:["Narrator depende fuertemente de landmarks para navegar","Headings son la principal forma de navegar en Narrator","Botones con solo ícono sin aria-label anunciados como 'botón'","Narrator tiene soporte ARIA más limitado que NVDA y JAWS","Scan Mode similar al Browse Mode de NVDA"]
  },
  virtual: {
    name:"mcp-virtual-screen-reader-auditor", version:"2.0.0",
    displayName:"Virtual Screen Reader Auditor (Spec pura)",
    platform:"Spec ARIA · Sin browser · CI/CD",
    quirks:["Sin quirks de browser — spec ARIA pura","tabindex positivo siempre flaggeado","Accname-1.1 para cálculo de nombres","Ideal para pipelines de CI — sin dependencias de OS"]
  }
};

const FIXES = {
  "1.1.1":'Agrega alt descriptivo a imágenes. alt="" para decorativas.',
  "1.2.1":"Provee transcripción o alternativa textual para audio/video.",
  "1.2.2":"Agrega <track kind='captions' src='captions.vtt'>.",
  "1.2.3":"Provee audiodescripción o transcripción alternativa.",
  "1.2.5":"Agrega pista de audiodescripción al video.",
  "1.3.1":"Usa HTML semántico: listas, tablas con th, labels para inputs.",
  "1.3.2":"Verifica que el orden DOM coincida con el orden lógico de lectura.",
  "1.3.3":"No uses solo forma, color o posición para transmitir información.",
  "1.3.4":"Elimina restricciones de orientación en meta viewport y CSS.",
  "1.3.5":"Agrega autocomplete a inputs de datos personales.",
  "1.4.1":"Los enlaces y controles deben diferenciarse por más que el color.",
  "1.4.2":"Agrega controles visibles para audio que se reproduce automáticamente.",
  "1.4.3":"Contraste mínimo 4.5:1 para texto normal, 3:1 para texto grande.",
  "1.4.4":"Usa rem/em para font-size. No bloquees el zoom del navegador.",
  "1.4.5":"Reemplaza imágenes de texto con texto real estilizado con CSS.",
  "1.4.10":"Usa layout fluido. Evita width fija mayor a 320px.",
  "1.4.11":"Contraste mínimo 3:1 para bordes de inputs y componentes de UI.",
  "1.4.12":"No uses !important en line-height, letter-spacing ni word-spacing.",
  "1.4.13":"Tooltips deben ser persistentes, descartables y hovereables.",
  "2.1.1":"Toda funcionalidad operable con teclado. Implementa patrones ARIA APG.",
  "2.1.2":"Modales cierran con Esc. Focus regresa al trigger al cerrar.",
  "2.1.4":"Permite desactivar o reasignar atajos de una sola tecla.",
  "2.2.1":"Permite extender o desactivar límites de tiempo.",
  "2.2.2":"Agrega botón de pausa a contenido que se mueve automáticamente.",
  "2.3.1":"No más de 3 destellos por segundo. Usa prefers-reduced-motion.",
  "2.4.1":"Agrega skip link y usa landmarks main, nav, header, footer.",
  "2.4.2":"Título descriptivo: <title>Nombre de página | Sitio</title>.",
  "2.4.3":"Evita tabindex positivo. Gestiona foco en modales y contenido dinámico.",
  "2.4.4":"Texto de enlace descriptivo. Evita 'leer más' o 'clic aquí'.",
  "2.4.5":"Provee navegación + búsqueda, o navegación + sitemap.",
  "2.4.6":"Headings descriptivos. No saltes niveles (h1→h2→h3).",
  "2.4.7":"*:focus-visible { outline: 2px solid #005fcc; outline-offset: 2px; }",
  "2.4.11":"Usa scroll-padding-top para compensar headers fijos.",
  "2.5.1":"Provee alternativa de un solo puntero para gestos complejos.",
  "2.5.3":"El aria-label debe contener el texto visible del elemento.",
  "2.5.7":"Provee alternativa sin arrastre para funciones de drag & drop.",
  "2.5.8":"Target mínimo 24×24px. 44×44px recomendado para touch.",
  "3.1.1":'Agrega lang="es" al elemento <html>.',
  "3.1.2":'Agrega lang="en" a fragmentos en otro idioma.',
  "3.2.1":"No uses onfocus para navegar o abrir modales.",
  "3.2.2":"No navegues automáticamente al cambiar un select. Usa botón 'Ir'.",
  "3.2.3":"El menú de navegación debe estar en la misma posición en todas las páginas.",
  "3.2.4":"Los componentes con la misma función deben identificarse igual.",
  "3.2.6":"Incluye enlace de ayuda o contacto en la misma ubicación en todas las páginas.",
  "3.3.1":'Usa aria-invalid="true" y aria-describedby para mensajes de error.',
  "3.3.2":"Etiqueta todos los inputs. No uses solo placeholder como label.",
  "3.3.3":"El mensaje de error debe explicar cómo corregir el problema.",
  "3.3.4":"Permite revisar y confirmar antes de enviar datos importantes.",
  "3.3.7":'Usa autocomplete para evitar que el usuario repita datos.',
  "3.3.8":"Usa magic links, passkeys o métodos sin CAPTCHA visual.",
  "4.1.2":"Todos los componentes necesitan name, role y value correctos.",
  "4.1.3":'Usa role="alert" para errores urgentes, aria-live="polite" para confirmaciones.'
};

export function createAuditorServer(auditorType){
  const meta=AUDITOR_META[auditorType];
  const server=new McpServer({name:meta.name,version:meta.version});

  server.tool("audit_html",
    {html:z.string().describe("HTML a auditar"), sc_filter:z.array(z.string()).optional().describe("Filtrar por SC ej: ['1.1.1','4.1.2']"), verbose:z.boolean().optional().default(false), show_partial:z.boolean().optional().default(true).describe("Incluir resultados de SC parcialmente automatizables")},
    async({html,sc_filter,verbose,show_partial})=>{
      const result=await runAudit(html,auditorType);
      let filtered=result.results;
      if(sc_filter?.length) filtered=Object.fromEntries(Object.entries(filtered).filter(([sc])=>sc_filter.includes(sc)));
      if(!show_partial) filtered=Object.fromEntries(Object.entries(filtered).filter(([,d])=>!d.partial));
      const violationsBySC=Object.entries(filtered).filter(([,d])=>d.violations.length>0).map(([sc,d])=>({sc,label:d.label,level:d.level,partial:d.partial||false,violations:verbose?d.violations:d.violations.map(v=>({rule:v.rule,impact:v.impact,description:v.description,help:v.help,partial:v.partial||false,auditorSpecific:v.auditorSpecific||null,node:v.nodes?.[0]?.html?.slice(0,150)}))}));
      return{content:[{type:"text",text:JSON.stringify({auditor:meta.displayName,platform:meta.platform,score:result.score,summary:result.summary,violations_by_sc:violationsBySC,axe_stats:result.axe_raw,auditor_quirks:meta.quirks},null,2)}]};
    }
  );

  server.tool("explain_sc",{sc:z.string().describe("SC WCAG ej: '1.3.1'")},
    async({sc})=>{
      const info=SC_MAP[sc];
      if(!info) return{content:[{type:"text",text:`SC ${sc} no en cobertura. Disponibles: ${Object.keys(SC_MAP).join(", ")}`}]};
      return{content:[{type:"text",text:JSON.stringify({sc,label:info.label,level:info.level,partial:info.partial||false,axe_rules:info.rules,auditor:meta.displayName,platform:meta.platform,fix:FIXES[sc]||"Ver documentación WCAG 2.2.",wcag_url:`https://www.w3.org/WAI/WCAG22/Understanding/${sc.replace(".","")}.html`},null,2)}]};
    }
  );

  server.tool("list_coverage",{show_partial:z.boolean().optional().default(true)},
    async({show_partial})=>{
      let coverage=Object.entries(SC_MAP).map(([sc,info])=>({sc,label:info.label,level:info.level,partial:info.partial||false,axe_rules:info.rules.length}));
      if(!show_partial) coverage=coverage.filter(c=>!c.partial);
      const complete=coverage.filter(c=>!c.partial);
      const partial=coverage.filter(c=>c.partial);
      return{content:[{type:"text",text:JSON.stringify({auditor:meta.displayName,platform:meta.platform,coverage_summary:{total:coverage.length,fully_automated:complete.length,partially_automated:partial.length},full_coverage:complete,partial_coverage:partial,auditor_quirks:meta.quirks},null,2)}]};
    }
  );

  server.tool("suggest_fix",
    {sc:z.string().describe("SC número"), element_html:z.string().optional()},
    async({sc,element_html})=>{
      return{content:[{type:"text",text:JSON.stringify({sc,label:SC_MAP[sc]?.label,auditor:meta.displayName,platform:meta.platform,fix_guidance:FIXES[sc]||"Ver documentación WCAG 2.2.",auditor_quirks:meta.quirks,element:element_html||null,wcag_url:`https://www.w3.org/WAI/WCAG22/Understanding/${sc.replace(".","")}.html`},null,2)}]};
    }
  );

  return server;
}

export async function startServer(auditorType){
  const server=createAuditorServer(auditorType);
  const transport=new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(`✓ ${AUDITOR_META[auditorType].displayName} MCP server running\n`);
}
