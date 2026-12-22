'use strict';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));
const icon = name => `<i class="ico i-${name}" aria-hidden="true"></i>`;
const pad = n => String(n).padStart(2,'0');
const duration = seconds => [Math.floor(seconds / 3600),Math.floor(seconds / 60) % 60,seconds % 60].map(pad).join(':');
const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const dateLabel = t => new Date(t).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const kinds = {paper:'综合知识',case:'案例分析',essay:'论文写作',chapter:'章节练习'};
const types = {paper:'file-text',case:'clipboard-list',essay:'pen-line',chapter:'book-open'};
const nav = [['home','学习首页','house'],['bank','题库练习','files'],['topics','知识点','book-open'],['review','错题本','book-x']];
const shelves = {wrong:'待复习',mark:'我的收藏',note:'我的笔记',learn:'已掌握'};
const statusNames = {connecting:'正在连接',saving:'正在同步',saved:'已同步',offline:'已保存在本机，网络恢复后同步',full:'浏览器存储空间不足'};
const {get,set,list} = Progress;
const main = $('main');
const dialog = $('dialog');
const homeTitle = document.title;
const all = new Map();
const items = new Map();
let catalog = [];
let topics = [];
let homeTab = 'paper';
let current = null;
let page = 'home';
let section = '';
let toastTime;
let startedAt;
let running = false;
let rendered = false;
let searchHits = [];
const choice = p => ['paper','chapter','drill'].includes(p.kind);
const questionKey = (p,q) => q.ref || p.id + '_' + q.n;
const totalDone = attempt => Object.values(attempt?.answers || {}).filter(a => typeof a === 'string' ? a : a.some(x=>x?.trim())).length;
const needReview = (paper, attempt) => paper.questions.reduce((n,q) => {
  const answer = attempt.answers[q.n];
  if (choice(paper)) return n + (answer ? 0 : 1);
  return n + q.parts.filter((part,i) => !answer?.[i]?.trim()).length;
},0);
const progress = p => get('attempt:' + p.id);
const activeClass = b => b ? ' active' : '';
const percent = (a,b) => b ? Math.round(a*100/b) : 0;
const words = s => Array.from(s.replace(/\s/g,'')).length;
function resetPageScroll() {
  main.scrollTop = 0;
  window.scrollTo(0,0);
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTime);
  toastTime = setTimeout(() => $('toast').hidden = true, 2500);
}
function modal(title, html, large = false) {
  dialog.className = large ? 'large' : '';
  dialog.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2><button class="iconbtn" aria-label="关闭" data-act="close">${icon('x')}</button></div><div class="modal-body">${html}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.modal-body').scrollTop = 0;
}
function go(hash) {
  if (dialog.open) dialog.close();
  if (location.hash === '#'+hash) route();
  else location.hash = hash;
}
function header() {
  const selected = ['exam','result'].includes(page) ? 'bank' : page;
  $('header').innerHTML = `<div class="wrap header-in">
    <a href="#home" class="brand"><img src="media/icon.png" alt="">高项备考</a>
    <nav aria-label="主导航">${nav.map(([id,label,ico])=>`<a class="${selected===id?'current':''}" href="#${id}">${icon(ico)}${label}</a>`).join('')}
      <a href="/community/">${icon('compass')}备考社区</a>
    </nav>
    <div class="utility">
      <button data-act="search" class="search" aria-label="搜索题目和知识点">${icon('search')}<span>搜索题目、知识点</span><kbd>/</kbd></button>
      <button class="iconbtn" data-act="cloud" id="cloud" aria-label="同步学习存档"></button>
      <button class="iconbtn" data-act="theme" aria-label="切换明暗主题" title="切换明暗主题">${icon(document.documentElement.dataset.theme==='dark'?'sun':'moon')}</button>
    </div></div>`;
  syncIcon();
}
function syncIcon() {
  const status = Progress.status();
  if ($('cloud')) {
    $('cloud').innerHTML = icon(status==='saved'?'cloud-check':status==='offline'?'cloud-off':'cloud');
    $('cloud').title = '学习存档 · '+statusNames[status];
  }
  if ($('syncStatus')) $('syncStatus').textContent = statusNames[status];
}
function syncDialog() {
  modal('学习存档',`<div class="inline-info">${icon('cloud')}<b id="syncStatus">${statusNames[Progress.status()]}</b><button class="textbtn" data-act="sync">立即同步</button></div>
    <h3>本机同步码</h3><p class="hint">换设备时，在新设备上输入此码即可续答。持码人能读写这份存档，请妥善保管。</p>
    <div class="fieldrow"><input aria-label="本机同步码" id="myCode" value="${Progress.code()}" type="password" readonly>
    <button class="outline" data-act="showcode">显示</button><button class="outline" data-act="copycode">复制</button></div>
    <h3>连接另一台设备</h3><p class="hint">合并答题、错题、收藏和草稿，同一条记录取最近一次修改。</p>
    <form id="connect"><input name="code" aria-label="其他设备同步码" placeholder="输入其他设备的 32 位同步码" autocomplete="off" required>
    <button class="primary stretch">合并并同步</button><p role="alert" id="syncError"></p></form>`);
}
function overview() {
  const answers = list('focus');
  const correct = answers.filter(x=>x.value.correct).length;
  const days = list('day').length;
  const total = items.size - catalog.filter(p=>!choice(p)).reduce((n,p)=>n+p.questions.length,0);
  const rate = percent(answers.length,total);
  return `<aside class="side">
    <section class="panel summary">
      <div class="line"><h2>学习概览</h2><a class="more" href="#history">学习记录 ${icon('chevron-right')}</a></div>
      <div class="summary-in"><div class="ring" style="--fill:${answers.length*360/total}deg">
        <div><strong>${rate}<small>%</small></strong><span>题库进度</span></div>
      </div>
      <div class="metrics">${[['已刷题数',answers.length,'题'],['答题正确率',percent(correct,answers.length),'%'],['累计学习',days,'天']].map(([label,n,unit])=>`<div><span>${label}</span><b>${n}<small>${unit}</small></b></div>`).join('')}</div></div>
    </section>
    <section class="panel quick"><h2>快捷复习</h2>
      ${[['review/wrong','book-x','错题重练','peach','wrong'],['review/mark','star','我的收藏','gold','mark'],['review/note','notebook-pen','我的笔记','blue','note'],['topics/formula','calculator','公式速查','mint','']].map(([hash,ic,name,color,k])=>`<a class="short-row" href="#${hash}"><span class="tile ${color}">${icon(ic)}</span>${name}<span class="count">${k?list(k).length:''}</span>${icon('chevron-right')}</a>`).join('')}
    </section>
  </aside>`;
}
function paperRow(p) {
  const state = progress(p);
  const done = totalDone(state);
  const count = p.questions.length;
  const num = p.kind==='essay' ? '1 篇' : count+' 题';
  const rank = p.kind === 'case' ? '案例模拟' : p.kind==='essay' ? '论文提纲' : p.kind==='chapter' ? '章节专项' : count===75 ? '回忆编练' : '回忆节选';
  const name = p.kind === 'paper' ? `${p.title} · ${p.label}` : p.title;
  const color = ({paper:'mint',chapter:'mint',case:'blue',essay:'gold',drill:'mint'})[p.kind];
  const details = p.kind==='essay' ? p.label : p.kind==='case'?p.label:p.kind==='chapter'?p.label:rank;
  const extra = p.kind==='essay'?'120 分钟':p.kind==='case'?'75 分':p.kind==='chapter'?'含解析':count===75?'150 分钟':'含解析';
  const iconName = p.kind==='case'?'target':p.kind==='chapter'||count!==75&&choice(p)?'book-open-text':'clock-3';
  const title = state?.finished?'查看结果':done?'继续答题':p.kind==='essay'?'开始写作':'开始答题';
  const label = state?.finished ? (choice(p)?`${state.score} / ${count} 分`:'已完成') : done ? `已答 ${done}/${count}` : '未开始';
  return `<a class="paper-row" href="#${state?.finished?'result':'exam'}/${p.id}">
    <span class="paper-image ${color}">${icon(types[p.kind] || 'shuffle')}</span>
    <div class="paper-copy"><h3>${esc(name)}</h3><div class="meta"><span>${details}</span><i></i><span>${icon('list-checks')}${num}</span><i></i><span>${icon(iconName)}${extra}</span></div></div>
    <div class="row-progress${state?.finished?' complete':''}"><span>${label}</span><div class="track"><b style="width:${percent(done,count)}%"></b></div></div>
    <span class="go">${title}<small>${done&&!state?.finished?done+'/'+count:''}</small>${icon('chevron-right')}</span></a>`;
}
function tabs(kind, dashboard=false) {
  return `<div class="tabs" role="group" aria-label="选择题型">${Object.entries(kinds).map(([id,title])=>`<button class="tab${activeClass(kind===id)}" data-act="${dashboard?'tab':'kind'}" data-val="${id}">${title}</button>`).join('')}</div>`;
}
function home() {
  const last = get('last:paper');
  const lastPaper = all.get(last);
  const resume = lastPaper && !progress(lastPaper)?.finished && totalDone(progress(lastPaper));
  const active = resume ? lastPaper : catalog.find(p=>p.kind==='paper'&&!progress(p)?.finished) || catalog[0];
  const count = kind=>catalog.filter(p=>p.kind===kind).reduce((a,p)=>a+p.questions.length,0);
  const list = catalog.filter(p=>p.kind===homeTab).slice(0,6);
  main.innerHTML = `<section class="hero">
    <div class="hero-copy">
      <div class="level">${icon('graduation-cap')}软考高级</div>
      <h1>信息系统项目管理师</h1>
      <div class="hero-meta"><span>${count('paper')+count('chapter')} 道综合题</span><i></i><span>${count('case')} 道案例题</span><i></i><span>${count('essay')} 篇论文练习</span></div>
      <div class="actions"><a class="primary" href="#${progress(active)?.finished?'result':'exam'}/${active.id}">${resume?'继续练习':progress(active)?.finished?'回顾成绩':'开始练习'}${icon('arrow-right')}</a>
      <button class="secondary" data-act="random">${icon('shuffle')}随机 10 题</button></div>
    </div>
  </section>
  <div class="layout">
    <section class="panel papers">
      <div class="line"><h2>试卷中心</h2><a class="more" href="#bank/${homeTab}">全部试卷 ${icon('chevron-right')}</a></div>
      ${tabs(homeTab,true)}
      ${list.map(paperRow).join('')}
      ${homeTab==='chapter'||homeTab==='essay'?`<a href="#bank/${homeTab}" class="endlink">查看全部${kinds[homeTab]} ${icon('arrow-right')}</a>`:''}
    </section>${overview()}
  </div>`;
}
function bank() {
  const kind = Object.hasOwn(kinds,section)?section:'paper';
  const descriptions = {
    paper:'按年份整理回忆题与改编题。练习模式即时查看解析，限时模式交卷后显示答案。',
    case:'每套原创模拟卷 3 题，共 75 分。按小问作答，交卷后对照参考要点自评。',
    essay:'历年主题改写与专项模拟。每篇附审题提纲，输入时自动保存草稿。',
    chapter:'按 24 章拆分，每章 15 道单选题。答题后可查看本章速记。'
  };
  main.innerHTML = `<div class="page-title"><h1>题库练习</h1><p>${descriptions[kind]}</p></div>
    <div class="layout"><section class="panel papers">${tabs(kind)}
      ${catalog.filter(p=>p.kind===kind).map(paperRow).join('')}
    </section>${overview()}</div>`;
}
function topicCards(t,preview=false) {
  return `<div class="point-head"><h2><small>第 ${t.chapter} 章</small>${esc(t.title)}</h2>${preview?'':`<a class="outline" href="#exam/c${t.chapter}">章节练习 ${icon('arrow-right')}</a>`}</div>
    ${t.cards.map(c=>`<article class="point"><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p></article>`).join('')}
    ${preview?'':`<a class="chapter-link" href="/community/topic/chapter-${t.chapter}.html">${icon('compass')}本章自测与讨论 ${icon('arrow-right')}</a>`}`;
}
function knowledge() {
  const formula = section==='formula';
  const topic = topics.find(t=>t.chapter===Number(section)) || topics[0];
  const maths = [10,11,14,15,16,21].map(n=>topics[n-1]);
  main.innerHTML = `<div class="page-title"><h1>知识点</h1><p>24 章 · 96 条速记，按章节回看考点和关联练习。</p></div>
    <div class="study-grid">
      <section class="panel topic-nav"><label class="mobile-select"><select id="pickTopic" aria-label="选择章节"><option value="formula" ${formula?'selected':''}>公式速查</option>${topics.map(t=>`<option value="${t.chapter}" ${!formula&&topic===t?'selected':''}>${pad(t.chapter)}　${t.title}</option>`).join('')}</select>${icon('chevron-down')}</label>
      <div class="topic-list"><a class="${activeClass(formula)}" href="#topics/formula">${icon('calculator')}公式速查</a>
      ${topics.map(t=>`<a href="#topics/${t.chapter}" class="${activeClass(!formula&&topic===t)}"><b>${pad(t.chapter)}</b>${t.title}</a>`).join('')}</div></section>
      <div>${formula?maths.map((t,i)=>{
        const pick = [[0,2],[0,1,2,3],[0],[2],[2],[0,1,3]][i];
        return `<section class="panel topic">${topicCards({...t,cards:t.cards.filter((_,j)=>pick.includes(j))})}</section>`;
      }).join(''):`<section class="panel topic">${topicCards(topic)}</section>${related(topic.chapter)}`}</div>
    </div>`;
  const selected = document.querySelector('.topic-list .active');
  if (selected) selected.parentElement.scrollTop = Math.max(0,selected.offsetTop-82);
}
function related(chapter) {
  const rows = Array.from(items.entries()).filter(([,v])=>v.q.chapter===chapter&&v.p.kind==='paper').slice(0,5);
  return `<section class="panel related"><h2>关联试题</h2>${rows.map(([id])=>itemLink(id)).join('')}</section>`;
}
function itemLink(id,key='') {
  const item = items.get(id);
  if (!item) return '';
  const {p,q} = item;
  const label = key==='note'?get('note:'+id):q.stem;
  const wrong = get('wrong:'+id);
  return `<div class="item-line"><button data-act="inspect" data-val="${id}" class="hit"><span>${p.title} · ${p.label} · 第 ${p.questions.indexOf(q)+1} 题${key==='wrong'&&wrong?.answer?'　错选 '+esc(wrong.answer):''}</span>
    <b>${esc(q.title || q.stem)}</b>${key==='note'?`<p>${esc(label)}</p>`:''}</button>
    ${key==='wrong'?`<button class="outline slim" data-act="master" data-val="${id}">已掌握</button>`:key==='learn'?`<button class="outline slim" data-act="restore" data-val="${id}">再复习</button>`:''}</div>`;
}
function review() {
  const key = Object.hasOwn(shelves,section)?section:'wrong';
  const available = list(key).filter(entry=>items.has(entry.id));
  const counts = new Map();
  for (const entry of available) {
    const chapter = items.get(entry.id).q.chapter;
    counts.set(chapter,(counts.get(chapter)||0)+1);
  }
  const chapters = [...counts].sort((a,b)=>b[1]-a[1]);
  const selected = Number(location.hash.split('/')[2]);
  const filter = counts.has(selected)?selected:0;
  const rows = filter?available.filter(entry=>items.get(entry.id).q.chapter===filter):available;
  const filters = available.length?`<div class="review-filters">
      <label>按考点筛选<select id="reviewChapter" data-key="${key}">
        <option value="">全部章节（${available.length}）</option>
        ${chapters.map(([n,count])=>`<option value="${n}" ${filter===n?'selected':''}>${topics[n-1].title}（${count}）</option>`).join('')}
      </select></label>
      <a class="textbtn" href="#topics/${filter||chapters[0][0]}">${filter?'本章速记':key==='wrong'?'错题最多 · '+topics[chapters[0][0]-1].title:'查看相关知识点'} ${icon('chevron-right')}</a>
    </div>`:'';
  const pick = rows.filter(entry=>choice(items.get(entry.id).p));
  const titles = {wrong:'错题本',mark:'我的收藏',note:'我的笔记',learn:'已掌握'};
  const sentences = {wrong:'答错的单选题会自动加入，重练答对后移入已掌握。',mark:'点答题页上的星标，随时回看需要巩固的题目。',note:'随题保存思路和易错点，方便下次回顾。',learn:'重练答对的题目会保存在这里。'};
  main.innerHTML = `<div class="page-title line"><div><h1>${titles[key]}</h1><p>${sentences[key]}</p></div>${pick.length?`<button class="primary" data-act="drill" data-val="${key}">${icon('rotate-ccw')}${key==='wrong'?'错题重练':'专项重练'} · ${Math.min(pick.length,30)} 题</button>`:''}</div>
    <section class="panel papers"><div class="tabs">${Object.entries(shelves).map(([k,name])=>`<a class="tab${activeClass(key===k)}" href="#review/${k}">${name} <small>${list(k).length}</small></a>`).join('')}</div>
    ${filters}${rows.length?rows.map(entry=>itemLink(entry.id,key)).join(''):empty('这里还没有题目','去题库练习','bank')}</section>`;
}
function empty(title,label,hash) {
  return `<div class="empty">${icon('book-open-check')}<h3>${title}</h3><a class="outline" href="#${hash}">${label} ${icon('arrow-right')}</a></div>`;
}
function learningHistory() {
  const records = list('record');
  const waiting = list('attempt').filter(x=>!x.value.finished&&totalDone(x.value)&&all.has(x.id));
  main.innerHTML = `<div class="page-title"><h1>学习记录</h1></div><div class="layout"><div>
    ${waiting.length?`<section class="panel papers"><h2>继续作答</h2>${waiting.map(e=>paperRow(all.get(e.id))).join('')}</section>`:''}
    <section class="panel papers"><h2>交卷记录</h2>
    ${records.length?records.map(({id,time,value:v})=>`<a class="record" href="#record/${id}"><div><h3>${esc(v.title)}</h3><span>${dateLabel(time)} · 用时 ${duration(v.elapsed)}</span></div><strong>${v.score===null?'待自评':v.score+' / '+v.total}</strong>${icon('chevron-right')}</a>`).join(''):empty('还没有交卷记录','去练习','bank')}</section>
    </div>${overview()}</div>`;
}

