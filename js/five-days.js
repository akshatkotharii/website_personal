const notebook = document.querySelector('.field-notebook');
notebook.classList.add('enhanced');
document.addEventListener('DOMContentLoaded', () => {
  const widget = document.querySelector('body > .newsletter-widget');
  if (widget) document.querySelector('#article-newsletter').append(widget);
});

const chapterSelect = document.querySelector('#chapter-select');
const chapterLinks = [...document.querySelectorAll('.chapter-links a')];
const chapters = [...chapterSelect.options].map(option => document.getElementById(option.value));
chapterSelect.parentElement.hidden = false;
chapterSelect.addEventListener('change', () => {
  window.location.hash = chapterSelect.value;
  const heading = document.querySelector('#' + chapterSelect.value + ' h2');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
});

let navigationFrame = 0;
function syncChapter() {
  cancelAnimationFrame(navigationFrame);
  navigationFrame = requestAnimationFrame(() => {
    const navBottom = document.querySelector('.chapter-nav').getBoundingClientRect().bottom;
    const current = chapters.findLast(chapter => chapter.getBoundingClientRect().top <= navBottom + 90);
    const activeId = current?.id || chapters[0].id;
    chapterSelect.value = activeId;
    chapterLinks.forEach(link => {
      if (link.hash === '#' + activeId) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  });
}
window.addEventListener('scroll', syncChapter, { passive: true });
window.addEventListener('resize', syncChapter);
syncChapter();

document.querySelectorAll('[data-choice]').forEach(panel => {
  const buttons = [...panel.querySelectorAll('[data-option]')];
  const responses = [...panel.querySelectorAll('.choice-responses > p')];
  function selectChoice(index) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    responses.forEach((response, i) => { response.hidden = i !== index; });
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => selectChoice(i)));
  selectChoice(0);
  panel.querySelector('.choice-buttons').hidden = false;
});

const growthChart = document.querySelector('#growth-chart');
const startingArr = growthChart.querySelector('input');
const arrError = growthChart.querySelector('#arr-error');
const multipliers = [1, 3, 3, 2, 2, 2];
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const dots = [...growthChart.querySelectorAll('circle')];
const rows = [...growthChart.querySelectorAll('tbody tr')];
const ticks = [...growthChart.querySelectorAll('svg text')].slice(0, 5);
function updateGrowth() {
  const start = startingArr.valueAsNumber;
  if (!Number.isFinite(start) || start < 0.1 || start > 100) {
    arrError.textContent = 'Enter a starting ARR between 0.1 and 100 crore.';
    startingArr.setAttribute('aria-invalid', 'true');
    return;
  }
  arrError.textContent = '';
  startingArr.removeAttribute('aria-invalid');
  let arr = start;
  const maximum = Math.ceil(start * 72 / 4) * 4;
  const points = dots.map((dot, index) => {
    arr *= multipliers[index];
    const y = 204 - arr * 174 / maximum;
    const label = rows[index].cells[0].textContent;
    const value = number.format(arr);
    const multiplier = index ? ' · ×' + multipliers[index] : '';
    const description = label + ': ₹' + value + ' crore' + multiplier;
    dot.setAttribute('cy', y);
    dot.setAttribute('aria-label', description);
    dot.querySelector('title').textContent = description;
    rows[index].cells[1].textContent = value;
    return dot.getAttribute('cx') + ',' + y;
  });
  ticks.forEach((tick, index) => { tick.textContent = number.format(maximum * index / 4); });
  growthChart.querySelector('polyline').setAttribute('points', points.join(' '));
  growthChart.dispatchEvent(new Event('chartupdated'));
}
growthChart.querySelector('[data-arr-entry]').hidden = false;
startingArr.addEventListener('input', updateGrowth);
updateGrowth();


function enableChartScrubber(figure, formatPoint) {
  const chart = figure.querySelector('.chart');
  const controls = figure.querySelector('[data-chart-controls]');
  const slider = controls.querySelector('[data-chart-slider]');
  const prev = controls.querySelector('[data-chart-prev]');
  const next = controls.querySelector('[data-chart-next]');
  const readout = controls.querySelector('[data-chart-readout]');
  const points = [...chart.querySelectorAll('circle')];
  const guide = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  guide.setAttribute('class', 'chart-guide');
  guide.setAttribute('y1', '30');
  guide.setAttribute('y2', '204');
  chart.insertBefore(guide, points[0]);
  slider.max = points.length - 1;

  function selectPoint(index) {
    const x = points[index].getAttribute('cx');
    guide.setAttribute('x1', x);
    guide.setAttribute('x2', x);
    points.forEach((point, i) => point.classList.toggle('is-selected', i === index));
    slider.value = index;
    const summary = formatPoint(index);
    slider.setAttribute('aria-valuetext', summary);
    if (readout.textContent !== summary) readout.textContent = summary;
    prev.disabled = index === 0;
    next.disabled = index === points.length - 1;
  }

  slider.addEventListener('input', () => selectPoint(Number(slider.value)));
  prev.addEventListener('click', () => selectPoint(Math.max(0, Number(slider.value) - 1)));
  next.addEventListener('click', () => selectPoint(Math.min(points.length - 1, Number(slider.value) + 1)));
  chart.addEventListener('click', event => {
    const inverse = chart.getScreenCTM()?.inverse();
    if (!inverse) return;
    const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
    if (position.y < 30 || position.y > 204) return;
    const index = Math.round((position.x - 72) * (points.length - 1) / 478);
    selectPoint(Math.max(0, Math.min(index, points.length - 1)));
  });
  figure.addEventListener('chartupdated', () => selectPoint(Number(slider.value)));
  controls.hidden = false;
  selectPoint(0);
}

