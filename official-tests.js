/*
 * Офіційні тести УЦОЯО: плеєр для сторінки НМТ.
 * Дані: content/official-tests-bank.json
 * Матеріали належать УЦОЯО; використовуються некомерційно для навчання дітей
 * з посиланням на правовласника.
 */
(() => {
  const root = document.getElementById('officialTestApp');
  if (!root) return;

  const pickEl = root.querySelector('#officialTestPick');
  const bodyEl = root.querySelector('#officialTestBody');
  const state = { bank: null, test: null, index: 0, picked: null, answered: false, score: 0, correct: 0 };

  const SUBJECT_NAMES = { history: 'Історія України', geography: 'Географія' };

  const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  const bestKey = (test) => 'officialNmtBest:' + test.id;
  const getBest = (test) => {
    try { return Number(localStorage.getItem(bestKey(test))) || 0; } catch (e) { return 0; }
  };
  const setBest = (test, value) => {
    try { if (value > getBest(test)) localStorage.setItem(bestKey(test), String(value)); } catch (e) {}
  };

  function attribution(test) {
    const link = test.sourceUrl
      ? `<a href="${esc(test.sourceUrl)}" target="_blank" rel="noopener noreferrer">офіційна сторінка УЦОЯО</a>`
      : 'УЦОЯО';
    return `<p class="official-player-credit">Матеріали належать <strong>УЦОЯО</strong> · ${link} · некомерційне використання для навчання</p>`;
  }

  function renderPicker() {
    const tests = state.bank.tests || [];
    const subjects = [...new Set(tests.map((t) => t.subject))];
    pickEl.innerHTML = subjects.map((subject) => {
      const years = tests.filter((t) => t.subject === subject).sort((a, b) => b.year - a.year);
      return `<div class="official-pick-row">
        <b>${esc(SUBJECT_NAMES[subject] || subject)}</b>
        ${years.map((t) => `<button type="button" data-test="${esc(t.id)}" class="${state.test && state.test.id === t.id ? 'is-active' : ''}">${esc(t.label || t.year)}</button>`).join('')}
      </div>`;
    }).join('');
    pickEl.onclick = (event) => {
      const button = event.target.closest('[data-test]');
      if (!button) return;
      const test = tests.find((t) => t.id === button.dataset.test);
      if (test) startTest(test);
    };
  }

  function startTest(test) {
    state.test = test;
    state.index = 0;
    state.picked = null;
    state.answered = false;
    state.score = 0;
    state.correct = 0;
    renderPicker();
    renderQuestion();
  }

  function renderQuestion() {
    const test = state.test;
    const questions = test.questions || [];
    const question = questions[state.index];
    if (!question) return renderFinish();

    const total = questions.length;
    const progress = Math.round(((state.index + 1) / total) * 100);
    const options = (question.options || []).map((option) => {
      let cls = 'official-option';
      if (state.answered) {
        if (option.label === question.answer) cls += ' is-correct';
        else if (option.label === state.picked) cls += ' is-wrong';
        cls += ' is-locked';
      }
      return `<button type="button" class="${cls}" data-option="${esc(option.label)}" ${state.answered ? 'disabled' : ''}>
        <span class="official-option-letter">${esc(option.label)}</span>
        <span class="official-option-text">${esc(option.text)}</span>
      </button>`;
    }).join('');

    const context = question.context ? `<blockquote class="official-context">${esc(question.context)}</blockquote>` : '';
    const images = (question.images || [])
      .map((src) => `<img class="official-question-image" src="${esc(src)}" alt="Ілюстрація до завдання" loading="lazy" decoding="async">`)
      .join('');

    bodyEl.innerHTML = `
      <div class="official-player-top">
        <span class="official-player-count">Питання ${state.index + 1} з ${total}</span>
        <span class="official-player-score">Правильно: ${state.correct}</span>
      </div>
      <div class="official-player-progress"><i style="width:${progress}%"></i></div>
      ${context}
      <div class="official-question">${esc(question.text)}</div>
      ${images}
      <div class="official-options">${options}</div>
      <div class="official-player-feedback" id="officialFeedback" hidden></div>
      <div class="official-player-actions">
        <button type="button" class="official-next" id="officialNext" ${state.answered ? '' : 'disabled'}>
          ${state.index + 1 === total ? 'Завершити' : 'Далі'}
        </button>
      </div>
      ${attribution(test)}`;

    bodyEl.querySelectorAll('[data-option]').forEach((button) => {
      button.addEventListener('click', () => answer(button.dataset.option));
    });
    bodyEl.querySelector('#officialNext').addEventListener('click', () => {
      if (!state.answered) return;
      state.index += 1;
      state.picked = null;
      state.answered = false;
      renderQuestion();
    });
  }

  function answer(label) {
    if (state.answered) return;
    const question = state.test.questions[state.index];
    state.answered = true;
    state.picked = label;
    const correct = label === question.answer;
    if (correct) state.correct += 1;
    state.score = state.correct;
    renderQuestion();
    const feedback = bodyEl.querySelector('#officialFeedback');
    if (feedback) {
      feedback.hidden = false;
      feedback.className = 'official-player-feedback ' + (correct ? 'is-correct' : 'is-wrong');
      feedback.innerHTML = correct
        ? '<i class="ph ph-check-circle" aria-hidden="true"></i> Правильно!'
        : `<i class="ph ph-x-circle" aria-hidden="true"></i> Неправильно. Правильна відповідь: <strong>${esc(question.answer)}</strong>`;
    }
  }

  async function renderFinish() {
    const total = (state.test.questions || []).length;
    const percent = total ? Math.round((state.correct / total) * 100) : 0;
    setBest(state.test, state.correct);
    const best = getBest(state.test);

    // Зараховуємо бали через наявну систему порталу (та сама, що й для тестів на сторінках).
    let syncNote = '';
    const award = state.test.subject === 'history' ? window.awardHistoryQuizScore : window.awardGeographyQuizScore;
    if (state.correct > 0 && typeof award === 'function') {
      try {
        const saved = await award('official_' + state.test.id, state.correct);
        syncNote = saved
          ? '<i class="ph ph-check-circle" aria-hidden="true"></i> Бали зараховано до вашого профілю.'
          : '<i class="ph ph-clock" aria-hidden="true"></i> Бали збережено в черзі: зарахуються після входу через Google.';
      } catch (error) {
        console.error('Official test score:', error);
        syncNote = '<i class="ph ph-warning" aria-hidden="true"></i> Не вдалося зберегти бали. Спробуйте ще раз.';
      }
    } else if (state.correct === 0) {
      syncNote = 'Балів за цю спробу немає.';
    }
    if (state.correct > 0) {
      const mirrorKey = state.test.subject === 'history' ? 'total_history_points' : 'total_geography_points';
      try {
        localStorage.setItem(mirrorKey, String((Number(localStorage.getItem(mirrorKey)) || 0) + state.correct));
      } catch (error) {}
      window.dispatchEvent(new CustomEvent('portalScoreChanged'));
    }

    bodyEl.innerHTML = `
      <div class="official-player-finish">
        <i class="ph ph-flag-checkered" aria-hidden="true"></i>
        <h4>Тест завершено</h4>
        <p class="official-finish-score">${state.correct} / ${total}</p>
        <p>${percent}% правильних · найкращий результат: ${best}</p>
        ${syncNote ? `<p class="official-finish-sync">${syncNote}</p>` : ''}
        <div class="official-finish-actions">
          <button type="button" class="official-next" id="officialAgain">Пройти ще раз</button>
          <a class="official-pdf" href="${esc(state.test.pdf || '#')}" target="_blank" rel="noopener">Відкрити офіційний PDF</a>
        </div>
      </div>
      ${attribution(state.test)}`;
    bodyEl.querySelector('#officialAgain').addEventListener('click', () => startTest(state.test));
  }

  async function load() {
    try {
      const response = await fetch('content/official-tests-bank.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      state.bank = await response.json();
    } catch (error) {
      bodyEl.innerHTML = '<p class="official-player-empty"><i class="ph ph-hourglass" aria-hidden="true"></i> Офіційні тести з’являться тут після імпорту PDF-архіву УЦОЯО.</p>';
      return;
    }
    const tests = state.bank.tests || [];
    if (!tests.length) {
      bodyEl.innerHTML = '<p class="official-player-empty">Тестові завдання ще не імпортовано.</p>';
      return;
    }
    renderPicker();
    startTest(tests[0]);
  }

  load();
})();
