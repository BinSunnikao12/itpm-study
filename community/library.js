'use strict';

const topics = require('../public/data/topics.json');
const papers = require('../public/data/papers.json');
const writing = require('../public/data/writing.json');
const guides = require('./guides.json');

const sections = {
  guides: '备考专题',
  papers: '年份试卷',
  chapters: '章节考点',
  cases: '案例分析',
  essays: '论文写作',
  discussions: '学习讨论',
};
const prompts = [
  [
    '给高速公路加装传感器和智能调度系统，属于哪类新型基础设施？',
    '题眼是改造传统交通设施，属于融合基础设施。若单独建设提供通信能力的 5G 网络，则归入信息基础设施。',
  ],
  [
    '只上传代码，操作系统和运行环境由服务商维护，属于哪类云服务？',
    '开发者只管理应用和数据，运行平台由服务商提供，属于 PaaS。若租户还要自己安装和维护系统软件，则更接近 IaaS。',
  ],
  [
    '董事会决定两项 IT 投资的优先级，运维部门按预算排期，谁负责治理？',
    '董事会评估需求并决定资源投向，承担治理职责。运维部门把决策转化为计划和工作，承担管理职责。',
  ],
  [
    '系统重启后恢复，两天后再次中断，该登记事件还是问题？',
    '中断要作为事件记录并尽快恢复。反复出现时还应建立问题记录，关联各次事件、分析根因，再按变更流程实施修复。',
  ],
  [
    '接口允许一次上传 1 到 100 条数据，边界值测试应该选哪些数量？',
    '可测 0、1、2、99、100、101 条。边界本身、刚进入允许区间以及刚超出区间的值，都有助于发现判断错误。',
  ],
  [
    '公司的采购模板和采购人员的经验分别属于什么？',
    '模板可复用，是组织过程资产。人员当前具备的经验和技能属于内部事业环境因素。若经验已经整理成案例库，就形成了可复用资产。',
  ],
  [
    '平台在技术上可实现，业务部门却无法安排值班，应检查哪方面的可行性？',
    '核查运行环境和组织能否承接系统。可通过访谈、岗位安排和试运行记录评估运维能力，再比较培训、外包等方案的成本。',
  ],
  [
    '日报记录 20 个缺陷，按周比较得出缺陷率上升，两个结论有什么区别？',
    '原始缺陷数是工作绩效数据。结合样本量、基准和历史数据得到的趋势属于工作绩效信息。面向决策者汇编后形成工作绩效报告。',
  ],
  [
    '测试已经通过，客户却没有签字，这项成果处于什么状态？',
    '通过内部质量检查得到核实的可交付成果。还需要客户或发起人按验收标准确认范围，并形成正式验收记录。',
  ],
  [
    'A 与 B 并行，工期分别为 3 天和 5 天。C 等两项都结束后再做 4 天。A 能推迟多久？',
    '按无滞后、无额外约束计算，C 最早在时点 5 开始，总工期 9 天。A 在时点 3 完成，自由时差 5 − 3 = 2 天，总时差也是 2 天。',
  ],
  [
    'EV 为 80 万元、AC 为 100 万元、PV 为 90 万元，项目表现如何？',
    'CV = 80 − 100 = −20 万元，SV = 80 − 90 = −10 万元。CPI = 0.80，SPI 约为 0.89。实际成本超支，进度落后。',
  ],
  [
    '培训、接口测试、上线前返工和上线后保修分别计入哪类质量成本？',
    '依次属于预防、评价、内部失败和外部失败成本。区分失败成本时，先判断问题是在交付给客户之前还是之后发现。',
  ],
  [
    '同一项交付物能否由两人共同开发？谁为验收结果负责？',
    '在 RACI 矩阵中，可以安排多名执行者 R，通常明确一位对结果最终负责的 A，并列出需要咨询和知会的人员。',
  ],
  [
    '团队从 8 人增加到 10 人，潜在双向沟通渠道增加多少？',
    '原来有 8 × 7 ÷ 2 = 28 条，新增后有 10 × 9 ÷ 2 = 45 条，增加 17 条。题目问的是增量。',
  ],
  [
    '延误概率从 40% 降至 10%，一旦延误损失 50 万元，预防方案花 6 万元。值得采用吗？',
    '原期望损失 20 万元。措施后总期望成本为 6 + 10% × 50 = 11 万元。只比较这两项成本时，方案可节约 9 万元。',
  ],
  [
    '目标成本 200 万元、目标费用 20 万元、卖方分担超支的 30%，实际成本 220 万元，付款多少？',
    '按成本加激励费用合同且没有其他限额计算，卖方承担超支中的 6 万元，费用降到 14 万元，买方付款 234 万元。',
  ],
  [
    '对资源审批权高、日常关注度低的负责人，应该每天发送技术日志吗？',
    '应令其满意。可在重要里程碑提供一页摘要，清楚列出待决策事项、影响和时限，并在重大风险出现时主动沟通。',
  ],
  [
    '团队每周交付新功能，却无法判断业务是否改善，应该补哪两类证据？',
    '交付绩效域需要确认成果是否被接受、是否产生价值。度量绩效域要定义可信指标、基线和比较周期，例如上线前后同口径的订单处理时长。',
  ],
  [
    '发布包版本与签字清单不一致，哪类审计能发现问题？',
    '物理配置审计可以比对实际交付、版本清单和文档。功能配置审计侧重检查配置项的功能与性能是否符合要求。',
  ],
  [
    '几个项目共享客户数据，又要按组织战略决定投资顺序，该怎样区分项目集和项目组合？',
    '若重点是协调依赖并实现共同收益，可从项目集角度管理。若重点是按战略、收益和资源约束选择与排序投资，则是项目组合管理。',
  ],
  [
    '期初投入 100 万元，前两年各净流入 40 万元，第三年净流入 50 万元，静态回收期是多少？',
    '前两年合计收回 80 万元，仍缺 20 万元。若年内均匀流入，回收期为 2 + 20 ÷ 50 = 2.4 年。',
  ],
  [
    '公司缺少数据治理人才，外部行业需求却增长，SWOT 中如何分类？',
    '内部人才短缺是劣势 W，外部需求增长是机会 O。可设计通过培训或引入伙伴补齐能力、抓住市场机会的 WO 策略。',
  ],
  [
    '订单审批很慢，为什么应先记录每次交接时间？',
    '总周期既包括实际处理，也包括队列等待和返工。记录交接时间后才能找到延误点，优化后再按相同统计口径复测。',
  ],
  [
    '案例要求按指定标准验收软件，怎么把标准写成可操作的检查项？',
    '核对标准编号、版本、适用范围及具体条款。将要求转成明确的指标、阈值、样本、测试步骤和留存证据，由验收双方确认。',
  ],
];

