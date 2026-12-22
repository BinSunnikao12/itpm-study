# 高项备考 · 信息系统项目管理师

[在线刷题](http://101.34.249.120:8900/)  ·  [备考社区](http://101.34.249.120:8900/community/)  ·  [知识点地图](http://101.34.249.120:8900/community/topic/knowledge-map.html)  ·  [学习讨论](http://101.34.249.120:8900/community/discussions/)

面向软考高级「信息系统项目管理师」考生的练习站和公开学习社区。可以按章节查考点、做题、复盘错题，也可以读案例、练论文，和其他考生讨论解题方法。

**项目地址**　[http://101.34.249.120:8900/](http://101.34.249.120:8900/)

## PC 端实图

[![高项备考社区电脑端首页，展示专题搜索、学习资料和考点速查](docs/screenshots/pc-community.png)](http://101.34.249.120:8900/community/)

| 试卷中心与学习进度 | 在线作答与答题卡 |
| --- | --- |
| [![电脑端试卷中心](docs/screenshots/pc-home.png)](docs/screenshots/pc-home.png) | [![电脑端综合知识答题页](docs/screenshots/pc-exam.png)](docs/screenshots/pc-exam.png) |

## 移动端实图

| 学习首页 | 备考社区 | 章节速记 | 在线刷题 |
| --- | --- | --- | --- |
| [![手机端学习首页](docs/screenshots/mobile-home.png)](docs/screenshots/mobile-home.png) | [![手机端社区搜索与专题](docs/screenshots/mobile-community.png)](docs/screenshots/mobile-community.png) | [![手机端项目成本管理知识点](docs/screenshots/mobile-topics.png)](docs/screenshots/mobile-topics.png) | [![手机端完工估算练习](docs/screenshots/mobile-exam.png)](docs/screenshots/mobile-exam.png) |

以上 7 张截图均取自线上网站。手机端用 393 × 852 的浏览器视口截图，点击缩略图可看原图。

## 从哪开始学

| 学习内容 | 练习方式 |
| --- | --- |
| [综合知识年份卷](http://101.34.249.120:8900/community/papers/) | 2023 至 2026 年共 6 套编练卷，400 道单选题。按卷查看章节分布，选择日常或限时模式。 |
| [章节考点](http://101.34.249.120:8900/community/chapters/) | 24 章共 96 条速记，每章有一道随堂自测，另配 15 道专项题，共 360 道专项题。 |
| [案例分析](http://101.34.249.120:8900/community/cases/) | 3 套原创模拟卷，涵盖 9 个案例。按小问核对解法、给分点和管理措施。 |
| [论文写作](http://101.34.249.120:8900/community/essays/) | 8 个主题，每篇提供审题要求、参考提纲、草稿保存和分项自评。 |
| [学习讨论](http://101.34.249.120:8900/community/discussions/) | 按关键词搜索学习资料、帖子和回复。用昵称发起讨论，或在具体考点下补充思路和勘误。 |

例如，学习挣值分析时，可以先读 [600 万元项目的成本与进度计算](http://101.34.249.120:8900/community/topic/cost-schedule.html)，再做 [园区平台的成本预测](http://101.34.249.120:8900/community/topic/case1-1.html)，最后到 [错题本](http://101.34.249.120:8900/#review/wrong) 按章节重练。

## 学习记录与讨论

- 760 道单选题支持即时解析、标记、收藏和笔记。重练答对后，错题进入「已掌握」。
- 换设备时，在刷题站右上角点云朵图标，复制同步码，在另一台设备上选择「合并并同步」。同步码用于读写个人存档，请妥善保管。
- 帖子与回复公开展示。原浏览器可以删除自己发布的回复和还没有回复的主题。个人答题记录、笔记及论文草稿单独保存。

## 题源与练习口径

年份卷根据公开回忆材料整理。2026 年合练共 72 道回忆整理题和 3 道原创补题，2025 年两批各 75 题，2024 年两批分别节选 40 题和 60 题，2023 年综合卷共 75 题。部分缺图题、英语题按考点重编。案例为原创模拟，论文按历年主题改写并补充专项练习，分项给分用于学习自评。

题目权利归相应权利人。题源包括 [AndyNull 整理的题库及来源说明](https://github.com/AndyNull/ruankao-architect-practice/blob/main/NOTICE.md)、[ruankao-cli](https://github.com/xmgzxmgz/ruankao-cli) 和 [awesome-ruankao](https://github.com/wujiaming88/awesome-ruankao)。来自 awesome-ruankao 的解析、攻略及其改编部分按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 分享。

## 本地运行

使用带内置 SQLite 的 Node.js 22.13 或更高版本，在项目根目录运行以下命令。

```bash
node server.js
```

默认访问 [本地刷题站](http://127.0.0.1:8900/) 和 [本地社区](http://127.0.0.1:8900/community/)。服务从 `public/data/` 加载题库，从 `community/` 加载专题、渲染模板和讨论服务。文件更新后重启进程即可生效。

| 配置 | 用途 |
| --- | --- |
| `HOST`、`PORT` | 默认监听 `127.0.0.1:8900`。 |
| `SITE_URL` | 站点对外地址，用于规范链接、分享预览、站点地图和 RSS。部署到其他域名时设置为对应的完整站点地址。 |
| `STATE_DIRECTORY` | 默认使用 `state/`。个人存档为 JSON 文件，社区主题与回复保存在 `community.sqlite`。首次启动会导入旧版 `community.json`。 |

社区正文由服务端直接输出 HTML。公开学习资料使用独立网址和结构化数据，可通过 [站点地图](http://101.34.249.120:8900/sitemap.xml)、[RSS 订阅](http://101.34.249.120:8900/feed.xml) 和 [爬虫规则](http://101.34.249.120:8900/robots.txt) 查看发布范围。站内搜索结果和个人发起的讨论详情页设置为 `noindex`。

## 线上部署

服务由 `itpm-study.service` 管理，当前目录为 `/data/itpm-study/current`，历史版本位于 `/data/itpm-study/releases/`。发布包包含 `server.js`、`community/`、`public/` 和 `itpm-study.service`。学习数据位于 `/var/lib/itpm-study/`，独立于发布目录。
