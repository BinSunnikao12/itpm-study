'use strict';

const { articles, sections, categories, topics, faq } = require('./library');
const base = new URL(process.env.SITE_URL || 'http://101.34.249.120:8900').origin;
const brand = '高项备考社区';
const entries = [...articles.values()];
const topicPath = slug => `/community/topic/${encodeURIComponent(slug)}.html`;
const chapterPath = n => topicPath('chapter-' + n);
const sectionPath = section => (section === 'guides' ? '/community/' : `/community/${section}/`);
const escape = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    ch =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[ch]
  );
const icon = name => `<i class="ico i-${name}" aria-hidden="true"></i>`;
const time = date =>
  `<time datetime="${escape(date)}">${new Date(date).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}</time>`;
const jsonLd = data => JSON.stringify(data).replace(/</g, '\\u003c');
const siteTitle = '信息系统项目管理师备考社区｜软考高项考点、案例与论文交流';
const summary =
  '复习信息系统项目管理师综合知识、案例分析和论文写作。按章节查找公式和例题，查看年份卷考点分布，加入软考高级备考讨论。';
const sectionsInfo = {
  papers: [
    '信息系统项目管理师综合知识题库',
    '选一套年份卷，先看考点分布，再开始在线练习。试卷根据回忆材料编练，节选及改编情况在卷内标注。',
  ],
  chapters: [
    '信息系统项目管理师章节知识点',
    '按 24 章查阅 96 条速记。先试着回答每章的问题，读完解法再练 15 道专项题。',
  ],
  cases: [
    '高项案例分析模拟题与参考答案',
    '9 道原创案例涵盖进度、成本、质量等管理场景。展开小问核对解题过程，也可以进入原卷作答并自评。',
  ],
  essays: [
    '高项论文写作题目与提纲',
    '从项目背景、个人职责和实际结果入手，练习 8 个论文主题。每篇包含审题要求、写作提纲与正文练习入口。',
  ],
  discussions: ['高项学习讨论区', '分享解题过程、提出疑问，或为题库补充勘误。可按关键词检索帖子和回复。'],
};
const navigation = [
  ['/#home', '学习首页', 'house'],
  ['/#bank', '题库练习', 'files'],
  ['/#topics', '知识点', 'book-open'],
  ['/#review', '错题本', 'book-x'],
  ['/community/', '备考社区', 'compass'],
];
function page({ title, lead, path, content, type = 'CollectionPage', privatePage = false }) {
  const url = base + path;
  const data = {
    '@context': 'https://schema.org',
    '@type': type,
    name: title,
    url,
    description: lead,
    inLanguage: 'zh-CN',
    isAccessibleForFree: true,
    isPartOf: { '@type': 'WebSite', name: brand, url: base + '/' },
  };
  if (type === 'Article') {
    data.headline = title;
    data.author = { '@type': 'Organization', name: brand, url: base + '/community/' };
    data.image = base + '/media/summit.webp';
  }
  if (path === '/community/' && !privatePage)
    data.hasPart = {
      '@type': 'FAQPage',
      mainEntity: faq.map(([name, text]) => ({
        '@type': 'Question',
        name,
        acceptedAnswer: { '@type': 'Answer', text },
      })),
    };
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#f5f7f7">
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(lead)}">
  <meta name="robots" content="${privatePage ? 'noindex,follow' : 'index,follow,max-image-preview:large'}">
  <link rel="canonical" href="${escape(url)}">
  <link rel="alternate" type="application/rss+xml" title="${brand}" href="/feed.xml">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(lead)}">
  <meta property="og:url" content="${escape(url)}">
  <meta property="og:type" content="${type === 'Article' ? 'article' : 'website'}">
  <meta property="og:site_name" content="${brand}">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:image" content="${base}/media/summit.webp">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/media/icon.png">
  <link rel="stylesheet" href="/icons.css">
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/community/community.css">
  <script type="application/ld+json">${jsonLd(data)}</script>
  <script defer src="/community/community.js"></script>
