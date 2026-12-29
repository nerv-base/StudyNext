const { existsSync, readdirSync, readFileSync } = require('node:fs')
const { extname, join, relative, resolve, sep } = require('node:path')

const DEFAULT_TS_MAX_LINES = 800
const DEFAULT_CSS_MAX_LINES = 1050
const CSS_MODULE_MAX_LINES = 500

// 终态只保留设计 token、基础层与 CSS Modules；不再允许任何存量全局样式表。
const CORE_GLOBAL_CSS_FILES = new Set([
  'src/renderer/src/ui/tokens.css',
  'src/renderer/src/ui/base.css'
])

const LEGACY_GLOBAL_CSS_FILES = new Set()

const ALLOWED_GLOBAL_SELECTORS = new Set([
  'html',
  ':root',
  "html[data-theme='dark']",
  'html[data-theme="dark"]',
  "html[data-theme='light']",
  'html[data-theme="light"]'
])

// 存量超限文件棘轮：只允许逐轮收缩，严禁再次膨胀。
// 上限 = Math.ceil(当前行数 / 10) * 10 + 20；重构拆分后请同步下调。
const LEGACY_LINE_CEILINGS = {
  'src/main/agent-bridge/server.ts': 930,
  'src/main/index.ts': 1240,
  'src/main/integrations/chaoxing/parsers/homework.ts': 910,
  'src/main/integrations/chaoxing/service.ts': 1340,
  'src/main/integrations/jwxt/adapters/zfsoft-parsers.ts': 1100,
  'src/main/integrations/jwxt/merge.ts': 870,
  'src/main/integrations/unipus/parsers.ts': 1010,
  'src/main/integrations/unipus/service.ts': 1220,
  'src/main/portal/download-helpers.ts': 1040,
  'src/main/portal/download-manager.ts': 1240,
  'src/main/portal/homework-dom-scripts.ts': 1090,
  'src/main/portal/homework-staging.ts': 990,
  'src/main/portal/service.ts': 1520,
  'src/main/storage/store.ts': 870,
  'src/shared/materials.ts': 920,
  'src/shared/today-schedule.ts': 940,
  'src/shared/types.ts': 1490
}

function countLines(content) {
  if (!content.length) return 0
  const lines = content.split(/\r?\n/)
  if (lines[lines.length - 1] === '') lines.pop()
  return lines.length
}

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(fullPath, out)
    else if (entry.isFile()) out.push(fullPath)
  }
  return out
}

function toPosixPath(value) {
  return value.split(sep).join('/')
}

function normalizeKey(value) {
  return toPosixPath(value).replace(/^\.\//, '')
}

function stripJsComments(source) {
  let output = ''
  let index = 0
  let quote = null
  while (index < source.length) {
    const char = source[index]
    const next = source[index + 1]
    if (quote) {
      output += char
      if (char === '\\' && index + 1 < source.length) {
        output += source[index + 1]
        index += 2
        continue
      }
      if (char === quote) quote = null
      index += 1
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      output += char
      index += 1
      continue
    }
    if (char === '/' && next === '/') {
      index += 2
      while (index < source.length && source[index] !== '\n' && source[index] !== '\r') {
        index += 1
      }
      continue
    }
    if (char === '/' && next === '*') {
      index += 2
      while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) {
        if (source[index] === '\n') output += '\n'
        index += 1
      }
      index += 2
      continue
    }
    output += char
    index += 1
  }
  return output
}

function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\r\n]/g, ' '))
}

function isCssModulePath(relativePath) {
  return /\.module\.css$/i.test(relativePath)
}

function isAllowedGlobalCssPath(relativePath) {
  return CORE_GLOBAL_CSS_FILES.has(relativePath) || LEGACY_GLOBAL_CSS_FILES.has(relativePath)
}