enableChartScrubber(growthChart, index => {
  const [year, value, multiplier] = rows[index].cells;
  const change = index ? ' · ' + multiplier.textContent + ' from previous year' : '';
  return year.textContent + ' · ₹' + value.textContent + ' crore ARR' + change;
});


async function loadLincolnForecast() {
  const response = await fetch('data/lincoln-forecast.json');
  if (!response.ok) throw new Error('Forecast data unavailable');
  const { models, holdoutWeeks, forecastWeek } = await response.json();
  const explorer = document.querySelector('#lincoln-explorer');
  const scenario = document.querySelector('#lincoln-scenario');
  const chooser = explorer.querySelector('#lincoln-model');
  const weeks = explorer.querySelector('#lincoln-week');
  const loss = scenario.querySelector('#sports-loss');
  const chart = explorer.querySelector('#lincoln-chart');
  const readout = explorer.querySelector('#lincoln-readout');
  const result = scenario.querySelector('#lincoln-scenario-result');
  const maximum = Math.ceil(Math.max(...Object.values(models).flatMap(model => model.weeklyMae)) / 20) * 20;
  const axis = { left: 46, right: 446, top: 15, bottom: 174 };
  const x = i => axis.left + i * (axis.right - axis.left) / (holdoutWeeks.length - 1);
  const y = value => axis.bottom - value * (axis.bottom - axis.top) / maximum;
  const fmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

  function addShape(tag, attrs, value = '') {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, attr]) => shape.setAttribute(key, attr));
    shape.textContent = value;
    chart.append(shape);
    return shape;
  }
  [0, maximum / 2, maximum].forEach(value => {
    addShape('line', { x1: axis.left, x2: axis.right, y1: y(value), y2: y(value), class: 'model-grid' });
    addShape('text', { x: axis.left - 8, y: y(value) + 4, 'text-anchor': 'end' }, value);
  });
  [0, 9, 19].forEach(index => {
    addShape('text', { x: x(index), y: 198, 'text-anchor': 'middle' }, holdoutWeeks[index]);
  });
  const series = addShape('polyline', {});
  const guide = addShape('line', { y1: axis.top, y2: axis.bottom, class: 'chart-guide' });
  const dot = addShape('circle', { r: 6, class: 'is-selected' });

  Object.entries(models).forEach(([key, model]) => chooser.add(new Option(model.label, key)));
  chooser.value = 'linear';

  function updateWeek() {
    const model = models[chooser.value];
    const index = Number(weeks.value) - holdoutWeeks[0];
    const selectedX = x(index);
    const value = model.weeklyMae[index];
    guide.setAttribute('x1', selectedX);
    guide.setAttribute('x2', selectedX);
    dot.setAttribute('cx', selectedX);
    dot.setAttribute('cy', y(value));
    const summary = 'Week ' + weeks.value + ' · ' + fmt.format(value) + ' units off per drink on average';
    weeks.setAttribute('aria-valuetext', summary);
    readout.textContent = summary;
  }

  function updateScenario() {
    const model = models[chooser.value];
    const removed = Math.round(model.sports * Number(loss.value) / 100);
    loss.setAttribute('aria-valuetext', loss.value + '% assumed loss');
    result.textContent = loss.value + '% assumed loss · ' +
      fmt.format(model.forecast - removed) + ' units in Week ' + forecastWeek +
      ' (' + fmt.format(removed) + ' fewer with ' + model.label.toLowerCase() + ')';
  }

  function updateModel() {
    const model = models[chooser.value];
    series.setAttribute('points', model.weeklyMae.map((error, index) => x(index) + ',' + y(error)).join(' '));
    document.querySelectorAll('.model-table tbody tr').forEach((row, index) => {
      row.classList.toggle('selected-model', Object.keys(models)[index] === chooser.value);
    });
    updateWeek();
    updateScenario();
  }

  chart.addEventListener('click', event => {
    const inverse = chart.getScreenCTM()?.inverse();
    if (!inverse) return;
    const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse);
    const index = Math.round((position.x - axis.left) / (axis.right - axis.left) * (holdoutWeeks.length - 1));
    weeks.value = holdoutWeeks[Math.max(0, Math.min(holdoutWeeks.length - 1, index))];
    updateWeek();
  });
  chooser.addEventListener('change', updateModel);
  weeks.addEventListener('input', updateWeek);
  loss.addEventListener('input', updateScenario);
  updateModel();
  explorer.hidden = false;
  scenario.hidden = false;
}

loadLincolnForecast().catch(error => console.warn('The interactive forecast could not be loaded:', error));
