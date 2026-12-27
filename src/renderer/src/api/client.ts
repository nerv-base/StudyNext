import type { StudyNextApi } from '@shared/types'

/**
 * 在调用时动态读取 preload 暴露的 API，禁止在模块加载阶段静态缓存。
 * 单测 / E2E 可能在模块导入后替换 window.studynext，动态读取可确保 mock 始终生效。
 */
export function getStudyNextApi(): StudyNextApi {
  return window.studynext
}
