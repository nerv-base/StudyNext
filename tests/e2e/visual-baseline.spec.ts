import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import {
  test,
  expect,
  _electron as electron,
  type ElectronApplication,
  type Page
} from '@playwright/test'

const ROOT = process.cwd()
const VIEWPORT = { width: 1360, height: 860 }

test.describe.configure({ mode: 'serial' })

let app: ElectronApplication
let page: Page
let dataDir: string

async function openPrimaryView(label: '今天' | '课程' | '作业'): Promise<void> {
  await page.locator('[data-testid="nav-item"]', { hasText: label }).click()
}

async function openSettings(): Promise<void> {
  await page.locator(`button[aria-label='设置']`).click()
  await expect(page.locator('[data-testid="ds-settings-page"]')).toBeVisible()
  await expect(page.getByRole('heading', { name: '偏好与数据' })).toBeVisible()
}

async function openNotices(): Promise<void> {
  await page.locator(`button[aria-label='通知收件箱']`).click()
  await expect(page.locator('[data-testid="notices-page"]')).toBeVisible()
  await expect(page.getByRole('heading', { name: '通知中心' })).toBeVisible()
}

async function openExamsTab(): Promise<void> {
  await page.getByRole('tab', { name: /考试安排/ }).click()
  await expect(page.locator('[data-testid="exams-embedded"]')).toBeVisible()
}

async function openQuickStart(): Promise<void> {
  await page.locator('[data-testid="account-menu-btn"]').click()
  await page.locator('[data-testid="popover-item"]', { hasText: '快速开始指南' }).click()
  const modal = page.getByRole('dialog', { name: '快速开始 · StudyNext' })
  await expect(modal).toBeVisible()
  const pauseButton = modal.getByRole('button', { name: '暂停动画演示' })
  if ((await pauseButton.count()) > 0) {
    await pauseButton.click()
  }
  await page.mouse.move(2, 2)
  await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-qs-stage]')
    stage?.style.removeProperty('--qs-mx')
    stage?.style.removeProperty('--qs-my')
  })
  await expect(modal.locator('[data-qs-stage]')).toHaveAttribute('data-paused', 'true')
  await expect(modal.getByRole('button', { name: '播放动画演示' })).toBeVisible()
}

async function closeQuickStart(): Promise<void> {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: '快速开始 · StudyNext' })).toHaveCount(0)
}

async function capture(name: string): Promise<void> {
  await page.mouse.move(2, 2)
  await page.waitForTimeout(200)
  await expect(page).toHaveScreenshot(`${name}.png`, {
    maxDiffPixelRatio: 0.02,
    animations: 'disabled'
  })
}

test.beforeAll(async () => {
  dataDir = mkdtempSync(join(ROOT, '.tmp-visual-baseline-'))
  mkdirSync(dataDir, { recursive: true })
  const env: Record<string, string> = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
  env.STUDYNEXT_DATA_DIR = dataDir
  delete env.ELECTRON_RUN_AS_NODE
  app = await electron.launch({
    args: ['.', '--no-sandbox', '--disable-gpu', `--user-data-dir=${dataDir}`],
    cwd: ROOT,
    env
  })
  page = await app.firstWindow()
  await page.setViewportSize(VIEWPORT)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.waitForSelector('[data-testid="app-shell"]')
  await page.evaluate(async () => {
    await (
      window as unknown as { studynext: { demo: { reset: () => Promise<void> } } }
    ).studynext.demo.reset()
  })
  await page.reload()
  await page.setViewportSize(VIEWPORT)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await expect(page.locator('[data-testid="loading-screen"]')).toHaveCount(0, { timeout: 20_000 })
  await page.waitForSelector('[data-testid="app-shell"]')
  await expect(page.locator('[data-testid="today-page"]')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test.afterAll(async () => {
  if (app) await app.close()
  if (dataDir) rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

test('亮色与深色主题关键视图保持视觉稳定', async () => {
  await expect(page.locator('[data-testid="today-page"]')).toBeVisible()
  await expect(page.locator('[data-testid="calendar-week-table"]')).toBeVisible()
  await capture('today-light')

  await openPrimaryView('课程')
  await expect(page.locator('[data-testid="course-workspace-shell"]')).toBeVisible()
  await capture('courses-light')

  await openPrimaryView('作业')
  await expect(page.locator('.page-title')).toHaveText('作业')
  await capture('tasks-light')

  await openExamsTab()
  await capture('exams-light')
  await page.getByRole('tab', { name: '作业清单', exact: true }).click()

  await openNotices()
  await capture('notices-light')

  await openSettings()
  await capture('settings-light')

  await openQuickStart()
  await capture('quickstart-light')
  await closeQuickStart()

  await expect(page.locator('[data-testid="ds-settings-page"]')).toBeVisible()
  await page.locator('[data-testid="theme-option-dark"]').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await capture('settings-dark')

  await openPrimaryView('今天')
  await expect(page.locator('[data-testid="today-page"]')).toBeVisible()
  await expect(page.locator('[data-testid="calendar-week-table"]')).toBeVisible()
  await capture('today-dark')

  await openPrimaryView('课程')
  await expect(page.locator('[data-testid="course-workspace-shell"]')).toBeVisible()
  await capture('courses-dark')

  await openPrimaryView('作业')
  await expect(page.locator('.page-title')).toHaveText('作业')
  await capture('tasks-dark')

  await openExamsTab()
  await capture('exams-dark')
  await page.getByRole('tab', { name: '作业清单', exact: true }).click()

  await openNotices()
  await capture('notices-dark')

  await openQuickStart()
  await capture('quickstart-dark')
  await closeQuickStart()
})
