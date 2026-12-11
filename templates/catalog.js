const byId = id => document.getElementById(id);
const state = () => new URLSearchParams(location.hash.slice(1));
const languages = ['', 'Python', 'Java', 'Kotlin'];
const tabs = {reference: 'Справочный материал', tasks: 'Задания'};
let revision = 0;

function route(params, changes = {}) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return '#' + next.toString();
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href, className) {
  const node = element('a', text, className);
  node.href = href;
  return node;
}

function metadata(row) {
  const group = element('div', undefined, 'meta');
  group.append(element('span', row.lang, 'tag ' + row.lang), element('span', row.category, 'mono'));
  return group;
}

function disclosure(label, text) {
  const node = element('details');
  node.append(element('summary', label), element('p', text));
  return node;
}

function codeBlock(text) {
  const block = element('pre');
  block.append(element('code', text));
  return block;
}

async function load(url) {
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw Error('Ошибка загрузки');
  return response.json();
}

async function findRows(params, view) {
  if (!offline) return load('/api/articles?' + params);
  const lang = params.get('lang');
  const category = params.get('category');
  const words = (params.get('q') || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  return offline.filter(row => {
    if (lang && lang !== row.lang || category && category !== row.category) return false;
    const text = searchFields[view].map(key => row[key]).join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
}

function showReader(row, params, tasks) {
  const reader = byId('reader');
  const backLabel = tasks ? 'К списку заданий' : 'К списку материалов';
  reader.replaceChildren(link(backLabel, route(params, {id: null}), 'back'));
  if (!row) {
    reader.append(element('h1', tasks ? 'Задание не найдено' : 'Статья не найдена'));
    return;
  }
  const title = tasks ? row.task_title : row.title;
  document.title = title + ' · ' + row.lang + ' · Атлас кода';
  reader.append(metadata(row), element('h1', title));
  if (tasks) {
    reader.append(
      element('p', row.task_prompt, 'lead'), element('h2', 'Исходный код'), codeBlock(row.task_code),
      disclosure('Подсказка', row.task_hint), disclosure('Посмотреть ответ', row.task_answer),
      link('К теме «' + row.title + '»', route(params, {view: null, q: null}), 'related')
    );
  } else {
    reader.append(
      element('p', row.lead, 'lead'), element('p', row.note, 'explanation'),
      element('h2', 'Пример кода'), codeBlock(row.code),
      element('h2', 'Вывод программы'), codeBlock(row.output),
      link('Официальная документация ' + row.lang, row.source, 'source'),
      link('Решить задание по теме', route(params, {view: 'tasks', q: null}), 'related')
    );
  }
  reader.focus({preventScroll: true});
  reader.scrollIntoView({block: 'start'});
}

function showCards(rows, params, tasks) {
  byId('count').textContent = (tasks ? 'Заданий' : 'Материалов') + ' в подборке: ' + rows.length;
  const cards = byId('cards');
  cards.replaceChildren();
  for (const row of rows) {
    const card = link('', route(params, {id: row.id}), 'card');
    card.append(metadata(row), element('h3', tasks ? row.task_title : row.title),
      element('p', tasks ? row.task_prompt : row.lead));
    cards.append(card);
  }
  if (!rows.length) {
    const empty = element('div', undefined, 'card empty');
    empty.append(element('h3', 'Совпадений нет'), element('p', 'Попробуйте другой запрос или снимите фильтры.'),
      link('Сбросить поиск и фильтры', route(params, {q: null, lang: null, category: null})));
    cards.append(empty);
  }
}

for (const language of languages) {
  const button = element('button', language || 'Все языки');
  button.dataset.lang = language;
  button.onclick = () => { location.hash = route(state(), {id: null, lang: language}); };
  byId('langs').append(button);
}

async function render() {
  const ticket = ++revision;
  const params = state();
  const id = params.get('id');
  const tasks = params.get('view') === 'tasks';
  const view = tasks ? 'tasks' : 'reference';
  byId('catalog').hidden = Boolean(id);
  byId('reader').hidden = !id;
  byId('hero').hidden = Boolean(id);
  for (const key of Object.keys(tabs)) {
    const tab = byId('tab-' + key);
    tab.href = route(params, {view: key === 'tasks' ? key : null, id: null});
    if (key === view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  for (const button of byId('langs').children) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === (params.get('lang') || '')));
  }
  byId('category').value = params.get('category') || '';
  byId('section-title').textContent = tabs[view];
  const query = byId('query');
  query.value = params.get('q') || '';
  query.setAttribute('aria-label', tasks ? 'Поиск по заданиям' : 'Поиск по материалам');
  query.placeholder = tasks ? 'Тема задания или фрагмент кода' : 'Например, типы данных';
  document.title = tabs[view] + ' · Атлас кода';
  try {
    if (id) {
      const row = offline ? offline.find(x => x.id === id) : await load('/api/articles/' + encodeURIComponent(id));
      if (ticket === revision) showReader(row, params, tasks);
    } else {
      const rows = await findRows(params, view);
      if (ticket === revision) showCards(rows, params, tasks);
    }
  } catch {
    if (ticket === revision) {
      byId(id ? 'reader' : 'cards').textContent = 'Не удалось загрузить материалы. Обновите страницу.';
      byId('count').textContent = '';
    }
  }
}

function search() {
  const target = route(state(), {q: byId('query').value, id: null});
  if (target !== location.hash) history.replaceState(null, '', target);
  render();
}
document.querySelector('.search').onsubmit = event => { event.preventDefault(); search(); };
byId('query').addEventListener('input', search);
byId('category').onchange = event => { location.hash = route(state(), {id: null, category: event.target.value}); };
window.addEventListener('hashchange', render);
render();
