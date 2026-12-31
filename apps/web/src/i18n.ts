import { ref } from 'vue';

export type Lang = 'en' | 'es' | 'pt';

const en = {
  tagline: 'Cutting plans, offcut stock and shop-floor tracking',
  navDashboard: 'Dashboard', navProjects: 'Projects', navMaterials: 'Materials', navOffcuts: 'Offcuts', navShop: 'Shop floor',
  logout: 'Sign out', roleOWNER: 'Owner', roleOPERATOR: 'Operator',
  signIn: 'Sign in', createAccount: 'Create account', email: 'E-mail', password: 'Password', name: 'Your name', workshopName: 'Workshop name',
  tryDemo: 'Try the demo', demoHint: 'Demo workshop with materials, offcuts and a kitchen project ready to optimize.',
  noAccount: "Don't have an account?", haveAccount: 'Already have an account?', passwordHint: 'At least 10 characters, with letters and numbers.',
  heroTitle: 'From parts list to finished pieces.', heroText: 'Optimize every material, reuse your offcuts automatically, print QR labels and track each piece as it comes off the saw.',
  dashTitle: 'Dashboard', activeProjects: 'Active projects', piecesWeek: 'Pieces cut this week', offcutsStock: 'Offcuts in stock',
  savings30: 'Saved with offcuts · 30 days', yield30: 'Material yield · 30 days', sheets30: 'New sheets · 30 days',
  inProduction: 'In production', noneInProduction: 'Nothing on the saw right now.',
  status_DRAFT: 'Draft', status_QUOTED: 'Quoted', status_IN_PRODUCTION: 'In production', status_DONE: 'Done',
  materialsTitle: 'Materials', materialsIntro: 'Sheet goods you cut. Each one is optimized separately.',
  addMaterial: 'Add material', editMaterial: 'Edit material', save: 'Save', cancel: 'Cancel', archive: 'Archive', edit: 'Edit',
  materialName: 'Name', thickness: 'Thickness (mm)', width: 'Width', height: 'Height', sheetSize: 'Sheet (mm)',
  kerf: 'Blade (mm)', trim: 'Trim (mm)', grain: 'Grain', pricePerSheet: 'Price per sheet', inStock: 'in stock',
  settingsTitle: 'Pricing & stock rules', currency: 'Currency', bandingPerM: 'Edge banding / m', cuttingPerM: 'Cutting / m',
  minOffcut: 'Keep offcuts from (mm)', minOffcutHint: 'Leftovers at least this size go back into stock.', saved: 'Saved',
  offcutsTitle: 'Offcut stock', offcutsIntro: 'Leftovers big enough to reuse. Every optimization fills them before opening a new sheet.',
  addOffcut: 'Add offcut', material: 'Material', discard: 'Discard', fromProject: 'From a plan', manual: 'Added by hand',
  totalArea: '{n} offcuts · {m} m²', emptyOffcuts: 'No offcuts in stock yet. They appear here after your first plan.',
  projectsTitle: 'Projects', newProject: 'New project', customer: 'Customer', projectName: 'Project', parts: 'Parts', lastPlan: 'Last plan',
  create: 'Create', emptyProjects: 'No projects yet. Create one to start.',
  partsTitle: 'Parts', saveParts: 'Save parts', unsaved: 'Unsaved changes', savedOk: 'All changes saved',
  optimize: 'Optimize', reoptimize: 'Re-optimize', optimizing: 'Optimizing… {p}%', queued: 'Queued…', failed: 'Optimization failed: {e}',
  deleteProject: 'Delete project', confirmDelete: 'Delete this project and its plan?', importCsv: 'Import CSV', exportCsv: 'Export CSV',
  addPart: 'Add part', removePart: 'Remove {name}', partName: 'Name', qty: 'Qty', edges: 'Edge banding', edgeLong: 'Long', edgeShort: 'Short',
  chooseMaterial: 'Choose…', inProductionLock: 'Pieces are already being cut, so this plan is locked.', saveFirst: 'Save your parts first.',
  noMaterials: 'Create a material first.', planEmpty: 'Optimize to see the cutting plan, quote and labels.',
  newSheets: 'New sheets', stockSheets: 'Offcuts used', yield: 'Yield', cuts: 'Cuts', cost: 'Cost', savings: 'Saved',
  sheetN: 'Sheet {n}', offcutSheet: 'offcut', layout: 'Layout', sequence: 'Cut sequence', quote: 'Quote',
  line_sheets: 'Sheets', line_edgeBanding: 'Edge banding', line_cutting: 'Cutting', total: 'Total',
  cuttingPlanPdf: 'Cutting plan (PDF)', labelsPdf: 'Labels (PDF)', production: 'Production', piecesCut: '{c} of {t} pieces cut',
  tooBig: "These parts don't fit on the sheet:", solvedIn: '{n} strategies · {ms} ms', offcutsProduced: '{n} new offcuts saved to stock',
  step: 'Cut {i} of {n}', prev: 'Previous cut', next: 'Next cut', play: 'Play', pause: 'Pause', reset: 'Show all',
  trimCut: 'Trim', ripCut: 'Rip', crossCut: 'Cross-cut', mm: 'mm', m: 'm',
  importTitle: 'Import parts from CSV', importHelp: 'Paste from a spreadsheet: name, width, height, quantity, grain (yes/no). Header row is optional. Parts use the material selected above.',
  importReplace: 'Replace parts', importAppend: 'Add to parts', importErrors: '{n} line(s) skipped: {lines}', importNone: 'No valid rows found.',
  shopTitle: 'Shop floor', shopIntro: 'Scan the label of each piece as it comes off the saw.', scanCamera: 'Scan with camera', stopCamera: 'Stop camera',
  typeCode: 'Label code', markCut: 'Mark as cut', undo: 'Undo', lastScans: 'Last scans', alreadyCut: 'Already marked as cut',
  cameraUnsupported: "This browser can't read QR codes from the camera. Type the code printed on the label.",
  notFound: 'Label not found', sheetLabel: 'sheet {n}',
  status: 'Status', estimate: 'Live estimate', estimateHint: 'New sheets per material while you type. The real plan also uses your offcut stock.',
} as const;

