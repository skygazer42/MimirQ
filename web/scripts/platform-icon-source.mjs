// Ragvia functional icon masters. Geometry is original, on a 24-unit grid.
// Run `node scripts/generate-platform-icons.mjs` after editing this file.
const path = (d, attributes = {}) => ['path', { d, ...attributes }]
const rect = (x, y, width, height, rx = 1) => ['rect', { x, y, width, height, rx }]
const circle = (cx, cy, radius) => ['circle', { cx, cy, r: radius }]
const dot = (cx, cy) => ['circle', { cx, cy, r: 1, fill: 'currentColor', stroke: 'none' }]
const doc = (...marks) => [path('M5 3.5h9l5 5v12H5Z M14 3.5v5h5'), ...marks]
const folder = (...marks) => [path('M3.5 6h6l2 2h9v12h-17Z'), ...marks]
const bubble = (...marks) => [path('M4 4.5h16v12H9l-5 4Z'), ...marks]
const arrow = (direction) => {
  const paths = {
    right: 'M4 12h15m-6-6 6 6-6 6',
    left: 'M20 12H5m6-6-6 6 6 6',
    up: 'M12 20V5m-6 6 6-6 6 6',
    down: 'M12 4v15m-6-6 6 6 6-6',
  }
  return [path(paths[direction])]
}
const chevron = (direction) => [
  path({ right: 'm9 6 6 6-6 6', left: 'm15 6-6 6 6 6', down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6' }[direction]),
]
const glass = (...marks) => [circle(10.5, 10.5, 6.5), path('m15.25 15.25 5 5'), ...marks]
const user = (...marks) => [circle(12, 7.5, 3), path('M5 20v-2.5a7 5.5 0 0 1 14 0V20'), ...marks]
const screen = (...marks) => [rect(3, 4, 18, 13), path('M8 21h8m-4-4v4'), ...marks]
// Swiss masters use transparent compound paths and one independently colored accent.
const cut = (d) => path(d, { fillRule: 'evenodd' })
const swiss = (body, accent) => [
  ['g', { 'data-icon-body': 'true', fill: 'currentColor', stroke: 'none' }, body],
  ['g', { 'data-icon-accent': 'true', fill: 'currentColor', stroke: 'none' }, accent],
]
const paper = 'M6.2 2.5h7.3v6.8h6v10.5q0 1.7-1.7 1.7H6.2q-1.7 0-1.7-1.7V4.2q0-1.7 1.7-1.7Z'
const fold = () => path('M15.3 2.8 19.5 7.5h-4.2Z')
const shield = 'M12 2.5c3 1.8 5.8 2.5 8.5 3v6c0 5-3.3 8.2-8.5 10-5.2-1.8-8.5-5-8.5-10v-6c2.7-.5 5.5-1.2 8.5-3Z'
const filePaper = 'M5 2.5h9V9h6.5v11q0 1.5-1.5 1.5H5q-1.5 0-1.5-1.5V4q0-1.5 1.5-1.5Z'
const fileFold = () => path('M15.8 2.7 20.3 7.2h-4.5Z')
const cloudBody = 'M7 20.5C1.2 20.5 1.2 12.5 6.5 11.5C5.5 5 13 2.5 17 7.5c-1.5 3 0 4.5 2 5.3 4 1.8 2.5 7.7-1.5 7.7Z'
const lockBody = 'M6.5 9V8a5.5 5.5 0 0 1 11 0v1h1q1.5 0 1.5 1.5V20q0 1.5-1.5 1.5H5q-1.5 0-1.5-1.5v-9.5Q3.5 9 5 9Z M8.5 9h7V8a3.5 3.5 0 0 0-7 0Z'

// name, label, category, geometry, historical import aliases
export const icons = [
  [
    'Dataset',
    '数据集',
    'knowledge',
    swiss(
      [
        path('M5.5 2.5h9.3a3.8 3.8 0 0 0 5.1 3.2l.6.7H16l-1.5 1.3h-5L8 6.4H2.5Z'),
        path('M2.5 8.2h4.8l1.4 1.3h6.6l1.4-1.3h4.8v2.2q0 1.4-1.5 1.4H4q-1.5 0-1.5-1.4Z'),
        path('M2.5 13.6h4.8l1.4 1.3h6.6l1.4-1.3h4.8v2.2q0 1.4-1.5 1.4H4q-1.5 0-1.5-1.4Z'),
        path('M2.5 19h4.8l1.4 1.3h6.6l1.4-1.3h4.8v1q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5Z'),
      ],
      [circle(18.5, 2.9, 1.9)],
    ),
    ['Layers', 'Layers3'],
  ],
  [
    'KnowledgeBase',
    '知识库',
    'knowledge',
    swiss(
      [
        path(
          'M5.5 4c2-1.2 4-1.1 5.6.5v13c-1.8-.8-3.6-.9-5.6-.3Z M12.9 4.5c1-.9 2.1-1.3 3.3-1.5v6l2.8-1.6 2.5 1.6v8.2c-3.2-1-6-1-8.6.3Z M2.5 5.5h1.3v13.4c3.2-1.4 6-1.1 8.2.9 2.6-2.1 5.7-2.4 9.5-.7v1.7c-3.7-1.1-6.6-.9-8.6.4-.6.4-1.2.4-1.8 0-2-1.3-4.9-1.5-8.6-.4Z',
        ),
      ],
      [path('M17.8 2.5h3.7v4.9l-1.85-1-1.85 1Z')],
    ),
    ['BookOpen', 'BookOpenText'],
  ],
  [
    'Parsing',
    '文档解析',
    'knowledge',
    swiss(
      [cut(`${paper} M6.5 10h10v1.8h-10Z M6.5 14h5.8v1.8H6.5Z M6.5 18h10v1.8h-10Z`), fold()],
      [circle(16.2, 14.9, 1.6)],
    ),
    [],
  ],
  [
    'Chunking',
    '文本切块',
    'knowledge',
    swiss(
      [
        rect(2.5, 2.5, 8.6, 8.6, 1.5),
        rect(12.9, 2.5, 8.6, 8.6, 1.5),
        rect(2.5, 12.9, 8.6, 8.6, 1.5),
        rect(12.9, 12.9, 8.6, 8.6, 1.5),
      ],
      [rect(17, 17, 3.2, 3.2, 0)],
    ),
    ['Scissors'],
  ],
  [
    'KnowledgeGraph',
    '知识图谱',
    'knowledge',
    swiss(
      [
        path(
          'M5.5 7.8 15 5.9l.4 1.7L5.9 9.5Z M5.5 8.5l7.1 5.5-1.1 1.4-7.1-5.5Z M5.2 20.2l-1.4-1.1L15 8.7l1.3 1.2Z M11.2 15.4l.6-1.7 8.1 3.5-.6 1.7Z M18.7 9.2l1.8-.2 1 9-1.8.2Z',
        ),
        circle(4.8, 8.5, 2.3),
        circle(12, 14.5, 2.4),
        circle(5.5, 19.2, 2.3),
        circle(19.2, 19.2, 2.3),
      ],
      [circle(19.1, 4.9, 2.4)],
    ),
    ['Network', 'Share2', 'Waypoints'],
  ],
  [
    'Retrieval',
    '检索',
    'knowledge',
    swiss(
      [path('M2.5 3h19v2l-7.2 7v3h-4.6v-3L2.5 5Z M7.7 16.8h2L7.3 21.5H5Z M14.3 16.8h2L19 21.5h-2.3Z')],
      [path('M11.1 16.8h1.8v4.7h-1.8Z')],
    ),
    ['FileSearch'],
  ],
  [
    'DataGovernance',
    '数据治理',
    'knowledge',
    swiss([cut(`${shield} M7 11.6l1.5-1.5 3 3 5.2-5.4 1.5 1.5-6.7 6.9Z`)], [circle(17.5, 18.7, 1.7)]),
    [],
  ],
  [
    'RuleSet',
    '治理规则',
    'knowledge',
    swiss(
      [
        cut(
          'M5 2.5h14v19H5Z M8 6h8v1.8H8Z M8 10.2h8V12H8Z M8 14.4h4v1.8H8Z M2.5 6H5v1.8H2.5Z M2.5 11H5v1.8H2.5Z M2.5 16H5v1.8H2.5Z',
        ),
      ],
      [rect(14, 16.8, 4, 3, 0)],
    ),
    [],
  ],
  [
    'Ingestion',
    '数据入库',
    'knowledge',
    swiss([path('M2.5 10.5h19v1.7L14.2 19v2.5H9.8V19l-7.3-6.8Z')], [path('m12 2.5 4 4h-2.5v2.3h-3V6.5H8Z')]),
    [],
  ],
  [
    'IngestionMonitor',
    '入库监控',
    'knowledge',
    swiss(
      [rect(2.5, 18.7, 19, 2.3, 0), rect(4, 10, 3.5, 7, 0), rect(9.8, 5.5, 3.5, 11.5, 0), rect(15.6, 9, 3.5, 8, 0)],
      [circle(19, 4.5, 2)],
    ),
    [],
  ],
  [
    'Quarantine',
    '隔离审核',
    'knowledge',
    swiss(
      [
        rect(2.5, 2.5, 19, 3.5, 1.25),
        cut('M4 7.8h16v12.2q0 1.5-1.5 1.5h-13Q4 21.5 4 20Z M11 10h2v5h-2Z M10.3 16.5h3.4v3.4h-3.4Z'),
      ],
      [circle(12, 18.2, 1.7)],
    ),
    [],
  ],
  [
    'Prompts',
    '提示词',
    'knowledge',
    swiss(
      [
        cut(
          'M4 3.5h16q1.5 0 1.5 1.5v14q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5q0-1.5 1.5-1.5Z M6 7l5 5-5 5-1.3-1.3L8.4 12 4.7 8.3Z',
        ),
      ],
      [rect(13, 14.5, 5.5, 2, 0)],
    ),
    ['Terminal'],
  ],
  [
    'Conversation',
    '对话',
    'knowledge',
    swiss(
      [cut('M4 3h16q1.5 0 1.5 1.5V16q0 1.5-1.5 1.5H9L2.5 21.5V4.5Q2.5 3 4 3Z M6 7h12v1.8H6Z M6 11h7v1.8H6Z')],
      [circle(17.2, 12, 1.8)],
    ),
    ['MessageSquare', 'MessageSquareText'],
  ],
  [
    'ConversationAdd',
    '新对话',
    'knowledge',
    swiss(
      [
        cut(
          'M4 3h16q1.5 0 1.5 1.5V16q0 1.5-1.5 1.5H9L2.5 21.5V4.5Q2.5 3 4 3Z M8 9.1h3.1V6h1.8v3.1H16v1.8h-3.1V14h-1.8v-3.1H8Z',
        ),
      ],
      [circle(18.8, 19.5, 2)],
    ),
    ['MessageSquarePlus'],
  ],
  [
    'ConversationHistory',
    '对话历史',
    'knowledge',
    swiss(
      [cut('M4 3h16q1.5 0 1.5 1.5V16q0 1.5-1.5 1.5H9L2.5 21.5V4.5Q2.5 3 4 3Z M11.1 5.5h1.8v5h3V12h-4.8Z')],
      [circle(18.7, 19.5, 2)],
    ),
    [],
  ],
  [
    'Feedback',
    '回答反馈',
    'knowledge',
    swiss(
      [cut('M4 3h16q1.5 0 1.5 1.5V16q0 1.5-1.5 1.5H9L2.5 21.5V4.5Q2.5 3 4 3Z M6.5 9.5 8 8l3 3 5-5 1.5 1.5-6.5 6.5Z')],
      [circle(18.7, 19.5, 2)],
    ),
    [],
  ],
  [
    'Evaluation',
    '检索评估',
    'knowledge',
    swiss([cut(`${paper} M6.5 14l1.5-1.5 3 3 4.5-4.5L17 12.5l-6 6Z`), fold()], [rect(6.5, 6, 4.5, 2, 0)]),
    [],
  ],
  [
    'GraphEvaluation',
    '图谱评估',
    'knowledge',
    swiss(
      [path('M5 5h13v1.8H6.8v11.5H5Z'), circle(5.9, 5.9, 3.2), circle(18.1, 5.9, 3.2), circle(5.9, 18.1, 3.2)],
      [path('m11 16 1.5-1.5 3 3 4.5-6 1.6 1.2-5.8 7.8Z')],
    ),
    [],
  ],
  [
    'GraphSnapshot',
    '图谱快照',
    'knowledge',
    swiss(
      [
        rect(7, 2.5, 10, 2, 0),
        cut('M4 6.3h16q1.5 0 1.5 1.5V20q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V7.8q0-1.5 1.5-1.5Z M12 9l6 8H6Z'),
      ],
      [circle(12, 13.5, 1.8)],
    ),
    [],
  ],
  [
    'RetrievalAblation',
    '检索对比',
    'knowledge',
    swiss(
      [
        cut(
          'M2.5 3.5H11v17H2.5Z M13 3.5h8.5v17H13Z M5 7h3.5v1.8H5Z M5 11h3.5v1.8H5Z M5 15h3.5v1.8H5Z M15.5 7H19v1.8h-3.5Z M15.5 11H19v1.8h-3.5Z',
        ),
      ],
      [rect(15.5, 15, 3.5, 1.8, 0)],
    ),
    [],
  ],
  [
    'RagVisualization',
    '检索链路',
    'knowledge',
    swiss(
      [
        rect(2.5, 2.5, 7, 6, 1.25),
        rect(14.5, 15.5, 7, 6, 1.25),
        path('M11.3 4.6h7.8v6.7h2.4l-3.3 3.3-3.3-3.3h2.4V6.4h-6Z'),
      ],
      [rect(2.5, 15.5, 7, 6, 1.25)],
    ),
    [],
  ],
  [
    'Reports',
    '分析报告',
    'knowledge',
    swiss([cut(`${paper} M6.5 13h2v5h-2Z M10.5 11h2v7h-2Z M14.5 13h2v5h-2Z`), fold()], [rect(6.5, 6, 4.5, 2, 0)]),
    [],
  ],
  [
    'Usage',
    '用量配额',
    'system',
    swiss(
      [rect(2.5, 19.5, 19, 2, 0), rect(4, 13, 3.5, 4.7, 0), rect(9.8, 8, 3.5, 9.7, 0)],
      [rect(15.6, 2.5, 3.5, 15.2, 0)],
    ),
    ['Coins'],
  ],
  [
    'Diagnostics',
    '系统诊断',
    'system',
    swiss(
      [
        cut(
          'M4 3.5h16q1.5 0 1.5 1.5v14q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5q0-1.5 1.5-1.5Z M2.5 11h4.7l2.7-5 4.3 10 1.5-3H21.5v1.8h-4.7l-2.9 5.6-4.2-10-1.4 2.4H2.5Z',
        ),
      ],
      [circle(17.8, 7.2, 1.8)],
    ),
    [],
  ],
  [
    'AuditLog',
    '审计日志',
    'system',
    swiss(
      [
        cut(
          'M5 2.5h14v19H5Z M8 6h8v1.8H8Z M8 10.2h8V12H8Z M8 14.4h4v1.8H8Z M2.5 6H5v1.8H2.5Z M2.5 11H5v1.8H2.5Z M2.5 16H5v1.8H2.5Z',
        ),
      ],
      [rect(14, 16.8, 4, 3, 0)],
    ),
    ['ScrollText'],
  ],
  [
    'AccessReview',
    '访问审查',
    'system',
    swiss(
      [cut(`${shield} M14.2 9a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 1 1 4.4 0Z M7.8 17a4.2 4.2 0 0 1 8.4 0Z`)],
      [circle(18, 18.5, 1.8)],
    ),
    [],
  ],
  [
    'Members',
    '成员权限',
    'system',
    swiss(
      [circle(9, 6.5, 3.5), path('M2.5 21.5v-3a6.5 6.5 0 0 1 13 0v3Z')],
      [path('m15.5 7 1.5-1.5L19 7.5l2-3L22.5 6l-3.2 4Z')],
    ),
    ['UserCog'],
  ],
  [
    'Groups',
    '用户组',
    'system',
    swiss(
      [circle(7.5, 6.5, 3.5), path('M2.5 21.5v-3a5.5 5.5 0 0 1 11 0v3Z M15.3 15.1c3.5-.8 6.2 1.5 6.2 4.4v2h-6.2Z')],
      [circle(18, 8.5, 3)],
    ),
    ['Users', 'UsersRound'],
  ],
  [
    'ProfileDiscovery',
    '规则发现',
    'system',
    swiss(
      [
        rect(2.5, 3, 10, 2.2, 0),
        rect(2.5, 8, 6.5, 2.2, 0),
        rect(2.5, 13, 4, 2.2, 0),
        cut('M20.5 13a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z M18.5 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0Z'),
        path('m18.5 17 3 2.9-1.5 1.6-3-2.9Z'),
      ],
      [circle(14.5, 13, 1.8)],
    ),
    [],
  ],
  [
    'Settings',
    '设置',
    'system',
    swiss(
      [
        cut(
          'M9.5 2.5h5l.5 2.7 2.3 1.3 2.4-.9 1.8 3.5-2.2 2v1.8l2.2 2-1.8 3.5-2.4-.9-2.3 1.3-.5 2.7h-5L9 18.8 6.7 17.5l-2.4.9-1.8-3.5 2.2-2v-1.8l-2.2-2 1.8-3.5 2.4.9L9 5.2Z M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0Z',
        ),
      ],
      [circle(12, 12, 2.7)],
    ),
    [],
  ],
  [
    'Automation',
    '自动处理',
    'knowledge',
    swiss(
      [
        rect(2.5, 2.5, 6, 6, 1.25),
        rect(2.5, 15.5, 6, 6, 1.25),
        path('M10.3 4.6H13v13.8h-2.7v-1.8h.9v-10h-.9Z M13 11.1h2.5v1.8H13Z'),
      ],
      [rect(15.5, 9, 6, 6, 1.25)],
    ),
    ['Sparkles', 'Wand2', 'WandSparkles', 'Zap'],
  ],
  [
    'Processor',
    '模型计算',
    'system',
    swiss(
      [
        cut(
          'M5 5h14v14H5Z M8 8h8v8H8Z M8 2.5h2v2.5H8Z M14 2.5h2v2.5h-2Z M8 19h2v2.5H8Z M14 19h2v2.5h-2Z M2.5 8H5v2H2.5Z M2.5 14H5v2H2.5Z M19 8h2.5v2H19Z M19 14h2.5v2H19Z',
        ),
      ],
      [rect(9.8, 9.8, 4.4, 4.4, 0)],
    ),
    ['Cpu', 'Bot'],
  ],
  [
    'LocalModel',
    '本地模型',
    'system',
    swiss(
      [cut('M4 3.5h16q1.5 0 1.5 1.5v14q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5q0-1.5 1.5-1.5Z M5 6h14v9H5Z M8 17.5h8v1.8H8Z')],
      [rect(9, 8, 6, 5, 1.25)],
    ),
    [],
  ],
  [
    'Reranker',
    '重排序',
    'knowledge',
    swiss(
      [rect(2.5, 3.5, 11, 2.5, 0), rect(2.5, 10.7, 8, 2.5, 0), rect(2.5, 18, 11, 2.5, 0)],
      [path('M17 3h2v13h3l-4 5-4-5h3Z')],
    ),
    [],
  ],
  [
    'Model',
    '模型服务',
    'system',
    swiss(
      [path('m2.5 7.5 8.6 4.8v9.2l-8.6-4.8Z M12.9 12.3l8.6-4.8v9.2l-8.6 4.8Z M4.5 5.8 12 2.5l7.5 3.3L12 10Z')],
      [circle(12, 5.7, 1.8)],
    ),
    [],
  ],
  ['Document', '文档', 'files', swiss([path(paper), fold()], [rect(14, 16, 3.5, 3.5, 0)]), ['FileText']],
  [
    'Precheck',
    '文档预检',
    'knowledge',
    swiss(
      [
        path('M4 2.5h16q2 0 1 2l-3 4H6l-3-4q-1-2 1-2Z'),
        cut('M6 10.3h12l3.5 5H2.5Z M7.3 11.9 6 13.7h12l-1.3-1.8Z'),
        path('M2.5 17.1h19V20q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5Z'),
      ],
      [circle(18.2, 19.3, 1.4)],
    ),
    [],
  ],
  [
    'DatasetProfile',
    '数据画像',
    'knowledge',
    swiss(
      [
        path(
          'M2.5 19.5h8.1a6.5 6.5 0 0 0 .8 2H2.5Z M3.5 12h3.5v5.7H3.5Z M8.8 7h3.5v6.5a6.5 6.5 0 0 0-1.8 4.2H8.8Z M14.1 2.5h5.1v9a6.5 6.5 0 0 0-5.1 1.6Z',
        ),
      ],
      [
        cut(
          'M21.5 18a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0Z M18.3 16.5a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 1 1 2.6 0Z M14.3 21.2a2.7 1.9 0 0 1 5.4 0Z',
        ),
      ],
    ),
    [],
  ],
  [
    'Ontology',
    '企业本体',
    'knowledge',
    swiss(
      [
        cut(
          'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z M19.2 12a7.2 7.2 0 1 0-14.4 0 7.2 7.2 0 1 0 14.4 0Z M17.2 12a5.2 5.2 0 1 1-10.4 0 5.2 5.2 0 1 1 10.4 0Z M15.4 12a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 1 0 6.8 0Z',
        ),
        path('M11.1 4h1.8v4h-1.8Z M11.1 16h1.8v4h-1.8Z M4 11.1h4v1.8H4Z M16 11.1h4v1.8h-4Z'),
        circle(12, 4.3, 1.8),
        circle(19.7, 12, 1.8),
        circle(12, 19.7, 1.8),
        circle(4.3, 12, 1.8),
      ],
      [circle(12, 12, 1.8)],
    ),
    [],
  ],
  ['File', '文件', 'files', swiss([path(filePaper), fileFold()], [rect(6, 17.5, 7, 1.8, 0)]), []],
  [
    'FilePdf', 'PDF 文件', 'files',
    swiss(
      [cut(`${filePaper} M11 7.5c-2.8 0-2.7 3.1-1 6-1.6 2.9-4.8 4.4-4.1 6 .9 2 4.5-1.5 5.5-4.7 2.6-.4 5.9 1.9 6.3-.1.4-2-3.3-2.2-5.6-1.5-1.6-2.8-2.3-4.2-1.1-4.2.8 0 .6 1.5.1 2.6l.9 1.5c1.9-3.4 1.4-5.6-1-5.6Z M7.5 18c.4-.8 1.1-1.3 1.7-1.8-.7 1.2-1.1 1.6-1.7 1.8Z M13.7 13.9c.8-.1 1.6.1 2.2.4-.8.1-1.5-.1-2.2-.4Z M20.1 18a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0Z`), fileFold()],
      [circle(16.9, 18, 1.7)],
    ), ['FileSignature'],
  ],
  [
    'FileMarkdown', 'Markdown 文件', 'files',
    swiss(
      [cut(`${filePaper} M6.1 10.1l5.9 5.8 5.9-5.8-1.5-1.5-4.4 4.4-4.4-4.4Z M20.1 18a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0Z`), fileFold()],
      [circle(16.9, 18, 1.7)],
    ), [],
  ],
  [
    'FileSpreadsheet', '表格文件', 'files',
    swiss(
      [cut(`${filePaper} M6 10.5h5.1v3.6H6Z M12.9 10.5H18v3.6h-5.1Z M6 15.9h5.1v3.6H6Z M12.9 15.9H18v3.6h-5.1Z`), fileFold()],
      [rect(6, 10.5, 5.1, 3.6, 0)],
    ), [],
  ],
  [
    'FileCode', '代码文件', 'files',
    swiss(
      [cut(`${filePaper} M8.2 10.7l-3.5 4.2 3.5 4.2 1.5-1.4-2.4-2.8 2.4-2.8Z M15.8 10.7l-1.5 1.4 2.4 2.8-2.4 2.8 1.5 1.4 3.5-4.2Z M12.4 9.7h3l-3.8 10h-3Z`), fileFold()],
      [path('M12.8 10.2h1.8l-3.4 9H9.4Z')],
    ), ['FileCode2'],
  ],
  [
    'FileJson', 'JSON 文件', 'files',
    swiss(
      [cut(`${filePaper} M9.4 9.6H8.2q-1.9 0-1.9 2v1.3q0 1-1.2 1v2q1.2 0 1.2 1v1.3q0 2 1.9 2h1.2v-1.8h-.6q-.7 0-.7-.7v-1.1q0-1.1-1-1.7 1-.6 1-1.7v-1.1q0-.7.7-.7h.6Z M14.6 9.6h1.2q1.9 0 1.9 2v1.3q0 1 1.2 1v2q-1.2 0-1.2 1v1.3q0 2-1.9 2h-1.2v-1.8h.6q.7 0 .7-.7v-1.1q0-1.1 1-1.7-1-.6-1-1.7v-1.1q0-.7-.7-.7h-.6Z M15 14.9a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z`), fileFold()],
      [circle(12, 14.9, 1.5)],
    ), [],
  ],
  [
    'FileType', 'Word 文件', 'files',
    swiss(
      [cut(`${filePaper} M6 9.5h12v2H6Z M6 13h12v1.5H6Z M6 16h12v1.5H6Z M6 19h12v1.5H6Z`), fileFold()],
      [rect(6, 9.5, 12, 2, 0)],
    ), [],
  ],
  [
    'FileImage', '图片文件', 'files',
    swiss(
      [cut(`${filePaper} M5.7 18.8l5-6 3.2 3.7 1.8-2.1 3.1 4.4Z`), fileFold()],
      [circle(16.4, 11.3, 1.6)],
    ), [],
  ],
  [
    'FileArchive', '压缩文件', 'files',
    swiss(
      [cut(`${filePaper} M9 3.5h1.8v1.8H9Z M10.8 5.3h1.8v1.8h-1.8Z M9 7.1h1.8v1.8H9Z M10.8 8.9h1.8v1.8h-1.8Z M9 10.7h1.8v1.8H9Z M10.8 12.5h1.8v1.8h-1.8Z M9 14.3h1.8v2.5H9Z M7.5 16.8h7v4h-7Z`), fileFold()],
      [cut('M9 16.8h3.7q1 0 1 1v2.7q0 1-1 1H9q-1 0-1-1v-2.7q0-1 1-1Z M9.5 18.3h2.7V20H9.5Z')],
    ), [],
  ],
  ['FileCheck', '文档已检查', 'files', doc(path('m8 14 3 3 5-6')), ['FileCheck2']],
  [
    'FileClock',
    '文档记录',
    'files',
    [path('M13 3.5H5v17h6M13 3.5v5h6v2.5'), circle(17, 17, 4), path('M17 15v2h2')],
    [],
  ],
  ['FileDigit', '数字文档', 'files', doc(path('m9 12 2-1v6m3-6h2v6h-2Z')), []],
  ['FileUp', '导入文件', 'files', doc(path('M12 17v-6m-3 3 3-3 3 3')), []],
  ['FileDown', '导出文件', 'files', doc(path('M12 11v6m-3-3 3 3 3-3')), []],
  [
    'FileStack', '文档集合', 'files',
    swiss(
      [path('M2.5 8.5H4v10q0 1 1 1h10v2H4q-1.5 0-1.5-1.5Z M5.5 5.5H7v10q0 1 1 1h10v1.5H7q-1.5 0-1.5-1.5Z M10 2.5h5v6.2h6.5v5.8q0 1.5-1.5 1.5H10q-1.5 0-1.5-1.5V4q0-1.5 1.5-1.5Z')],
      [path('M16.8 2.7 21.3 7.2h-4.5Z')],
    ), [],
  ],
  ['Folder', '文件夹', 'files', swiss([cut('M4 3.5h5l2.5 2.5H20q1.5 0 1.5 1.5V20q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5q0-1.5 1.5-1.5Z M2.5 8h19v1.8h-19Z M21.5 18a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0Z')], [circle(18.3, 18, 1.7)]), []],
  ['FolderOpen', '展开文件夹', 'files', swiss([path('M2.5 8V5q0-1.5 1.5-1.5h5l2.5 2.5H19q1.5 0 1.5 1.5V8Z M2.5 9.8h19l-1.4 6.3a3.4 3.4 0 0 0-5.6 3.8l.3 1.6H4.2q-1.7 0-1.7-1.7Z')], [circle(17.3, 18, 1.7)]), []],

  ['FolderPlus', '新建文件夹', 'files', folder(path('M12 11v6m-3-3h6')), []],
  ['FolderUp', '上传文件夹', 'files', folder(path('M12 17v-6m-3 3 3-3 3 3')), []],
  ['FolderInput', '移动到文件夹', 'files', folder(path('M2 14h12m-3-3 3 3-3 3')), []],
  ['FolderTree', '文件目录', 'files', swiss([path('M2.5 3h2v3h5V5h4l1.5 1.5h6.5v5h-12V8h-5v10h5v-3h4l1.5 1.5h6.5v5h-12V20h-7Z')], [rect(16.5, 18, 3.5, 2, 0)]), []],
  ['Archive', '归档', 'files', swiss([rect(2.5, 3, 19, 3.5, 1.3), cut('M3.5 8.3h17v11.5q0 1.7-1.7 1.7H5.2q-1.7 0-1.7-1.7Z M9 10.5h6a1.1 1.1 0 0 1 0 2.2H9a1.1 1.1 0 0 1 0-2.2Z M20.5 18.2a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0Z')], [circle(17.3, 18.2, 1.7)]), []],
  [
    'Image',
    '图像',
    'files',
    swiss([cut('M4 2.5h16q1.5 0 1.5 1.5v16q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V4q0-1.5 1.5-1.5Z M4.5 18.5l5.3-7 4.2 5 2.3-2.7 3.2 4.7Z M20 7.5a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0Z')], [circle(16.7, 7.5, 1.8)]),
    ['ImageIcon'],
  ],
  ['Presentation', '演示文稿', 'files', swiss([rect(2.5, 2.5, 19, 2, 1), cut('M3.5 6.3h17v11q0 1.2-1.2 1.2h-6.4v.7l3.6 2.3h-3l-1.5-1-1.5 1h-3l3.6-2.3v-.7H4.7q-1.2 0-1.2-1.2Z M6.3 13h2.6v3.5H6.3Z M10.7 10.5h2.6v6h-2.6Z M15.1 8h2.6v8.5h-2.6Z')], [rect(15.1, 8, 2.6, 8.5, 0)]), []],
  ['Paperclip', '附件', 'files', [path('m8 14 7-7a2 2 0 0 1 3 3l-8 8a4 4 0 0 1-6-6l8-8a5.5 5.5 0 0 1 8 8l-7 7')], []],
  ['Tag', '标签', 'files', swiss([cut('M5 2.5h5.5q1.2 0 2 .8l9 9-9.2 9.2-9-9.1q-.8-.8-.8-2V5Q2.5 2.5 5 2.5Z M9 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z')], [path('m21.5 14.8-6.7 6.7H18q.8 0 1.4-.6l1.5-1.5q.6-.6.6-1.4Z')]), []],
  ['Tags', '多个标签', 'files', swiss([cut('M3.8 5.5h5.3l9.4 9.4-6.6 6.6-9.4-9.4V6.8q0-1.3 1.3-1.3Z M8 9a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 1 1 8 9Z M6.5 2.5h6l9 9-1.3 1.3-8.5-8.5H6.5Z')], [path('m20 16.1-5.4 5.4h2.8q.6 0 1.1-.5l1-1q.5-.5.5-1.1Z')]), []],
  ['ArrowRight', '向右', 'controls', arrow('right'), []],
  ['ArrowLeft', '返回', 'controls', arrow('left'), []],
  ['ArrowUp', '提交', 'controls', arrow('up'), []],
  ['ArrowDown', '向下', 'controls', arrow('down'), []],
  ['ArrowUpRight', '前往', 'controls', [path('M5 19 19 5M6 5h13v13')], []],
  ['ArrowRightLeft', '交换', 'controls', [path('M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4')], []],
  ['ChevronDown', '展开', 'controls', chevron('down'), []],
  ['ChevronUp', '收起', 'controls', chevron('up'), []],
  ['ChevronLeft', '上一项', 'controls', chevron('left'), []],
  ['ChevronRight', '下一项', 'controls', chevron('right'), []],
  ['ChevronsLeft', '最前', 'controls', [path('m11 6-6 6 6 6m8-12-6 6 6 6')], []],
  ['ChevronsUpDown', '上下选择', 'controls', [path('m7 8 5-5 5 5M7 16l5 5 5-5')], []],
  ['CornerDownLeft', '回车', 'controls', [path('M20 4v10H4m5-5-5 5 5 5')], []],
  ['CornerUpLeft', '返回上一步', 'controls', [path('M20 20V10H4m5-5-5 5 5 5')], []],
  ['Plus', '添加', 'controls', [path('M12 4v16M4 12h16')], []],
  ['Minus', '减少', 'controls', [path('M4 12h16')], []],
  ['X', '关闭', 'controls', [path('m6 6 12 12M6 18 18 6')], []],
  ['Check', '确认', 'controls', [path('m4 12 5 5L20 6')], []],
  ['CheckCheck', '全部完成', 'controls', [path('m2 12 5 5L18 6m-5 11L22 8')], []],
  ['CheckSquare', '已选择', 'controls', [rect(3.5, 3.5, 17, 17), path('m7 12 3 3 7-7')], []],
  ['Square', '未选择', 'controls', [rect(3.5, 3.5, 17, 17)], []],
  ['Circle', '单选', 'controls', [circle(12, 12, 8)], []],
  ['CircleDot', '已选中', 'controls', [circle(12, 12, 8), circle(12, 12, 2.5)], []],
  ['Search', '搜索', 'controls', glass(), []],
  ['SearchX', '无搜索结果', 'controls', glass(path('m8 8 5 5m-5 0 5-5')), []],
  ['SearchCheck', '搜索完成', 'controls', glass(path('m7 10 2.5 2.5 4.5-5')), []],
  ['SearchCode', '检索表达式', 'controls', glass(path('m8.5 8-2 2.5 2 2.5m4-5 2 2.5-2 2.5')), []],
  ['Filter', '筛选', 'controls', [path('M3.5 4h17l-6.5 8v7l-4 2v-9Z')], []],
  ['FilterX', '清除筛选', 'controls', [path('M3.5 4h17l-6.5 8v4M10 21v-9L3.5 4m12 13 6 6m-6 0 6-6')], []],
  ['Settings2', '调整参数', 'controls', swiss([path('M2.5 4.1h10.8v1.8H2.5Z M20.7 4.1h.8v1.8h-.8Z M2.5 11.1h5.8v1.8H2.5Z M15.7 11.1h5.8v1.8h-5.8Z M2.5 18.1h1.8v1.8H2.5Z M11.7 18.1h9.8v1.8h-9.8Z'), circle(17, 5, 2.2), circle(8, 19, 2.2)], [circle(12, 12, 2.2)]), ['SlidersHorizontal', 'Sliders']],

  ['Copy', '复制', 'controls', [rect(8, 8, 12.5, 12.5), path('M16 4H3.5v12')], []],
  ['Pencil', '编辑', 'controls', [path('m4 15 11-11 5 5L9 20l-6 1 1-6ZM12 7l5 5M4 15l5 5')], ['Edit', 'Edit3']],
  ['Trash2', '删除', 'controls', [path('M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7')], []],
  ['Save', '保存', 'controls', [path('M4 3.5h13l3.5 3.5v13.5h-17V3.5ZM8 3.5V9h8V3.5M8 20.5v-7h8v7')], []],
  ['Upload', '上传', 'controls', [path('M4 16v4h16v-4M12 16V3M7 8l5-5 5 5')], []],
  ['Download', '下载', 'controls', [path('M4 16v4h16v-4M12 3v13m-5-5 5 5 5-5')], []],
  ['ExternalLink', '在新窗口打开', 'controls', [path('M10 4H4v16h16v-6M13 3h8v8M10 14 21 3')], []],
  ['RefreshCw', '刷新', 'controls', [path('M20 9a8 8 0 0 0-14-3L3 9m0-6v6h6m-5 6a8 8 0 0 0 14 3l3-3m-6 0h6v6')], []],
  ['RotateCcw', '重置', 'controls', [path('M4 9a8 8 0 1 1 .5 7M3 3v6h6')], ['RefreshCcw', 'Undo']],
  ['Loader2', '加载中', 'controls', [path('M12 3a9 9 0 1 1-9 9')], []],
  ['Play', '开始', 'controls', [path('m7 3.5 14 8.5L7 20.5Z')], []],
  ['PlayCircle', '运行', 'controls', [circle(12, 12, 9), path('m10 7 7 5-7 5Z')], []],
  ['StopCircle', '停止', 'controls', [circle(12, 12, 9), rect(9, 9, 6, 6, 0.5)], []],
  ['Send', '发送', 'controls', [path('M3 3.5 21 12 3 20.5 7 12 3 3.5ZM7 12h14')], []],
  ['MoreHorizontal', '更多操作', 'controls', [dot(5, 12), dot(12, 12), dot(19, 12)], []],
  ['MoreVertical', '更多选项', 'controls', [dot(12, 5), dot(12, 12), dot(12, 19)], []],
  ['Eye', '查看', 'controls', [path('M2 12S6 5 12 5s10 7 10 7-4 7-10 7S2 12 2 12Z'), circle(12, 12, 3)], []],
  [
    'EyeOff',
    '隐藏',
    'controls',
    [path('M3 3 21 21M9 5.5c5-2 10 3 13 6.5l-3 3M15 18.5C10 21 5 16 2 12l3-4m5 2a3 3 0 0 0 4 4')],
    [],
  ],
  ['Pin', '固定', 'controls', [path('M8 3h8l-1 8 4 4H5l4-4-1-8ZM12 15v7')], []],
  ['PinOff', '取消固定', 'controls', [path('M3 3 21 21M11 3h5l-1 6M7 10l-2 5h10m-3 0v7')], []],
  ['Bookmark', '书签', 'controls', [path('M5 3.5h14v18L12 17l-7 4.5Z')], []],
  ['GripHorizontal', '拖动', 'controls', [dot(5, 9), dot(12, 9), dot(19, 9), dot(5, 15), dot(12, 15), dot(19, 15)], []],
  ['Maximize', '全屏', 'controls', [path('M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6')], []],
  ['Maximize2', '放大面板', 'controls', [path('M14 3h7v7m-7 0 7-7M10 21H3v-7m7 0-7 7')], []],
  ['Minimize2', '缩小面板', 'controls', [path('M21 3l-7 7m0-7v7h7M3 21l7-7m-7 0h7v7')], []],
  ['ZoomIn', '放大', 'controls', glass(path('M7 10.5h7m-3.5-3.5v7')), []],
  ['ZoomOut', '缩小', 'controls', glass(path('M7 10.5h7')), []],
  ['PanelLeftClose', '折叠侧栏', 'controls', [rect(3, 4, 18, 16), path('M9 4v16m8-12-4 4 4 4')], []],
  ['PanelLeftOpen', '展开侧栏', 'controls', [rect(3, 4, 18, 16), path('M9 4v16m4-12 4 4-4 4')], []],
  ['PanelRightClose', '关闭面板', 'controls', [rect(3, 4, 18, 16), path('M15 4v16M7 8l4 4-4 4')], []],
  ['PanelRightOpen', '打开面板', 'controls', [rect(3, 4, 18, 16), path('M15 4v16m-4-12-4 4 4 4')], []],
  [
    'LayoutGrid',
    '网格视图',
    'controls',
    [rect(3.5, 3.5, 6, 6, 0.5), rect(14.5, 3.5, 6, 6, 0.5), rect(3.5, 14.5, 6, 6, 0.5), rect(14.5, 14.5, 6, 6, 0.5)],
    [],
  ],
  ['Grid3X3', '矩阵', 'controls', [rect(3, 3, 18, 18, 0.5), path('M9 3v18m6-18v18M3 9h18M3 15h18')], []],
  [
    'LayoutList',
    '列表视图',
    'controls',
    [rect(3, 4, 5, 5, 0.5), rect(3, 15, 5, 5, 0.5), path('M12 6.5h9M12 17.5h9')],
    [],
  ],
  ['Layout', '布局', 'controls', swiss([cut('M4 3.5h16q1.5 0 1.5 1.5v14q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5q0-1.5 1.5-1.5Z M11 5.3h8.7v13.4H11Z M4.5 6.5h4.7v1.8H4.5Z M4.5 11.1h4.7v1.8H4.5Z M4.5 15.7h4.7v1.8H4.5Z')], [rect(4.5, 11.1, 4.7, 1.8, 0)]), []],

  ['Rows3', '行视图', 'controls', [rect(3, 3.5, 18, 17), path('M3 9h18M3 15h18')], []],
  [
    'BoxSelect',
    '框选',
    'controls',
    [path('M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M3 12h.01M12 3v.01M21 12h.01M12 21v.01')],
    [],
  ],
  ['MousePointer2', '选择', 'controls', [path('m4 3 16 10-7 1-3 7Z')], []],
  [
    'Keyboard',
    '键盘快捷键',
    'controls',
    [
      rect(2.5, 5, 19, 14),
      path('M8 15h8'),
      dot(6, 9),
      dot(10, 9),
      dot(14, 9),
      dot(18, 9),
      dot(6, 12),
      dot(10, 12),
      dot(14, 12),
      dot(18, 12),
    ],
    [],
  ],
  ['TextCursorInput', '输入文本', 'controls', [path('M8 3h8m-4 0v18m-4 0h8M8 6H3v12h5m8-12h5v12h-5')], []],
  ['Eraser', '清空', 'controls', [path('m3 14 10-11 8 8-9 10H9l-6-7Zm5-5 8 8m-4 4h10')], []],
  ['Highlighter', '高亮', 'controls', [path('m9 3 12 8-7 9-9-6 4-11ZM5 14l-2 5h6M2 22h13')], []],
  ['CheckCircle', '成功', 'status', [circle(12, 12, 9), path('m7.5 12 3 3 6-6')], ['CheckCircle2']],
  ['XCircle', '失败', 'status', [circle(12, 12, 9), path('m8.5 8.5 7 7m-7 0 7-7')], []],
  ['AlertCircle', '注意', 'status', [circle(12, 12, 9), path('M12 7v6'), dot(12, 17)], ['CircleAlert']],
  ['AlertTriangle', '警告', 'status', [path('m12 3 10 18H2Zm0 5v6'), dot(12, 18)], ['TriangleAlert']],
  ['Info', '信息', 'status', [circle(12, 12, 9), path('M10 11h2v6h2'), dot(12, 7)], []],
  [
    'HelpCircle',
    '帮助',
    'status',
    [circle(12, 12, 9), path('M9 8c0-3 6-3 6 0 0 2-3 2-3 5'), dot(12, 17)],
    ['CircleHelp'],
  ],
  [
    'CircleDashed',
    '待处理',
    'status',
    [circle(12, 12, 9).map((value, index) => (index ? { ...value, strokeDasharray: '3 4' } : value))],
    [],
  ],
  ['Ban', '禁止', 'status', [circle(12, 12, 9), path('m5.5 5.5 13 13')], []],
  ['Shield', '防护', 'status', swiss([cut('M12 2.5c3 1.8 5.8 2.5 8.5 3v6q0 1.8-.4 3.3a4.6 4.6 0 0 0-6.4 6l-1.7.7c-5.2-1.8-8.5-5-8.5-10v-6c2.7-.5 5.5-1.2 8.5-3Z M12 5.3v12.9c.1-1.6 1-3.4 2.3-4.6a7 7 0 0 0 3.5-5.9A27 27 0 0 1 12 5.3Z')], [circle(17.8, 18.8, 2.7)]), []],

  ['ShieldCheck', '已验证', 'status', swiss([cut('M12 2.5c3 1.8 5.8 2.5 8.5 3v6q0 1.8-.4 3.3a4.6 4.6 0 0 0-6.4 6l-1.7.7c-5.2-1.8-8.5-5-8.5-10v-6c2.7-.5 5.5-1.2 8.5-3Z M6.5 10.5 8 9l3 3 4.5-4.5L17 9l-6 6Z')], [circle(17.8, 18.8, 2.7)]), []],

  ['ShieldAlert', '权限提醒', 'status', swiss([cut('M12 2.5c3 1.8 5.8 2.5 8.5 3v6q0 1.8-.4 3.3a4.6 4.6 0 0 0-6.4 6l-1.7.7c-5.2-1.8-8.5-5-8.5-10v-6c2.7-.5 5.5-1.2 8.5-3Z M11 6h2v6h-2Z M10.8 13.8h2.4v2.4h-2.4Z')], [circle(17.8, 18.8, 2.7)]), []],

  ['Clock', '时间', 'status', [circle(12, 12, 9), path('M12 6v6l4 3')], ['Clock3']],
  ['History', '历史', 'status', [path('M3 9h6M3 3v6a9 9 0 1 1 .5 7'), path('M12 6v6l4 2')], []],
  ['Timer', '计时', 'status', [circle(12, 14, 7.5), path('M9 2h6m-3 0v4.5m0 4.5v4l3 2M18 5l2 2')], []],
  ['Star', '收藏', 'status', [path('m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z')], []],
  ['Heart', '喜欢', 'status', [path('M12 6C5-2-5 10 12 21 29 10 19-2 12 6Z')], []],
  ['ThumbsUp', '赞同', 'status', [path('M3 10h4v11H3Zm4 0 5-7c1.5-2 4 0 2 6h7l-2 12H7')], []],
  ['ThumbsDown', '不赞同', 'status', [path('M3 3h4v11H3Zm4 11 5 7c1.5 2 4 0 2-6h7L19 3H7')], []],
  ['Lightbulb', '建议', 'status', [path('M8 16c0-3-3-3-3-7a7 7 0 0 1 14 0c0 4-3 4-3 7ZM9 20h6m-5 3h4')], []],
  ['User', '用户', 'system', user(), ['UserRound']],
  ['UserPlus', '添加成员', 'system', [circle(9, 7, 3), path('M3 20v-3c0-5 12-5 12 0v3M19 7v6m-3-3h6')], []],
  ['Mail', '邮箱', 'system', [rect(3, 5, 18, 14), path('m3 6 9 7 9-7')], []],
  ['Lock', '锁定', 'system', swiss([cut(lockBody + ' M16.2 15.5a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 1 1 8.4 0Z')], [circle(12, 15.5, 2.3)]), []],

  ['LockKeyhole', '密码', 'system', swiss([cut(lockBody + ' M15.5 14.5a3.5 3.5 0 1 0-5 3.2v1.8h3v-1.8a3.5 3.5 0 0 0 2-3.2Z')], [circle(12, 14.5, 1.7)]), []],

  ['KeyRound', '访问密钥', 'system', swiss([cut('M15.5 12a6.5 6.5 0 1 1-.4-2h6.4v3H19v3h-2.5v-3h-1.1Z M12.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z')], [path('M10.5 11.3a1.5 1.5 0 1 0-2.4 1.2l-.6 2h3l-.6-2a1.5 1.5 0 0 0 .6-1.2Z')]), []],

  ['LogIn', '登录', 'system', [path('M12 3h9v18h-9M2 12h13m-4-4 4 4-4 4')], []],
  ['LogOut', '退出登录', 'system', [path('M12 3H3v18h9m-2-9h12m-4-4 4 4-4 4')], []],
  [
    'Sun',
    '浅色模式',
    'system',
    [circle(12, 12, 4.5), path('M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2')],
    [],
  ],
  ['Moon', '深色模式', 'system', [path('M20 15a9 9 0 0 1-11-12A9 9 0 1 0 20 15Z')], []],
  ['Monitor', '跟随系统', 'system', screen(), []],
  ['Laptop', '电脑', 'system', [path('M5 3.5h14v13H5Zm-3 17 3-4h14l3 4Z')], []],
  [
    'Palette',
    '外观',
    'system',
    [
      path('M12 3a9 9 0 0 0 0 18h2c3 0 3-4 0-4h-1c-3 0-3-4 0-4h5c6 0 4-10-6-10Z'),
      dot(7, 9),
      dot(12, 6),
      dot(17, 8),
      dot(6, 14),
    ],
    [],
  ],
  ['Home', '首页', 'system', [path('m2 11 10-9 10 9M5 9v12h14V9M9 21v-8h6v8')], []],
  ['Cloud', '云服务', 'system', swiss([cut(cloudBody + ' M10.8 20.5V16H8.5l3.5-4 3.5 4h-2.3v4.5Z')], [circle(19.5, 8.8, 2)]), []],

  [
    'ConnectionLost',
    '连接中断',
    'status',
    [path('M3 3 21 21M7 19H6a5 5 0 0 1-3-9m6-4a6.5 6.5 0 0 1 10 2 5.5 5.5 0 0 1 2 8M10 19h5')],
    [],
  ],
  ['UploadCloud', '上传到服务', 'system', swiss([cut(cloudBody + ' M10.8 20.5V16H8.5l3.5-4 3.5 4h-2.3v4.5Z')], [circle(19.5, 8.8, 2)]), []],

  ['CloudCog', '服务配置', 'system', swiss([cut(cloudBody + ' M15.5 13.6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z M11 9h2v1.5h-2Z M11 16.7h2v1.5h-2Z M7.4 12.6h1.5v2H7.4Z M15.1 12.6h1.5v2h-1.5Z')], [circle(12, 13.6, 1.8)]), []],

  ['Server', '服务器', 'system', swiss([cut('M4 2.5h16q1.5 0 1.5 1.5v2.5Q21.5 8 20 8H4q-1.5 0-1.5-1.5V4q0-1.5 1.5-1.5Z M5 4.4h7v1.7H5Z M18.9 5.25a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z M4 9.8h16q1.5 0 1.5 1.5v2.4q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5v-2.4q0-1.5 1.5-1.5Z M5 11.6h7v1.7H5Z M18.9 12.5a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z M4 17h10.9a3.2 3.2 0 0 0 5.5 3.2l.6.3q-.4 1-1 1H4q-1.5 0-1.5-1.5v-1.5Q2.5 17 4 17Z M5 18.7h7v1.7H5Z')], [circle(18.1, 18.9, 1.7)]), []],

  [
    'Database',
    '数据库',
    'system',
    swiss(
      [
        path(
          'M3.5 5c0-3.3 17-3.3 17 0s-17 3.3-17 0Z M3.5 8.5c3.8 2 13.2 2 17 0v3.7c-3.8 2-13.2 2-17 0Z M3.5 15c3.8 2 13.2 2 17 0v4c0 3.3-17 3.3-17 0Z',
        ),
      ],
      [circle(17.8, 18.6, 1.5)],
    ),
    [],
  ],
  ['HardDrive', '存储', 'system', [path('m6 4-3 11v6h18v-6L18 4ZM3 15h18M6 18h5'), dot(17.5, 18)], []],
  ['PlugZap', '连接服务', 'system', [path('M8 2v5m8-5v5M5 7h14v4c0 9-14 9-14 0V7ZM12 18v4')], []],
  ['Globe', '网站', 'system', swiss([cut('M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0Z M11.1 4.8c-1.3 1.4-2 3.7-2.2 6.3h2.2Z M12.9 4.8v6.3h2.2c-.2-2.6-.9-4.9-2.2-6.3Z M7.1 11.1c.1-2.2.6-4.3 1.5-6a7.7 7.7 0 0 0-4.3 6Z M19.7 11.1a7.7 7.7 0 0 0-4.3-6c.9 1.7 1.4 3.8 1.5 6Z M4.3 12.9a7.7 7.7 0 0 0 4.3 6c-.9-1.7-1.4-3.8-1.5-6Z M11.1 19.2v-6.3H8.9c.2 2.6.9 4.9 2.2 6.3Z M12.9 19.2c1.3-1.4 2-3.7 2.2-6.3h-2.2Z M16.9 12.9c-.1 2.2-.6 4.3-1.5 6a7.7 7.7 0 0 0 4.3-6Z')], [circle(19.5, 12, 2)]), []],

  [
    'Languages',
    '语言',
    'system',
    [path('M2 5h13M8 2v3M4 9c1 5 4 7 8 9M12 5c0 7-3 11-10 14M14 21l4-11 4 11m-6-4h4')],
    [],
  ],
  ['Calendar', '日期', 'system', [rect(3.5, 5, 17, 16), path('M3.5 10h17M8 2v6m8-6v6M8 14h3m3 0h2M8 17h3')], []],
  [
    'CalendarClock',
    '计划时间',
    'system',
    [path('M11 21H3.5V5h17v6M3.5 10h17M8 2v6m8-6v6'), circle(17, 17, 5), path('M17 14v3h3')],
    [],
  ],
  ['Mic', '语音输入', 'controls', [rect(9, 2, 6, 13, 3), path('M5 11v2a7 7 0 0 0 14 0v-2M12 20v3m-4 0h8')], []],
  [
    'MicOff',
    '关闭麦克风',
    'controls',
    [path('M3 3 21 21M9 9v3a3 3 0 0 0 5 2M9 5V4a3 3 0 0 1 6 0v6M5 11v2a7 7 0 0 0 11 6m3-6v-2M12 20v3m-4 0h8')],
    [],
  ],
  ['ExternalBridge', '外部集成', 'system', swiss([cut('M8 7h8q1 0 1 1v8q0 1-1 1H8q-1 0-1-1V8q0-1 1-1Z M15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0Z'), path('M4.3 5.2H6v2.3h2v1.8H4.3Z M18 5.2h1.7v4.1H16V7.5h2Z M4.3 14.7H8v1.8H6v2.3H4.3Z M16 14.7h3.7v4.1H18v-2.3h-2Z'), circle(4.3, 4.3, 1.8), circle(19.7, 4.3, 1.8), circle(4.3, 19.7, 1.8), circle(19.7, 19.7, 1.8)], [circle(12, 12, 1.8)]), []],
  ['Activity', '运行状态', 'analysis', swiss([cut('M4 4.5h12.4a3.5 3.5 0 0 0 5.1 3.1v8.2q0 1.7-1.7 1.7H4q-1.5 0-1.5-1.5V6q0-1.5 1.5-1.5Z M5 10.8h2.1l1.5-3.2 3.3 6 1.7-4.4 2.1 2.6H19v1.8h-4.2l-.7-.9-1.9 5-3.5-6.3-.6 1.2H5Z M8 19.3h8v2.2H8Z')], [circle(19.6, 4.4, 1.9)]), []],
  ['BarChart', '柱状图', 'analysis', swiss([rect(2.5, 19.5, 19, 2, 0), rect(3.5, 13, 4.2, 4.7, 0), rect(9.9, 8.5, 4.2, 9.2, 0), rect(16.3, 6.3, 4.2, 11.4, 0)], [rect(16.3, 2.5, 4.2, 2, 0)]), ['BarChart3']],

  ['LineChart', '趋势图', 'analysis', swiss([path('M2.5 3.5h1.8v16.2h17.2v1.8h-19Z M6.1 16.4c5.6-.7 7.4-3 11.4-9.4l1.5 1c-3.8 6.7-6.7 9.3-12.9 10.4Z M6.1 19.7v-.1c6.8-1.1 10.8-5.1 13.6-10.5l1.8.4v10.2Z')], [circle(19.3, 4.7, 2.2)]), ['ChartLine']],

  ['TrendingUp', '上升趋势', 'analysis', [path('m3 18 7-8 4 4 7-10m-7 0h7v7')], []],
  ['Gauge', '性能', 'analysis', swiss([path('M2.5 17v-3a9.5 9.5 0 0 1 2.18-6.05l2.3 1.95A6.5 6.5 0 0 0 5.5 14v3Z M6.02 6.62a9.5 9.5 0 0 1 5.08-2.08v3.02a6.5 6.5 0 0 0-3.18 1.3Z M12.9 4.54a9.5 9.5 0 0 1 5.08 2.08l-1.9 2.24a6.5 6.5 0 0 0-3.18-1.3Z M19.32 7.95A9.5 9.5 0 0 1 21.5 14v3h-3v-3a6.5 6.5 0 0 0-1.48-4.1Z M14.4 12.9l4.1-4.2-2.2 5.5Z')], [circle(12, 16.8, 2.5)]), []],

  [
    'Table2',
    '表格',
    'analysis',
    swiss(
      [
        rect(2.5, 3.5, 19, 4, 1.25),
        rect(2.5, 9.3, 6.5, 4.2, 0),
        rect(2.5, 15.3, 6.5, 5.2, 0),
        rect(10.8, 9.3, 10.7, 4.2, 0),
      ],
      [rect(10.8, 15.3, 10.7, 5.2, 0)],
    ),
    [],
  ],
  [
    'TableProperties',
    '字段信息',
    'analysis',
    [rect(3, 3.5, 18, 17), path('M9 3.5v17M3 9h18M3 15h18M12 6h6m-6 6h6m-6 6h6')],
    [],
  ],
  ['GitBranch', '分支', 'analysis', swiss([rect(2.5, 9, 5, 6, 1), path('M9.3 11.1h1.2l4-4.4q1.4-1.5 3.1-1.5h.9v1.8h-.9q-.9 0-1.7.9L12.2 12l3.7 4.1q.8.9 1.7.9h.9v1.8h-.9q-1.7 0-3.1-1.5l-4-4.4H9.3Z'), circle(19, 18.2, 2.5)], [circle(19, 5, 2.5)]), []],

  ['GitCompare', '比较', 'analysis', swiss([cut('M4 5h6.9v14H4q-1.5 0-1.5-1.5v-11Q2.5 5 4 5Z M13.1 5h3.8a3.4 3.4 0 0 0 4.6 4.6v7.9q0 1.5-1.5 1.5h-6.9Z M4.2 9.8h2.5V8.2l3.2 3-3.2 3v-1.6H4.2Z M19.8 14.2h-2.5v1.6l-3.2-3 3.2-3v1.6h2.5Z')], [circle(19.6, 5.8, 1.9)]), ['GitCompareArrows']],

  ['GitCommitHorizontal', '关系边', 'analysis', [circle(12, 12, 4), path('M2 12h6m8 0h6')], []],
  ['GitCommitVertical', '流程节点', 'analysis', [circle(12, 12, 4), path('M12 2v6m0 8v6')], []],
  ['Route', '处理路径', 'analysis', swiss([circle(5, 4.8, 2.3), path('M9.1 3.3h6.9a5.5 5.5 0 0 1 0 11H7.7a2 2 0 0 0 0 4h6.6v3H7.7a5 5 0 0 1 0-10h8.3a2.5 2.5 0 0 0 0-5H9.1Z')], [circle(19, 19, 2.5)]), []],

  ['Workflow', '处理流程', 'analysis', swiss([rect(2.5, 3.5, 5.5, 5.5, 1), path('M9.8 5.4h2.6v1.8H9.8Z M16.3 3.5l4 4-4 4-4-4Z M15.4 13.3h1.8v4.8h.5v1.8h-2.3Z')], [circle(19, 19, 2.5)]), []],

  ['Braces', '结构化规则', 'analysis', swiss([cut('M6 4h12q3.5 0 3.5 3.5v9q0 3.5-3.5 3.5H6q-3.5 0-3.5-3.5v-9Q2.5 4 6 4Z M9.3 7h-1q-1.8 0-1.8 2v1.2q0 1-1.3 1v1.6q1.3 0 1.3 1V15q0 2 1.8 2h1v-1.7h-.5q-.6 0-.6-.7v-.9q0-1.1-1-1.7 1-.6 1-1.7v-.9q0-.7.6-.7h.5Z M14.7 7h1q1.8 0 1.8 2v1.2q0 1 1.3 1v1.6q-1.3 0-1.3 1V15q0 2-1.8 2h-1v-1.7h.5q.6 0 .6-.7v-.9q0-1.1 1-1.7-1-.6-1-1.7v-.9q0-.7-.6-.7h-.5Z M14.8 12a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0Z')], [circle(12, 12, 1.3)]), []],

  ['Code', '代码', 'analysis', [path('m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18')], ['Code2']],
  ['Hash', '编号', 'analysis', [path('M9 3 6 21M18 3l-3 18M3 8h18M2 16h18')], []],
  ['Sigma', '汇总', 'analysis', [path('M20 4H5l8 8-8 8h15')], []],
  ['List', '列表', 'analysis', [path('M8 5h13M8 12h13M8 19h13'), dot(3, 5), dot(3, 12), dot(3, 19)], ['ListIcon']],
  [
    'ListChecks',
    '检查清单',
    'analysis',
    [path('m2 5 2 2 3-4m-5 9 2 2 3-4m-5 9 2 2 3-4M11 5h10M11 12h10M11 19h10')],
    [],
  ],
  ['ClipboardList', '任务清单', 'analysis', swiss([cut('M5.5 4.3h2v2.5h9V4.3h2Q20 4.3 20 6v14q0 1.5-1.5 1.5h-13Q4 21.5 4 20V6q0-1.7 1.5-1.7Z M6.5 9h2v2h-2Z M10.3 9h7.2v2h-7.2Z M6.5 12.8h2v2h-2Z M10.3 12.8h7.2v2h-7.2Z M6.5 16.6h2v2h-2Z M10.3 16.6h7.2v2h-7.2Z')], [path('M9.3 4.2h1a1.7 1.7 0 0 1 3.4 0h1v.7H9.3Z')]), []],

  ['ScanLine', '扫描', 'analysis', [path('M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M1 12h22')], ['Scan']],
  ['ScanText', '识别文本', 'analysis', [path('M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M8 8h8m-8 4h8m-8 4h5')], []],
  ['AlignLeft', '文本对齐', 'analysis', [path('M3 4h18M3 9h12M3 14h18M3 19h12')], []],
  ['AlignJustify', '文本段落', 'analysis', [path('M3 4h18M3 9h18M3 14h18M3 19h18')], []],
  ['Type', '文本', 'analysis', [path('M3 7V3h18v4M12 3v18m-4 0h8')], []],
  ['Heading1', '一级标题', 'analysis', [path('M3 4v16M13 4v16M3 12h10m4-4 3-2v14')], []],
  ['Link', '链接', 'analysis', swiss([['g', { transform: 'translate(0.12 0.12) scale(0.99)' }, [cut('M10 3.8a4.5 4.5 0 0 1 6.4 0l3.8 3.8a4.5 4.5 0 0 1 0 6.4l-1.9 1.9-2.1-2.1 1.9-1.9a1.5 1.5 0 0 0 0-2.2L14.3 6a1.5 1.5 0 0 0-2.2 0l-1.9 1.9-2.1-2.1Z M5.7 8.1l2.1 2.1-1.9 1.9a1.5 1.5 0 0 0 0 2.2l3.8 3.8a1.5 1.5 0 0 0 2.2 0l1.9-1.9 2.1 2.1-1.9 1.9a4.5 4.5 0 0 1-6.4 0L3.8 16.4a4.5 4.5 0 0 1 0-6.4Z')]]], [path('m8.2 13.7 5.5-5.5 2.1 2.1-5.5 5.5Z', { transform: 'translate(0.12 0.12) scale(0.99)' })]), ['Link2']],

  ['Quote', '引用', 'analysis', [path('M4 5h6v8H7c0 3-1 5-4 6m11-14h6v8h-3c0 3-1 5-4 6')], []],
  ['Box', '对象', 'analysis', swiss([path('M2.5 8.5l8.6 4.8v8.2l-8.6-4.8Z M12.9 13.3l8.6-4.8v8.2l-8.6 4.8Z')], [path('M3.1 6.6 12 2.5l8.9 4.1L12 11.5Z')]), []],

  ['Blocks', '模块', 'analysis', swiss([path('m2.5 10 4.2-2.4v3.1l3.8 2.2v4.6l-8-4.6Z M2.5 14.7l8 4.6 2.7-1.6 5.5 3.2-5.5.6L2.5 15.3Z M12.3 12.9l4.4-2.5 4.8 2.8v6.1l-2.7 1.6-6.5-3.8Z')], [path('m8.5 5.3 6.6-2.8 6.4 3.7-6.7 3.9v3.2l-3.1-1.8V8.4L8.5 6.6Z')]), []],

  [
    'Shapes',
    '内容类型',
    'analysis',
    [path('m7 3 4 7H3Z'), rect(3, 15, 7, 7), circle(17, 6.5, 3.5), circle(17, 18.5, 3.5)],
    [],
  ],
  ['Target', '评估目标', 'analysis', swiss([cut('M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0Z M19.5 12a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0Z M17.7 12a5.7 5.7 0 1 1-11.4 0 5.7 5.7 0 1 1 11.4 0Z M15.7 12a3.7 3.7 0 1 0-7.4 0 3.7 3.7 0 1 0 7.4 0Z')], [circle(12, 12, 2.2)]), []],

  [
    'Radar',
    '预检探测',
    'analysis',
    [circle(12, 12, 9), circle(12, 12, 5), path('M12 12 19 5M12 3v2M3 12h2m14 0h2M12 19v2'), dot(8, 8)],
    [],
  ],
  ['Compass', '定位页面', 'analysis', [circle(12, 12, 9), path('m16 8-2.5 5.5L8 16l2.5-5.5Z')], []],
  ['FlaskConical', '实验', 'analysis', swiss([cut('M8 2.5h8v2h-1v4l6.1 10.4q1 2.6-1.5 2.6H4.4q-2.5 0-1.5-2.6L9 8.5v-4H8Z M7.5 13.6q2-1.6 4.5 0 2.5 1.6 4.5 0l1 1.7q-2.7 1.7-5.5 0-2.8-1.7-5.5 0Z M9 18.7a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z M19.2 18.3a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z')], [circle(16.2, 18.3, 1.5)]), ['TestTube2']],

  ['Scale', '质量比较', 'analysis', [path('M12 2v20m-4 0h8M3 6h18M6 6l-4 9h8L6 6Zm12 0-4 9h8l-4-9Z')], []],
  [
    'Trophy',
    '最佳结果',
    'analysis',
    [path('M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3v3c0 3 2 4 4 4m10-7h4v3c0 3-2 4-4 4m-5 3v6m-4 0h8')],
    [],
  ],
  [
    'PackageCheck',
    '入库完成',
    'analysis',
    [path('m12 2 9 5v6M12 22l-9-5V7l9-5ZM12 12v10M3 7l9 5 9-5m-7 11 3 3 5-6')],
    [],
  ],
  ['Wrench', '维护', 'analysis', [path('M20 3a6 6 0 0 0-8 8l-9 9 2 2 9-9a6 6 0 0 0 8-8l-5 4-2-2 5-4Z')], []],
  [
    'Brain',
    '记忆',
    'analysis',
    [
      path(
        'M12 5C7 0 2 5 5 10c-6 4-1 11 4 9 1 4 3 3 3 1V5Zm0 0c5-5 10 0 7 5 6 4 1 11-4 9-1 4-3 3-3 1M5 10l3 2m11-2-3 2M9 5v3m6-3v3',
      ),
    ],
    [],
  ],
  [
    'Bug',
    '故障',
    'analysis',
    [rect(7, 7, 10, 14, 5), path('M9 7V4h6v3M3 6l4 4M3 14h4m-4 8 4-4M21 6l-4 4m4 4h-4m4 8-4-4M12 10v8')],
    [],
  ],
  [
    'Fingerprint',
    '身份标识',
    'analysis',
    [
      path(
        'M3 10a9 9 0 0 1 18 0m-15 2v2c0 4-1 6-2 7M6 9a6 6 0 0 1 12 1v4c0 4-1 6-2 8M9 11v4c0 3-1 5-2 7m2-14a3 3 0 0 1 6 3v4c0 3-1 5-2 7M12 11v6m9-3c0 3-1 5-2 7',
      ),
    ],
    [],
  ],
]

export const pageIcons = {
  'access-review': 'AccessReview',
  'audit-log': 'AuditLog',
  chat: 'Conversation',
  'chunk-preview': 'Chunking',
  'data-governance': 'DataGovernance',
  dataset: 'Dataset',
  'dataset-profile': 'DatasetProfile',
  precheck: 'Precheck',
  diagnostics: 'Diagnostics',
  'feedback-quality': 'Feedback',
  'governance-config': 'RuleSet',
  'group-management': 'Groups',
  'ingestion-monitor': 'IngestionMonitor',
  'ingestion-operation': 'Ingestion',
  'kg-retrieval-evaluation': 'GraphEvaluation',
  'kg-snapshot': 'GraphSnapshot',
  'knowledge-base': 'KnowledgeBase',
  'knowledge-graph': 'KnowledgeGraph',
  ontology: 'Ontology',
  'knowledge-management': 'KnowledgeBase',
  'members-rbac': 'Members',
  parsing: 'Parsing',
  'profile-discovery': 'ProfileDiscovery',
  prompts: 'Prompts',
  'qa-history': 'ConversationHistory',
  'quarantine-queue': 'Quarantine',
  'rag-visualization': 'RagVisualization',
  'ragas-evaluation': 'Evaluation',
  'report-export': 'Reports',
  'retrieval-ablation': 'RetrievalAblation',
  settings: 'Settings',
  'usage-quota': 'Usage',
  'table-assets': 'Table2',
}
