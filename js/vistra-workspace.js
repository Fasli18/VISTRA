(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const rail = $('#sidebar');
  const main = $('#main');
  const workspace = $('#dashboard-app');
  const form = $('#formMainContent');
  const hamburger = $('.hamburger');
  const mobile = matchMedia('(max-width:1023px)');
  const compact = matchMedia('(min-width:1024px) and (max-width:1239px)');
  const wide = matchMedia('(min-width:1240px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const settle = 'cubic-bezier(.17,.75,.26,1)';
  const motion = (element, keyframes, duration, delay = 0) => {
    if (reduced.matches || !element?.getClientRects().length) return;
    const animation = element.animate?.(keyframes, {duration,delay,easing:settle,fill:'backwards'});
    if (animation) animation.id = 'vistra-motion';
    return animation;
  };
  const rise = [{opacity:.94,transform:'translateY(11px)'},{opacity:1,transform:'translateY(0)'}];
  reduced.addEventListener('change', () => {
    if (reduced.matches) document.getAnimations().filter(animation => animation.id === 'vistra-motion').forEach(animation => animation.cancel());
  });
  const titles = {
    home:'Beranda', factor:'Profil faktor', distribution:'Distribusi skor', comparison:'Perbandingan',
    umkmrec:'UMKM dan rekomendasi', umkmsummary:'Ringkasan UMKM', formdata:'Evaluasi usaha',
    profile:'Profil saya', help:'Bantuan', notifications:'Notifikasi', admin:'Ringkasan platform'
  };
  const text = (tag, value, className) => {
    const el = document.createElement(tag);
    el.textContent = value;
    if (className) el.className = className;
    return el;
  };

  let drawerOpen = false;
  let drawerNavigated = false;
  function syncRail() {
    const open = mobile.matches && AppState.sidebarOpen;
    const changed = open !== drawerOpen;
    drawerOpen = open;
    hamburger.setAttribute('aria-expanded', String(open));
    rail.inert = mobile.matches && !open;
    main.inert = open;
    $('#topbar').inert = open;
    $('.skip-link').inert = open;
    $('#sidebarOverlay').classList.toggle('show', open);
    if (open) {
      rail.setAttribute('role','dialog');
      rail.setAttribute('aria-modal','true');
    } else {
      rail.removeAttribute('role');
      rail.removeAttribute('aria-modal');
    }
    if (changed && open) $('.sidebar-close').focus();
    if (changed && !open) {
      if (drawerNavigated) {
        drawerNavigated = false;
        main.focus({preventScroll:true});
      } else if (mobile.matches) hamburger.focus({preventScroll:true});
      else rail.querySelector('.nav-item.active')?.focus({preventScroll:true});
    }
  }
  closeSidebar();
  syncRail();
  new MutationObserver(syncRail).observe(rail,{attributes:true,attributeFilter:['class']});
  mobile.addEventListener('change', () => { closeSidebar(); syncRail(); });
  rail.addEventListener('click', event => {
    if (drawerOpen && event.target.closest('.nav-item[data-page],.sidebar-logo')) {
      drawerNavigated = true;
      closeSidebar();
    }
  });

  const railTip = text('div','','rail-tip');
  railTip.hidden = true;
  railTip.setAttribute('aria-hidden','true');
  document.body.append(railTip);
  function showRailTip(event) {
    const item = event.target.closest('.nav-item');
    if ((!compact.matches && !(wide.matches && workspace.classList.contains('rail-condensed'))) || !item) return;
    railTip.textContent = item.querySelector('.v3-nav-label')?.textContent || item.title;
    railTip.hidden = false;
    railTip.style.left = (rail.getBoundingClientRect().right + 8) + 'px';
    railTip.style.top = Math.max(8,Math.min(innerHeight - railTip.offsetHeight - 8,item.getBoundingClientRect().top)) + 'px';
  }
  function hideRailTip() { railTip.hidden = true; }
  rail.addEventListener('pointerover',showRailTip);
  rail.addEventListener('focusin',showRailTip);
  rail.addEventListener('pointerleave',hideRailTip);
  rail.addEventListener('focusout',hideRailTip);
  rail.addEventListener('scroll',hideRailTip);
  compact.addEventListener('change',hideRailTip);

  const density = $('#rail-density');
  const navSignal = text('span','','nav-signal');
  navSignal.setAttribute('aria-hidden','true');
  rail.prepend(navSignal);
  function syncIndicator() {
    const current = rail.querySelector('.nav-item.active');
    const available = Boolean(current?.offsetHeight && rail.clientWidth);
    rail.classList.toggle('has-indicator', available);
    navSignal.hidden = !available;
    if (!available) return;
    const offset = current.getBoundingClientRect().top - rail.getBoundingClientRect().top + rail.scrollTop;
    navSignal.style.setProperty('--indicator-y', offset + 'px');
    navSignal.style.setProperty('--indicator-height', current.offsetHeight + 'px');
  }
  new MutationObserver(syncIndicator).observe(rail, {subtree:true,attributes:true,attributeFilter:['aria-current']});
  if ('ResizeObserver' in window) new ResizeObserver(syncIndicator).observe(rail);
  wide.addEventListener('change',syncIndicator);
  density.addEventListener('click',() => {
    const condensed = workspace.classList.toggle('rail-condensed');
    density.setAttribute('aria-expanded',String(!condensed));
    density.setAttribute('aria-label',condensed ? 'Perluas navigasi' : 'Ringkas navigasi');
    hideRailTip();
    syncIndicator();
  });

  const search = $('#searchInput');
  const onMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  if (onMac) $('.search-shortcut').textContent = '⌘ K';
  document.addEventListener('keydown',event => {
    if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    if (!workspace.classList.contains('active') || drawerOpen || $('.modal-backdrop.show,dialog[open]') || !search.getClientRects().length) return;
    event.preventDefault();
    closeDropdownMenus();
    search.focus();
  });

  if ('ResizeObserver' in window) {
    const topbar = $('#topbar');
    const estimateZone = $('.evaluation-aside');
    const directory = $('.umkm-table-scroll');
    const tableHint = $('.table-scroll-hint');
    function syncMeasurements() {
      const header = topbar.offsetHeight;
      if (header) document.documentElement.style.setProperty('--workspace-header',header + 'px');
      const estimateHeight = estimateZone.offsetHeight;
      estimateZone.toggleAttribute('data-fits',estimateHeight > 0 && estimateHeight + header + 32 <= window.innerHeight);
      tableHint.hidden = directory.scrollWidth <= directory.clientWidth + 1;
    }
    const layoutObserver = new ResizeObserver(syncMeasurements);
    [topbar,estimateZone,directory].forEach(element => layoutObserver.observe(element));
    window.addEventListener('resize',syncMeasurements,{passive:true});
  }

  let lastPage;
  let pageTransition;
  function syncTitle() {
    const page = main.querySelector('.page.active');
    if (!page) return;
    const key = page.id.replace(/^page-/, '');
    const title = titles[key] || page.querySelector('h1')?.textContent || 'Ruang kerja';
    if (!$('#dashboard-app').classList.contains('active')) {
      lastPage = null;
      return;
    }
    if (page === lastPage) return;
    document.title = title + ' | VISTRA';
    const section = ['home','umkmsummary','formdata'].includes(key) ? 'Usaha'
      : ['factor','distribution','comparison','umkmrec'].includes(key) ? 'Analisis'
      : key.startsWith('admin') ? 'Platform' : 'Ruang kerja';
    $('#workspace-context').textContent = section;
    lastPage = page;
    if (key === 'home') syncHistory();
    pageTransition?.cancel();
    const heading = page.querySelector('h1') || page;
    pageTransition = motion(heading, [
      {transform:'translateX(-12px)', clipPath:'inset(0 0 0 12px)'},
      {transform:'translateX(0)', clipPath:'inset(0 0 0 0)'}
    ], 270);
    syncIndicator();
    if (key === 'home') drawScore();
    if (key === 'factor') showRadarSelection();
    if (typeof Chart !== 'undefined') {
      requestAnimationFrame(() => page.querySelectorAll('canvas').forEach(canvas => Chart.getChart(canvas)?.resize()));
    }
  }
  new MutationObserver(syncTitle).observe(main,{subtree:true,attributes:true,attributeFilter:['class'],childList:true});
  new MutationObserver(syncTitle).observe($('#dashboard-app'),{attributes:true,attributeFilter:['class']});

  const preview = $('.preview-inspector');
  const previewFactors = [...document.querySelectorAll('.ky-factor')];
  const lanes = [...document.querySelectorAll('.signal-lane')];
  let previewMotion;
  let pathMotion;
  function selectPreviewFactor(button) {
    if (button.getAttribute('aria-pressed') === 'true') return;
    previewFactors.forEach(factor => factor.setAttribute('aria-pressed',String(factor === button)));
    const code = button.dataset.factor;
    lanes.forEach(lane => lane.classList.toggle('is-selected',lane.dataset.factorPath === code));
    preview.dataset.factor = code;
    $('#preview-factor-title').textContent = button.dataset.name;
    $('.ky-preview-desc').textContent = button.dataset.desc;
    pathMotion?.cancel();
    previewMotion?.cancel();
    const path = lanes.find(lane => lane.dataset.factorPath === code)?.querySelector('path');
    pathMotion = motion(path, [
      {strokeDasharray:'1',strokeDashoffset:'1'},
      {strokeDasharray:'1',strokeDashoffset:'0'}
    ], 430);
    previewMotion = motion(preview,[
      {backgroundColor:'#4436AE'},
      {backgroundColor:'#2D238D'}
    ], 290);
  }
  $('.factor-spokes').addEventListener('click', event => {
    const lane = event.target.closest('.signal-lane');
    if (lane) selectPreviewFactor(previewFactors.find(button => button.dataset.factor === lane.dataset.factorPath));
  });
  previewFactors.forEach((button,index) => {
    button.addEventListener('click', () => selectPreviewFactor(button));
    button.addEventListener('keydown', event => {
      const step = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[event.key];
      if (!step) return;
      event.preventDefault();
      const next = previewFactors.at((index + step + previewFactors.length) % previewFactors.length);
      next.focus();
      selectPreviewFactor(next);
    });
  });

  if ('IntersectionObserver' in window) {
    const scrollReveal = new IntersectionObserver(entries => {
      entries.forEach(({target,isIntersecting}) => {
        if (!isIntersecting) return;
        scrollReveal.unobserve(target);
        target.classList.add('in-view');
      });
    },{threshold:.25});
    document.querySelectorAll('[data-scroll-reveal]').forEach(section => scrollReveal.observe(section));
  }

  const authForm = $('#auth-form-container');
  new MutationObserver(() => {
    const view = authForm.querySelector('.auth-form-wrap');
    if (view) motion(view,[{transform:'translateX(8px)'},{transform:'translateX(0)'}],240);
  }).observe(authForm,{childList:true});
  authForm.addEventListener('click',event => {
    if (!event.target.closest('.role-card')) return;
    const selected = authForm.querySelector('.role-card[aria-pressed="true"]');
    motion(selected,[{transform:'scale(.977)'},{transform:'scale(1)'}],210);
  });

  const scoreDial = $('#donutChart');
  const scoreNumber = $('#home-score-number');
  const drawScore = () => {
    if (scoreDial.hidden || !scoreDial.getClientRects().length) return;
    motion(scoreDial,[{'--score-reveal':'0'},{'--score-reveal':'1'}],690,65);
    motion(scoreNumber,[{opacity:.91,transform:'scale(.86)'},{opacity:1,transform:'scale(1)'}],500,140);
  };
  new MutationObserver(drawScore).observe(scoreDial,{attributes:true,attributeFilter:['hidden']});

  const factorList = $('#home-factor-values');
  new MutationObserver(() => {
    [...factorList.querySelectorAll('.factor-plot i')].forEach((bar,index) => motion(bar,
      [{transform:'scaleX(0)'},{transform:'scaleX(1)'}],500,55 + index * 52));
  }).observe(factorList,{childList:true});

  const radarCaption = $('#radar-selection');
  const radarCards = [...document.querySelectorAll('#page-factor .factor-card')];
  function showRadarSelection() {
    if (!$('#page-factor').classList.contains('active')) return;
    const card = radarCards.find(item => item.querySelector('[aria-pressed="true"]'));
    if (!card) return;
    const index = FACTOR_PROFILE_FACTORS.findIndex(factor => factor.code === card.dataset.factor);
    const factor = FACTOR_PROFILE_FACTORS[index];
    if (!factor) return;
    const value = AppState.factorAverages?.['avg_' + factor.key + '_5'];
    const chart = window.spiderChartInst;
    chart?.setActiveElements(Number.isFinite(value) ? [{datasetIndex:0,index}] : []);
    chart?.update('none');
    radarCaption.hidden = false;
    const definition = previewFactors.find(button => button.dataset.factor === factor.code)?.dataset.desc;
    const heading = text('strong', `${factor.label} (${factor.code}), ${Number.isFinite(value) ? displayScore(value) + ' dari 5' : 'skor belum tersedia'}`);
    radarCaption.replaceChildren(heading, text('span',definition || factor.definition));
  }
  radarCards.forEach(card => {
    const label = card.querySelector('.factor-name');
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'factor-select';
    select.setAttribute('aria-controls','radar-selection');
    select.setAttribute('aria-pressed','false');
    select.append(...label.childNodes);
    label.append(select);
    select.addEventListener('click', () => {
      radarCards.forEach(item => item.querySelector('.factor-select').setAttribute('aria-pressed',String(item === card)));
      showRadarSelection();
      motion(radarCaption,rise,280);
      window.VistraLiving?.explain(radarCaption.textContent);

    });
  });
  $('#spiderChart').addEventListener('click', event => {
    const chart = window.spiderChartInst;
    const points = chart?.getElementsAtEventForMode(event,'point',{intersect:true},false);
    const point = points?.find(item => item.datasetIndex === 0);
    if (point) radarCards.find(card => card.dataset.factor === FACTOR_PROFILE_FACTORS[point.index]?.code)?.querySelector('.factor-select').click();
  });
  const radarScore = new MutationObserver(showRadarSelection);
  radarCards.forEach(card => radarScore.observe(card.querySelector('.factor-score'),{childList:true}));

  factorList.addEventListener('click',event => {
    const button = event.target.closest('[data-chart-index]');
    if (!button) return;
    highlightHomeFactor(button);
    const detail = $('#home-factor-detail');
    if (!detail.hidden) motion(detail,[{transform:'translateX(6px)'},{transform:'translateX(0)'}],240);
  });

  // Navigate existing sections; count completed questions, never compute scores.
  let sectionsObserver;
  function enhanceQuestionnaire() {
    const sections = [...form.querySelectorAll('.form-section')];
    if (!sections.length || form.querySelector('.v3-question-tools')) return;
    // Align headings with the verified display dictionary, never question text,
    // answer values, factor keys or scoring definitions in form.js.
    sections.forEach(section => {
      const heading = section.querySelector('.section-title');
      const code = heading?.textContent.match(/\(([A-Z]+)\)/)?.[1];
      const factor = FACTOR_PROFILE_FACTORS.find(item => item.code === code);
      if (factor && heading) heading.textContent = `${factor.label} (${code})`;
    });
    FACTOR_PROFILE_FACTORS.forEach(factor => {
      const label = document.getElementById(`calc-${factor.code}`)?.previousElementSibling;
      if (label) label.textContent = `${factor.label} (${factor.code})`;
    });
    const subtitle = $('#formSubtitle');
    if (subtitle) subtitle.textContent = subtitle.textContent.replace('Operasional', FACTOR_PROFILE_FACTORS.find(factor => factor.code === 'OPS').label);
    sectionsObserver?.disconnect();
    const tools = document.createElement('div'); tools.className = 'v3-question-tools';
    const line = text('div','', 'v3-question-progress');
    const progress = text('span',''); progress.id='v3-question-count';
    const progressBar = document.createElement('div');progressBar.className='v3-question-track';
    progressBar.setAttribute('role','progressbar');progressBar.setAttribute('aria-label','Kelengkapan jawaban');progressBar.setAttribute('aria-valuemin','0');progressBar.setAttribute('aria-valuemax','100');
    const fill = document.createElement('i');progressBar.append(fill);
    line.append(text('span','Kelengkapan jawaban'),progress);
    const nav = document.createElement('nav');nav.className='v3-factor-nav';nav.setAttribute('aria-label','Navigasi faktor evaluasi');
    const buttons = sections.map((section,index) => {
      const title = section.querySelector('.section-title')?.textContent || `Faktor ${index+1}`;
      const button = text('button','');
      button.type = 'button';
      button.append(text('span',title),text('small',''));
      button.addEventListener('click', () => {
        section.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
        const heading = section.querySelector('.section-title');
        heading?.setAttribute('tabindex','-1');heading?.focus({preventScroll:true});
      });
      nav.append(button); return button;
    });
    const jump = text('button','Lihat estimasi dan tindakan','btn-text estimate-jump');
    jump.type = 'button';
    jump.addEventListener('click',() => {
      const estimate = $('#evaluation-estimate');
      estimate?.focus({preventScroll:true});
      estimate?.scrollIntoView({block:'start',behavior:reduced.matches ? 'auto' : 'smooth'});
    });
    tools.append(line,progressBar,nav,jump);
    form.prepend(tools);
    const update = () => {
      let total = 0, count = 0;
      const tiles = [];
      sections.forEach((section,index) => {
        const inputs = [...section.querySelectorAll('input[type=radio]')];
        const questions = new Set(inputs.map(input => input.name)).size;
        const answers = new Set(inputs.filter(input => input.checked).map(input => input.name)).size;
        buttons[index].querySelector('small').textContent = `${answers} dari ${questions} dijawab`;
        buttons[index].toggleAttribute('data-complete',questions > 0 && answers === questions);
        tiles.push({label:buttons[index].firstElementChild.textContent.split(' (')[0],fraction:questions ? answers / questions : 0});
        total += questions;
        count += answers;
      });
      progress.textContent = `${count} / ${total} dijawab`;
      const percent = total ? Math.round(count/total*100) : 0;
      fill.style.width=`${percent}%`;
      progressBar.setAttribute('aria-valuenow',String(percent));
      progressBar.setAttribute('aria-valuetext',`${count} dari ${total} pertanyaan dijawab`);
      window.VistraLiving?.questionnaireProgress(tools,tiles,count,total);
    };
    form.addEventListener('change',update,{signal:resetQuestionListeners()});update();
    if ('IntersectionObserver' in window) {
      sectionsObserver = new IntersectionObserver(entries => {
        const entry=entries.filter(item=>item.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
        if (!entry) return;
        buttons.forEach((button,index)=>button.setAttribute('aria-current',String(sections[index]===entry.target)));
      },{rootMargin:'-180px 0px -45% 0px',threshold:[0,.15,.4]});
      sections.forEach(section=>sectionsObserver.observe(section));
    }
  }
  let questionListeners;
  function resetQuestionListeners(){questionListeners?.abort();questionListeners=new AbortController();return questionListeners.signal;}
  new MutationObserver(enhanceQuestionnaire).observe(form,{childList:true});
  enhanceQuestionnaire();
  // Preview/report history already loaded by the existing owner workspace.
  // No additional requests, no invented timeline entries.
  let lastHistory;
  function syncHistory(){
    const box=$('#v3-home-history');
    const empty=$('#home-history-empty');
    const report=typeof umkmSummaryReportData==='undefined'?null:umkmSummaryReportData;
    const currentUmkm=AppState.currentUser?.umkm_id;
    if(!report || !currentUmkm || String(report.umkm?.id)!==String(currentUmkm)){
      if(lastHistory){box.replaceChildren();lastHistory=null;}
      empty.hidden=false;
      return;
    }
    if(lastHistory===report)return;
    lastHistory=umkmSummaryReportData;
    const history=umkmSummaryReportData.history;
    const periods=Array.isArray(history)?history.slice(0,3):[];
    empty.hidden=periods.length>0;
    box.replaceChildren(...periods.map(period=>{
      const row=text('div','', 'v3-history-row');row.append(text('span',period.name||'Periode evaluasi'),text('strong',period.score==null?'Belum tersedia':displayScore(period.score)+' / 5'));return row;
    }));
  }
  new MutationObserver(syncHistory).observe($('#umkm-summary-content'),{childList:true});
  function dialogKeys(event, container, close) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...container.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')]
      .filter(el => !el.disabled && el.getClientRects().length);
    const first = items[0], last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') hideRailTip();
    if (drawerOpen && !$('.modal-backdrop.show,dialog[open]')) dialogKeys(event,rail,closeSidebar);
  });
  document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
    let open = false, trigger;
    backdrop.inert = true;
    const modal = backdrop.querySelector('.modal');
    modal.setAttribute('role','dialog');
    modal.setAttribute('aria-modal','true');
    const heading = modal.querySelector('.modal-title');
    if (heading && !heading.id) heading.id = backdrop.id + '-title';
    if (heading) modal.setAttribute('aria-labelledby',heading.id);
    new MutationObserver(() => {
      const next = backdrop.classList.contains('show');
      if (next === open) return;
      open = next;
      backdrop.inert = !open;
      if (open) {
        trigger = document.activeElement?.closest('.dropdown-menu') ? $('#topbarAvatar') : document.activeElement;
        document.querySelectorAll('#landing-page,#auth-page,#dashboard-app').forEach(el => { el.inert = true; });
        modal.querySelector('.modal-close')?.focus();
      } else {
        document.querySelectorAll('#landing-page,#auth-page,#dashboard-app').forEach(el => { el.inert = false; });
        if (trigger?.getClientRects().length) trigger.focus({preventScroll:true});
        else if (main.getClientRects().length) main.focus({preventScroll:true});
      }
    }).observe(backdrop,{attributes:true,attributeFilter:['class']});
    modal.addEventListener('keydown',event => dialogKeys(event,modal,() => hideModal(backdrop.id)));
  });
})();
