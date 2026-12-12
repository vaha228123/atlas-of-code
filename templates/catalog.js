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

function materialTable(tableData) {
  const table = element('table', undefined, 'reference-table');
  const caption = element('caption', tableData.caption);
  const head = element('thead');
  const headerRow = element('tr');
  for (const heading of tableData.headers) headerRow.append(element('th', heading));
  head.append(headerRow);
  const body = element('tbody');
  for (const values of tableData.rows) {
    const row = element('tr');
    for (const value of values) row.append(element('td', value));
    body.append(row);
  }
  table.append(caption, head, body);
  return table;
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
    if (view === 'tasks' && !row.task_prompt) return false;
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
      element('p', 'Выполняйте задания по порядку в своей среде разработки. Каждый следующий уровень требует больше самостоятельных действий.', 'lead'),
      element('h2', 'Подготовка'), element('p', row.task_guidance)
    );
    for (const [index, assignment] of row.assignments.entries()) {
      const section = element('section', undefined, 'assignment');
      section.append(
        element('p', assignment.level, 'difficulty'),
        element('h2', 'Задание ' + (index + 1) + '. ' + assignment.title),
        element('p', assignment.prompt),
        element('h3', 'Пример входных данных'), codeBlock(assignment.input),
        element('h3', 'Пример результата'), codeBlock(assignment.output),
        element('h3', 'Как оформить решение'), element('p', assignment.requirements),
        element('h3', 'Дополнительные проверки'), element('p', assignment.checks)
      );
      reader.append(section);
    }
    reader.append(
      link('К теме «' + row.title + '»', route(params, {view: 'reference', q: null}), 'related')
    );
  } else {
    reader.append(
      element('p', row.lead, 'lead'),
      element('h2', row.overview_title),
      element('p', row.overview, 'overview'),
      element('p', row.note, 'explanation')
    );
    for (const section of row.sections || []) {
      reader.append(element('h2', section.title), element('p', section.text, 'overview'));
    }
    if (row.table) reader.append(materialTable(row.table));
    reader.append(
      element('h2', 'Пример кода'), codeBlock(row.code),
      element('h2', 'Вывод программы'), codeBlock(row.output),
      element('h2', 'Разбор кода'), element('p', row.walkthrough, 'walkthrough'),
    );
    if (row.extra_code) {
      reader.append(element('h2', 'Дополнительный пример'), codeBlock(row.extra_code),
        element('h3', 'Результат'), codeBlock(row.extra_output));
    }
    reader.append(
      link('Официальная документация ' + row.lang, row.source, 'source'),
      link('Три задания по теме',
        route(params, {view: 'tasks', id: row.id, category: null, q: null}), 'related')
    );
  }
  reader.focus({preventScroll: true});
  reader.scrollIntoView({block: 'start'});
}

function showCards(rows, params, tasks) {
  const total = tasks ? rows.reduce((sum, row) => sum + row.assignments.length, 0) : rows.length;
  byId('count').textContent = tasks ? 'Тем: ' + rows.length + ' · Заданий: ' + total : 'Материалов в подборке: ' + total;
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
  byId('reader').replaceChildren();
  byId('cards').replaceChildren();
  byId('count').textContent = id ? '' : 'Загружаем подборку…';
  byId('catalog').hidden = Boolean(id);
  byId('reader').hidden = !id;
  byId('hero').hidden = Boolean(id);
  for (const key of Object.keys(tabs)) {
    const tab = byId('tab-' + key);
    tab.href = route(params, {view: key, id: null, q: key === view ? params.get('q') : null});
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