type Messages = Record<keyof typeof en, string>;

const es: Messages = {
  tagline: 'Planes de corte, stock de retazos y seguimiento en el taller',
  navDashboard: 'Panel', navProjects: 'Proyectos', navMaterials: 'Materiales', navOffcuts: 'Retazos', navShop: 'Taller',
  logout: 'Salir', roleOWNER: 'Dueño', roleOPERATOR: 'Operador',
  signIn: 'Ingresar', createAccount: 'Crear cuenta', email: 'E-mail', password: 'Contraseña', name: 'Tu nombre', workshopName: 'Nombre del taller',
  tryDemo: 'Probar la demo', demoHint: 'Taller de demostración con materiales, retazos y un proyecto de cocina listo para optimizar.',
  noAccount: '¿No tienes cuenta?', haveAccount: '¿Ya tienes cuenta?', passwordHint: 'Al menos 10 caracteres, con letras y números.',
  heroTitle: 'De la lista de piezas a las piezas terminadas.', heroText: 'Optimiza cada material, reutiliza tus retazos automáticamente, imprime etiquetas QR y sigue cada pieza al salir de la sierra.',
  dashTitle: 'Panel', activeProjects: 'Proyectos activos', piecesWeek: 'Piezas cortadas esta semana', offcutsStock: 'Retazos en stock',
  savings30: 'Ahorro con retazos · 30 días', yield30: 'Aprovechamiento · 30 días', sheets30: 'Tableros nuevos · 30 días',
  inProduction: 'En producción', noneInProduction: 'Nada en la sierra ahora.',
  status_DRAFT: 'Borrador', status_QUOTED: 'Presupuestado', status_IN_PRODUCTION: 'En producción', status_DONE: 'Terminado',
  materialsTitle: 'Materiales', materialsIntro: 'Tableros que cortas. Cada uno se optimiza por separado.',
  addMaterial: 'Agregar material', editMaterial: 'Editar material', save: 'Guardar', cancel: 'Cancelar', archive: 'Archivar', edit: 'Editar',
  materialName: 'Nombre', thickness: 'Espesor (mm)', width: 'Ancho', height: 'Alto', sheetSize: 'Tablero (mm)',
  kerf: 'Sierra (mm)', trim: 'Refilado (mm)', grain: 'Veta', pricePerSheet: 'Precio por tablero', inStock: 'en stock',
  settingsTitle: 'Precios y reglas de stock', currency: 'Moneda', bandingPerM: 'Canto / m', cuttingPerM: 'Corte / m',
  minOffcut: 'Guardar retazos desde (mm)', minOffcutHint: 'Los sobrantes de al menos este tamaño vuelven al stock.', saved: 'Guardado',
  offcutsTitle: 'Stock de retazos', offcutsIntro: 'Sobrantes reutilizables. Cada optimización los usa antes de abrir un tablero nuevo.',
  addOffcut: 'Agregar retazo', material: 'Material', discard: 'Descartar', fromProject: 'De un plan', manual: 'Agregado a mano',
  totalArea: '{n} retazos · {m} m²', emptyOffcuts: 'Aún no hay retazos. Aparecen aquí después de tu primer plan.',
  projectsTitle: 'Proyectos', newProject: 'Nuevo proyecto', customer: 'Cliente', projectName: 'Proyecto', parts: 'Piezas', lastPlan: 'Último plan',
  create: 'Crear', emptyProjects: 'Aún no hay proyectos. Crea uno para empezar.',
  partsTitle: 'Piezas', saveParts: 'Guardar piezas', unsaved: 'Cambios sin guardar', savedOk: 'Todo guardado',
  optimize: 'Optimizar', reoptimize: 'Reoptimizar', optimizing: 'Optimizando… {p}%', queued: 'En cola…', failed: 'La optimización falló: {e}',
  deleteProject: 'Eliminar proyecto', confirmDelete: '¿Eliminar este proyecto y su plan?', importCsv: 'Importar CSV', exportCsv: 'Exportar CSV',
  addPart: 'Agregar pieza', removePart: 'Quitar {name}', partName: 'Nombre', qty: 'Cant.', edges: 'Canto', edgeLong: 'Largo', edgeShort: 'Corto',
  chooseMaterial: 'Elegir…', inProductionLock: 'Ya se están cortando piezas, así que este plan está bloqueado.', saveFirst: 'Guarda tus piezas primero.',
  noMaterials: 'Crea un material primero.', planEmpty: 'Optimiza para ver el plan de corte, el presupuesto y las etiquetas.',
  newSheets: 'Tableros nuevos', stockSheets: 'Retazos usados', yield: 'Aprovech.', cuts: 'Cortes', cost: 'Costo', savings: 'Ahorro',
  sheetN: 'Tablero {n}', offcutSheet: 'retazo', layout: 'Plano', sequence: 'Secuencia de corte', quote: 'Presupuesto',
  line_sheets: 'Tableros', line_edgeBanding: 'Canto', line_cutting: 'Corte', total: 'Total',
  cuttingPlanPdf: 'Plan de corte (PDF)', labelsPdf: 'Etiquetas (PDF)', production: 'Producción', piecesCut: '{c} de {t} piezas cortadas',
  tooBig: 'Estas piezas no caben en el tablero:', solvedIn: '{n} estrategias · {ms} ms', offcutsProduced: '{n} retazos nuevos guardados en stock',
  step: 'Corte {i} de {n}', prev: 'Corte anterior', next: 'Siguiente corte', play: 'Reproducir', pause: 'Pausa', reset: 'Ver todo',
  trimCut: 'Refilado', ripCut: 'Longitudinal', crossCut: 'Transversal', mm: 'mm', m: 'm',
  importTitle: 'Importar piezas desde CSV', importHelp: 'Pega desde una planilla: nombre, ancho, alto, cantidad, veta (sí/no). El encabezado es opcional. Las piezas usan el material elegido arriba.',
  importReplace: 'Reemplazar piezas', importAppend: 'Agregar a las piezas', importErrors: '{n} línea(s) omitida(s): {lines}', importNone: 'No se encontraron filas válidas.',
  shopTitle: 'Taller', shopIntro: 'Escanea la etiqueta de cada pieza al salir de la sierra.', scanCamera: 'Escanear con cámara', stopCamera: 'Detener cámara',
  typeCode: 'Código de etiqueta', markCut: 'Marcar como cortada', undo: 'Deshacer', lastScans: 'Últimos escaneos', alreadyCut: 'Ya estaba marcada como cortada',
  cameraUnsupported: 'Este navegador no puede leer QR con la cámara. Escribe el código impreso en la etiqueta.',
  notFound: 'Etiqueta no encontrada', sheetLabel: 'tablero {n}',
  status: 'Estado', estimate: 'Estimación en vivo', estimateHint: 'Tableros nuevos por material mientras escribes. El plan real también usa tu stock de retazos.',
};

