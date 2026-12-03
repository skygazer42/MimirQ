// Semantic icon inks, shared by the product, catalog and downloadable SVGs.
export const iconPalette = {
  ink: ['218 18% 15%', '36 16% 91%'],
  source: ['176 31% 34%', '176 36% 66%'],
  knowledge: ['13.5 52% 42%', '17 70% 72%'],
  process: ['211 35% 43%', '209 42% 72%'],
  analysis: ['255 27% 46%', '255 45% 76%'],
  governance: ['148 30% 34%', '148 32% 66%'],
  pdf: ['2 55% 44%', '3 65% 70%'],
  word: ['212 52% 43%', '212 64% 73%'],
  sheet: ['151 35% 34%', '151 38% 64%'],
  slides: ['17 58% 43%', '19 70% 70%'],
  code: ['34 65% 33%', '38 58% 65%'],
  media: ['269 28% 46%', '269 40% 75%'],
  neutral: ['217 12% 42%', '215 14% 68%'],
}

// Only object glyphs have a colored appearance. Controls stay monochrome.
export const iconColorRules = {
  Dataset: 'knowledge',
  KnowledgeBase: 'source',
  Parsing: 'source',
  Chunking: 'knowledge',
  KnowledgeGraph: 'source',
  Retrieval: 'source',
  Precheck: 'knowledge',
  DatasetProfile: 'source',
  Ontology: 'knowledge',
  DataGovernance: 'governance',
  RuleSet: 'governance',
  Ingestion: 'source',
  IngestionMonitor: 'process',
  Quarantine: 'slides',
  Prompts: 'knowledge',
  Conversation: 'knowledge',
  ConversationAdd: 'knowledge',
  ConversationHistory: 'knowledge',
  Feedback: 'governance',
  Evaluation: 'analysis',
  GraphEvaluation: 'analysis',
  GraphSnapshot: 'analysis',
  RetrievalAblation: 'analysis',
  RagVisualization: 'analysis',
  Reports: 'analysis',
  Usage: 'analysis',
  Diagnostics: 'process',
  AuditLog: 'neutral',
  AccessReview: 'governance',
  Members: 'process',
  Groups: 'process',
  ProfileDiscovery: 'governance',
  Settings: 'neutral',
  Automation: 'process',
  Processor: 'process',
  LocalModel: 'process',
  Reranker: 'analysis',
  Model: 'process',
  Document: 'knowledge',
  Table2: 'source',
  Database: 'source',
  File: 'neutral',
  FilePdf: 'pdf',
  FileMarkdown: 'process',
  FileSpreadsheet: 'sheet',
  FileCode: 'code',
  FileJson: 'code',
  FileType: 'word',
  FileImage: 'media',
  FileArchive: 'code',
  Presentation: 'slides',
  Image: 'media',
  Activity: 'knowledge',
  Blocks: 'source',
  Layout: 'knowledge',
  Settings2: 'source',
  ExternalBridge: 'knowledge',
  Link: 'knowledge',
  Gauge: 'source',
  Server: 'knowledge',
  Cloud: 'source',
  UploadCloud: 'source',
  CloudCog: 'source',
  Globe: 'source',
  KeyRound: 'knowledge',
  Lock: 'knowledge',
  LockKeyhole: 'knowledge',
  FolderOpen: 'source',
  Folder: 'source',
  FolderTree: 'source',
  Box: 'knowledge',
  BarChart: 'source',
  LineChart: 'knowledge',
  Braces: 'source',
  Workflow: 'knowledge',
  ClipboardList: 'source',
  GitBranch: 'source',
  GitCompare: 'knowledge',
  Route: 'knowledge',
  FlaskConical: 'source',
  Target: 'knowledge',
  ShieldCheck: 'source',
  Shield: 'source',
  ShieldAlert: 'source',
  FileStack: 'source',
  Archive: 'knowledge',
  Tag: 'source',
  Tags: 'source',
}

export function iconFillNodes(nodes) {
  // Use closed body shapes only; open arrows and text strokes never become fills.
  return nodes.flatMap(([tag, attrs]) => {
    if (['rect', 'circle', 'ellipse', 'polygon'].includes(tag) && attrs.stroke !== 'none') {
      return [[tag, { ...attrs, fill: 'currentColor', stroke: 'none' }]]
    }
    if (tag !== 'path' || typeof attrs.d !== 'string') return []
    const closeIndex = attrs.d.search(/z/i)
    if (closeIndex === -1) return []
    const closedBody = attrs.d.slice(0, closeIndex + 1)
    return [['path', { d: closedBody, fill: 'currentColor', stroke: 'none' }]]
  })
}

export function iconColorCss() {
  const entries = Object.entries(iconPalette)
  return [
    '/* Generated from scripts/platform-icon-colors.mjs. */',
    ':root {',
    ...entries.map(([name, [light]]) => `  --icon-${name}: ${light};`),
    '}',
    '.dark, [data-theme="dark"] {',
    ...entries.map(([name, [, dark]]) => `  --icon-${name}: ${dark};`),
    '}',
    ...entries.map(
      ([name]) =>
        `svg[data-icon-appearance="color"][data-icon-tone="${name}"], .icon-ink-${name} { color: hsl(var(--icon-${name})); }`,
    ),
    'svg[data-icon-appearance="color"][data-icon-style="swiss"], svg[data-icon-appearance="color"][data-icon-style="swiss"] [data-icon-body="true"] { color: hsl(var(--icon-ink)); }',
    ...entries.map(
      ([name]) =>
        `svg[data-icon-appearance="color"][data-icon-style="swiss"][data-icon-tone="${name}"] [data-icon-accent="true"] { color: hsl(var(--icon-${name})); }`,
    ),
    ...entries.map(
      ([name]) =>
        `.icon-surface-${name} { background-color: hsl(var(--icon-${name}) / 0.08); border-color: hsl(var(--icon-${name}) / 0.18); }`,
    ),
    ...entries.map(([name]) => `.icon-border-${name} { border-color: hsl(var(--icon-${name}) / 0.18); }`),
    '',
  ].join('\n')
}
