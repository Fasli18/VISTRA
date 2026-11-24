const scoreDecimal = new Intl.NumberFormat('id-ID', {minimumFractionDigits:2, maximumFractionDigits:2});
function displayScore(value) {
  return value == null || !Number.isFinite(Number(value)) ? '—' : scoreDecimal.format(Number(value));
}

function healthTone(category) {
  const tones = {'SANGAT BAIK':'success','BAIK':'info','CUKUP':'warning','PERLU PERHATIAN':'danger'};
  return tones[String(category || '').toUpperCase()] || 'neutral';
}

function scoreGradient({chart}, start, end, radial = false) {
  const area = chart.chartArea;
  if (!area || area.width <= 0 || area.height <= 0) return end;
  const {left,right,top,bottom,width,height} = area;
  const x = left + width / 2;
  const y = top + height / 2;
  const gradient = radial
    ? chart.ctx.createRadialGradient(x,y,0,x,y,Math.min(width,height) / 2)
    : chart.ctx.createLinearGradient(left,top,right,bottom);
  gradient.addColorStop(0,start);
  gradient.addColorStop(1,end);
  return gradient;
}

if (typeof Chart !== 'undefined') {
  const reducedChartMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const chartTokens = getComputedStyle(document.documentElement);
  const chartColor = name => chartTokens.getPropertyValue(name).trim();
  Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = chartColor('--ink-secondary');
  Chart.defaults.borderColor = chartColor('--chart-grid');
  Object.assign(Chart.defaults.plugins.tooltip, {
    backgroundColor:chartColor('--ink'),
    titleColor:chartColor('--surface'),
    bodyColor:chartColor('--surface'),
    padding:10,
    cornerRadius:8
  });
  function setChartMotion(chart) {
    chart.config.options.animation = reducedChartMotion.matches ? false : {duration:540,easing:'easeOutQuart'};
  }
  Chart.register({id:'vistraChartPresentation',beforeInit:setChartMotion});
  reducedChartMotion.addEventListener('change', () => {
    Object.values(Chart.instances).forEach(chart => {
      setChartMotion(chart);
      chart.update('none');
    });
  });
}
