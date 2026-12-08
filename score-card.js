/*
 * Жива шкала НМТ: заповнює кільце й смуги реальними балами учня
 * (localStorage, який синхронізується з Firebase через portal-score).
 */
(() => {
  const ring = document.querySelector('.nmt-score-ring');
  const value = document.getElementById('nmtRingValue');
  const caption = document.getElementById('nmtRingCaption');
  const historyPoints = document.getElementById('nmtHistoryPoints');
  const geographyPoints = document.getElementById('nmtGeographyPoints');
  const historyBar = document.getElementById('nmtHistoryBar');
  const geographyBar = document.getElementById('nmtGeographyBar');
  if (!ring || !value) return;

  const MAX = 200;
  const read = (key) => Math.max(0, Number(localStorage.getItem(key)) || 0);

  function render() {
    const history = read('total_history_points');
    const geography = read('total_geography_points');
    const total = history + geography;
    const shown = Math.min(MAX, total);
    const percent = Math.min(100, (shown / MAX) * 100);

    ring.style.setProperty('--nmt-p', percent.toFixed(1));
    value.textContent = String(shown);
    if (caption) caption.textContent = total > MAX ? `з 200 · усього ${total}` : 'з 200 балів';
    if (historyPoints) historyPoints.textContent = `${history} балів`;
    if (geographyPoints) geographyPoints.textContent = `${geography} балів`;
    if (historyBar) historyBar.style.width = Math.min(100, (history / MAX) * 100).toFixed(1) + '%';
    if (geographyBar) geographyBar.style.width = Math.min(100, (geography / MAX) * 100).toFixed(1) + '%';
  }

  render();
  window.addEventListener('storage', render);
  for (const event of ['historyScoreChanged', 'geographyScoreChanged', 'portalScoreChanged', 'nmtScoreChanged']) {
    window.addEventListener(event, render);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  window.addEventListener('focus', render);
})();