const pt: Messages = {
  tagline: 'Planos de corte, estoque de sobras e controle da produção',
  navDashboard: 'Painel', navProjects: 'Projetos', navMaterials: 'Materiais', navOffcuts: 'Sobras', navShop: 'Oficina',
  logout: 'Sair', roleOWNER: 'Dono', roleOPERATOR: 'Operador',
  signIn: 'Entrar', createAccount: 'Criar conta', email: 'E-mail', password: 'Senha', name: 'Seu nome', workshopName: 'Nome da marcenaria',
  tryDemo: 'Testar a demo', demoHint: 'Marcenaria de demonstração com materiais, sobras e um projeto de cozinha pronto para otimizar.',
  noAccount: 'Não tem conta?', haveAccount: 'Já tem conta?', passwordHint: 'Pelo menos 10 caracteres, com letras e números.',
  heroTitle: 'Da lista de peças às peças prontas.', heroText: 'Otimize cada material, reaproveite as sobras automaticamente, imprima etiquetas com QR e acompanhe cada peça saindo da serra.',
  dashTitle: 'Painel', activeProjects: 'Projetos ativos', piecesWeek: 'Peças cortadas na semana', offcutsStock: 'Sobras em estoque',
  savings30: 'Economia com sobras · 30 dias', yield30: 'Aproveitamento · 30 dias', sheets30: 'Chapas novas · 30 dias',
  inProduction: 'Em produção', noneInProduction: 'Nada na serra agora.',
  status_DRAFT: 'Rascunho', status_QUOTED: 'Orçado', status_IN_PRODUCTION: 'Em produção', status_DONE: 'Concluído',
  materialsTitle: 'Materiais', materialsIntro: 'Chapas que você corta. Cada uma é otimizada separadamente.',
  addMaterial: 'Adicionar material', editMaterial: 'Editar material', save: 'Salvar', cancel: 'Cancelar', archive: 'Arquivar', edit: 'Editar',
  materialName: 'Nome', thickness: 'Espessura (mm)', width: 'Largura', height: 'Altura', sheetSize: 'Chapa (mm)',
  kerf: 'Disco (mm)', trim: 'Refilo (mm)', grain: 'Veio', pricePerSheet: 'Preço por chapa', inStock: 'em estoque',
  settingsTitle: 'Preços e regras de estoque', currency: 'Moeda', bandingPerM: 'Fita de borda / m', cuttingPerM: 'Corte / m',
  minOffcut: 'Guardar sobras a partir de (mm)', minOffcutHint: 'Sobras com pelo menos esse tamanho voltam para o estoque.', saved: 'Salvo',
  offcutsTitle: 'Estoque de sobras', offcutsIntro: 'Sobras que dá para reaproveitar. Toda otimização usa elas antes de abrir uma chapa nova.',
  addOffcut: 'Adicionar sobra', material: 'Material', discard: 'Descartar', fromProject: 'De um plano', manual: 'Adicionada à mão',
  totalArea: '{n} sobras · {m} m²', emptyOffcuts: 'Ainda não há sobras. Elas aparecem aqui depois do primeiro plano.',
  projectsTitle: 'Projetos', newProject: 'Novo projeto', customer: 'Cliente', projectName: 'Projeto', parts: 'Peças', lastPlan: 'Último plano',
  create: 'Criar', emptyProjects: 'Ainda não há projetos. Crie um para começar.',
  partsTitle: 'Peças', saveParts: 'Salvar peças', unsaved: 'Alterações não salvas', savedOk: 'Tudo salvo',
  optimize: 'Otimizar', reoptimize: 'Otimizar de novo', optimizing: 'Otimizando… {p}%', queued: 'Na fila…', failed: 'A otimização falhou: {e}',
  deleteProject: 'Excluir projeto', confirmDelete: 'Excluir este projeto e o plano dele?', importCsv: 'Importar CSV', exportCsv: 'Exportar CSV',
  addPart: 'Adicionar peça', removePart: 'Remover {name}', partName: 'Nome', qty: 'Qtd.', edges: 'Fita de borda', edgeLong: 'Longo', edgeShort: 'Curto',
  chooseMaterial: 'Escolher…', inProductionLock: 'Já há peças sendo cortadas, então este plano está travado.', saveFirst: 'Salve as peças primeiro.',
  noMaterials: 'Cadastre um material primeiro.', planEmpty: 'Otimize para ver o plano de corte, o orçamento e as etiquetas.',
  newSheets: 'Chapas novas', stockSheets: 'Sobras usadas', yield: 'Aproveit.', cuts: 'Cortes', cost: 'Custo', savings: 'Economia',
  sheetN: 'Chapa {n}', offcutSheet: 'sobra', layout: 'Plano', sequence: 'Sequência de cortes', quote: 'Orçamento',
  line_sheets: 'Chapas', line_edgeBanding: 'Fita de borda', line_cutting: 'Corte', total: 'Total',
  cuttingPlanPdf: 'Plano de corte (PDF)', labelsPdf: 'Etiquetas (PDF)', production: 'Produção', piecesCut: '{c} de {t} peças cortadas',
  tooBig: 'Estas peças não cabem na chapa:', solvedIn: '{n} estratégias · {ms} ms', offcutsProduced: '{n} sobras novas guardadas no estoque',
  step: 'Corte {i} de {n}', prev: 'Corte anterior', next: 'Próximo corte', play: 'Reproduzir', pause: 'Pausar', reset: 'Ver tudo',
  trimCut: 'Refilo', ripCut: 'Longitudinal', crossCut: 'Transversal', mm: 'mm', m: 'm',
  importTitle: 'Importar peças de um CSV', importHelp: 'Cole de uma planilha: nome, largura, altura, quantidade, veio (sim/não). O cabeçalho é opcional. As peças usam o material escolhido acima.',
  importReplace: 'Substituir peças', importAppend: 'Adicionar às peças', importErrors: '{n} linha(s) ignorada(s): {lines}', importNone: 'Nenhuma linha válida encontrada.',
  shopTitle: 'Oficina', shopIntro: 'Escaneie a etiqueta de cada peça quando ela sair da serra.', scanCamera: 'Escanear com a câmera', stopCamera: 'Parar câmera',
  typeCode: 'Código da etiqueta', markCut: 'Marcar como cortada', undo: 'Desfazer', lastScans: 'Últimas leituras', alreadyCut: 'Já estava marcada como cortada',
  cameraUnsupported: 'Este navegador não lê QR pela câmera. Digite o código impresso na etiqueta.',
  notFound: 'Etiqueta não encontrada', sheetLabel: 'chapa {n}',
  status: 'Status', estimate: 'Estimativa ao vivo', estimateHint: 'Chapas novas por material enquanto você digita. O plano de verdade também usa o seu estoque de sobras.',
};

const messages: Record<Lang, Messages> = { en, es, pt };
export type MessageKey = keyof typeof en;

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem('sl.lang');
    if (saved === 'en' || saved === 'es' || saved === 'pt') return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = navigator.language.slice(0, 2).toLowerCase();
  return nav === 'es' || nav === 'pt' ? nav : 'en';
}

export const lang = ref<Lang>(initialLang());
export const locale = () => ({ en: 'en-US', es: 'es', pt: 'pt-BR' })[lang.value];

export function setLang(l: Lang) {
  lang.value = l;
  document.documentElement.lang = l === 'pt' ? 'pt-BR' : l;
  try {
    localStorage.setItem('sl.lang', l);
  } catch {
    /* storage unavailable */
  }
}

export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  let text = messages[lang.value][key];
  for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v));
  return text;
}

export const num = (n: number, digits = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(n);
export const pct = (n: number) => new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 1 }).format(n);
export const money = (n: number, currency: string) => new Intl.NumberFormat(locale(), { style: 'currency', currency }).format(n);
