(() => {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const svgNS = 'http://www.w3.org/2000/svg';
  const businessNames = new WeakMap();
  const assistant = window.VistraPokiAssistant;
  const portraits = window.VistraPortrait;
  let companion, currentUser, currentData, currentPage;
  let model, selectedQuestion, context, contextLine, pokiModule;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function svgElement(tag, attributes) {
    const node = document.createElementNS(svgNS,tag);
    for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
    return node;
  }

  function animate(node, frames, options) {
    if (!reduced.matches) return node.animate?.(frames,options);
  }

  function avatar(host, name, sector, logo, variant) {
    if (!host || !name || host.querySelector('img:not(.living-official-logo)')) return;
    const identity = JSON.stringify([name,sector,logo,variant]);
    if (businessNames.get(host) === identity && host.children.length) return;
    businessNames.set(host,identity);
    host.innerHTML = portraits.markup(name,sector,variant);
    if (typeof logo !== 'string' || !logo.trim()) return;
    let url;
    try { url = new URL(logo,document.baseURI); } catch { return; }
    if (!['http:','https:'].includes(url.protocol)) return;
    const image = element('img','living-official-logo');
    image.alt = '';
    image.addEventListener('load',() => {
      if (businessNames.get(host) === identity) host.replaceChildren(image);
    },{once:true});
    image.src = url.href;
  }

  function updatePreview(input) {
    const preview = input?.closest('.form-group')?.querySelector('[data-identity-preview]');
    if (!preview) return;
    const name = input.value.trim();
    const sector = document.getElementById('reg2Sektor')?.value;
    preview.hidden = !name;
    if (!name) return;
    avatar(preview.firstElementChild,name,sector);
    const text = preview.lastElementChild.lastElementChild;
    const caption = sector || 'Karakter mengikuti sektor yang Anda pilih pada profil usaha.';
    if (text.textContent !== caption) text.textContent = caption;
    const character = preview.firstElementChild.firstElementChild;
    if (preview.dataset.character !== character.dataset.sectorCharacter) {
      preview.dataset.character = character.dataset.sectorCharacter;
      animate(character,[{opacity:.3,translate:'0 6px',scale:'.9'},{opacity:1,translate:'0 0',scale:'1'}],
        {duration:390,easing:'cubic-bezier(.2,.8,.26,1.12)'});
    }
  }

  function bindRegistration() {
    const host = document.getElementById('auth-form-container');
    const enhance = () => {
      const input = host.querySelector('input[type="text"]#regName, input[type="text"]#reg2Name');
      if (!input) return;
      const group = input.closest('.form-group');
      if (group.querySelector('[data-identity-preview]')) return;
      const preview = element('div','living-identity-preview');
      preview.dataset.identityPreview = '';
      const copy = element('div','living-identity-copy');
      copy.append(element('strong','','Identitas usaha'),element('span'));
      preview.append(element('span','living-avatar'),copy);
      group.append(preview);
      updatePreview(input);
    };
    new MutationObserver(enhance).observe(host,{childList:true,subtree:true});
    host.addEventListener('input',event => {
      if (event.target.matches('#regName,#reg2Name')) updatePreview(event.target);
    });
    host.addEventListener('change',event => {
      if (event.target.id === 'reg2Sektor') updatePreview(host.querySelector('#reg2Name'));
    });
    enhance();
  }

  function registrationSuccess(name,sector,logo) {
    const toast = document.getElementById('toast');
    if (!name || !toast?.classList.contains('show')) return;
    const badge = element('span','living-registration-mark');
    avatar(badge,name,sector,logo);
    toast.prepend(badge);
    badge.querySelectorAll('.portrait-body,.portrait-accessory').forEach((part,index) => {
      animate(part,[{translate:'0 12px',opacity:0},{translate:'0 0',opacity:1}],
        {delay:index*70,duration:470,easing:'cubic-bezier(.22,1.15,.38,1)',fill:'backwards'});
    });
    const observer = new MutationObserver(() => {
      if (toast.classList.contains('success') && toast.classList.contains('show')) return;
      observer.disconnect();
      badge.remove();
    });
    observer.observe(toast,{attributes:true,attributeFilter:['class']});
  }

  function createCompanion() {
    const panel = element('section','poki-panel');
    panel.setAttribute('aria-label','POKI, pendamping evaluasi usaha');
    const stage = element('button','poki-stage');
    stage.type = 'button';
    stage.setAttribute('aria-label','Elus POKI');
    stage.append(element('span','poki-fallback'));
    stage.firstElementChild.setAttribute('aria-hidden','true');
    const copy = element('div','poki-copy');
    const name = element('h3','poki-name','POKI');
    const mood = element('span','poki-mood');
    const bubble = element('p','poki-bubble');
    const scoreLine = element('p','poki-score');
    const toggle = element('button','poki-toggle','Tanya POKI');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls','poki-questions');
    const drawer = element('div','poki-questions');
    drawer.id = 'poki-questions';
    const prompts = element('div','poki-prompts');
    prompts.setAttribute('role','group');
    prompts.setAttribute('aria-label','Pertanyaan untuk POKI');
    const response = element('p','poki-response');
    response.setAttribute('role','status');
    const actions = element('div','poki-actions');
    const dismiss = element('button','poki-close','Tutup bantuan');
    dismiss.type = 'button';
    drawer.append(prompts,response,actions,dismiss);
    copy.append(name,mood,bubble,scoreLine,toggle);
    panel.append(stage,copy,drawer);

    function expand(open,restoreFocus = false) {
      drawer.hidden = !open;
      toggle.setAttribute('aria-expanded',String(open));
      toggle.textContent = open ? 'Minimalkan POKI' : 'Tanya POKI';
      panel.toggleAttribute('data-open',open);
      if (restoreFocus) toggle.focus();
    }
    expand(false);
    toggle.addEventListener('click',() => expand(drawer.hidden));
    dismiss.addEventListener('click',() => expand(false,true));
    panel.addEventListener('keydown',event => {
      if (event.key === 'Escape' && !drawer.hidden) {
        event.preventDefault();
        expand(false,true);
      }
    });
    for (const [key,label] of assistant.questions) {
      const button = element('button','',label);
      button.type = 'button';
      button.dataset.question = key;
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click',() => {
        selectedQuestion = key;
        updateDialogue();
        companion.rig?.greet();
      });
      prompts.append(button);
    }
    stage.addEventListener('click',() => {
      companion.rig?.pet();
      clearTimeout(companion.bubbleTimer);
      bubble.textContent = assistant.moods[model.state][2];
      companion.bubbleTimer = setTimeout(updateDialogue,2500);
    });

    const view = {panel,stage,mood,bubble,scoreLine,drawer,prompts,response,actions,expand,rig:null};
    const loader = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      loader.disconnect();
      pokiModule ||= import('./vistra-poki.js?v=vistra-final-1');
      pokiModule.then(module => {
        view.rig = module.mountPoki(stage,reduced);
        view.rig?.setState(model?.state || 'resting');
      }).catch(() => {});
    },{rootMargin:'60px'});
    loader.observe(stage);
    return view;
  }

  function updateDialogue() {
    if (!companion || !model || !currentUser) return;
    const {mood,bubble,scoreLine,prompts,response} = companion;
    const state = model.state;
    const [label,greeting] = assistant.moods[state];
    const score = model.score === null ? '' : `Skor resmi ${assistant.fmt.format(model.score)} / 5${model.result?.period_name ? ' · ' + model.result.period_name : ''}`;
    if (companion.panel.dataset.pose !== state) {
      companion.panel.dataset.pose = state;
      companion.rig?.setState(state);
      mood.textContent = label;
    }
    if (scoreLine.textContent !== score) {
      scoreLine.textContent = score;
      if (score) animate(scoreLine,[{opacity:0,clipPath:'inset(0 100% 0 0)'},{opacity:1,clipPath:'inset(0 0 0 0)'}],{duration:500,easing:'ease-out'});
    }
    scoreLine.hidden = !score;
    const summaryGreeting = model.currentScore === null
      ? 'Mari lihat kelengkapan evaluasi periode ini. ' + greeting
      : 'Hasil periode ini siap dibaca. ' + greeting;
    const line = contextLine || (currentPage === 'home' ? greeting : currentPage === 'umkmsummary' ? summaryGreeting : assistant.pageCopy[currentPage]);
    if (bubble.textContent !== line) bubble.textContent = line;
    prompts.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.question === selectedQuestion)));
    const answer = selectedQuestion ? assistant.answer(selectedQuestion,model,currentUser,currentPage,context) :
      contextLine || assistant.pageCopy[currentPage];
    if (response.textContent !== answer) response.textContent = answer;
  }

  function updateActions() {
    const actions = [
      ['formdata','Buka evaluasi'],['umkmsummary','Lihat hasil dan tim'],['factor','Lihat profil faktor']
    ];
    const options = actions.filter(([page]) => page !== currentPage);
    if (currentUser.role === 'owner' && currentPage === 'umkmsummary') options.push(['invite','Kelola undangan']);
    const key = options.map(([page]) => page).join('/');
    if (companion.actions.dataset.key === key) return;
    companion.actions.dataset.key = key;
    companion.actions.replaceChildren(...options.map(([page,label]) => {
      const button = element('button','',label);
      button.type = 'button';
      button.addEventListener('click',() => {
        if (page === 'invite') {
          const input = document.getElementById('vistraInviteEmail');
          input?.scrollIntoView({block:'center',behavior:reduced.matches ? 'instant' : 'smooth'});
          input?.focus({preventScroll:true});
        } else {
          navigate(page);
          const heading = document.querySelector('#dashboard-app .page.active h1');
          if (heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
        }
      });
      return button;
    }));
  }

  function place() {
    const page = document.querySelector('#dashboard-app .page.active');
    const route = page?.id.replace(/^page-/,'');
    if (!currentUser || !assistant.pageCopy[route]) {
      companion?.panel.remove();
      return;
    }
    if (route !== currentPage) {
      currentPage = route;
      selectedQuestion = null;
      context = null;
      contextLine = '';
      if (companion) {
        clearTimeout(companion.bubbleTimer);
        companion.expand(false);
      }
    }
    const inline = page.querySelector('#living-home-poki,[data-poki-result]');
    let slot = inline || page.querySelector('.poki-route-slot');
    if (!slot) {
      slot = element('div','poki-route-slot');
      const heading = page.querySelector('.page-header,.kp-heading');
      if (heading) heading.after(slot); else page.prepend(slot);
    }
    slot.hidden = false;
    companion ||= createCompanion();
    if (companion.panel.parentNode !== slot) slot.replaceChildren(companion.panel);
    companion.panel.dataset.placement = inline ? route : 'route';
    updateActions();
    updateDialogue();
  }

  function explain(text,question = null,open = false) {
    if (!companion?.panel.isConnected) return;
    clearTimeout(companion.bubbleTimer);
    contextLine = text;
    selectedQuestion = question;
    if (open) companion.expand(true);
    updateDialogue();
  }

  function progressBlock(host, kind) {
    let visual = host.querySelector(':scope > .living-progress');
    if (visual) return visual;
    visual = element('div','living-progress');
    visual.dataset.kind = kind;
    const text = element('div','living-progress-copy');
    text.append(element('strong'),element('span'));
    const tiles = element('div','living-progress-tiles');
    tiles.setAttribute('aria-hidden','true');
    visual.append(text,tiles);
    host.append(visual);
    return visual;
  }

  function paintProgress(visual, state, caption, tiles) {
    visual.dataset.state = state;
    const [copy,grid] = visual.children;
    const [heading,detail] = copy.children;
    if (heading.textContent !== caption) {
      heading.textContent = caption;
      animate(heading,[{transform:'translateY(5px)',opacity:.55},{transform:'translateY(0)',opacity:1}],{duration:260,easing:'ease-out'});
    }
    const initialCount = grid.children.length;
    while (grid.children.length < tiles.length) {
      const tile = element('div','living-progress-tile');
      tile.append(element('i'),element('span'));
      grid.append(tile);
    }
    [...grid.children].forEach((cell,index) => {
      const {label,fraction} = tiles[index];
      const fill = Math.max(0,Math.min(1,fraction));
      cell.style.setProperty('--fill',String(fill));
      cell.style.setProperty('--tile-order',index);
      cell.lastElementChild.textContent = label;
      if (index >= initialCount && fill) {
        animate(cell.firstElementChild,[{transform:'scaleX(0)'},{transform:`scaleX(${fill})`}],
          {duration:430,delay:index*45,fill:'backwards',easing:'cubic-bezier(.2,.8,.25,1)'});
      }
    });
    return detail;
  }

  function periodProgress(host, data) {
    if (!host) return;
    const period = data?.current_period || data?.period;
    const counts = data?.completion;
    if (!period || !counts) {
      host.querySelector(':scope > .living-progress')?.remove();
      return;
    }
    const progress = assistant.read(data,currentUser);
    const {owner,employees,required,currentScore} = progress;
    if (!Number.isFinite(employees) || !Number.isFinite(required) || required < 0) return;
    const labels = {official:'Hasil resmi tersedia',waiting:'Menunggu kontribusi tim',active:'Evaluasi berlangsung',empty:'Evaluasi belum dimulai'};
    const label = progress.progress === 'waiting' && progress.complete ? 'Menunggu hasil resmi' : labels[progress.progress];
    const detail = paintProgress(progressBlock(host,'period'),progress.progress,label,[
      {label:'Pemilik',fraction:Number(owner)},
      {label:'Karyawan',fraction:required ? employees / required : 1},
      {label:'Hasil resmi',fraction:Number(currentScore !== null)}
    ]);
    detail.textContent = `${Number(owner)}/1 pemilik dan ${employees}/${required} kontribusi minimum karyawan tervalidasi`;
  }

  function questionnaireProgress(tools, sections, answers, total) {
    const visual = progressBlock(tools,'questions');
    const state = answers === 0 ? 'empty' : answers === total ? 'done' : 'active';
    const detail = paintProgress(visual,state,state === 'done' ? 'Jawaban lengkap' : state === 'active' ? 'Sedang diisi' : 'Belum mulai diisi',sections);
    detail.textContent = `${answers} dari ${total} pertanyaan dijawab`;
    if (currentPage === 'formdata') {
      context = {answers,total};
      if (selectedQuestion === 'next') updateDialogue();
    }
    // The existing progressbar already exposes this information to assistive technology.
    visual.setAttribute('aria-hidden','true');
  }

  function teamNetwork(host, data) {
    const team = element('div','living-team');
    const meta = element('p','living-team-meta');
    const title = element('h3','living-team-title','Jaringan tim');
    title.id = 'living-team-title';
    const board = element('div','living-team-board');
    const connections = svgElement('svg',{class:'living-team-paths','aria-hidden':'true'});
    const nodes = element('ul','living-team-nodes');
    nodes.setAttribute('aria-labelledby',title.id);
    board.append(connections,nodes);
    team.append(title,meta,board);
    host.querySelector('h2').after(team);

    const members = data.members || [];
    const roster = teamHistory.get(currentUser) || new Map();
    if (currentUser) teamHistory.set(currentUser,roster);
    const contacts = new Set(members.map(member => String(member.email).trim().toLowerCase()));
    const layout = new Map();
    const snapshots = new Map();
    let records = [];
    let redrawFrame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(redrawFrame);
      redrawFrame = requestAnimationFrame(drawPaths);
    });
    observer.observe(board);

    function drawPaths() {
      const base = board.getBoundingClientRect();
      if (!base.width || !base.height) return;
      const hubRecord = records.find(record => record.role === 'owner') || records.find(record => record.status === 'active');
      const hub = layout.get(hubRecord?.key);
      if (!hub) return;
      const anchor = hub.getBoundingClientRect();
      const x0 = anchor.left + anchor.width / 2 - base.left;
      const y0 = anchor.top + anchor.height / 2 - base.top;
      const livePaths = new Set();
      records.forEach(record => {
        if (record === hubRecord) return;
        const rect = layout.get(record.key).getBoundingClientRect();
        const x = rect.left + rect.width / 2 - base.left;
        const y = rect.top + rect.height / 2 - base.top;
        const mx = (x0 + x) / 2;
        const my = (y0 + y) / 2;
        let path = paths.get(record.key);
        if (!path) {
          path = svgElement('path',{pathLength:1,'data-team-status':record.status});
          paths.set(record.key,path);
          connections.append(path);
          path.classList.add('living-path-enter');
        }
        path.setAttribute('d',`M${x0} ${y0} Q${mx} ${my + Math.min(30,Math.abs(x-x0)*.14)} ${x} ${y}`);
        livePaths.add(record.key);
      });
      for (const [key,path] of paths) {
        if (!livePaths.has(key)) { path.remove(); paths.delete(key); }
      }
    }

    const paths = new Map();
    function update(invitations) {
      const pending = new Map();
      invitations.forEach(invitation => {
        const email = String(invitation.invited_email || '').trim();
        const key = email.toLowerCase();
        if (invitation.invitation_status === 'pending' && key && !contacts.has(key)) pending.set(key,email);
      });
      records = members.map(member => ({
        key:`member:${member.id ?? member.email}`, email:member.email, role:member.role,
        status:Number(member.is_active) === 1 ? 'active' : 'inactive',
        contribution:member.is_validated === true || Number(member.is_validated) === 1 || (member.submission_status === 'validated' && Number(member.validation_pass) === 1) ? 'validated' :
          member.submission_status === 'rejected' ? 'rejected' : member.has_submitted === true || Number(member.has_submitted) === 1 ? 'submitted' : 'empty'
      })).concat([...pending].map(([key,email]) => ({key:`invite:${key}`,email,role:'invite',status:'pending'})));
      team.hidden = records.length === 0;
      nodes.dataset.layout = records.length <= 7 ? 'orbit' : 'grid';
      meta.textContent = `${records.filter(record => record.status === 'active').length} anggota aktif${pending.size ? ` · ${pending.size} undangan tertunda` : ''}`;
      const prior = new Map([...layout].map(([key,node]) => [key,node.getBoundingClientRect()]));
      const activeKeys = new Set(records.map(record => record.key));
      for (const [key,node] of layout) {
        if (!activeKeys.has(key)) { node.remove(); layout.delete(key); }
      }
      for (const record of records) {
        if (layout.has(record.key)) continue;
        const contribution = {validated:'Tervalidasi',submitted:'Menunggu validasi',rejected:'Perlu perbaikan',empty:'Belum mengisi'}[record.contribution];
        const label = record.role === 'owner' ? 'Pemilik' : record.role === 'invite' ? 'Undangan' : 'Karyawan';
        const status = {active:'Aktif',inactive:'Nonaktif',pending:'Menunggu'}[record.status];
        const member = element('li','living-team-node');
        member.dataset.teamRole = record.role;
        member.dataset.teamStatus = record.status;
        if (record.contribution) member.dataset.contribution = record.contribution;
        const card = element('div','living-team-card');
        card.dataset.livingMagnet = '';
        const icon = element('span','living-avatar');
        const name = data.umkm?.umkm_name || data.umkm?.name || record.email;
        avatar(icon,name,data.umkm?.sektor,record.role === 'owner' ? data.umkm?.logo_url : null,record.role === 'owner' ? '' : record.email);
        const info = element('div','living-team-info');
        info.append(element('strong','',record.email),element('small','',`${label} · ${status}`));
        if (record.status === 'active' && data.current_period && contribution) info.append(element('span','living-team-contribution',contribution));
        card.append(icon,info);
        member.append(card);
        layout.set(record.key,member);
        nodes.append(member);
      }

      // Lay out first, then animate the inner cards so paths follow the stable grid.
      drawPaths();
      records.forEach((record,index) => {
        const node = layout.get(record.key);
        const card = node.firstElementChild;
        const before = prior.get(record.key);
        const after = node.getBoundingClientRect();
        if (before) {
          const dx = before.left - after.left, dy = before.top - after.top;
          if (dx || dy) animate(card,[{translate:`${dx}px ${dy}px`},{translate:'0 0'}],{duration:460,easing:'cubic-bezier(.2,.8,.24,1.12)'});
        } else {
          const priorStatus = roster.get(record.key);
          const contributionChanged = record.contribution === 'validated' && priorStatus && priorStatus !== 'validated';
          const joined = record.status === 'active' && roster.size && !roster.has(record.key);
          if (contributionChanged || joined) node.dataset.arrival = contributionChanged ? 'validated' : 'joined';
          animate(card,[{scale:'.9',opacity:0,translate:'0 8px'},{scale:'1',opacity:1,translate:'0 0'}],
            {duration:460,delay:Math.min(180,index*34),fill:'backwards',easing:'cubic-bezier(.2,.8,.24,1.12)'});
        }
        if (record.role !== 'invite') snapshots.set(record.key,record.contribution);
      });
      for (const [key,value] of snapshots) roster.set(key,value);
    }

    return {update,dispose() { observer.disconnect(); cancelAnimationFrame(redrawFrame); }};
  }

  const teamHistory = new WeakMap();
  const teams = new Map();
  const cleanup = new MutationObserver(() => {
    for (const [host,team] of teams) {
      if (!host.isConnected) { team.dispose(); teams.delete(host); }
    }
  });
  cleanup.observe(document.getElementById('umkm-summary-content'),{childList:true,subtree:true});

  function home(data,user) {
    const tenant = user?.role === 'owner' || user?.role === 'employee';
    if (currentUser !== user) {
      currentData = null;
      currentPage = null;
      context = null;
      contextLine = '';
      selectedQuestion = null;
    }
    currentUser = tenant ? user : null;
    if (data || !currentUser) currentData = data;
    model = assistant.read(currentData,currentUser);
    const umkm = currentData?.umkm;
    const name = umkm?.umkm_name || umkm?.name || user?.umkm_name;
    if (tenant && name) {
      const sector = umkm?.sektor || user.sektor;
      const logo = umkm?.logo_url || user.logo_url;
      for (const host of document.querySelectorAll('.home-context .panel-icon,#topbarInitial,#profileDropInitial,.kp-avatar')) {
        avatar(host,name,sector,logo);
      }
    }
    periodProgress(document.querySelector('.home-context'),tenant ? currentData : null);
  }

  function summary(box,data) {
    if (currentUser) {
      currentData = data;
      model = assistant.read(data,currentUser);
    }
    const root = box.querySelector('.v3-summary-profile');
    const umkm = data.umkm || {};
    const name = umkm.umkm_name || umkm.name || currentUser?.umkm_name;
    if (root && name) {
      const identity = element('span','living-avatar living-summary-avatar');
      avatar(identity,name,umkm.sektor || currentUser?.sektor,umkm.logo_url);
      root.firstElementChild.querySelector('h2')?.before(identity);
    }
    const host = box.querySelector('.v3-summary-members');
    if (host) {
      const team = teamNetwork(host,data);
      teams.set(host,team);
      team.update([]);
    }
    periodProgress(box.querySelector('.summary-completion'),data);
    healthScene(box,data);
    place();
  }

  function healthScene(box,data) {
    const slot = box.querySelector('[data-poki-result]');
    if (!slot || model?.currentScore === null) return;
    const strip = element('div','poki-health-factors');
    const reading = element('p','poki-health-reading');
    reading.setAttribute('role','status');
    reading.hidden = true;
    strip.setAttribute('role','group');
    strip.setAttribute('aria-label','Pilih faktor hasil resmi periode ini');
    for (const factor of FACTOR_PROFILE_FACTORS) {
      const raw = data.current_factor_scores?.[factor.code]?.factor_score ?? data.current_result?.['score_' + factor.key];
      if (raw == null || String(raw).trim() === '' || !Number.isFinite(Number(raw)) || Number(raw)<0 || Number(raw)>1) continue;
      const score = Number(raw) * 5;
      const marker = element('button','poki-health-factor');
      marker.type = 'button';
      marker.style.setProperty('--factor-value',Number(raw));
      marker.setAttribute('aria-pressed','false');
      marker.append(element('span','',factor.label),element('strong','',assistant.fmt.format(score)));
      marker.addEventListener('click',() => {
        [...strip.children].forEach(button => button.setAttribute('aria-pressed',String(button === marker)));
        const definition = document.querySelector(`.ky-factor[data-factor="${factor.code}"]`)?.dataset.desc;
        const text = `${factor.label} memperoleh ${assistant.fmt.format(score)}/5 pada periode ini.${definition ? ' ' + definition : ''}`;
        reading.hidden = false;
        reading.textContent = text;
        chartReading(reading);
        explain(text);
      });
      strip.append(marker);
    }
    if (strip.childElementCount) slot.after(strip,reading);
  }

  function invitations(box, rows) {
    const host = box?.querySelector('.v3-summary-members');
    teams.get(host)?.update(rows);
    const panel = box?.querySelector('#vistra-invitation-panel');
    if (!panel) return;
    let link = panel.querySelector('.living-invite-link');
    if (!link) {
      link = element('a','living-invite-link','Lihat hubungan tim');
      link.href = '#living-team-title';
      link.addEventListener('click',event => {
        const target = host?.querySelector('.living-team-title');
        if (!target || target.closest('[hidden]')) return;
        event.preventDefault();
        target.tabIndex = -1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'center',behavior:reduced.matches ? 'instant' : 'smooth'});
      });
      panel.querySelector('h2').after(link);
    }
    link.hidden = !host?.querySelector('.living-team:not([hidden])');
  }

  function chartReading(node) {
    if (!node) return;
    animate(node,[{opacity:.5,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:250,easing:'ease-out'});
    for (const bar of node.querySelectorAll('i')) {
      animate(bar,[{scale:'0 1'},{scale:'1 1'}],{duration:420,easing:'cubic-bezier(.18,.75,.24,1)'});
    }
  }

  document.getElementById('page-umkmrec').addEventListener('toggle',event => {
    const card = event.target;
    if (!card.matches('.recommend-detail[open]')) return;
    chartReading(card.querySelector('ol'));
    explain(card.dataset.recommendationNote);
  },true);

  function installMotion() {
    const magnet = '[data-living-magnet], .home-atlas :is(.btn-primary,.btn-secondary), .auth-form-wrap .btn-auth, .account-trigger';
    let active, frame = 0, tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0;
    function spring() {
      frame = 0;
      if (!active?.isConnected || reduced.matches) {
        active?.style.removeProperty('--mag-x');
        active?.style.removeProperty('--mag-y');
        active = null;
        x = y = vx = vy = 0;
        return;
      }
      vx = (vx + (tx-x)*.19)*.68;
      vy = (vy + (ty-y)*.19)*.68;
      x += vx;
      y += vy;
      active.style.setProperty('--mag-x',`${x.toFixed(2)}px`);
      active.style.setProperty('--mag-y',`${y.toFixed(2)}px`);
      if (Math.abs(tx-x)+Math.abs(ty-y)+Math.abs(vx)+Math.abs(vy) > .05) frame = requestAnimationFrame(spring);
    }
    function settle() {
      tx = ty = 0;
      if (!frame) frame = requestAnimationFrame(spring);
    }
    document.addEventListener('pointermove',event => {
      if (reduced.matches || !finePointer.matches || event.pointerType === 'touch') return;
      const target = event.target.closest(magnet);
      if (!target || target.disabled) { if (active && (tx || ty)) settle(); return; }
      if (target !== active) {
        active?.style.removeProperty('--mag-x');
        active?.style.removeProperty('--mag-y');
        active = target;
        x = y = vx = vy = 0;
      }
      const rect = target.getBoundingClientRect();
      tx = Math.max(-4,Math.min(4,(event.clientX - rect.left - rect.width/2)*.08));
      ty = Math.max(-4,Math.min(4,(event.clientY - rect.top - rect.height/2)*.12));
      if (!frame) frame = requestAnimationFrame(spring);
    },{passive:true});
    document.addEventListener('pointerleave',settle);
    window.addEventListener('blur',settle);
    reduced.addEventListener('change',settle);
    document.addEventListener('click',event => {
      const button = event.target.closest('button:not(:disabled)');
      if (!button) return;
      animate(button,[{scale:'.965'},{scale:'1.015',offset:.55},{scale:'1'}],{duration:210,easing:'ease-out'});
    });
  }

  bindRegistration();
  installMotion();
  window.VistraLiving = {home,summary,invitations,registrationSuccess,questionnaireProgress,place,explain,avatar,chartReading};
})();
