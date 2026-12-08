(() => {
  'use strict';

  const moods = {
    resting:['Beristirahat','Aku menunggu hasil resmi gabungan usahamu.','Aku masih beristirahat. Mari lihat apa yang perlu disiapkan.'],
    unwell:['Perlu perhatian','Mari mulai dari bagian usaha yang paling membutuhkan perhatian.','Kita mulai pelan-pelan dari satu tindakan yang bisa dilakukan.'],
    growing:['Bertumbuh','Usahamu sedang membangun kebiasaan yang lebih kuat.','Ayo pilih satu kebiasaan yang bisa kamu perkuat bulan ini.'],
    healthy:['Sehat','Usahamu punya fondasi yang sehat. Mari pertahankan yang sudah berjalan baik.','Kerja timmu mulai terlihat. Ayo pertahankan faktor terkuat.'],
    thriving:['Berkembang pesat','Usahamu menunjukkan hasil yang kuat. Mari lihat cara menjaga momentum ini.','Aku ikut senang! Bagikan praktik yang berhasil dengan tim.']
  };
  const questions = [
    ['next','Apa langkah saya sekarang?'],
    ['health','Kenapa skor usaha saya seperti ini?'],
    ['factor','Faktor apa yang perlu diperbaiki?'],
    ['status','Apa yang masih kurang dari evaluasi?'],
    ['action','Bagaimana cara meningkatkan kesehatan usaha?']
  ];
  const pageCopy = {
    home:'Aku POKI. Mari lihat kondisi usahamu dan tentukan langkah berikutnya.',
    umkmsummary:'Mari baca hasil resmi dan kontribusi tim pada periode ini.',
    formdata:'Aku bisa membantu membaca status dan petunjuk evaluasi.',
    factor:'Pilih faktor untuk memahami nilai dan artinya bagi usaha.',
    distribution:'Pilih rentang skor untuk membaca jumlah UMKM di dalamnya.',
    comparison:'Pilih faktor untuk melihat selisih dengan data pembanding.',
    umkmrec:'Jelajahi rekomendasi, lalu pilih langkah yang sesuai dengan usahamu.',
    profile:'Dari sini kamu bisa menuju evaluasi dan meninjau kesehatan usaha.'
  };
  const fmt = new Intl.NumberFormat('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});
  const present = value => value === true || value === 1 || value === '1';
  const validScore = value => {
    if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
    const score = Number(value);
    return Number.isFinite(score) && score >= 0 && score <= 5 ? score : null;
  };
  const officialScore = result => result?.status === 'published' ? validScore(result.score_on_5) : null;
  const pose = score => score === null ? 'resting' : score < 2.5 ? 'unwell' : score < 3.5 ? 'growing' : score < 4.25 ? 'healthy' : 'thriving';

  function read(data,user) {
    const current = data?.current_result;
    const latest = data?.latest_result;
    const result = officialScore(latest) !== null ? latest : current;
    const score = officialScore(result);
    const period = data?.current_period || data?.period;
    const currentScore = current && period && String(current.period_id) === String(period.id) ? officialScore(current) : null;
    const isCurrent = result === current || (current?.id != null && String(current.id) === String(result?.id));
    const source = isCurrent ? data?.current_factor_scores : data?.factor_scores;
    const factors = score === null ? [] : FACTOR_PROFILE_FACTORS.flatMap(factor => {
      const raw = source?.[factor.code]?.factor_score ?? (result === latest ? data?.factor_scores?.[factor.code]?.factor_score : null) ?? result?.['score_' + factor.key];
      const normalized = validScore(raw);
      return normalized !== null && normalized <= 1 ? [{...factor,score:normalized*5}] : [];
    }).sort((a,b) => a.score - b.score);
    const members = Array.isArray(data?.members) ? data.members : [];
    const member = members.find(item => (user?.id != null && String(item.id) === String(user.id)) ||
      (user?.email && String(item.email).toLowerCase() === user.email.toLowerCase()));
    const completion = data?.completion;
    const owner = present(completion?.owner_submitted);
    const employees = Number(completion?.validated_employee_responses);
    const required = Number(completion?.required_employee_responses);
    const complete = present(completion?.complete);
    const underway = owner || employees > 0 || members.some(item => present(item.has_submitted));
    const progress = currentScore !== null ? 'official' : complete || owner ? 'waiting' : underway ? 'active' : 'empty';
    return {result,score,currentScore,state:pose(score),period,factors,member,completion,owner,employees,required,progress,complete};
  }

  function status(model,user) {
    if (!model.period) return 'Belum ada periode evaluasi yang dapat dibaca.';
    const member = model.member;
    const own = present(member?.is_validated) ? 'Jawabanmu sudah tervalidasi.' :
      member?.submission_status === 'rejected' ? 'Jawabanmu perlu perbaikan.' :
      present(member?.has_submitted) ? 'Jawabanmu sedang menunggu validasi.' :
      member ? 'Kamu belum mengirim evaluasi pada periode ini.' : 'Status kontribusi akunmu belum tersedia.';
    if (model.currentScore !== null) return `Hasil resmi ${model.period.period_name || 'periode ini'} sudah tersedia. ${own}`;
    if (!model.completion || !Number.isFinite(model.employees) || !Number.isFinite(model.required)) return own;
    if (model.complete) return `${own} Kontribusi minimum sudah terpenuhi. Hasil resmi masih ditunggu.`;
    const team = model.employees >= model.required ? 'Kontribusi minimum karyawan terpenuhi.' :
      `Evaluasi gabungan masih membutuhkan ${model.required - model.employees} kontribusi karyawan tervalidasi.`;
    if (user.role === 'employee') return `${own} ${team}`;
    return `${own} ${team} ${model.owner ? '' : 'Kontribusi pemilik juga belum tervalidasi.'}`.trim();
  }

  function answer(key,model,user,page,context) {
    const first = model.factors[0], last = model.factors.at(-1);
    let ranks = 'Rincian skor faktor resmi belum tersedia.';
    if (model.factors.length === 1) ranks = `Faktor yang tersedia adalah ${first.label} (${fmt.format(first.score)}/5).`;
    else if (first) {
      const low = fmt.format(first.score);
      const high = fmt.format(last.score);
      const names = value => model.factors.filter(item => fmt.format(item.score) === value).map(item => item.label).join(', ');
      ranks = low === high ? `Semua faktor yang tersedia memiliki nilai ${low}/5 pada presisi tampilan.` :
        `Faktor terendah yang tersedia adalah ${names(low)} (${low}/5). Faktor tertinggi adalah ${names(high)} (${high}/5).`;
    }
    if (key === 'health') return model.score === null ? 'Skor kesehatan resmi belum tersedia. VISTRA menggabungkan faktor dari pemilik dan karyawan setelah syarat evaluasi terpenuhi.' :
      `Skor resmi${model.result?.period_name ? ' untuk ' + model.result.period_name : ''} adalah ${fmt.format(model.score)}/5. ${ranks}`;
    if (key === 'factor') return ranks;
    if (key === 'status') return status(model,user);
    if (key === 'action') {
      if (!first) return 'Setelah skor faktor resmi tersedia, aku bisa membantu memilih tindakan dari rekomendasi VISTRA.';
      const step = getFactorRecommendation({lowestFactorKey:first.code,faktorTerendah:first.label,scores:{[first.key]:first.score}}).actions[0];
      return `${first.label} bisa menjadi titik awal. ${user.role === 'employee' ? 'Bahas langkah ini bersama pemilik usaha. ' : ''}${step}`;
    }
    if (page === 'formdata' && context?.answers != null && context.total) {
      const remaining = context.total - context.answers;
      return remaining > 0
        ? `Ada ${remaining} pertanyaan lagi. Baca setiap pernyataan dan pilih sesuai kondisi yang kamu amati.`
        : 'Semua pertanyaan sudah dijawab. Tinjau kembali jawabanmu sebelum mengirim evaluasi.';
    }
    if (model.currentScore !== null) return first
      ? `Tinjau hasil resmi dan buka ${first.label} untuk menentukan satu langkah perbaikan yang relevan.`
      : 'Buka Ringkasan UMKM untuk membaca hasil resmi periode ini.';
    if (model.member && !present(model.member.has_submitted) && ['open','published'].includes(model.period?.status)) return 'Mulai dari kontribusi akunmu pada halaman Evaluasi usaha.';
    return status(model,user);
  }

  window.VistraPokiAssistant = {moods,questions,pageCopy,read,answer,fmt};
})();