</head>
<body class="community">
  <header><div class="wrap header-in">
    <a class="brand" href="/"><img src="/media/icon.png" alt="">高项备考</a>
    <nav aria-label="主导航">${navigation.map(([href, label, name]) => `<a href="${href}" ${href === '/community/' ? 'class="current" aria-current="page"' : ''}>${icon(name)}${label}</a>`).join('')}</nav>
    <div class="utility">
      <button class="iconbtn" type="button" id="theme" aria-label="切换明暗主题">${icon('moon')}${icon('sun')}</button>
      <button class="primary" type="button" data-new>${icon('square-pen')}发起讨论</button>
    </div>
  </div></header>
  <main class="wrap">${content}</main>
  <footer class="wrap footer-in"><a href="/">高项备考 · 在线刷题</a>
    <span><a href="/community/">备考社区</a><a href="/feed.xml">RSS 订阅</a><a href="/sitemap.xml">站点地图</a></span>
  </footer>
  <dialog id="postDialog" aria-labelledby="newTitle">
    <div class="modal-head"><h2 id="newTitle">发起讨论</h2><button class="iconbtn" aria-label="关闭" data-close>${icon('x')}</button></div>
    <div class="modal-body">${postForm()}</div>
  </dialog>
  <noscript><p class="wrap">发帖和回复需要启用 JavaScript。</p></noscript>
