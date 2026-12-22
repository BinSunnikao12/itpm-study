(() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const formatDate = value => new Date(value).toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'});
  const endpoint = path => '/api/community' + path;
  const byId = id => document.getElementById(id);
  async function getJson(path) {
    const response = await fetch(endpoint(path), {headers:{Accept:'application/json'}});
    if (!response.ok) throw new Error('内容暂时无法加载');
    return response.json();
  }
  function replyHtml(reply) {
    return '<div class="reply"><div class="reply-head"><b>'+esc(reply.author || '学习者')+'</b><span>'+formatDate(reply.createdAt)+'</span></div><p>'+esc(reply.body)+'</p></div>';
  }
  function discussion(topic) {
    const root = byId('discussion');
    if (!root) return;
    root.innerHTML = '<div class="discussion-toolbar"><div><h2>讨论区</h2><p class="section-heading p">围绕这个考点分享解题思路和复习经验。</p></div><button class="button outline" id="replyToggle">参与讨论</button></div><form class="discussion-form" id="replyForm"><input name="author" maxlength="32" placeholder="你的昵称" required><textarea name="body" maxlength="4000" placeholder="写下你的思路、疑问或补充..." required></textarea><div><button class="button primary">发布回复</button></div></form><div id="replyList">'+(topic.replies?.length ? topic.replies.map(replyHtml).join('') : '<div class="empty">还没有回复，欢迎成为第一个参与者。</div>')+'</div>';
    byId('replyToggle').onclick = () => byId('replyForm').classList.toggle('open');
    byId('replyForm').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        const response = await fetch(endpoint('/topic/'+encodeURIComponent(topic.slug)+'/replies'), {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '发布失败');
        topic.replies = [...(topic.replies || []), result.reply];
        discussion(topic);
      } catch (error) {
        alert(error.message);
        button.disabled = false;
      }
    };
  }
  async function loadTopics() {
    const target = byId('topicList');
    if (!target) return;
    try {
      const query = byId('topicSearch')?.value.trim();
      const data = await getJson('/topics'+(query ? '?q='+encodeURIComponent(query) : ''));
      target.innerHTML = data.topics.length ? data.topics.map(topic => '<a class="topic-card" href="/community/topic/'+encodeURIComponent(topic.slug)+'.html"><span class="tag">'+esc(topic.category)+'</span><h3>'+esc(topic.title)+'</h3><p>'+esc(topic.summary)+'</p><div class="topic-meta"><span>'+esc(topic.author)+'</span><span>'+formatDate(topic.createdAt)+'</span><span>'+topic.replies+' 条回复</span></div></a>').join('') : '<div class="empty">没有匹配的讨论。</div>';
    } catch (error) {
      target.innerHTML = '<div class="empty">'+esc(error.message)+'</div>';
    }
  }
  async function loadTopic() {
    const slug = document.body.dataset.topic;
    const topicSlug = ({'cost-schedule':'evm-and-critical-path','case-essay':'case-analysis-and-essay','study-plan':'study-plan-and-wrong-book','knowledge-map':'study-plan-and-wrong-book'})[slug] || slug;
    if (!topicSlug) return;
    try {
      const data = await getJson('/topic/'+encodeURIComponent(topicSlug));
      const title = byId('topicTitle');
      if (title) title.textContent = data.topic.title;
      const summary = byId('topicSummary');
      if (summary) summary.textContent = data.topic.summary;
      const body = byId('topicBody');
      if (body) body.textContent = data.topic.body;
      discussion({...data.topic,replies:data.replies});
    } catch (error) {
      const root = byId('discussion');
      if (root) root.innerHTML = '<div class="empty">'+esc(error.message)+'</div>';
    }
  }
  const search = byId('topicSearch');
  const searchButton = byId('topicSearchButton');
  if (search && searchButton) {
    searchButton.onclick = loadTopics;
    search.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); loadTopics(); } };
  }
  loadTopics();
  loadTopic();
})();
