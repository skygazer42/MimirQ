export type DocumentTreeFileItem = {
  id: string
  name: string
  folderId?: string
  sourcePath?: string
  datasetId?: string | null
  datasetName?: string | null
  source?: 'parsing_workspace' | 'knowledge_base'
  fileSize?: number
  status?: string
  error?: string
  progress?: number
  parser?: string
  duration?: number
  pageCount?: number
  governanceStatus?: 'draft' | 'ready' | 'submitted'
  isActive?: boolean
  isSelectable?: boolean
  isSelected?: boolean
  readOnly?: boolean
  canRemove?: boolean
}

export type DocumentPathNode = {
  path: string
  name: string
  children: DocumentPathNode[]
  files: DocumentTreeFileItem[]
}

export type DocumentDatasetGroup = {
  id: string
  name: string
  files: DocumentTreeFileItem[]
  root: DocumentPathNode
}

export function isKnowledgeTreeFile(file: DocumentTreeFileItem): boolean {
  // A workspace document's dataset is its upload target, not its current owner.
  return file.source !== 'parsing_workspace' && (file.source === 'knowledge_base' || Boolean(file.datasetId))
}

export function matchesDocumentTreeSearch(file: DocumentTreeFileItem, search: string): boolean {
  const query = search.trim().toLocaleLowerCase()
  return file.name.toLocaleLowerCase().includes(query) || Boolean(file.datasetName?.toLocaleLowerCase().includes(query))
}

export function buildDocumentDatasetGroups(files: DocumentTreeFileItem[]): DocumentDatasetGroup[] {
  const groups = new Map<string, DocumentDatasetGroup>()
  for (const file of files) {
    if (!isKnowledgeTreeFile(file)) continue
    const id = `dataset:${file.datasetId || file.datasetName || 'unassigned'}`
    let group = groups.get(id)
    if (!group) {
      group = {
        id,
        name: file.datasetName || file.datasetId || '未分类知识库',
        files: [],
        root: { path: '', name: '', children: [], files: [] },
      }
      groups.set(id, group)
    }
    group.files.push(file)
    const segments = (file.sourcePath || '').replaceAll('\\', '/').split('/').filter(Boolean)
    if (segments.at(-1) === file.name) segments.pop()
    if (segments[0] === '根目录') segments.shift()
    let node = group.root
    for (const name of segments) {
      const path = `${node.path}/${name}`
      let child = node.children.find((entry) => entry.name === name)
      if (!child) {
        child = { path, name, children: [], files: [] }
        node.children.push(child)
      }
      node = child
    }
    node.files.push(file)
  }
  const sortNode = (node: DocumentPathNode) => {
    node.files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    node.children.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')).forEach(sortNode)
  }
  return [...groups.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .map((group) => {
      sortNode(group.root)
      return group
    })
}
