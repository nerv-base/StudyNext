<div align="center">

<img src="resources/icon.png" width="96" alt="StudyNext 图标">

# StudyNext

**把分散在八个平台里的课表、作业、考试、资料与笔记，收进一个本地优先的跨平台桌面窗口。**

学习通 + 多校教务系统 + 6 大第三方学习平台，严格只读同步，数据只存在你自己的电脑上；支持 Windows、macOS 与 Linux。

<br>

[![⬇️ 下载 StudyNext v0.9.1](https://img.shields.io/badge/%E2%AC%87%EF%B8%8F_%E4%B8%8B%E8%BD%BD_StudyNext_v0.9.1-2563EB?style=for-the-badge)](https://github.com/nerv-base/StudyNext/releases/tag/v0.9.1)
[![🧩 适配我的学校教务](https://img.shields.io/badge/%F0%9F%A7%A9_%E9%80%82%E9%85%8D%E6%88%91%E7%9A%84%E5%AD%A6%E6%A0%A1%E6%95%99%E5%8A%A1-1E293B?style=for-the-badge)](https://github.com/nerv-base/StudyNext/issues/new?template=jwxt_adapter.yml)
[![✨ 提议新平台 / 反馈](https://img.shields.io/badge/%E2%9C%A8_%E6%8F%90%E8%AE%AE%E6%96%B0%E5%B9%B3%E5%8F%B0_%2F_%E5%8F%8D%E9%A6%88-0284C7?style=for-the-badge)](https://github.com/nerv-base/StudyNext/issues/new?template=platform_request.yml)

<br>

[![Release](https://img.shields.io/github/v/release/nerv-base/StudyNext?include_prereleases&color=2563eb)](https://github.com/nerv-base/StudyNext/releases)
[![CI](https://github.com/nerv-base/StudyNext/actions/workflows/ci.yml/badge.svg)](https://github.com/nerv-base/StudyNext/actions/workflows/ci.yml)
[![Stars](https://img.shields.io/github/stars/nerv-base/StudyNext?color=2563eb)](https://github.com/nerv-base/StudyNext/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-2563eb.svg)](LICENSE)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-12%2B-111111?logo=apple&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-AppImage%20%7C%20deb-FCC624?logo=linux&logoColor=black)
![Electron](https://img.shields.io/badge/Electron-45.3-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)

[我为什么写了它](#我为什么写了-studynext) · [界面一览](#界面与体验一览) · [平台支持](#你的学校和平台在里面吗) · [安全底线](#为什么可以放心用) · [下载安装](#30-秒开始使用) · [AI / MCP](#把-studynext-接给你的本地-ai) · [一起共建](#一起把它做得更好)

</div>

<img src="docs/screenshots/v0.8/hero-showcase.webp" width="100%" alt="StudyNext v0.8.0 动态演示：昼夜晨昏线换肤、课程画廊与 Ctrl+K 检索">

<div align="center">

<sub>昼夜晨昏线一键换肤 · 课程画廊聚合 · <code>Ctrl+K</code> 毫秒检索</sub>

</div>

---

> [!NOTE]
> **仓库迁移提示**：StudyNext 已从 `xiaomai1011/StudyNext` 迁移至 `nerv-base/StudyNext`。使用 `v0.8.2` 及更早版本的老用户，请前往 <https://github.com/nerv-base/StudyNext/releases> 下载新版覆盖安装（本地数据完整保留），升级后应用内自动更新即恢复正常。

## 我为什么写了 StudyNext

大一那年我总在晚上 11:50 突然想起有份作业 00:00 截止。那种心跳，比期末周任何一场考试都刺激。

后来我发现，痛苦其实不来自作业本身，而来自信息散在八个地方：课表在教务，作业在学习通，通知在雨课堂，课件在课程页，考场座位号要翻三层菜单才找得到。浏览器开着十几个标签页，`Ctrl+Tab` 切到手指发酸，还是会漏掉一条截止。

所以 StudyNext 只想安静地做一件事：把你自己的数据**只读**地搬回本地，放进一个干净的窗口，让你随时知道「明早八点在哪上课、今天有什么要交」。它不替你学习，不替你刷课，不替你签到。

> [!IMPORTANT]
> **安全底线，先说在前面**：StudyNext **严格只读同步，绝不刷课、绝不代签、绝不选课 / 评教 / 退课，不在本地保存任何账号密码**。作业暂存工作台只帮你准备本地草稿，最终「提交」永远由你在隔离的官方页面亲自点击。
>
> StudyNext 是**非官方的第三方个人开源项目**，与学习通、U校园、雨课堂、Canvas LMS、中国大学MOOC、智慧树及各高校教务系统及其关联公司无关。所有平台均使用你本人已登录的官方 Web Session 或官方只读 API Token 同步。

## 界面与体验一览

以下截图使用 StudyNext v0.8.0 的脱敏演示数据。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/v0.8/today-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/v0.8/today-light.png">
  <img src="docs/screenshots/v0.8/today-light.png" width="100%" alt="StudyNext 今天工作台">
</picture>

> [!TIP]
> 试试切换 GitHub 右上角的深 / 浅色外观——上面这张「今天」工作台也会跟着一起切到 Midnight Opal / Morning 主题。

<table>
<tr>
<td width="50%" valign="top">
<p><img src="docs/screenshots/v0.8/courses-light.png" width="100%" alt="全宽课程画廊与学分进度"></p>
<p><strong>全宽课程画廊 & 学分进度</strong></p>
<p>课程 → 章节 → 小节 → 学习点逐层透明，没任务点的课程如实标注，绝不虚构 100% 完成。右侧是双栏 Markdown 笔记与培养方案学分进度条，资料支持应用内隔离只读 PDF 预览与限流批量下载队列。</p>
</td>
<td width="50%" valign="top">
<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/v0.8/notices-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/v0.8/notices-light.png">
  <img src="docs/screenshots/v0.8/notices-light.png" width="100%" alt="双栏精读通知与考场座位">
</picture>
</p>
<p><strong>双栏精读通知 & 考场座位</strong></p>
<p>左边列表、右边精读，同名教学班自动消歧，不再猜「到底是哪个班发的」。教务通知里的考场教室与座位号直达，还能一键把通知转成自己的本地任务或学习笔记。</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/v0.8/settings-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/v0.8/settings-light.png">
  <img src="docs/screenshots/v0.8/settings-light.png" width="100%" alt="八大平台按需接入设置">
</picture>
</p>
<p><strong>八大平台，一处按需接入</strong></p>
<p>学习通与学校教务是双底座，U校园 / 雨课堂 / Canvas / MOOC / 智慧树 / <code>.ics</code> 统一收敛到「设置 → 账号与同步」。没接入的平台不会来打扰主界面；接入之后，顶栏一键聚合全部同步，也能一键取消。</p>
</td>
<td width="50%" valign="top">
<p><img src="docs/screenshots/v0.8/ctrlk-dark.png" width="100%" alt="Ctrl+K 全局命令面板"></p>
<p><strong>按下 <code>Ctrl+K</code>，毫秒直达任何角落</strong></p>
<p>课程、作业、资料、笔记、考试与命令面板全局瞬时检索。宽屏下选中结果即可在右侧实时预览截止时间、课程安排或笔记清单，不用跳走再跳回来。</p>
</td>
</tr>
</table>

<details>
<summary>🎬 展开：冷启动 5 幕实景《快速开始》与更多主题细节</summary>

<br>

<img src="docs/screenshots/v0.8/onboarding-light.png" width="100%" alt="冷启动无框 5 幕实景剧场">

- **无框 5 幕《快速开始》**：冷启动时以悬浮实景剧场按「连接 → 今天 → 课程 → 作业 → 快捷」演示多平台接入、双栏通知、成绩遮罩与午夜提醒，并提供教务 / 第三方平台直达引导。之后随时可从账号菜单、`Ctrl+K` 或设置页重新打开。
- **午夜 00:00 前夜防线**：截止时间落在次日零点前后的任务会显示「00:00 前夜截止」提示，避免把今晚和明晚的 DDL 搞混。
- **成绩隐私遮罩**：成绩与绩点一键模糊，录屏、分享、给同学看屏幕都不慌。
- **三视图课表**：周 / 日 / 月自由切换，支持分段单双周、放假停课与调休补课规则，并可按学期导出 RFC 5545 `.ics` 到系统日历。
- **主题与缩放**：Morning / Midnight Opal 双主题，75%–135% 自由缩放。

</details>

<details>
<summary>📋 展开：完整功能清单（今天 · 课程 · 作业与成绩 · 多平台 · 共建）</summary>

<br>

**今天工作台与课表**

- 一页聚合今日课程、待交作业、待审核、近期截止、待复习笔记与通知；点击「逾期」数量可直接查看待交的逾期作业。
- 近 7 天学习节拍回顾，配合桌台问候、负载预告与近期出分回声。
- 三种课表视图：周课表 / 日视图 / 月视图，支持分段单双周、放假停课与调休补课规则，可按所选学期导出 RFC 5545 `.ics`；课程总览会合并平台重复下发的排课条目。
- 悬停或键盘聚焦周课表中的课程、截止事项可突出同课条目；今日课程显示上课进度，学期刻度标记考试周。

**一站式课程空间**

- 全宽课程画廊与可折叠侧栏：侧栏支持分组与折叠，Bento 总览一览进度、排课和待办。
- 课程 → 章节 → 小节 → 学习点逐层浏览，支持章节筛选、课程内搜索与未完成任务优先排序；无任务点的课程如实标注。
- 资料与下载：多级文件夹递归读取、跨目录搜索、按当前可见资料一键批量限流下载；本地文件核验、失败原因分类留痕；应用内隔离只读 PDF 预览（主进程匿名拉取 + 官方域白名单 + 逐跳重定向校验 + 40 MB 上限）。
- 下载管理：「作业」页有独立「下载管理」页签，其他页面也可从顶栏打开下载弹窗。学习通内嵌页的官方 CDN 下载、U校园内嵌页的原生下载与章节附件进入同一队列；接管新下载时会提示并展开下载抽屉。
- 章节附件：支持只读 PDF 预览，无法预览时可打开下载链接或所属小节；本地 Agent 可通过桌面端优先下载原文件。
- 学习笔记：双栏 Markdown 笔记、专注写作、交互式复习清单、待复习 / 已掌握状态、章节 / 作业 / 考试双向关联，以及原生 `.md` 导出。
- 课堂活动与成绩：只读课堂活动监测（绝不代签到），以及 PC `stat2-ans` 成绩权重与学情统计面板（平时分、总评、出勤率、作业均分与任务点排名）。

**通知中心、作业与成绩**

- 双栏精读通知中心：列表与阅读区并排，支持搜索、未读 / 类型筛选、同名教学班消歧、标记已读，一键转为本地任务或学习笔记。
- 状态严格分离：平台六态（未提交 / 已提交 / 待审核 / 已批阅 / 已完成 / 未知）与本地完成状态互不覆盖，逾期状态也不会篡改平台真实状态。
- 作业暂存工作台：自动探测官方作答页题型与模板，先在本机准备笔记草稿与附件，再一键填报暂存到官方页面；最终「提交」始终由你本人在隔离的官方页中点击。草稿清空可撤销，关闭前会保存待写入的修改。
- 已截止作业：同步与探测自动识别已截止关闭（`submission_closed`）；逾期未交的平台作业可手动归档到「已截止归档」并随时恢复，归档不改变完成状态。
- 官方成绩单与考场座位：同步官方成绩、加权 GPA、培养方案学分进度、考场校区 / 教室 / 座位号与考试安排；支持成绩与绩点隐私遮罩。
- 记录与复盘：截止规划、提醒规则、成绩与教师批语、附件下载，以及提交后按课程自动重新同步；作业清单顶部突出当前优先任务，24 小时内截止的待交任务显示剩余时间线。

**多平台账号工作区与三端 DDL 提醒**

- 核心双底座 + 多平台同时接入：学习通与学校教务为核心，U校园 AI 版 5.0、雨课堂、Canvas LMS、中国大学MOOC、智慧树、在线 `.ics` 订阅统一在「设置 → 账号与同步」接入；支持多平台同时登录与独立隔离分区。
- 顶栏一键聚合同步 / 取消：多平台同步进度汇流到顶栏与右下角进度胶囊，可一键取消所有进行中的同步；数据按来源隔离汇总与筛选。
- 独立工作区：每个学习通 UID 对应独立 SQLite 数据库。「退出登录 / 切换账号」会清除当前会话并返回本机工作区，再次登录同一账号即可访问该账号的课程、任务与设置。
- DDL 提醒：Windows 安装版可通过任务计划程序与 Go 提醒伴侣在完全退出后提醒；macOS 与 Linux 首期在应用进程运行时实时提醒，并在重启时补发最近 10 分钟内错过的项目，不注册 `launchd` / `systemd` 常驻进程。
- 通知直达：点击通知通过 `studynext://task/<id>` 打开对应任务，进程退出后也可冷启动激活。

**一键脱敏反馈与开源共建**

- 问题反馈与提 Issue：全应用「问题反馈与提 Issue」弹窗，内置功能异常、教务系统适配、学习平台接入建议、使用疑问 4 类预设；自动附带版本、系统、主题、缩放、工作区模式与平台连接状态的零隐私环境胶囊，一键跳转预填好的 GitHub Issue 模板。
- 脱敏 DOM 骨架导出：连接器可将当前页面剥离为仅含结构、表头与占位符的骨架 JSON 与 Issue Markdown。
- 脱敏诊断：设置页导出零自由文本、固定错误码的诊断包，不包含课程名、任务标题、学号或本机路径。

**本地备份、诊断与更新**

- 个人数据备份：`studynext-backup-v1` JSON 一键导出，覆盖学习笔记、手动任务、归档状态与调休偏好；导入时按稳定 ID 非破坏合并，绝不含密码、Cookie、Token、学号或 Agent 写入权限。
- 应用内版本更新：启动时可静默检查 GitHub Releases；Windows 打包版支持下载进度、SHA-256 校验与确认后静默覆盖安装，macOS 与 Linux 自动检测新版本并跳转 GitHub Releases 下载页。
- 导入与效率：CSV / ICS / JSON 学习快照手动导入；`Ctrl+K` 全局命令面板；宽窗口中选中结果即可预览截止时间、课程安排或笔记清单。

</details>

## 你的学校和平台在里面吗

StudyNext 坚持「本人官方会话 / 官方 Token + 严格只读 + 低频礼貌同步」。下表如实区分真机实测稳定与实验性只读适配，降低预期偏差。

| 平台                  | 接入方式                                                   | 成熟度                 | 只读能力与边界                                                                |
| --------------------- | ---------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| 学习通                | 官方 Web Session / 扫码登录                                | **真机实测稳定**       | 课程、章节与学习点、作业、考试、通知、资料、课堂活动、课表与成绩学情          |
| 正方新教务（ZFSoft）  | 校内教务 URL + 官方登录（直连 / 统一认证 SSO）             | **真机实测稳定**       | 自动 6 模块：官方课表、成绩与加权 GPA、考场座位、培养方案、教务通知、学籍概览 |
| U校园 AI 版 5.0       | 官方 SSO 登录 + 隔离持久分区                               | **真机实测稳定**       | 课程、教材章节与进度、作业、考试、成绩、通知与资料                            |
| 强智教务（QZData）    | 标准 `/jsxsd` 只读页面自动读取                             | 实验性只读适配         | 课表、成绩、考试、培养方案、通知与学籍；学校魔改时可手动抓页或导出脱敏骨架    |
| 青果教务（Kingosoft） | 标准 `/jwweb` 只读报表页自动读取                           | 实验性只读适配         | 课表、成绩、考试与学籍；学校魔改时可手动抓页或导出脱敏骨架                    |
| 树维教务（EAMS）      | 标准 `/eams` 只读课表与成绩页自动读取                      | 实验性只读适配         | 课表、成绩、考试、培养方案与学籍；学校魔改时可手动抓页或导出脱敏骨架          |
| 通用教务网页          | 打开教务页面后「抓取当前页」识别表格                       | 实验性只读适配（兜底） | 手动只读抓取并合并课表 / 成绩 / 考试 / 培养方案，可一键导出脱敏 DOM 骨架      |
| 雨课堂                | 微信扫码 / 网页登录（长江 / 荷塘专业版 / 标准版 / 私有域） | 实验性只读适配         | 课程、作业、考试、通知与课件；不自动播放视频或刷课                            |
| Canvas LMS            | 官方 REST API v1 + Personal Access Token / 隔离窗 SSO      | 实验性只读适配         | 课程、作业、测验与公告；Token 经 OS `safeStorage` 加密保存，不落明文          |
| 中国大学MOOC          | 官方隔离登录窗                                             | 实验性只读适配         | 课程、作业、考试与公告；绝不代替作答或提交                                    |
| 智慧树                | 官方隔离登录窗                                             | 实验性只读适配         | 低频只读课程、作业、考试与通知；绝不触碰视频与刷课接口                        |
| 在线 `.ics` 日历订阅  | 托管 `.ics` 订阅地址（HTTPS 或校内 HTTP）                  | 实验性只读适配         | 只读同步作业与考试 DDL 到本地工作区，不保存令牌与 Cookie                      |

### 一起把它做得更好

> [!TIP]
> 教务系统被学校魔改了？**不用懂代码。** 打开 `设置 → 教务系统 → 导出脱敏 DOM 骨架`，工具会自动剥离姓名、学号、分数、课程名、学校域名与 Cookie/Token，只保留页面结构与列名占位符，把生成的内容直接贴进 Issue 即可。

- 🧩 [教务系统适配申请](https://github.com/nerv-base/StudyNext/issues/new?template=jwxt_adapter.yml) —— 附上脱敏骨架，一起把你学校也接进来
- 🚀 [提议 / 投票新学习平台](https://github.com/nerv-base/StudyNext/issues/new?template=platform_request.yml) —— 常用平台还没覆盖？说一句
- 🐛 [提交 Bug 反馈](https://github.com/nerv-base/StudyNext/issues/new?template=bug_report.yml) —— 应用内也内置了「问题反馈」弹窗，会自动带上零隐私环境胶囊

## 为什么可以放心用

1. **只读，且只读到底。** 不刷课、不代签、不选课 / 评教 / 退课，不绕过验证码、MFA、监考或教师权限，也不伪造签到和学习记录。作业暂存仅准备本地草稿，最终提交由你在隔离的官方页面确认。
2. **密码不进门。** 所有登录都在隔离的官方窗口里由你本人完成，StudyNext 不保存任何平台密码。Canvas Personal Access Token 统一经 Electron `safeStorage` 加密；Linux 会检查 `getSelectedStorageBackend()` 并拒绝 `basic_text` 明文回退，系统密钥环不可用时拒绝保存并提示改用隔离窗网页登录。
3. **数据在本机，按账号隔离。** 每个学习通 UID 对应独立 SQLite 工作区，默认数据目录为 Windows `%LOCALAPPDATA%\StudyNext`、macOS `~/Library/Application Support/StudyNext`、Linux `~/.config/StudyNext`（遵守 XDG），可用 `STUDYNEXT_DATA_DIR` 覆盖；覆盖升级与卸载不会删除个人数据，换机前可在「设置 → 数据与关于 → 个人数据备份与迁移」导出无敏 JSON 再导入合并。
4. **反馈与诊断零隐私。** 脱敏 DOM 骨架与反馈环境胶囊只包含页面结构与枚举；诊断包只有固定错误码与聚合计数，不含课程名、任务标题、学号或本机路径。

官方网页视图不能访问本地文件、数据库或应用 IPC；导航、预览与 CDN 下载受白名单约束，扩展平台严格限制为只读端点。Windows 安装版关窗可驻留托盘，完全退出后仍可由 Windows 任务计划程序 + Go 提醒伴侣发出 DDL 提醒；macOS 与 Linux 首期采用进程内实时调度 + 原生系统通知 + 重启补发最近 10 分钟内的提醒，不额外注册 `launchd` / `systemd` 常驻进程，macOS 设置页可直达系统通知设置。Linux 在未开启关窗驻留或系统托盘不可用时，关闭窗口会直接退出；点击通知通过 `studynext://task/<id>` 直达对应任务。

实现细节见[架构与安全边界](docs/ARCHITECTURE.md#数据模型账号隔离与安全边界)。

## 30 秒开始使用

**Windows 10 / 11 x64** · [**下载 StudyNext v0.9.1 安装包**](https://github.com/nerv-base/StudyNext/releases/download/v0.9.1/StudyNext-Setup-0.9.1.exe)

1. **装**：双击 `StudyNext-Setup-0.9.1.exe`，默认用户级安装，无需管理员权限，会自动创建桌面与开始菜单快捷方式。
2. **连**：跟着 5 幕实景《快速开始》走一遍，点「连接学习通」，或前往「设置 → 账号与同步」接入学校教务系统与第三方平台。所有登录均在隔离的官方窗口内由你本人完成。
3. **用**：应用自动只读同步已接入平台，顶栏可一键聚合同步或取消。可在「设置 → DDL 提醒」确认通知权限与系统提醒状态，在「设置 → 教务系统」按需开启成绩隐私遮罩。

<details>
<summary>🛡️ 首次运行遇到 Windows SmartScreen 提示？展开查看 SHA-256 校验方法</summary>

<br>

StudyNext 是开源项目自建安装包，暂未购买商业代码签名证书。首次运行若出现「Windows 已保护你的电脑」：

1. 用 `Get-FileHash .\StudyNext-Setup-0.9.1.exe -Algorithm SHA256` 与 Release 页公布的 SHA-256 对比。
2. 仅在来源可信且哈希一致时继续；不一致则不要运行。

[GitHub Releases](https://github.com/nerv-base/StudyNext/releases/latest) 提供最新版本、发布说明、SHA256 校验和与 `release-manifest.json`。

</details>

**macOS 12+（Apple Silicon / Intel）** · [**Apple Silicon (M 系列) DMG**](https://github.com/nerv-base/StudyNext/releases/download/v0.9.1/StudyNext-0.9.1-arm64.dmg) · [**Intel (x64) DMG**](https://github.com/nerv-base/StudyNext/releases/download/v0.9.1/StudyNext-0.9.1-x64.dmg)

下载对应芯片的 `.dmg`，打开后将 `StudyNext.app` 拖入「应用程序」即可直接打开使用。正式发布的 macOS 安装包已启用 `hardenedRuntime: true` 并通过 **Apple Developer ID 签名与苹果公证（Notarization）**（`.app` 与 `.dmg` 均已装订公证票据），首次打开无需额外放行；如自行从源码构建未签名包遇到 Gatekeeper 拦截，可右键「打开」或执行 `xattr -cr /Applications/StudyNext.app`。

**Linux x64（AppImage / deb）** · [**下载 AppImage**](https://github.com/nerv-base/StudyNext/releases/download/v0.9.1/StudyNext-0.9.1-x86_64.AppImage) · [**下载 Debian / Ubuntu .deb**](https://github.com/nerv-base/StudyNext/releases/download/v0.9.1/StudyNext-0.9.1-amd64.deb)

AppImage 下载后先执行 `chmod +x StudyNext-0.9.1-x86_64.AppImage` 再运行；Debian / Ubuntu 可执行 `sudo apt install ./StudyNext-0.9.1-amd64.deb`（精简 Linux 环境建议确保系统已安装 `fonts-noto-cjk` 等中文字体包）。Linux 上 Canvas Token 依赖系统密钥环：若未安装并解锁 GNOME Keyring / KWallet，或 Electron `safeStorage` 仅回退 `basic_text`，应用会拒绝明文保存令牌，并在 Canvas 设置卡提示改用隔离窗网页登录。

<details>
<summary>💾 升级、卸载与换机数据备份说明</summary>

<br>

- 默认数据目录：Windows `%LOCALAPPDATA%\StudyNext`、macOS `~/Library/Application Support/StudyNext`、Linux `~/.config/StudyNext`（遵守 XDG）；可用 `STUDYNEXT_DATA_DIR` 指定其他位置。每个账号使用独立 SQLite 工作区。
- 覆盖升级与卸载**不会删除**个人数据。
- 换机或重装前，在「设置 → 数据与关于 → 个人数据备份与迁移」导出 `.json`，再到新设备「导入并合并」。
- Windows 支持应用内检查、下载、SHA-256 校验与确认后重启覆盖安装，也可关闭启动检查或手动检查；macOS 与 Linux 自动检测新版本后跳转 GitHub Releases 下载页（`canAutoInstall: false`）。

</details>

## 把 StudyNext 接给你的本地 AI

StudyNext 自带一个独立的只读 MCP / CLI（17 个工具）。桌面端关着也能离线查课表、任务、课程、成绩、资料、考试、通知与笔记，还能分页读取你已下载的 PDF / PPTX / DOCX / 文本（不含 OCR）。

有两件事**默认关闭**，需要你手动授权：`studynext_get_academic_summary`（读取教务成绩、加权 GPA 与培养方案学分进度，需在「设置 → 教务系统」显式开启 Agent 学业读取授权）与笔记写入（开启后仅允许修改 Agent 管理的笔记，不会覆盖你手动编辑的内容）。

实时刷新、下载、全文索引需要同工作区的桌面端 Bridge 正在运行。

<details>
<summary>⚙️ 展开：MCP 客户端 JSON 配置（开发版 / 安装版）与 CLI 示例</summary>

<br>

使用 Node.js 22.13+。开发目录运行 `npm run build:mcp` 会生成 `out/mcp/studynext-mcp.cjs`。安装版的同一文件位于 `resources/mcp/studynext-mcp.cjs`，可以单独运行。

开发目录的 MCP 客户端配置示例。将路径改为本机仓库的绝对路径。

```json
{
  "mcpServers": {
    "studynext": {
      "command": "node",
      "args": ["C:/path/to/StudyNext/out/mcp/studynext-mcp.cjs", "--stdio"]
    }
  }
}
```

Windows 安装版的配置示例。将路径改为本机安装目录的绝对路径。

```json
{
  "mcpServers": {
    "studynext": {
      "command": "node",
      "args": ["C:/Program Files/StudyNext/resources/mcp/studynext-mcp.cjs", "--stdio"]
    }
  }
}
```

```powershell
node out/mcp/studynext-mcp.cjs --list-tools
node out/mcp/studynext-mcp.cjs query studynext_get_briefing '{}'
```

可用 `--data-dir <path>` 或 `STUDYNEXT_DATA_DIR` 指定数据目录。返回结果可能含个人学习数据和本地文件路径，请仅连接信任的客户端。

[Bridge 说明](docs/ARCHITECTURE.md#本机-agent-bridge) · [17 个工具与用法](docs/ARCHITECTURE.md#独立-stdio-mcp-与-cli)

</details>

## 公开路线图

**已经能用**

- [x] 学习通 / 正方教务 / U校园 AI 版 5.0 真机实测稳定
- [x] 强智 / 青果 / 树维教务家族实验性只读适配 + 通用教务网页兜底抓页
- [x] 脱敏 DOM 骨架导出，外校同学零隐私提交适配请求
- [x] 6 大第三方平台统一入口：U校园 / 雨课堂 / Canvas LMS / 中国大学MOOC / 智慧树 / 在线 `.ics` 订阅
- [x] 17 工具只读 MCP / CLI（教务学业摘要需显式授权）
- [x] Go 离屏 DDL 提醒伴侣与 `studynext://` 通知直达
- [x] 无框 5 幕《快速开始》与一键带环境胶囊的反馈中心

**还在打磨**

- [x] Windows / macOS / Linux 三端桌面架构、原生窗口/快捷键/托盘适配与三端打包构建（欢迎反馈 macOS / Linux 真机体验）
- [ ] 更多高校真实教务模板共建适配（附脱敏骨架提 Issue 即可）
- [ ] 更多主流学习平台按社区呼声推进（欢迎在平台建议 Issue 里投票）

## 开发者与本地构建

### 环境要求

- Windows 10 / 11（x64）、macOS 12+（Apple Silicon / Intel）或 Linux（x64）
- Node.js 22+
- npm 10+
- Go 1.24+（仅 Windows 构建 Go 离屏提醒伴侣时需要）

### 快速开始

```powershell
git clone https://github.com/nerv-base/StudyNext.git
cd StudyNext
npm install
npm run dev
```

### 同步 Windows 本地副本

从源码更新本机桌面版时，先从系统托盘完全退出 StudyNext，再运行 `npm run sync:desktop`。命令只构建并镜像 `release/win-unpacked`，不运行 NSIS 安装器；默认目标为 `D:\StudyNext`，可用 `STUDYNEXT_DESKTOP_DIR` 或 `--dir` 覆盖。目标必须是专用安装目录：镜像会删除其中不属于新构建的文件，请勿在其中存放其他文件。个人数据目录不参与同步。

已有最新目录产物时，运行 `npm run sync:desktop -- --skip-build`。默认更新当前用户的桌面、开始菜单快捷方式及 `studynext://` 协议；不需要这些改动时，在 npm 的 `--` 后加 `--no-shortcuts`。

<details>
<summary>📦 展开：常用命令 · 技术栈 · 项目结构</summary>

<br>

**常用命令**

| 命令                     | 说明                                                      |
| ------------------------ | --------------------------------------------------------- |
| `npm run typecheck`      | 主进程 + 渲染进程类型检查                                 |
| `npm run lint`           | ESLint 9 flat config，`--max-warnings=0`                  |
| `npm run check:arch`     | 架构守卫：文件行数上限、存量棘轮、CSS 分层与禁止裸 import |
| `npm test`               | Vitest 单元测试                                           |
| `npm run test:e2e`       | 构建后运行 Playwright Electron E2E                        |
| `npm run build`          | 类型检查 + 桌面端和 MCP 生产构建                          |
| `npm run build:mcp`      | 构建独立 MCP / CLI                                        |
| `npm run build:win`      | 构建 Windows NSIS 安装包到 `release/`（含 Go 提醒伴侣）   |
| `npm run build:mac`      | 构建 macOS arm64 + x64 DMG 到 `release/`                  |
| `npm run build:linux`    | 构建 Linux x64 AppImage + deb 到 `release/`               |
| `npm run verify:release` | 校验安装包、blockmap 与 release manifest                  |
| `npm run format:check`   | 全仓 Prettier 检查                                        |

静默后台 E2E、隔离数据目录与验证基线见[测试指南](docs/TESTING.md)。

**技术栈**

| 层       | 技术                                                                                 |
| -------- | ------------------------------------------------------------------------------------ |
| 桌面框架 | Electron 45.3.0                                                                      |
| 构建     | electron-vite 6 / Vite 8                                                             |
| UI       | React 19 + 原生模块化 CSS + lightningcss                                             |
| 语言     | TypeScript 5.9（`strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`） |
| 数据     | Electron 内置 `node:sqlite`（`DatabaseSync`）                                        |
| 进程边界 | main / preload（`contextBridge`）/ sandboxed renderer / 官方网页视图                 |
| 测试     | Vitest 单元测试、Playwright Electron E2E                                             |
| 打包     | electron-builder（Windows NSIS / macOS DMG / Linux AppImage & deb）                  |

**项目结构**

```text
src/main/        主进程：窗口、托盘、SQLite、Portal、同步、下载、通知、计划任务与多平台连接器
src/main/integrations/jwxt/    多校教务只读适配器、合并与脱敏 DOM 骨架
src/main/integrations/external/ 雨课堂 / Canvas / MOOC / 智慧树 / .ics 只读连接器
src/mcp/         独立只读 stdio MCP / CLI（17 个工具）
src/preload/     contextBridge 暴露的最小类型化 IPC API
src/renderer/    React 渲染器：今天 / 课程 / 作业三个顶层工作区、通知中心与设置
src/shared/      领域类型、IPC 合约、平台清单、纯函数与共享常量
companion/reminder-go/  Windows 系统级 DDL 提醒引擎
tests/unit/      Vitest 单元测试
tests/e2e/       Playwright Electron E2E
docs/            架构、测试指南、版本记录与界面截图
build/           NSIS 安装脚本与图标
scripts/         发布清单、架构守卫与校验脚本
resources/       应用图标与托盘资源
```

</details>

## 文档导航

- [AGENTS.md](AGENTS.md)：Agent 与开发者速查
- [架构设计](docs/ARCHITECTURE.md)：进程与数据边界、平台协议、功能矩阵、Agent 与提醒实现
- [研发与测试指南](docs/TESTING.md)：当前基线、测试矩阵、手工验收和工程避坑
- [变更记录](docs/CHANGELOG.md)：逐版本变化
- [完整截图集](docs/screenshots/v0.8)

## Star History

<a href="https://star-history.com/#nerv-base/StudyNext&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=nerv-base/StudyNext&type=Date&theme=dark">
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=nerv-base/StudyNext&type=Date">
    <img src="https://api.star-history.com/svg?repos=nerv-base/StudyNext&type=Date" width="100%" alt="StudyNext Star History">
  </picture>
</a>

## 联系与致谢

写这个项目最开心的时刻，是有人告诉我「原来我学校也能用」。如果你也在用，或者你的学校还没被支持，都欢迎来信聊聊——适配请求、吐槽、单纯说声加油都行。

📮 作者邮箱：[xiaomai1011work@gmail.com](mailto:xiaomai1011work@gmail.com)

也谢谢每一位提 Issue、附脱敏骨架、帮忙验证教务模板的同学，这个项目是大家一起攒起来的。

## 免责声明

StudyNext 是非官方、非营利的个人技术项目，与学习通、U校园、雨课堂、Canvas LMS、中国大学MOOC、智慧树及各高校教务系统及其关联公司无关。请只使用你本人的账号，并遵守学校与平台的使用规则。项目不会绕过验证码、MFA、监考或教师权限，也不对因使用本软件产生的账号、数据或纪律风险承担责任。

## 许可证

MIT，见 [LICENSE](LICENSE)。
