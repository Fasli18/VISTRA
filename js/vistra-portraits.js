(() => {
  'use strict';

  const palettes = [
    ['#eddff8','#3e3266','#f0ab7f','#de815f','#473044','#a78bd6'],
    ['#e5efd1','#36534a','#a56249','#854a38','#302c3e','#a4c375'],
    ['#f6e1d3','#683947','#e7a076','#c77a59','#4b2b37','#e49188'],
    ['#e1e6fc','#363866','#c57e59','#a55c44','#343046','#9caaea']
  ];
  const outlines = {
    food: {
      neck:'M29 57v11h18V54', face:'M22 28q4-14 18-13 17 2 17 20l-3 13Q50 62 37 63 23 60 20 48z',
      back:'M15 35Q10 15 30 12q25-8 31 13l-1 22-12-19-25 13z',
      front:'M18 30q7-12 22-10 11 0 17 12l-5 4q-6-10-15-9l-14 9z',
      shirt:'M2 88q2-19 24-20l6-3 7 11 8-11 6 3q20 2 24 20v10H2z',
      gear:`<path fill="#fff5e7" d="M11 26q-6-8 1-14 5-4 12-2 2-10 12-10 9 0 13 7 11-2 14 7 2 8-6 12l-1 7q-20-5-41 2z"/><path fill="none" stroke="#cbb8c8" d="M15 29q23-6 40-2M29 11l1 9m14-10 1 8"/><path fill="var(--outfit)" d="M23 70l5-2 1 13h20l2-13 5 2-2 26H24z"/><path fill="#ffe8b5" d="M53 91q4-12 10-16 4-3 7 0 3 5-4 9l-11 9z"/>`,
      smile:'M34 50q4 6 9 0'
    },
    fashion: {
      neck:'M33 52l-1 17 17-1-4-15', face:'M24 27q5-14 18-14 14 2 15 16l-2 16q-4 14-15 16-14-2-17-17z',
      back:'M16 38Q9 13 28 8q11-10 25 2 15 4 13 20l-1 35q-10 13-19 5l-24 2Q9 69 16 38z',
      front:'M17 34q-1-24 22-24 14 0 20 15-13 2-20-6-8 14-22 15z',
      shirt:'M1 96q4-24 26-31l9-2 8 11 5-12 8 5q19 8 21 29z',
      gear:`<path fill="var(--outfit)" d="m27 65 9-4 8 13-6 21-15-17 7-3zm22-4 8 6-3 11-4 2-12 15 6-21z"/><path fill="var(--accent)" d="M19 19q1-13 19-16 16-3 24 11l-20 2-7 4z"/><path fill="none" stroke="#f6cf89" stroke-width="2" d="M54 46q7 0 5 7-3 5-6 1M16 80q14 4 22 14m18-21q-3 9-1 19" stroke-dasharray="2 2"/>`,
      smile:'M35 50q4 3 8-1'
    },
    retail: {
      neck:'M28 55l-3 15h24l-3-15', face:'M20 31q3-17 21-17 15 2 16 17l-2 18Q50 62 37 62 22 60 19 46z',
      back:'M14 41Q8 25 18 13q10-11 31-5 16 5 14 25l-4 15-7-12-29-8-5 14z',
      front:'M14 36q4-20 21-19 12 0 22 12l-4 9-5-11q-12 8-27 6l-2 6z',
      shirt:'M0 96q1-22 16-26l12-6q11 10 20 0l10 3q20 5 21 29z',
      gear:`<path fill="var(--accent)" d="M15 24q-1-19 18-20 14 0 19 16l14 3q4 4-4 6l-15-5-32 4z"/><path fill="#fff5da" d="M30 13h7v5h-7z"/><path fill="var(--outfit)" d="m20 67 8-2 1 20h20l-1-21 8 3 1 29H19z"/><path fill="#e3ae73" d="m46 78 28-4 3 22H46z"/><path fill="#fff0cf" d="m61 76 6-1 1 12-6 1z"/>`,
      smile:'M32 49q6 7 12 0'
    },
    studio: {
      neck:'M29 54v15h19V53', face:'M23 28q4-14 17-14 16 2 17 17l-3 17q-3 13-16 14-13-1-17-16z',
      back:'M16 36q-7-22 10-28 19-11 33 7 8 11 1 27l-7-14-31 10z',
      front:'M18 37q-3-14 5-21 13 6 25-8 7 5 10 15-12 9-26 4-7 7-14 10z',
      shirt:'M1 96q3-22 24-29l8-5 7 10 8-10 9 5q19 7 22 29z',
      gear:`<path fill="var(--accent)" d="M22 78q9-14 17-10 8-5 19 4l-6 9-27 4z"/><path fill="#fff4da" d="M48 79q8-6 19-6l2 18q-13 0-20 4-7-4-18-2l-1-18q10-2 18 4z"/><path fill="none" stroke="#cfb0af" d="M48 81l1 12m-14-9 8 1m10 0 10-3"/>`,
      smile:'M34 50q4 4 9 0'
    }
  };

  function hash(text) {
    let value = 2166136261;
    for (const character of text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')) {
      value = Math.imul(value ^ character.codePointAt(0),16777619);
    }
    return value >>> 0;
  }
  function sectorKey(sector = '') {
    const key = String(sector).toLowerCase();
    if (/makanan|minuman|kuliner/.test(key)) return 'food';
    if (/fashion|fesyen|busana|tekstil/.test(key)) return 'fashion';
    if (/grosir|retail|ritel|perdagangan/.test(key)) return 'retail';
    return 'studio';
  }
  function markup(name,sector,variant = '') {
    const key = sectorKey(sector);
    const portrait = outlines[key];
    const seed = hash(String(name || '') + '|' + variant);
    const [paper,outfit,skin,shade,hair,accent] = palettes[seed % palettes.length];
    const eye = (x,y) => (seed & 16)
      ? `<path fill="none" d="M${x-2} ${y+1}q2-4 4 0"/>`
      : `<ellipse fill="#2b2434" stroke="none" cx="${x}" cy="${y}" rx="1.35" ry="2.15"/>`;
    return `<svg class="sector-portrait" data-sector-character="${key}" viewBox="0 0 80 96" aria-hidden="true" focusable="false" style="--accent:${accent};--outfit:${outfit}">
      <path fill="${paper}" d="M0 0h80v96H0z"/>
      <path fill="#fff" opacity=".35" d="M0 57a46 46 0 0 1 80-22v27A53 53 0 0 0 0 71z"/>
      <g class="portrait-body" transform="translate(${(seed >> 5 & 3)-1} 3)">
        <path fill="${hair}" d="${portrait.back}"/><path fill="${outfit}" d="${portrait.shirt}"/>
        <path fill="${shade}" d="${portrait.neck}"/><ellipse fill="${shade}" cx="20" cy="41" rx="4" ry="6"/>
        <path fill="${skin}" d="${portrait.face}"/><path fill="${hair}" d="${portrait.front}"/>
        <path fill="none" stroke="${shade}" stroke-linecap="round" opacity=".8" d="M39 39l-1 6h2"/>
        <g stroke="#392331" stroke-width="1.3" stroke-linecap="round">${eye(31,38)}${eye(46,38)}<path fill="none" d="${portrait.smile}"/></g>
        <path fill="none" stroke="${hair}" stroke-linecap="round" d="M28 34q3-2 6 0m9 0q3-2 6 0"/>
        <ellipse fill="#da6d76" opacity=".44" cx="27" cy="46" rx="3.3" ry="1.8"/><ellipse fill="#da6d76" opacity=".44" cx="51" cy="46" rx="3.3" ry="1.8"/>
        ${seed & 32 ? '<circle cx="49" cy="48" r=".8" fill="#6b3c3b"/>' : ''}
        <g class="portrait-accessory">${portrait.gear}</g>
      </g>
    </svg>`;
  }

  window.VistraPortrait = {markup,sectorKey};
})();