const articles = new Map();
function add(article) {
  article.url = `/community/topic/${article.slug}.html`;
  article.topic ??= article.slug;
  article.keywords = [article.title, article.lead, article.kind, article.extra].join(' ').toLowerCase();
  articles.set(article.slug, article);
}

for (const guide of guides) {
  add({ ...guide, section: 'guides', extra: JSON.stringify(guide.blocks) });
}
for (const chapter of topics) {
  const n = chapter.chapter;
  const [prompt, answer] = prompts[n - 1];
  add({
    slug: `chapter-${n}`,
    section: 'chapters',
    kind: `第 ${n} 章`,
    icon: 'book-open',
    title: `${chapter.title}知识点`,
    lead: prompt,
    answer,
    chapter,
    chapters: [n],
    extra: JSON.stringify(chapter.cards),
    practice: `c${n}`,
    cta: '开始章节练习',
  });
}
for (const paper of papers.filter(p => p.kind === 'paper')) {
  const counts = new Map();
  for (const question of paper.questions) {
    counts.set(question.chapter, (counts.get(question.chapter) || 0) + 1);
  }
  const distribution = [...counts].sort((a, b) => b[1] - a[1]);
  const highlights = distribution.slice(0, 3).map(([n]) => topics[n - 1].title);
  add({
    slug: `paper-${paper.id}`,
    section: 'papers',
    kind: paper.questions.length === 75 ? '回忆编练' : '回忆节选',
    icon: 'files',
    title: `${paper.title}综合知识 · ${paper.label}`,
    lead: `${paper.questions.length} 道单选题，涉及${highlights.join('、')}等考点。${paper.desc}`,
    distribution,
    chapters: distribution.slice(0, 3).map(([n]) => n),
    practice: paper.id,
    cta: '开始本卷练习',
  });
}
for (const paper of writing) {
  const essay = paper.kind === 'essay';
  for (const [i, q] of paper.questions.entries()) {
    const label = essay ? paper.label : `案例模拟 · ${topics[q.chapter - 1].title}`;
    add({
      slug: essay ? paper.id : `${paper.id}-${q.n}`,
      section: essay ? 'essays' : 'cases',
      kind: label,
      icon: essay ? 'pen-line' : 'clipboard-list',
      title: q.title,
      lead: essay
        ? q.stem.split('\n')[1].replace(/^\d+\.\s*/, '')
        : q.parts.map(part => part.prompt.replace(/[。？]$/, '')).join('。') + '。',
      extra: q.stem,
      question: q,
      chapters: [q.chapter],
      practice: essay ? paper.id : `${paper.id}/${i}`,
      cta: essay ? '开始写作' : '作答案例并自评',
    });
  }
}
const categories = ['综合知识', '案例分析', '论文写作', '计算题', '备考方法', '题目勘误', '学习交流'];
const faq = [
  [
    '第一次备考高项，从哪一章开始？',
    '先读第 6 章项目管理概论，再选一章做 15 道题。错题可按章节重练，涉及计算时可回看进度和成本专题。',
  ],
  [
    '年份卷和正式试卷有什么区别？',
    '年份卷根据公开回忆材料编练，部分缺图题和英语题按同一考点重编。2024 年两批为节选，2026 年合练补入了 3 道原创题。',
  ],
  [
    '如何把案例练习用到论文里？',
    '先从案例里找出问题、证据和管理措施。再用自己参与过的项目说明决策、实施和效果，最后对照写作提纲逐项自评。',
  ],
  [
    '手机和电脑怎样接着学习？',
    '在刷题站点右上方打开云朵图标，复制本机同步码，在另一台设备选择合并并同步。讨论内容公开可见，请把同步码留在自己的设备上。',
  ],
];

module.exports = { articles, sections, categories, faq, topics };
