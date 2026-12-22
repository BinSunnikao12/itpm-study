'use strict';

const dialog = document.getElementById('postDialog');
const root = document.documentElement;
root.dataset.theme = localStorage.getItem('itpm.theme') || 'light';
document.getElementById('theme').onclick = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('itpm.theme', root.dataset.theme);
};

const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
const authorKey = localStorage.getItem('forum.key') || randomKey();
localStorage.setItem('forum.key', authorKey);
const messages = {
  'invalid-topic': '标题需 6 至 100 字，正文需 20 至 8000 字。',
  'invalid-reply': '请填写 2 至 4000 字的回复。',
  'topic-not-found': '讨论已被移除，请返回社区查看。',
  author: '请使用 1 至 32 字的个人昵称。',
  links: '请去掉网址或同步码，保留学习内容。',
  slow: '操作太频繁，请稍后重试。',
  owner: '只有发布者可以删除这条内容。',
  'has-replies': '已有其他回复，暂时无法删除主题。',
};
const topicUrl = slug => '/api/community/topic' + (slug ? '/' + encodeURIComponent(slug) + '/replies' : '');
async function request(url, method, data) {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Post-Key': authorKey },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(messages[result.error] || '操作失败，请稍后重试。');
  return result;
}

document.querySelector('[data-new]').onclick = () => {
  dialog.showModal();
  dialog.querySelector('input[name=title]').focus();
};
document.querySelector('[data-close]').onclick = () => dialog.close();
for (const form of document.querySelectorAll('.post-form')) {
  const slug = form.dataset.topic;
  const error = form.querySelector('[role=alert]');
  const submit = form.querySelector('button');
  const author = form.elements.namedItem('author');
  author.value = localStorage.getItem('forum.name') || '';
  let operation = randomKey();
  form.oninput = () => {
    error.textContent = '';
    operation = randomKey();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    submit.disabled = true;
    error.textContent = '';
    try {
      const result = await request(topicUrl(slug), 'POST', { ...data, operation });
      const item = result.topic || result.reply;
      localStorage.setItem('forum.mine.' + item.id, '1');
      localStorage.setItem('forum.name', data.author.trim());
      form.reset();
      if (result.topic) {
        dialog.close();
        location.assign(result.topic.url);
      } else {
        history.replaceState(null, '', '#reply-' + item.id);
        location.reload();
      }
    } catch (err) {
      error.textContent = err.name === 'Error' ? err.message : '网络连接中断，内容已保留，请重试。';
      submit.disabled = false;
    }
  };
}
const replyForm = document.querySelector('#discussion .post-form');
for (const button of document.querySelectorAll('[data-remove]')) {
  const id = button.dataset.remove;
  if (!localStorage.getItem('forum.mine.' + id)) continue;
  button.hidden = false;
  button.onclick = async () => {
    if (!confirm('确认删除自己发布的这条内容？')) return;
    const post = button.hasAttribute('data-post');
    const url = topicUrl(replyForm.dataset.topic);
    try {
      await request(post ? url.replace(/\/replies$/, '') : url, 'DELETE', { id });
      localStorage.removeItem('forum.mine.' + id);
      if (post) location.replace('/community/discussions/');
      else location.reload();
    } catch (error) {
      alert(error.message);
    }
  };
}
const selected = document.querySelector('.directory [aria-current]');
if (selected)
  selected.parentElement.scrollLeft =
    selected.offsetLeft - (selected.parentElement.clientWidth - selected.clientWidth) / 2;