function findGlobalSelectors(css) {
  const selectors = []
  const pattern = /:global\s*\(/gi
  let match
  while ((match = pattern.exec(css))) {
    let index = pattern.lastIndex
    let depth = 1
    const start = index
    while (index < css.length && depth > 0) {
      const char = css[index]
      if (char === '(') depth += 1
      else if (char === ')') depth -= 1
      index += 1
    }
    const closed = depth === 0
    const content = css.slice(start, closed ? index - 1 : css.length)
    selectors.push({ content, closed })
    pattern.lastIndex = index
  }
  return selectors
}

function isAllowedModuleImport(clause, specifier) {
  if (!/\.module\.css$/i.test(specifier)) return false
  return /^[A-Za-z_$][\w$]*$/.test(clause) || /^\*\s+as\s+[A-Za-z_$][\w$]*$/.test(clause)
}

function runArchitectureCheck(rootDir, options = {}) {
  const violations = []
  const shrinkOpportunities = []
  const ceilingSource = options.legacyCeilings ?? LEGACY_LINE_CEILINGS
  const legacyCeilings = new Map()
  for (const [key, value] of Object.entries(ceilingSource)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      legacyCeilings.set(normalizeKey(key), value)
    }
  }

  const srcDir = join(rootDir, 'src')
  const files = walkFiles(srcDir).sort()
  const relativeFiles = new Map()
  const fileContents = new Map()
  let checkedFiles = 0

  for (const file of files) {
    const extension = extname(file).toLowerCase()
    if (extension !== '.ts' && extension !== '.tsx' && extension !== '.css') continue
    const relativePath = toPosixPath(relative(rootDir, file))
    const content = readFileSync(file, 'utf8')
    relativeFiles.set(relativePath, file)
    fileContents.set(relativePath, content)
    checkedFiles += 1

    const lines = countLines(content)
    if (legacyCeilings.has(relativePath)) {
      const ceiling = legacyCeilings.get(relativePath)
      if (lines > ceiling) {
        violations.push({
          rule: 'legacy-file-ratchet',
          file: relativePath,
          message: `存量文件从上限 ${ceiling} 行反弹到 ${lines} 行；只允许逐轮收缩，请拆分模块并同步下调 scripts/check-architecture.cjs 中的 LEGACY_LINE_CEILINGS。`
        })
      } else if (ceiling - lines >= 100) {
        shrinkOpportunities.push({ file: relativePath, lines, ceiling })
      }
      continue
    }

    if (extension === '.css') {
      if (isCssModulePath(relativePath)) {
        if (lines > CSS_MODULE_MAX_LINES) {
          violations.push({
            rule: 'css-module-line-limit',
            file: relativePath,
            message: `CSS Modules 文件共 ${lines} 行，超过上限 ${CSS_MODULE_MAX_LINES} 行；请拆分模块样式。`
          })
        }
      } else if (lines > DEFAULT_CSS_MAX_LINES) {
        violations.push({
          rule: 'new-file-line-limit',
          file: relativePath,
          message: `新增 CSS 文件共 ${lines} 行，超过上限 ${DEFAULT_CSS_MAX_LINES} 行；请拆分样式表或迁移为 *.module.css。`
        })
      }
    } else if (lines > DEFAULT_TS_MAX_LINES) {
      violations.push({
        rule: 'new-file-line-limit',
        file: relativePath,
        message: `新增 TS/TSX 文件共 ${lines} 行，超过上限 ${DEFAULT_TS_MAX_LINES} 行；请拆分模块或提取复用逻辑。`
      })
    }
  }

  // 组件禁止裸 import 全局 .css：全仓全局样式只能经 main.tsx 引入 ui/tokens.css 与 ui/base.css；
  // 局部样式允许通过默认导入或命名空间导入引入 *.module.css。
  for (const [relativePath, content] of fileContents) {
    if (!relativePath.startsWith('src/renderer/src/')) continue
    if (!/\.(ts|tsx)$/i.test(relativePath)) continue
    if (relativePath === 'src/renderer/src/main.tsx') continue
    const stripped = stripJsComments(content)
    const importPattern = /\bimport\s+(?:([^;'"]*?)\s+from\s+)?['"]([^'"]+\.css)['"]/g
    for (const match of stripped.matchAll(importPattern)) {
      const clause = (match[1] ?? '').trim()
      const specifier = match[2]
      if (isAllowedModuleImport(clause, specifier)) continue
      violations.push({
        rule: 'no-bare-css-import',
        file: relativePath,
        message: /\.module\.css$/i.test(specifier)
          ? `CSS Modules 仅允许默认导入或命名空间导入 ${specifier}（import styles from ... / import * as styles from ...）。`
          : `禁止组件裸引入全局样式表 ${specifier}；全局样式仅允许经 src/renderer/src/main.tsx 引入 ui/tokens.css 与 ui/base.css，局部样式请使用 *.module.css。`
      })
    }
  }

  const rendererCssFiles = [...fileContents.keys()].filter(
    (relativePath) =>
      relativePath.startsWith('src/renderer/src/') && relativePath.toLowerCase().endsWith('.css')
  )

  for (const relativePath of rendererCssFiles) {
    if (isCssModulePath(relativePath)) {
      const css = stripCssComments(fileContents.get(relativePath) ?? '')
      if (/\.app-shell\.studio-shell\b/.test(css)) {
        violations.push({
          rule: 'css-module-hygiene',
          file: relativePath,
          message: 'CSS Modules 禁止使用 .app-shell.studio-shell 选择器链抢权重；请移除特异度前缀。'
        })
      }
      if (/html\s*\[\s*data-theme\s*\]/i.test(css)) {
        violations.push({
          rule: 'css-module-hygiene',
          file: relativePath,
          message:
            "CSS Modules 禁止使用无值属性选择器 html[data-theme]；真实主题规则请写 html[data-theme='dark'] 或 html[data-theme='light']。"
        })
      }
      if (/\[\s*class(?:\s*[~|^$*]?=|\s*\])/i.test(css)) {
        violations.push({
          rule: 'css-module-hygiene',
          file: relativePath,
          message:
            'CSS Modules 禁止使用 [class...] 属性选择器绕过局部作用域；请改用局部类名与组件 props。'
        })
      }
      if (/!\s*important\b/i.test(css)) {
        violations.push({
          rule: 'css-module-hygiene',
          file: relativePath,
          message: 'CSS Modules 禁止使用 !important；请通过局部类名与层叠顺序控制优先级。'
        })
      }
      for (const selector of findGlobalSelectors(css)) {
        const normalized = selector.content.trim().replace(/\s+/g, ' ')
        if (selector.closed && ALLOWED_GLOBAL_SELECTORS.has(normalized)) continue
        violations.push({
          rule: 'css-module-hygiene',
          file: relativePath,
          message: `CSS Modules 禁止 :global(${selector.content.trim()})；仅允许 :global(html)、:global(:root) 与带明确值的 html[data-theme='dark'|'light']。`
        })
      }
      continue
    }
    if (isAllowedGlobalCssPath(relativePath)) continue
    violations.push({
      rule: 'no-new-global-css',
      file: relativePath,
      message: `禁止新增全局样式表 ${relativePath}；新样式请使用 *.module.css，仅 ui/tokens.css 与 ui/base.css 例外。`
    })
  }

  return {
    ok: violations.length === 0,
    violations,
    shrinkOpportunities,
    checkedFiles
  }
}

function main() {
  const rootDir = resolve(__dirname, '..')
  const result = runArchitectureCheck(rootDir)
  if (result.ok) {
    console.log(`架构检查通过：已检查 ${result.checkedFiles} 个文件。`)
    for (const item of result.shrinkOpportunities) {
      console.log(
        `提示 可收缩 ${item.file}：当前 ${item.lines} 行，上限 ${item.ceiling} 行（可下调至少 100 行）。`
      )
    }
    process.exitCode = 0
    return
  }
  for (const violation of result.violations) {
    console.error(`FAIL [${violation.rule}] ${violation.file}: ${violation.message}`)
  }
  for (const item of result.shrinkOpportunities) {
    console.log(
      `提示 可收缩 ${item.file}：当前 ${item.lines} 行，上限 ${item.ceiling} 行（可下调至少 100 行）。`
    )
  }
  console.error(`架构检查失败：共 ${result.violations.length} 项违规。`)
  process.exitCode = 1
}

module.exports = {
  DEFAULT_TS_MAX_LINES,
  DEFAULT_CSS_MAX_LINES,
  CSS_MODULE_MAX_LINES,
  LEGACY_LINE_CEILINGS,
  CORE_GLOBAL_CSS_FILES,
  LEGACY_GLOBAL_CSS_FILES,
  countLines,
  runArchitectureCheck
}

if (require.main === module) main()
