/*
 * Методична карта: фільтрований довідник методів для вчителя.
 * Дані - нижче, рендер - у #methodologyMap.
 */
(() => {
  const root = document.getElementById('methodologyMap');
  if (!root) return;

  const filtersEl = root.querySelector('#methodologyMapFilters');
  const gridEl = root.querySelector('#methodologyMapGrid');
  const countEl = root.querySelector('#methodologyMapCount');

  const STAGES = [
    { id: 'all', label: 'Усі', icon: 'ph-squares-four' },
    { id: 'motivation', label: 'Мотивація', icon: 'ph-lightbulb' },
    { id: 'explanation', label: 'Пояснення', icon: 'ph-chalkboard' },
    { id: 'practice', label: 'Практика', icon: 'ph-pencil-simple' },
    { id: 'reflection', label: 'Рефлексія', icon: 'ph-arrows-clockwise' },
    { id: 'assessment', label: 'Оцінювання', icon: 'ph-check-circle' }
  ];

  const METHODS = [
    { name: 'Хвилинка-цікавинка', stage: 'motivation', grades: '5-11', minutes: 5, format: 'Усно', desc: 'Несподіваний факт, артефакт або дата на початку уроку, що одразу ставить запитання.' },
    { name: 'Проблемне питання', stage: 'motivation', grades: '6-11', minutes: 5, format: 'Усно', desc: 'Одне спірне питання, на яке клас шукатиме відповідь протягом уроку.' },
    { name: 'Знаю - хочу знати - дізнався', stage: 'motivation', grades: '5-11', minutes: 7, format: 'Таблиця', desc: 'Учні фіксують, що вже знають, що хочуть дізнатися, і що з’ясували наприкінці.' },
    { name: 'Мозковий штурм', stage: 'motivation', grades: '5-11', minutes: 6, format: 'Група', desc: 'Швидкий збір ідей з теми без оцінювання, далі - групування й вибір головних.' },
    { name: 'Скелет-схема', stage: 'explanation', grades: '6-11', minutes: 12, format: 'Дошка / конспект', desc: 'Структурний конспект теми у вигляді схеми: причина - подія - наслідок.' },
    { name: 'Робота з джерелом', stage: 'explanation', grades: '7-11', minutes: 15, format: 'Текст', desc: 'Читання фрагмента документа за питаннями: хто, коли, навіщо, кому вигідно.' },
    { name: 'Хронологічний ланцюжок', stage: 'practice', grades: '6-11', minutes: 10, format: 'Картки', desc: 'Учні складають події у правильному порядку й обґрунтовують кожен крок.' },
    { name: 'Картографічна лабораторія', stage: 'practice', grades: '6-11', minutes: 15, format: 'Карта', desc: 'Робота з контурною картою: позначити об’єкти, кордони, шляхи, напрямки.' },
    { name: 'Кейс-метод', stage: 'practice', grades: '8-11', minutes: 18, format: 'Групи', desc: 'Розбір історичної або географічної ситуації: факти, рішення, наслідки.' },
    { name: 'Суд історії', stage: 'practice', grades: '9-11', minutes: 20, format: 'Рольова гра', desc: 'Дебати з ролями: сторона захисту, звинувачення, свідки, судді.' },
    { name: 'Сінквейн', stage: 'reflection', grades: '5-11', minutes: 7, format: 'Письмо', desc: 'П’ять рядків за темою: поняття, 2 прикметники, 3 дієслова, фраза, висновок.' },
    { name: 'Рефлексивна мішень', stage: 'reflection', grades: '5-11', minutes: 5, format: 'Індивідуально', desc: 'Оцінювання за секторами: «зрозумів», «було цікаво», «важко», «хочу ще».' },
    { name: 'Тест-навігатор', stage: 'assessment', grades: '7-11', minutes: 12, format: 'Онлайн', desc: 'Короткий тест формату НМТ з миттєвою перевіркою й поясненням відповідей.' },
    { name: 'Взаємоперевірка за ключем', stage: 'assessment', grades: '6-11', minutes: 10, format: 'Пара', desc: 'Учні обмінюються роботами, перевіряють за ключем і пояснюють помилки одне одному.' }
  ];

  const state = { stage: 'all' };

  const stageMeta = (id) => STAGES.find((s) => s.id === id) || STAGES[0];

  function renderFilters() {
    filtersEl.innerHTML = STAGES.map((stage) => {
      const count = stage.id === 'all' ? METHODS.length : METHODS.filter((m) => m.stage === stage.id).length;
      return `<button type="button" class="method-chip ${state.stage === stage.id ? 'is-active' : ''}" data-stage="${stage.id}">
        <i class="ph ${stage.icon}" aria-hidden="true"></i>
        <span>${stage.label}</span>
        <b>${count}</b>
      </button>`;
    }).join('');
    filtersEl.querySelectorAll('[data-stage]').forEach((button) => {
      button.addEventListener('click', () => {
        state.stage = button.dataset.stage;
        renderFilters();
        renderGrid();
      });
    });
  }

  function renderGrid() {
    const items = state.stage === 'all' ? METHODS : METHODS.filter((m) => m.stage === state.stage);
    gridEl.innerHTML = items.map((method) => {
      const stage = stageMeta(method.stage);
      return `<article class="method-card" data-stage="${method.stage}">
        <div class="method-card-top">
          <span class="method-stage"><i class="ph ${stage.icon}" aria-hidden="true"></i> ${stage.label}</span>
          <span class="method-minutes"><i class="ph ph-clock" aria-hidden="true"></i> ${method.minutes} хв</span>
        </div>
        <h3>${method.name}</h3>
        <p>${method.desc}</p>
        <div class="method-meta">
          <span><i class="ph ph-student" aria-hidden="true"></i> ${method.grades} кл.</span>
          <span><i class="ph ph-users-three" aria-hidden="true"></i> ${method.format}</span>
        </div>
      </article>`;
    }).join('');
    countEl.textContent = `Показано ${items.length} з ${METHODS.length} методик`;
  }

  renderFilters();
  renderGrid();
})();
