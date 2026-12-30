import type { AppNotice } from '@shared/types'

export function buildDemoNotices(): AppNotice[] {
  const now = Date.now()
  const items: Array<{
    id: string
    title: string
    body: string
    category: AppNotice['category']
    hoursAgo: number
  }> = [
    {
      id: 'demo-notice-1',
      title: '数据结构：实验三已发布',
      body: '实验三「图的最短路径」已发布，截止时间以任务中心为准。',
      category: 'course',
      hoursAgo: 2
    },
    {
      id: 'demo-notice-2',
      title: '计算机网络：第二章小测提醒',
      body: '小测将在课程页面开放，请提前检查网络与设备。',
      category: 'course',
      hoursAgo: 7
    },
    {
      id: 'demo-notice-3',
      title: '数字媒体设计：海报提案要求更新',
      body: '老师补充了色彩规范与提交格式，请查看任务详情。',
      category: 'notice',
      hoursAgo: 26
    },
    {
      id: 'demo-notice-4',
      title: '概率论：期中考试考场安排',
      body: '考场为理学楼 205，可携带一张 A4 手写公式纸。',
      category: 'notice',
      hoursAgo: 50
    },
    {
      id: 'demo-notice-5',
      title: 'StudyNext 演示数据',
      body: '当前课程、任务与通知均为本地演示数据，不代表学习通真实数据。',
      category: 'system',
      hoursAgo: 72
    }
  ]
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    body: item.body,
    category: item.category,
    publishedAt: new Date(now - item.hoursAgo * 60 * 60 * 1000).toISOString(),
    isDemo: true
  }))
}