function attemptFor(p,timed=false) {
  const minutes = p.kind==='essay'?120:p.kind==='case'?90:p.questions.length*2;
  const now = Date.now();
  return {answers:{},flags:{},index:0,elapsed:0,finished:false,timed,
    started:now,deadline:timed?now+minutes*60000:null,limit:minutes*60,
    refs:p.refs || null,title:p.title,label:p.label};
}
function drillFrom(id,attempt) {
  if (!attempt?.refs) return null;
  const refs = attempt.refs.filter(ref=>items.has(ref));
  return {id,kind:'drill',title:attempt.title,label:attempt.label,refs,
    questions:refs.map((ref,i)=>({...items.get(ref).q,n:i+1,ref}))};
}
function drill(kind) {
  const random = kind==='random';
  let refs = random?Array.from(items.keys()):list(kind).map(e=>e.id);
  refs = refs.filter(id=>items.has(id)&&choice(items.get(id).p));
  const chapter=Number($('reviewChapter')?.value);
  if (!random && chapter) refs=refs.filter(id=>items.get(id).q.chapter===chapter);
  if (!refs.length) return toast('还没有可重练的选择题');
  if (random) {
    for(let i=refs.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [refs[i],refs[j]] = [refs[j],refs[i]];
    }
  }
  refs = refs.slice(0,random?10:30);
  const title = random?'随机 10 题':kind==='wrong'?'错题重练':shelves[kind]+' · 重练';
  const last = get('attempt:drill');
  if (last && !last.finished && totalDone(last)) {
    modal('已有练习进行中',`<p>《${esc(last.title)}》已答 ${totalDone(last)} 题。开始新练习会替换这组未交卷的进度。</p><div class="actions end"><a class="outline" href="#exam/drill" data-act="continueDrill">继续上次</a><button class="primary" data-act="freshDrill" data-val="${kind}">开始新练习</button></div>`);
    return;
  }
  const p = drillFrom('drill',{refs,title,label:'自由练习'});
  all.set('drill',p);
  set('attempt:drill',attemptFor(p));
  go('exam/drill');
}
function timeUsed() {
  if (!current) return 0;
  const a = current.a;
  if (a.finished || !running) return a.elapsed;
  if (a.timed) return Math.max(0,Math.min(a.limit,Math.floor((Date.now()-a.started)/1000)));
  return a.elapsed + Math.max(0,Math.floor((Date.now()-startedAt)/1000));
}
function timeText() {
  return duration(current.a.timed ? Math.max(0,current.a.limit-timeUsed()) : timeUsed());
}
function tick() {
  if (!current || !running || current.a.finished) return;
  if (current.a.timed && Date.now() >= current.a.deadline) {
    if (dialog.open) dialog.close();
    submit(true);
  } else if ($('timer')) $('timer').textContent = timeText();
}
function persistAttempt() {
  if (!current || current.a.finished || current.record) return;
  const {p,a} = current;
  if (!a.timed && !a.refs && !progress(p) && !totalDone(a) && !Object.values(a.flags).some(Boolean)) return;
  if (totalDone(a) && get('last:paper')!==p.id) set('last:paper',p.id);
  const previous = a.elapsed;
  a.elapsed = timeUsed();
  if (!a.timed) startedAt += (a.elapsed - previous) * 1000;
  set('attempt:'+p.id, structuredClone(a));
}
function leaveExam() {
  if (!current) return;
  if (!current.record && !current.a.finished) persistAttempt();
  running = false;
  current = null;
}
function openExam(p, requested, record) {
  const state = record || progress(p) || attemptFor(p);
  const a = structuredClone(state);
  a.index = Math.max(0,Math.min(p.questions.length-1,Number.isInteger(requested)?requested:a.index));
  current = {p,a,record:!!record};
  startedAt = Date.now();
  running = !a.finished;
  renderExam();
  tick();
}
function questionTools(id) {
  const marked = get('mark:'+id);
  return `<div class="tools">
    <button class="tool${activeClass(marked)}" data-act="mark" data-val="${id}" aria-pressed="${!!marked}">${icon('star')}${marked?'已收藏':'收藏'}</button>
    <button class="tool${activeClass(get('note:'+id))}" data-act="note" data-val="${id}">${icon('notebook-pen')}笔记</button>
  </div>`;
}
function options(q,selected,show,readOnly=false) {
  return `<div class="options">${Object.entries(q.options).map(([letter,text])=>{
    const chosen = selected===letter;
    const right = show && letter===q.answer;
    const wrong = show && chosen && !right;
    return `<button data-act="answer" data-val="${letter}" class="option${chosen?' chosen':''}${right?' right':''}${wrong?' wrong':''}" ${readOnly||show?'disabled':''} aria-pressed="${chosen}"><b>${letter}</b><span>${esc(text)}</span>${right?icon('circle-check'):wrong?icon('circle-x'):''}</button>`;
  }).join('')}</div>`;
}
function explanation(q,selected) {
  const ok = selected === q.answer;
  return `<section class="explain">
    <div class="line"><h3>${icon('lightbulb')}答案解析</h3><span class="${ok?'good':'bad'}">${selected?(ok?'回答正确':'你的答案 '+selected):'未作答'}　参考答案 ${q.answer}</span></div>
    <p>${esc(q.analysis)}</p>
  </section>`;
}
function relatedPoint(q) {
  return `<button class="chapter-link" data-act="readTopic" data-val="${q.chapter}">${icon('book-open-text')}相关考点 · ${esc(topics[q.chapter-1].title)}${icon('chevron-right')}</button>`;
}
function writing(q,a,p,visible) {
  const essay = p.kind==='essay';
  return q.parts.map((part,i)=>{
    const text = a.answers[q.n]?.[i] || '';
    return `<div class="writing"><h3>${essay?'论文正文':`问题 ${i+1}　${part.points} 分`}</h3>
      ${essay?'':`<p>${esc(part.prompt)}</p>`}
      <textarea class="${essay?'long':''}" data-part="${i}" aria-label="${essay?'论文正文':'问题 '+(i+1)}" maxlength="${essay?8500:2500}" placeholder="${essay?'从项目背景、个人职责和题目要求写起…':'写下解题过程和结论…'}" ${a.finished?'readonly':''}>${esc(text)}</textarea>
      <div class="line write-state"><span>${a.finished?'已交卷':'草稿自动保存'}</span><span id="words${i}">${words(text)} 字</span></div>
      ${visible?`<details class="solution" ${a.finished?'open':''}><summary>${icon('lightbulb')}${essay?'查看写作提纲':'查看参考要点'}</summary><p>${esc(part.solution)}</p></details>`:''}</div>`;
  }).join('');
}
function jumpGrid() {
  const {p,a} = current;
  return `<div class="grid-numbers">${p.questions.map((q,i)=>{
    const answer = a.answers[q.n];
    const has = Array.isArray(answer)?answer.some(t=>t?.trim()):!!answer;
    const grade = has && choice(p) && (!a.timed || a.finished);
    const color = !has?'':grade?(answer===q.answer?'ok':'err'):'done';
    return `<button aria-label="第 ${i+1} 题" data-act="jump" data-val="${i}" class="${color}${activeClass(i===a.index)}${a.flags[q.n]?' flagged':''}">${i+1}</button>`;
  }).join('')}</div>`;
}
function answerCard() {
  const {p,a} = current;
  const n = totalDone(a);
  const count = p.questions.length;
  return `<div class="line"><h2>答题卡</h2><span class="hint">已答 ${n} / ${count}</span></div>
    <div class="track"><b style="width:${percent(n,count)}%"></b></div>
    ${jumpGrid()}
    <div class="legend">${choice(p)&&(!a.timed||a.finished)?'<span class="positive">正确</span><span class="negative">错误</span>':'<span class="positive">已答</span>'}<span>未答</span><span class="warn">标记</span></div>
    ${a.finished?`<button class="primary stretch" data-act="result">返回成绩</button>`:`<button class="primary stretch" data-act="submit">交卷${choice(p)?'评分':'自评'}</button>`}
    ${choice(p)&&(a.finished||!a.timed)?`<button class="textbtn stretch" data-act="answers">答案速查 ${icon('chevron-right')}</button>`:''}`;
}
function renderExam() {
  const {p,a} = current;
  const q = p.questions[a.index];
  const ref = questionKey(p,q);
  const answer = a.answers[q.n];
  const show = a.finished||(!a.timed&&!!answer);
  const end = a.index===p.questions.length-1;
  const mark = a.flags[q.n];
  const canSwitch = !a.finished&&!totalDone(a)&&p.kind!=='drill';
  const caption = p.kind==='essay'?'论文写作':choice(p)?'单选题':'案例分析';
  const subtitle = p.kind==='essay'?(p.label==='专项模拟'?'原创模拟':'主题改编'):p.kind==='case'?'原创模拟':q.edit || (p.kind==='paper'?'回忆整理':p.kind==='chapter'?'章节专项':'综合练习');
  main.innerHTML = `<div class="exam-top">
    <div class="exam-name"><a class="iconbtn" href="#${current.record?'history':p.kind==='drill'?'home':'bank/'+p.kind}" aria-label="返回题库">${icon('arrow-left')}</a><div><h1>${esc(p.title)}</h1><span>${esc(p.label)} · ${a.finished?'交卷回顾':a.timed?'限时练习':'日常练习'}</span></div></div>
    <div class="exam-actions">
      ${canSwitch?`<button class="outline slim" data-act="mode">${icon(a.timed?'book-open':'timer')}${a.timed?'改为日常练习':'限时练习'}</button>`:''}
      <strong class="timer" title="${a.timed?'剩余时间':'已用时间'}">${icon(a.timed?'timer':'clock-3')}<span id="timer">${timeText()}</span></strong>
      <button class="outline slim mobile-card" data-act="card">${icon('grid-2x2')} 答题卡</button>
    </div></div>
    <div class="layout answering">
     <section class="panel question">
      <div class="line question-top"><div><span class="type">${caption}</span><b>第 ${a.index+1} / ${p.questions.length} 题</b><span class="origin">${esc(subtitle)}</span></div>${questionTools(ref)}</div>
      ${q.title&&p.kind!=='essay'?`<h2>${esc(q.title)}</h2>`:''}<div class="stem">${esc(q.stem)}</div>
      ${choice(p)?options(q,answer,show,a.finished):writing(q,a,p,!a.timed||a.finished)}
      <div class="line steps">
        <button class="tool${activeClass(mark)}" data-act="flag">${icon('flag')}${mark?'取消标记':'标记本题'}</button>
        <div class="actions"><button class="outline" data-act="prev" ${a.index===0?'disabled':''}>${icon('chevron-left')}上一题</button><button class="primary" data-act="${end?(a.finished?'result':'submit'):'next'}">${end?(a.finished?'返回成绩':'交卷'):'下一题'} ${icon('chevron-right')}</button></div>
      </div>
      ${choice(p)&&show?explanation(q,answer):''}
      ${get('note:'+ref)?`<div class="note-preview"><h3>我的笔记</h3><p>${esc(get('note:'+ref))}</p></div>`:''}
      ${!a.timed || a.finished?relatedPoint(q):''}
     </section>
     <aside class="side"><section class="panel card" id="answerCard">${answerCard()}</section>
      <section class="panel guidance"><h3>${icon('info')} 作答说明</h3>
        <p>${esc(p.desc|| (p.kind==='essay'?'围绕题目逐项作答，字数统计忽略空白。':p.kind==='case'?'每题 25 分，交卷后可按评分要点自评。':'按题号跳转，系统自动保存进度。'))}</p>
        <p>${a.timed?'限时模式按实际时间倒计时，离开页面仍计时，到时自动交卷。':choice(p)?'选定答案后立即查看解析，答错的题目会自动加入错题本。':'可随时展开写作提示或参考要点。'}</p>
        ${p.kind==='case'||p.kind==='paper'?`<p>正式考试综合知识与案例分析连考，共 240 分钟，综合知识最长 150 分钟。本页按单科独立练习。</p>`:''}
      </section>
     </aside>
    </div>`;
}
function markStudy() {
  if (!get('day:'+day())) set('day:'+day(),true);
}
function grade(p,q,answer) {
  const key = questionKey(p,q);
  const correct = q.answer===answer;
  set('focus:'+key,{answer,correct});
  if (!correct) {
    set('wrong:'+key,{answer});
    if (get('learn:'+key)) set('learn:'+key,null);
  } else if (get('wrong:'+key)) {
    set('wrong:'+key,null);
    set('learn:'+key,true);
  }
}
function selectAnswer(answer) {
  const {p,a} = current;
  const q = p.questions[a.index];
  if (a.finished || !choice(p) || (!a.timed&&a.answers[q.n])) return;
  a.answers[q.n] = answer;
  markStudy();
  if (!a.timed) grade(p,q,answer);
  persistAttempt();
  renderExam();
}
function move(index) {
  if (!current || index < 0 || index >= current.p.questions.length) return;
  if (dialog.open) dialog.close();
  current.a.index = index;
  persistAttempt();
  renderExam();
  resetPageScroll();
}
function confirmSubmit() {
  const {p,a} = current;
  const remaining = needReview(p,a);
  modal('确认交卷',`<p>${remaining?`还有 ${remaining} ${p.kind==='case'?'个小问':'题'}未作答。`: '已完成所有题目。'}${choice(p)?'交卷后按整卷统计成绩，未答题计 0 分。':'交卷后草稿会锁定，可参照要点自评。'}</p>
    <div class="actions end"><button class="outline" data-act="close">继续作答</button><button class="primary" data-act="finish">确认交卷</button></div>`);
}
function submit(timeout=false) {
  const {p,a} = current;
  if (a.finished) return;
  a.elapsed = timeUsed();
  a.finished = true;
  a.recordId = p.id + '-' + Date.now().toString(36);
  a.paperId = p.id;
  a.total = choice(p)?p.questions.length:75;
  a.score = null;
  if (choice(p)) {
    a.score = 0;
    for (const q of p.questions) {
      const answer = a.answers[q.n];
      if (!answer) continue;
      if (a.timed) grade(p,q,answer);
      if (answer===q.answer) a.score++;
    }
  }
  if (totalDone(a)) markStudy();
  set('attempt:'+p.id,a);
  set('record:'+a.recordId,{...a,title:p.kind==='paper'?p.title+' · '+p.label:p.title});
  const old = list('record').slice(70);
  for (const entry of old) set('record:'+entry.id,null);
  if (timeout) toast('计时结束，已自动交卷');
  go('result/'+p.id);
}
function result(p,a,archived=false) {
  const done=totalDone(a);
  const count = p.questions.length;
  const objective = choice(p);
  const wrong = objective?done-a.score:0;
  const action = archived?'archiveJump':'revisit';
  const heading = p.kind==='paper'?p.title+' · '+p.label:p.title;
  main.innerHTML = `<div class="page-title"><a href="#${archived?'history':'bank/'+(kinds[p.kind]?p.kind:'paper')}" class="more">${icon('arrow-left')} ${archived?'学习记录':'题库练习'}</a><h1>${esc(heading)}</h1></div>
    <section class="panel score">
      <div><small>${objective?'本次得分':'自评得分'}</small><strong>${a.score??'—'} <em>/ ${a.total}</em></strong></div>
      <div class="stats"><div><b>${done}</b>已作答</div>${objective?`<div><b class="good">${a.score}</b>正确</div><div><b class="bad">${wrong}</b>错误</div>`:''}<div><b>${count-done}</b>未答</div><div><b>${duration(a.elapsed)}</b>用时</div></div>
      <div class="actions">${!archived?'<button data-act="retry" class="outline">重新练习</button>':''}<button class="primary" data-act="${action}" data-val="0">逐题回顾</button></div>
    </section>
    ${objective?`<section class="panel result-body"><h2>答案速查</h2><div class="answer-table">${p.questions.map((q,i)=>`<button class="${a.answers[q.n]?(a.answers[q.n]===q.answer?'ok':'err'):''}" data-act="${action}" data-val="${i}"><small>${i+1}</small>${q.answer}</button>`).join('')}</div><p class="hint">字母为参考答案。绿色为答对，红色为答错，灰色为未答。</p></section>
    <section class="panel result-body"><h2>错题与未答题</h2>${p.questions.map((q,i)=>a.answers[q.n]===q.answer?'':`<button class="hit" data-act="${action}" data-val="${i}"><span>第 ${i+1} 题　${a.answers[q.n]?'你选了 '+a.answers[q.n]:'未作答'}　参考答案 ${q.answer}</span><b>${esc(q.stem)}</b></button>`).join('') || '<p>本次答题全部正确。</p>'}</section>`:
    `<section class="panel result-body"><h2>${p.kind==='essay'?'写作自评':'按小问自评'}</h2>
     <form id="scores">${p.questions.map((q,i)=>`<article class="grading"><h3>${esc(q.title)}</h3>
       ${q.parts.map((part,j)=>`<div class="rubric"><strong>${esc(part.prompt)}</strong><p class="own">${esc(a.answers[q.n]?.[j]||'未作答')}</p>
       <p>${esc(part.solution)}</p>${p.kind==='case'?scoreField(a,i+'-'+j,part.points):''}</div>`).join('')}</article>`).join('')}
       ${p.kind==='essay'?['项目背景与职责','题意覆盖与专业方法','项目细节与成效','结构与表达'].map((label,i)=>`<div class="line score-line"><span>${label}</span>${scoreField(a,'essay'+i,[15,25,25,10][i])}</div>`).join(''):''}
       <p class="hint">分值为练习自评参考，按回答与要点的符合程度给分。</p>
       <button class="primary">保存自评</button></form></section>`}`;
  main.dataset.paper = p.id;
  main.dataset.record = a.recordId;
}
function scoreField(a,key,max) {
  return `<label class="score-input">得分 <input name="${key}" value="${a.scores?.[key]??''}" type="number" min="0" max="${max}" step="0.5" required> / ${max}</label>`;
}

