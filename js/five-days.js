const notebook = document.querySelector('.field-notebook');
notebook.classList.add('enhanced');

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

document.querySelectorAll('[data-predictor]').forEach((item, index) => {
  const label = document.createElement('label');
  const input = document.createElement('input');
  const title = item.querySelector('strong');
  const question = item.querySelector('span');
  input.type = 'checkbox';
  input.checked = index === 0;
  label.append(input, title);
  item.prepend(label);
  function updateQuestion() { question.hidden = !input.checked; }
  input.addEventListener('change', updateQuestion);
  updateQuestion();
});

const eventCards = [...document.querySelectorAll('#forecast-events details')];
const marker = document.createElement('p');
marker.className = 'paper-note';
marker.setAttribute('role', 'status');
marker.hidden = true;
document.querySelector('#demand-chart .chart').after(marker);
let activeEvent;
eventCards.forEach(card => card.addEventListener('toggle', () => {
  if (card.open) {
    activeEvent = card;
    eventCards.filter(other => other !== card).forEach(other => { other.open = false; });
  } else if (activeEvent === card) {
    activeEvent = null;
  }
  marker.hidden = !activeEvent;
  marker.textContent = activeEvent ? activeEvent.querySelector('summary').textContent : '';
}));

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

const demandChart = document.querySelector('#demand-chart');
const demandRows = [...demandChart.querySelectorAll('tbody tr')];
enableChartScrubber(demandChart, index => {
  const [week, value] = demandRows[index].cells;
  return 'Week ' + week.textContent + ' · Demand index ' + value.textContent;
});
enableChartScrubber(growthChart, index => {
  const [year, value, multiplier] = rows[index].cells;
  const change = index ? ' · ' + multiplier.textContent + ' from previous year' : '';
  return year.textContent + ' · ₹' + value.textContent + ' crore ARR' + change;
});