</body>
</html>`;
}
function postForm(slug = '') {
  return `<form class="post-form" data-topic="${escape(slug)}">
    ${slug ? '' : `<label>标题<input name="title" required minlength="6" maxlength="100" placeholder="写下你的问题或经验，至少 6 个字"></label>`}
    <div class="byline">
      <label>昵称<input name="author" required maxlength="32" autocomplete="nickname" placeholder="公开显示的昵称"></label>
      ${slug ? '' : `<label>分类<select name="category">${categories.map(c => `<option>${c}</option>`).join('')}</select></label>`}
    </div>
    <label>${slug ? '你的回复' : '正文'}<textarea name="body" required minlength="${slug ? 2 : 20}" maxlength="${slug ? 4000 : 8000}" placeholder="${slug ? '说说你的解题思路…' : '补充题目背景、已尝试的方法和疑问，至少 20 个字…'}"></textarea></label>
    <p class="hint">内容将公开展示，请勿填写同步码、联系方式或外部链接。</p>
    <div class="line"><span role="alert" class="bad"></span><button class="primary">${icon('send')}${slug ? '发布回复' : '发布讨论'}</button></div>
  </form>`;
}

function searchForm(value = '') {
  return `<form class="find" role="search" method="get" action="/community/">
    ${icon('search')}<input type="search" name="q" maxlength="100" aria-label="搜索社区" placeholder="搜索考点、案例或讨论" value="${escape(value)}" required>
    <button>搜索</button></form>`;
}
function aside() {
  const resources = [
    ['papers', 'files', '年份试卷', '套', 'mint'],
    ['chapters', 'book-open-text', '知识点速记', '章', 'blue'],
    ['cases', 'clipboard-list', '案例分析', '题', 'peach'],
    ['essays', 'pen-line', '论文提纲', '篇', 'gold'],
  ];
  const links = [
    ['挣值分析', 11],
    ['关键路径', 10],
    ['风险管理', 15],
    ['整体变更', 8],
    ['沟通渠道', 14],
    ['项目绩效域', 18],
    ['范围基准', 9],
    ['质量成本', 12],
    ['干系人参与', 17],
  ];
  return `<aside class="side">
    <section class="panel quick"><h2>学习资料</h2>
      ${resources
        .map(
          ([id, ic, title, unit, color]) => `<a href="${sectionPath(id)}" class="short-row">
        <span class="tile ${color}">${icon(ic)}</span>${title}
        <span class="count">${entries.filter(e => e.section === id).length} ${unit}</span>${icon('chevron-right')}</a>`
        )
        .join('')}
    </section>
    <section class="panel tag-panel"><h2>考点速查</h2><div class="cloud">
      ${links.map(([label, n]) => `<a href="${chapterPath(n)}">${label}</a>`).join('')}
    </div></section>
  </aside>`;
}
function cards(rows) {
  return rows
    .map(
      (a, i) => `<a href="${a.url}" class="read-row">
    <span class="tile ${['mint', 'blue', 'gold', 'peach'][i % 4]}">${icon(a.icon)}</span>
    <div><small>${escape(a.kind)}</small><h3>${escape(a.title)}</h3><p>${escape(a.lead)}</p></div>
    ${icon('chevron-right')}</a>`
    )
    .join('');
}
function forumRows(discussions) {
  if (!discussions.length) return '<p class="no-results">暂时没有相关讨论。</p>';
  return discussions
    .map(
      t => `<a href="${t.url}${t.id.startsWith('topic-') || t.id.startsWith('article-') ? '#discussion' : ''}" class="read-row thread">
    <div><small>${escape(t.category)}</small><h3>${escape(t.title)}</h3><p>${escape(t.summary || t.body)}</p>
    <div class="from">${escape(t.author)} · ${time(t.createdAt)} · ${t.replies} 条回复</div></div>
    ${icon('chevron-right')}</a>`
    )
    .join('');
}
function listPage(forum, section, query, number) {
  const home = section === 'guides' && !query;
  const discussion = section === 'discussions';
  const path = sectionPath(section);
  const [heading, lead] = sectionsInfo[section] || ['高项备考社区', summary];
  const title = query ? `${query} · 搜索结果 · ${brand}` : home ? siteTitle : `${heading}｜${brand}`;
  const matches = query
    ? entries.filter(a => a.keywords.includes(query.toLowerCase()))
    : entries.filter(a => a.section === section);
  const hero = home
    ? `<section class="hero">
    <div class="hero-copy"><div class="level">${icon('graduation-cap')}软考高级 · 信息系统项目管理师</div>
    <h1>高项备考社区</h1>${searchForm()}</div>
  </section>`
    : `<div class="crumb"><a href="/community/">备考社区</a>${icon('chevron-right')}${query ? '搜索结果' : sections[section]}</div>
    <section class="catalog-heading"><div><h1>${query ? '搜索结果' : heading}</h1>
    <p>${query ? `“${escape(query)}” 相关学习资料和讨论` : lead}</p></div>${searchForm(query)}</section>`;
  const shortLabels = {
    guides: '专题',
    papers: '试卷',
    chapters: '考点',
    cases: '案例',
    essays: '论文',
    discussions: '讨论',
  };
  const tabs = query
    ? ''
    : `<div class="directory">${Object.entries(sections)
        .map(
          ([id, label]) =>
            `<a href="${sectionPath(id)}" aria-label="${label}" ${id === section ? 'aria-current="page"' : ''}><span>${label}</span><span>${shortLabels[id]}</span></a>`
        )
        .join('')}</div>`;
  const guides =
    discussion || number > 1
      ? ''
      : `<section class="panel library">
    <div class="line"><h2>${query ? '学习资料' : home ? '精选专题' : sections[section]}</h2>
    ${home ? `<a class="more" href="/community/chapters/">全部章节 ${icon('chevron-right')}</a>` : `<span class="hint">${matches.length} 条</span>`}</div>
    ${matches.length ? cards(matches) : '<p class="no-results">没有找到匹配的资料，试试“成本”或“进度”。</p>'}
  </section>`;
  let feed = '';
  if (home || discussion || query) {
    const size = home ? 5 : 15;
    const posts = forum.list(query, '', number, size);
    const href = n => `${path}?${query ? 'q=' + encodeURIComponent(query) + '&amp;' : ''}page=${n}`;
    feed = `<section class="panel library" id="discussions">
      <div class="line"><h2>${home ? '最新讨论' : '学习讨论'}</h2>
      ${home ? `<a class="more" href="/community/discussions/">全部讨论 ${icon('chevron-right')}</a>` : `<span class="hint">${posts.total} 条</span>`}</div>
      ${forumRows(posts.topics)}
      ${
        !home && posts.total > size
          ? `<div class="paging">${number > 1 ? `<a href="${href(number - 1)}">上一页</a>` : ''}
      ${number * size < posts.total ? `<a href="${href(number + 1)}">下一页</a>` : ''}</div>`
          : ''
      }
    </section>`;
  }
  const questions = home
    ? `<section class="panel faq"><h2>备考常见问题</h2>
    ${faq.map(([question, answer]) => `<details><summary>${question}</summary><p>${answer}</p></details>`).join('')}</section>`
    : '';
  return page({
    title,
    lead,
    path,
    privatePage: !!query || number > 1,
    content: `${hero}${tabs}
    <div class="layout"><div>${guides}${feed}${questions}</div>${aside()}</div>`,
  });
}

function chapterLinks(list) {
  return `<div class="chapter-index">${list
    .map(
      ([n, count]) => `<a href="${chapterPath(n)}">
    <small>${String(n).padStart(2, '0')}</small>${topics[n - 1].title}
    ${count ? `<span>${count} 题</span>` : icon('chevron-right')}</a>`
    )
    .join('')}</div>`;
}
function articleBody(a) {
  if (a.blocks) {
    const sections = a.blocks
      .map(
        block => `<section>
      <h2>${escape(block.title)}</h2>
      ${block.formula ? `<div class="equation">${escape(block.formula)}</div>` : ''}
      ${block.text.map(p => `<p>${escape(p)}</p>`).join('')}
      ${block.steps ? `<ol>${block.steps.map(s => `<li>${escape(s)}</li>`).join('')}</ol>` : ''}
      ${block.tip ? `<p class="example">${escape(block.tip)}</p>` : ''}</section>`
      )
      .join('');
    return a.slug === 'knowledge-map' ? sections + chapterLinks(topics.map(t => [t.chapter])) : sections;
  }
  if (a.chapter) {
    return `<section class="example"><h2>随堂自测</h2><p>${escape(a.lead)}</p>
      <details><summary>查看参考解法</summary><p>${escape(a.answer)}</p></details></section>
      ${a.chapter.cards.map(card => `<section><h2>${escape(card.title)}</h2><p>${escape(card.body)}</p></section>`).join('')}`;
  }
  if (a.distribution) {
    return `<section><h2>本卷考点分布</h2>
      <p>每道题按主要考点归入一章。选择章节可查看速记和自测题，题量按本站练习卷统计。</p>
      ${chapterLinks(a.distribution)}</section>
      <section><h2>如何用这套卷复习？</h2>
        <p>第一次作答可选日常模式，核对每道题的解析和关联考点。计时训练在作答前开启，交卷后再看正确答案。错题本支持按章重练。</p>
        <p>本卷根据公开回忆材料整理，缺图和表述有歧义的条目经过筛选或重编。题目权利归相关权利人，供学习交流。</p></section>`;
  }
  const q = a.question;
  if (a.section === 'cases') {
    return `<section><h2>案例背景</h2><p>${escape(q.stem)}</p></section>
      ${q.parts
        .map(
          (part, i) => `<section><h2>问题 ${i + 1} · ${part.points} 分</h2>
        <p>${escape(part.prompt)}</p><details><summary>查看解题过程与给分点</summary>
        <p>${escape(part.solution)}</p></details></section>`
        )
        .join('')}`;
  }
  return `<section><h2>写作要求</h2><p>${escape(q.stem)}</p></section>
    <section><h2>参考提纲</h2><ol>${q.parts[0].solution
      .split(/\n\s*\n/)
      .map(s => `<li>${escape(s)}</li>`)
      .join('')}</ol></section>
    <section><h2>交卷前自查</h2><p>逐一标出你对题目每个要求的回应，核对项目周期、角色、数据和交付物能否前后对应。用一项可核查的结果说明管理措施带来的变化。</p></section>`;
}

function responseList(forum, slug, post) {
  const replies = forum.replies(slug);
  const name = post ? '参与讨论' : '交流与答疑';
  return `<section id="discussion" class="panel feedback">
    <h2>${name} <small>${replies.length} 条回复</small></h2>
      ${replies
        .map(
          r => `<div class="reply" id="reply-${escape(r.id)}"><div class="line">
      <div class="from">${icon('circle-user-round')}${escape(r.author)} · ${time(r.createdAt)}</div>
      <button type="button" class="textbtn" data-remove="${escape(r.id)}" hidden>删除回复</button>
      </div><p>${escape(r.body)}</p></div>`
        )
        .join('')}
    ${postForm(slug)}</section>`;
}
function articlePage(forum, a) {
  const links = entries
    .filter(
      e =>
        e !== a &&
        ((e.chapter && a.chapters.includes(e.chapter.chapter)) ||
          (a.chapter && e.question?.chapter === a.chapter.chapter))
    )
    .slice(0, 5);
  if (links.length < 3)
    links.push(...entries.filter(e => e !== a && e.section === 'guides').slice(0, 3 - links.length));
  const context = a.chapter ? a.chapter.cards.map(c => c.title).join('、') : a.kind;
  const title = a.chapter
    ? `${a.title}｜${a.chapter.cards[0].title} · 软考高项`
    : `${a.title}｜${sections[a.section]} · 信息系统项目管理师`;
  const lead = a.chapter
    ? `信息系统项目管理师第 ${a.chapter.chapter} 章，复习${context}。${a.lead}`
    : `${a.kind}。${a.lead}`;
  const content = `<div class="crumb"><a href="/community/">备考社区</a>${icon('chevron-right')}
    <a href="${sectionPath(a.section)}">${sections[a.section]}</a></div>
    <div class="layout reading"><div>
      <article class="panel prose">
        <span class="eyeline">${escape(a.kind)}${a.section === 'essays' ? ' · 提纲练习' : ''}</span>
        <h1>${escape(a.title)}</h1>
        ${a.chapter || a.question ? '' : `<p class="intro">${escape(a.lead)}</p>`}
        ${articleBody(a)}
        <div class="actions"><a class="primary" href="/#exam/${a.practice}">${a.cta} ${icon('arrow-right')}</a>
          <a class="outline" href="#discussion">参与讨论</a></div>
      </article>
      ${responseList(forum, a.topic, false)}
    </div>
    <aside class="side">
      <section class="panel related-reading"><h2>相关学习资料</h2>
        ${links.map(e => `<a href="${e.url}">${escape(e.title)}${icon('chevron-right')}</a>`).join('')}
      </section>
      <section class="panel side-note"><h2>学习来源</h2>
        <p>${a.section === 'essays' ? '本站依据历年主题改写题目，并编写参考提纲和专项模拟。' : a.section === 'cases' ? '本站原创模拟案例，每题 25 分，分项分值供自评使用。' : '本站按《信息系统项目管理师教程》第 4 版的章节整理学习资料。'}</p>
        <a href="/community/chapters/">查阅全部章节 ${icon('arrow-right')}</a>
        <a href="https://www.ruankao.org.cn/" rel="noopener" target="_blank">中国计算机技术职业资格网 ${icon('arrow-up-right')}</a>
      </section>
    </aside></div>`;
  return page({ title, lead, content, path: a.url, type: 'Article' });
}
function postPage(forum, post) {
  return page({
    title: `${post.title}｜${brand}`,
    lead: post.summary || post.body.slice(0, 140),
    path: post.url,
    type: 'WebPage',
    privatePage: true,
    content: `<div class="crumb"><a href="/community/">备考社区</a>${icon('chevron-right')}
      <a href="/community/discussions/">学习讨论</a></div>
      <div class="layout reading"><div>
        <article class="panel prose"><span class="eyeline">${escape(post.category)}</span>
        <h1>${escape(post.title)}</h1><div class="line"><div class="from">${icon('circle-user-round')}${escape(post.author)} · ${time(post.createdAt)}</div>
        <button class="textbtn" type="button" data-remove="${escape(post.id)}" data-post hidden>删除讨论</button></div>
        <p>${escape(post.body)}</p></article>
        ${responseList(forum, post.slug, true)}
      </div>${aside()}</div>`,
  });
}
const routes = new Map(Object.keys(sections).map(id => [sectionPath(id), id]));
const urls = ['/', ...routes.keys(), ...entries.map(e => e.url)];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(path => `  <url><loc>${escape(base + path)}</loc></url>`).join('\n')}
</urlset>`;
const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${brand}</title><link>${base}/community/</link>
<description>${summary}</description><language>zh-CN</language>
${entries
  .map(
    a => `<item><title>${escape(a.title)}</title><link>${base + a.url}</link>
<guid>${base + a.url}</guid><description>${escape(a.lead)}</description></item>`
  )
  .join('\n')}
</channel></rss>`;

function render(forum, url) {
  const { pathname, searchParams } = url;
  const section = routes.get(pathname);
  if (section) {
    const q = (searchParams.get('q') || '').trim().slice(0, 100);
    const n =
      section === 'discussions' || q
        ? Math.min(100000, Math.max(1, parseInt(searchParams.get('page'), 10) || 1))
        : 1;
    return { html: listPage(forum, q ? 'guides' : section, q, n) };
  }
  const match = pathname.match(/^\/community\/topic\/([^/]+)\.html$/);
  if (!match) return null;
  let slug;
  try {
    slug = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  const article = articles.get(slug);
  if (article) return { html: articlePage(forum, article) };
  const post = forum.find(slug);
  if (!post) return null;
  if (post.url !== pathname) return { redirect: post.url };
  return { html: postPage(forum, post) };
}

module.exports = { render, sitemap, feed, base };