function inspect(id) {
  const item = items.get(id);
  if (!item) return;
  const {p,q} = item;
  const selected = get('focus:'+id)?.answer;
  const a = progress(p) || attemptFor(p);
  modal(p.title+' · 第 '+(p.questions.indexOf(q)+1)+' 题',`<div class="line"><span class="hint">${p.label} · ${topics[q.chapter-1].title}</span>${questionTools(id)}</div>
    <div class="stem">${esc(q.stem)}</div>
    ${choice(p)?options(q,selected,true,true)+explanation(q,selected):writing(q,{...a,finished:true},p,true)}
    ${get('note:'+id)?`<div class="note-preview"><h3>我的笔记</h3><p>${esc(get('note:'+id))}</p></div>`:''}
    <div class="actions end"><button class="outline" data-act="readTopic" data-val="${q.chapter}">关联考点</button><button class="primary" data-act="openItem" data-val="${id}">进入原卷</button></div>`,true);
  dialog.dataset.inspect = id;
}
function note(id) {
  modal('我的笔记',`<form id="saveNote" data-id="${id}"><p class="hint">${esc(items.get(id).q.stem.slice(0,105))}</p>
    <textarea name="note" maxlength="1400" rows="6" placeholder="记录易错点、解题步骤或复习提醒…" autofocus>${esc(get('note:'+id,''))}</textarea>
    <div class="actions end">${get('note:'+id)?'<button class="outline" type="button" data-act="clearNote">删除笔记</button>':''}<button class="primary">保存笔记</button></div></form>`);
}
function showSearch() {
  modal('搜索题目、知识点',`<input id="query" type="search" autocomplete="off" aria-label="搜索关键词" placeholder="输入关键词，例如 挣值、变更、CPI" autofocus>
    <div id="hits"></div>`,true);
  search('');
  $('query').focus();
}
function search(value) {
  const term = value.trim().toLowerCase();
  const hits = $('hits');
  if (!term) {
    hits.innerHTML = `<div class="suggestions">${['关键路径','挣值','需求跟踪矩阵','风险应对','绩效域'].map(s=>`<button class="outline" data-act="suggest" data-val="${s}">${s}</button>`).join('')}</div>`;
    return;
  }
  const match = text=>text.toLowerCase().includes(term);
  const found = topics.flatMap(t=>t.cards.filter(c=>match(t.title+c.title+c.body)).map(c=>`<button class="hit" data-act="topic" data-val="${t.chapter}"><span>知识点 · ${esc(t.title)}</span><b>${esc(c.title)}</b></button>`));
  const qs = searchHits.filter(h=>h.content.includes(term));
  hits.innerHTML = `<p class="hint">${found.length} 条考点 · ${qs.length} 道题目${qs.length>60?'，显示前 60 题':''}</p>${found.join('')}${qs.slice(0,60).map(h=>itemLink(h.id)).join('')}`;
}
function source() {
  modal('题库与考试说明',`<div class="sources">
    <h3>题源和整理方式</h3>
      <p>历年题按公开回忆材料编练，按题源标注批次并连续编号。原题权利归相关权利人，供个人备考交流。缺图、题干损坏或表述有歧义的题目经筛选、订正或同考点重编。答案及解析供复习参考。</p>
    <p>2026 年合练收录第一批 1 题、第二批 71 题，另补第 62、68、69 题。2025 年两卷和 2023 年卷各 75 题，2024 年两卷节选 40、60 题。章节练习共 360 题。</p>
    <p>案例为原创模拟卷。论文根据历年主题重新编写要求与提纲，另设变更控制专项。案例与论文的分项权重用于自评。</p>
    <p><a target="_blank" rel="noopener" href="https://github.com/AndyNull/ruankao-architect-practice/blob/main/NOTICE.md">AndyNull 题库和来源说明</a> · <a target="_blank" rel="noopener" href="https://github.com/xmgzxmgz/ruankao-cli">ruankao-cli</a> · <a target="_blank" rel="noopener" href="https://github.com/wujiaming88/awesome-ruankao">awesome-ruankao</a></p>
    <p>来自 awesome-ruankao 的解析、攻略及其改编部分按 <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> 分享。本站补写了 2026 年题目解析，重编了部分计算和英语题。</p>
    <h3>练习计时</h3><p>高级资格综合知识与案例分析连考 240 分钟，综合知识最长 150 分钟。本站分科限时练习按 150、90 和 120 分钟设置，节选和章节按每题 2 分钟。正式考试安排以当次通知和准考证为准。</p>
      <p><a target="_blank" rel="noopener" href="https://www.ruankao.org.cn/">中国计算机技术职业资格网</a> · <a target="_blank" rel="noopener" href="https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202508/t20250827_4184783.html">考试时长说明</a> · <a href="/community/chapters/">章节参考</a> · <a target="_blank" rel="noopener" href="https://m.cnitpm.com/pm2/193564bil7f87d92.html">2026 论文主题参考</a></p>
      <p><a href="media/lucide.LICENSE.txt" target="_blank">Lucide 图标</a> · <a href="media/dm-sans.LICENSE.txt" target="_blank">DM Sans 字体</a></p>
    </div>`,true);
}
function route() {
  if (!rendered) return;
  if (dialog.open) dialog.close();
  leaveExam();
  [page,section] = location.hash.slice(1).split('/');
  page = page || 'home';
  if (!['home','bank','topics','review','history','exam','result','record','archive'].includes(page)) page='home';
  main.className = 'wrap';
  main.removeAttribute('data-record');
  main.removeAttribute('data-paper');
  const drillPaper = drillFrom('drill',get('attempt:drill'));
  if (drillPaper) all.set('drill',drillPaper);
  header();
  const record = ['record','archive'].includes(page) && /^[a-z0-9-]+$/.test(section)?get('record:'+section):null;
  const p = record ? (record.refs ? drillFrom('drill',record):all.get(record.paperId)):all.get(section);
  const position = location.hash.split('/')[2];
  const idx = position===undefined ? undefined:Number(position);
  if (page==='exam' && p && Number.isInteger(idx)) {
    window.history.replaceState(null,'','#exam/'+p.id);
  }
  if (page==='bank') bank();
  else if (page==='topics') knowledge();
  else if (page==='review') review();
  else if (page==='history') learningHistory();
  else if (p && page==='exam') openExam(p,idx);
  else if (p && page==='archive' && record) openExam(p,idx,record);
  else if (p && page==='result' && progress(p)?.finished) result(p,progress(p));
  else if (p && page==='record' && record) result(p,record,true);
  else if (page==='home') home();
  else main.innerHTML = empty('这份记录暂时无法打开','返回首页','home');
  $('footer').innerHTML = `<div class="wrap footer-in"><a href="/community/">高项备考 · 学习社区</a><button class="textbtn" data-act="source">题库与考试说明 ${icon('circle-help')}</button></div>`;
  document.title = page==='home'?homeTitle:(main.querySelector('h1')?.textContent||'学习首页')+' · 高项备考';
  resetPageScroll();
}
function refresh() {
  if (current) renderExam();
  else {
    const scroll = main.scrollTop || window.scrollY;
    route();
    main.scrollTop = scroll;
    window.scrollTo(0,scroll);
  }
}
function resumeCurrent() {
  const a = current.a;
  if (current.record) go('record/'+a.recordId);
  else go('result/'+current.p.id);
}
function toggleMaster(id,restore) {
  set('learn:'+id,restore?null:true);
  set('wrong:'+id,restore?{answer:get('focus:'+id)?.answer||'—'}:null);
  refresh();
  toast(restore?'已移回待复习':'已移入已掌握');
}
const actions = {
  close:()=>dialog.close(),
  search:showSearch,
  source,
  cloud:syncDialog,
  sync:async()=>{await Progress.sync(true);toast(statusNames[Progress.status()]);},
  showcode:(_,button)=>{
    const input=$('myCode');
    input.type=input.type==='password'?'text':'password';
    button.textContent=input.type==='password'?'显示':'隐藏';
  },
  copycode:async()=>{
    const input=$('myCode');
    const type=input.type;
    input.type='text';
    input.select();
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(input.value);
      else if (!document.execCommand('copy')) throw new Error();
      toast('已复制同步码');
      input.type=type;
    } catch { toast('请复制已选中的同步码'); }
  },
  theme:()=>{
    const mode=document.documentElement.dataset.theme==='dark'?'light':'dark';
    localStorage.setItem('itpm.theme',mode);
    document.documentElement.dataset.theme=mode;
    header();
  },
  tab:id=>{homeTab=id;home();},
  kind:id=>go('bank/'+id),
  topic:id=>go('topics/'+id),
  inspect,
  suggest:value=>{$('query').value=value;search(value);$('query').focus();},
  openItem:id=>{
    const {p,q}=items.get(id);
    go('exam/'+p.id+'/'+p.questions.indexOf(q));
  },
  master:id=>toggleMaster(id,false),
  restore:id=>toggleMaster(id,true),
  readTopic:id=>modal('关联知识点',topicCards(topics[Number(id)-1],true),true),
  random:()=>drill('random'),
  drill,
  continueDrill:()=>go('exam/drill'),
  freshDrill:kind=>{set('attempt:drill',null);drill(kind);},
  answer:selectAnswer,
  mode:()=>{
    const {p,a}=current;
    if (totalDone(a) || a.finished) return;
    if (a.timed) {
      current.a=attemptFor(p);
      startedAt=Date.now();
      persistAttempt();
      renderExam();
    } else {
      modal('开始限时练习',`<p>本卷限时 ${a.limit/60} 分钟，可修改选择，交卷后显示解析。关闭页面后继续计时，到时自动交卷。</p><div class="actions end"><button class="outline" data-act="close">取消</button><button class="primary" data-act="timed">开始计时</button></div>`);
    }
  },
  timed:()=>{
    current.a=attemptFor(current.p,true);
    startedAt=Date.now();
    persistAttempt();
    dialog.close();
    renderExam();
  },
  flag:()=>{
    const {p,a}=current;
    const n=p.questions[a.index].n;
    a.flags[n]=!a.flags[n];
    persistAttempt();
    renderExam();
  },
  mark:id=>{
    const on=!get('mark:'+id);
    set('mark:'+id,on?true:null);
    if (dialog.open) inspect(id);
    else renderExam();
    toast(on?'已加入收藏':'已取消收藏');
  },
  note,
  clearNote:()=>{
    const form=$('saveNote');
    form.elements.note.value='';
    form.requestSubmit();
  },
  jump:i=>move(Number(i)),
  next:()=>move(current.a.index+1),
  prev:()=>move(current.a.index-1),
  submit:confirmSubmit,
  finish:()=>submit(false),
  result:resumeCurrent,
  card:()=>modal('跳转试题',answerCard()),
  answers:()=>{
    const {p,a}=current;
    if (a.timed&&!a.finished) return;
    modal('答案速查',`<div class="answer-table">${p.questions.map((q,i)=>`<button class="${a.answers[q.n]?(a.answers[q.n]===q.answer?'ok':'err'):''}" data-act="jump" data-val="${i}"><small>${i+1}</small>${q.answer}</button>`).join('')}</div>`,true);
  },
  retry:()=>{
    const p=all.get(main.dataset.paper);
    if (!p || !progress(p)?.finished) return;
    set('attempt:'+p.id,attemptFor(p));
    go('exam/'+p.id);
  },
  revisit:i=>go('exam/'+main.dataset.paper+'/'+i),
  archiveJump:i=>go('archive/'+main.dataset.record+'/'+i)
};
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-act]');
  if (button) {
    event.preventDefault();
    const action=actions[button.dataset.act];
    if (action) action(button.dataset.val,button);
  } else if (event.target===dialog) {
    const rect=dialog.getBoundingClientRect();
    if (event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) dialog.close();
  }
});
document.addEventListener('change',event=>{
  if(event.target.id==='pickTopic') go('topics/'+event.target.value);
  if(event.target.id==='reviewChapter') go('review/'+event.target.dataset.key+'/'+event.target.value);
});
document.addEventListener('input',event=>{
  const input=event.target;
  if (input.id==='query') search(input.value);
  if (input.dataset.part===undefined || !current || current.a.finished) return;
  const {a,p}=current;
  const q=p.questions[a.index];
  const part=Number(input.dataset.part);
  const answers=a.answers[q.n] || Array(q.parts.length).fill('');
  answers[part]=input.value;
  a.answers[q.n]=answers;
  $('words'+part).textContent=words(input.value)+' 字';
  if (input.value.trim()) markStudy();
  persistAttempt();
  $('answerCard').innerHTML=answerCard();
});
document.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target;
  const data=new FormData(form);
  if (form.id==='saveNote') {
    const id=form.dataset.id;
    const value=data.get('note').trim();
    set('note:'+id,value||null);
    if (dialog.dataset.inspect===id) inspect(id);
    else {dialog.close();refresh();}
    toast(value?'已保存笔记':'笔记已清空');
  }
  if (form.id==='scores') {
    const key=main.dataset.record;
    const id=main.dataset.paper;
    const record=get('record:'+key) || get('attempt:'+id);
    const scores=Object.fromEntries(data);
    const score=Object.values(scores).reduce((n,s)=>n+Number(s),0);
    set('record:'+key,{...record,scores,score});
    const last=get('attempt:'+id);
    if (last?.recordId===key) set('attempt:'+id,{...last,scores,score});
    route();
    toast('已保存自评，共 '+score+' 分');
  }
  if (form.id==='connect') {
    const button=form.querySelector('button');
    button.disabled=true;
    try {
      await Progress.connect(data.get('code'));
      current=null;
      running=false;
      go('home');
    } catch(error) {
      $('syncError').textContent=error.message;
      button.disabled=false;
    }
  }
});
document.addEventListener('keydown',event=>{
  if (!rendered||event.ctrlKey||event.metaKey||event.altKey||event.repeat||dialog.open||event.target.matches('input,textarea,select')) return;
  if (event.key==='/') {event.preventDefault();showSearch();return;}
  if (!current) return;
  if (event.key==='ArrowLeft') move(current.a.index-1);
  if (event.key==='ArrowRight') move(current.a.index+1);
  if (/^[a-dA-D]$/.test(event.key)) selectAnswer(event.key.toUpperCase());
});
dialog.addEventListener('close',()=>{
  if (!dialog.open) {
    delete dialog.dataset.inspect;
    dialog.innerHTML='';
    if (page==='review') refresh();
  }
});
window.addEventListener('study-sync',syncIcon);
window.addEventListener('study-change',()=>{
  if (!rendered||dialog.open) return;
  if (current && !current.record && !current.a.finished) {
    const a=progress(current.p);
    if (!a||a.started!==current.a.started||a.finished||JSON.stringify(a.answers)!==JSON.stringify(current.a.answers)) {
      const id=current.p.id;
      current=null;
      if (a?.finished) go('result/'+id);
      else route();
      toast('已加载另一台设备的进度');
    }
  } else if (!current) refresh();
});
window.addEventListener('hashchange',route);
window.addEventListener('pagehide',()=>{persistAttempt();Progress.sync();});
document.addEventListener('visibilitychange',()=>{
  if (!current||current.a.finished) return;
  if (document.hidden) {
    persistAttempt();
    if (!current.a.timed) running=false;
  } else {
    startedAt=Date.now();
    running=true;
    tick();
  }
});
async function start() {
  document.documentElement.dataset.theme=localStorage.getItem('itpm.theme')||'light';
  const sync = Progress.sync(true);
  const read = async name=>{
    const response=await fetch('data/'+name+'.json');
    if (!response.ok) throw new Error('题库载入失败');
    return response.json();
  };
  const [papers,writing,knowledge]=await Promise.all(['papers','writing','topics'].map(read));
  topics=knowledge;
  catalog=[...papers,...writing];
  for (const p of catalog) {
    all.set(p.id,p);
    for (const q of p.questions) {
      const id=questionKey(p,q);
      items.set(id,{p,q});
      searchHits.push({id,content:[p.title,q.title,q.stem,...Object.values(q.options||{}),q.analysis].join(' ').toLowerCase()});
    }
  }
  if (list('attempt').length) await Promise.race([sync,new Promise(resolve=>setTimeout(resolve,1000))]);
  rendered=true;
  route();
  setInterval(tick,1000);
  setInterval(()=>{if(running&&!document.hidden&&current&&!current.a.finished&&totalDone(current.a))persistAttempt();},30000);
}
start().catch(error=>{
  console.error(error);
  main.innerHTML='<div class="empty"><h2>题库加载失败</h2><a class="outline" href="/">重新加载</a></div>';
});
