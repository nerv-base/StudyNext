import type { CSSProperties } from 'react'
import { ArrowRight, Search, Terminal, X } from 'lucide-react'
import { PALETTE_SCOPES } from '@shared/command-search'
import { createModuleCx } from '../lib/css-modules'
import { CommandPeekDetails } from './command-palette/CommandPeekDetails'
import { getItemIcon, HighlightText } from './command-palette/palette-helpers'
import { useCommandPaletteController } from './command-palette/use-command-palette-controller'
import type { CommandPaletteProps } from './command-palette/types'
import peekStyles from './command-palette/CommandPeek.module.css'
import paletteStyles from './command-palette/CommandPalette.module.css'
import resultsStyles from './command-palette/CommandPaletteResults.module.css'

export type { CommandPaletteProps } from './command-palette/types'

const paletteCx = createModuleCx(paletteStyles)
const resultsCx = createModuleCx(resultsStyles)
const peekCx = createModuleCx(peekStyles)

export function CommandPalette(props: CommandPaletteProps) {
  const {
    open,
    onClose,
    courses,
    tasks,
    chapters,
    studyPoints = [],
    notes = [],
    homeworkDraftSummaries = {},
    scheduleAdjustments,
    onRefresh
  } = props
  const {
    query,
    setQuery,
    setScope,
    searchResult,
    items,
    activeIndex,
    setActiveIndex,
    activeItem,
    secondaryAction,
    now,
    inputRef,
    listRef,
    emptyActionsRef,
    pointerPositionRef,
    highlight,
    executeItem,
    handleSelectScope,
    activeScopeLabel,
    hasQuery
  } = useCommandPaletteController(props)

  if (!open) return null

  const PeekIcon = activeItem ? getItemIcon(activeItem) : null

  return (
    <div className={paletteCx('command-backdrop')} role="presentation" onMouseDown={onClose}>
      <section
        className={paletteCx('command-palette')}
        data-testid="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="全局搜索与命令"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className={paletteCx('command-input-row')} data-testid="command-input-row">
          {searchResult.commandMode ? (
            <Terminal
              size={16}
              className={paletteCx('command-input-icon', 'command-mode-icon')}
              aria-hidden="true"
            />
          ) : (
            <Search size={16} className={paletteCx('command-input-icon')} aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            data-testid="command-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              searchResult.commandMode
                ? '输入命令或页面名称（如：同步、缩放、设置）…'
                : '搜索课程、作业、章节、资料、考试或通知；输入 > 运行命令…'
            }
            aria-label="搜索或输入命令"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-activedescendant={activeItem ? `command-option-${activeItem.id}` : undefined}
            aria-keyshortcuts={secondaryAction ? 'Control+Enter Meta+Enter' : undefined}
          />
          {searchResult.commandMode ? (
            <span className={paletteCx('command-mode-pill')}>命令模式</span>
          ) : null}
          {query ? (
            <button
              type="button"
              className={paletteCx('command-clear-btn')}
              aria-label="清空搜索"
              onClick={() => {
                setQuery('')
                inputRef.current?.focus()
              }}
            >
              <X size={13} />
            </button>
          ) : null}
          <kbd>Esc</kbd>
        </div>

        <div className={paletteCx('command-scope-bar')} role="tablist" aria-label="搜索分类">
          {PALETTE_SCOPES.map((entry) => {
            const active = searchResult.effectiveScope === entry.id
            const count = searchResult.countsByScope[entry.id]
            const dimmed = hasQuery && entry.id !== 'all' && !active && count === 0
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid="command-scope-pill"
                data-active={active ? 'true' : 'false'}
                className={paletteCx('command-scope-pill', active && 'active', dimmed && 'muted')}
                onClick={() => handleSelectScope(entry.id)}
              >
                <span>{entry.label}</span>
                {hasQuery && entry.id !== 'all' && count > 0 ? (
                  <span className={paletteCx('command-scope-count')}>{count}</span>
                ) : null}
              </button>
            )
          })}
        </div>

        <div className={paletteCx('command-results-layout', activeItem && 'has-peek')}>
          <div
            id="command-palette-listbox"
            className={resultsCx('command-results', highlight.ready && 'has-highlight')}
            role="listbox"
            aria-label="搜索结果"
            ref={listRef}
          >
            <span
              className={resultsCx('command-highlight', highlight.ready && 'is-ready')}
              style={{
                transform: `translateY(${highlight.top}px)`,
                height: `${highlight.height}px`
              }}
              aria-hidden="true"
            />
            {items.length === 0 ? (
              <div className={paletteCx('command-empty')}>
                {hasQuery ? (
                  <>
                    <p className={paletteCx('command-empty-title')}>
                      {searchResult.effectiveScope === 'all'
                        ? `没有找到与“${searchResult.cleanQuery}”匹配的内容或命令`
                        : `「${activeScopeLabel}」下没有匹配“${searchResult.cleanQuery}”的结果`}
                    </p>
                    <p className={paletteCx('command-empty-hint')}>
                      支持空格组合关键词（如“课程名 作业”或“教学班 资料”），或输入 &gt;
                      切换命令模式。
                    </p>
                    <div
                      className={paletteCx('command-empty-actions')}
                      data-testid="command-empty-actions"
                      ref={emptyActionsRef}
                    >
                      {searchResult.otherScopeMatchCount > 0 ? (
                        <button
                          type="button"
                          className={paletteCx('command-empty-btn', 'primary')}
                          onClick={() => handleSelectScope('all')}
                        >
                          在「全部」中查看（{searchResult.otherScopeMatchCount} 条）
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={paletteCx('command-empty-btn')}
                        onClick={() => {
                          setQuery('')
                          setScope('all')
                          inputRef.current?.focus()
                        }}
                      >
                        清空搜索
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className={paletteCx('command-empty-title')}>
                      当前「{activeScopeLabel}」暂无本地记录
                    </p>
                    <p className={paletteCx('command-empty-hint')}>
                      可先同步学习通数据，或切换至其他分类查看。
                    </p>
                    <div
                      className={paletteCx('command-empty-actions')}
                      data-testid="command-empty-actions"
                      ref={emptyActionsRef}
                    >
                      <button
                        type="button"
                        className={paletteCx('command-empty-btn', 'primary')}
                        onClick={() => {
                          onRefresh()
                          onClose()
                        }}
                      >
                        立即同步学习通
                      </button>
                      <button
                        type="button"
                        className={paletteCx('command-empty-btn')}
                        onClick={() => handleSelectScope('all')}
                      >
                        返回全部
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              items.map((entry, index) => {
                const Icon = getItemIcon(entry)
                const showGroup = index === 0 || items[index - 1]?.group !== entry.group
                const isExpandRow =
                  entry.target.kind === 'expand_scope' || entry.target.kind === 'load_more'
                const isActive = index === activeIndex
                const groupTotal =
                  hasQuery &&
                  entry.group !== 'urgent' &&
                  entry.group !== 'page' &&
                  entry.group !== 'action'
                    ? searchResult.countsByScope[entry.scope]
                    : null

                return (
                  <div key={entry.id}>
                    {showGroup ? (
                      <div className={resultsCx('command-group')}>
                        <span>{entry.groupLabel}</span>
                        {groupTotal !== null && groupTotal > 0 ? (
                          <span className={resultsCx('command-group-count')}>{groupTotal}</span>
                        ) : null}
                      </div>
                    ) : null}
                    <button
                      id={`command-option-${entry.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-testid="command-item"
                      data-index={index}
                      data-kind={entry.target.kind}
                      className={resultsCx(
                        'command-item',
                        isActive && 'active',
                        isExpandRow && 'is-expand'
                      )}
                      tabIndex={-1}
                      onFocus={() => setActiveIndex(index)}
                      onPointerMove={(event) => {
                        const previous = pointerPositionRef.current
                        const { clientX: x, clientY: y } = event
                        if (previous?.x === x && previous.y === y) return
                        pointerPositionRef.current = { x, y }
                        setActiveIndex(index)
                      }}
                      onClick={() => executeItem(entry)}
                    >
                      <span className={resultsCx('command-icon')}>
                        {entry.accentColor ? (
                          <span
                            className={resultsCx('command-color-dot')}
                            style={{ backgroundColor: entry.accentColor }}
                            aria-hidden="true"
                          />
                        ) : null}
                        <Icon size={14} aria-hidden="true" />
                      </span>
                      <span className={resultsCx('command-copy')}>
                        <span className={resultsCx('command-title-line')}>
                          <strong>
                            <HighlightText text={entry.title} tokens={searchResult.tokens} />
                          </strong>
                          {entry.badge ? (
                            <span
                              className={resultsCx('command-badge', `tone-${entry.badge.tone}`)}
                              data-testid="command-badge"
                            >
                              {entry.badge.text}
                            </span>
                          ) : null}
                          {entry.secondaryBadge ? (
                            <span
                              className={resultsCx(
                                'command-badge',
                                `tone-${entry.secondaryBadge.tone}`
                              )}
                              data-testid="command-badge"
                            >
                              {entry.secondaryBadge.text}
                            </span>
                          ) : null}
                        </span>
                        {entry.subtitle ? <small>{entry.subtitle}</small> : null}
                      </span>
                      <span className={resultsCx('command-meta-right')}>
                        {entry.shortcut && !isActive ? (
                          <kbd className={resultsCx('command-shortcut')}>{entry.shortcut}</kbd>
                        ) : null}
                        <span className={resultsCx('command-hint')}>{entry.actionHint}</span>
                        <ArrowRight
                          size={13}
                          className={resultsCx('command-arrow')}
                          aria-hidden="true"
                        />
                      </span>
                    </button>
                  </div>
                )
              })
            )}
          </div>
          {activeItem && PeekIcon ? (
            <aside
              className={peekCx('command-peek')}
              aria-label="结果预览"
              style={
                {
                  '--peek-accent': activeItem.accentColor ?? 'var(--ds-accent)'
                } as CSSProperties
              }
            >
              <div className={peekCx('command-peek-body')} key={activeItem.id}>
                <div className={peekCx('command-peek-heading')}>
                  <span className={resultsCx('command-icon')} aria-hidden="true">
                    {activeItem.accentColor ? (
                      <span
                        className={resultsCx('command-color-dot')}
                        style={{ backgroundColor: activeItem.accentColor }}
                      />
                    ) : null}
                    <PeekIcon size={15} />
                  </span>
                  <h2>{activeItem.title}</h2>
                </div>
                <CommandPeekDetails
                  item={activeItem}
                  now={now}
                  scheduleAdjustments={scheduleAdjustments}
                  courses={courses}
                  tasks={tasks}
                  chapters={chapters}
                  studyPoints={studyPoints}
                  notes={notes}
                  homeworkDraftSummaries={homeworkDraftSummaries}
                />
              </div>
              <div className={peekCx('command-peek-keys')}>
                <span>
                  <kbd>Enter</kbd> {activeItem.actionHint}
                </span>
                {secondaryAction ? (
                  <span>
                    <kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} Enter</kbd>{' '}
                    {secondaryAction.label}
                  </span>
                ) : null}
              </div>
            </aside>
          ) : null}
        </div>

        <footer className={paletteCx('command-footer')}>
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> 选择
          </span>
          <span className={paletteCx('command-footer-open')}>
            <kbd>Enter</kbd> 打开
          </span>
          <span>
            <kbd>Tab</kbd> 切分类
          </span>
          <span>
            <kbd>&gt;</kbd> 命令模式
          </span>
          {hasQuery ? (
            <span className={paletteCx('command-footer-count')}>
              共 {searchResult.totalMatches} 条匹配
            </span>
          ) : null}
        </footer>
      </section>
    </div>
  )
}
