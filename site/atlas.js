/* ATLAS: concursos e notícias desenhados a partir dos dados, com recolha diária lida do repositório.
   A página traz uma cópia dos dados (para abrir sempre); se houver dados mais recentes no repositório, redesenha. */
(function(){
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fold = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const MES = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DAY = 864e5;
const today0 = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const fmt = d => `${d.getDate()} ${MES[d.getMonth()]} ${d.getFullYear()}`;
const fmtLong = s => { const [y,m,d] = s.split('-').map(Number); return `${d} de ${MESES[m-1]} de ${y}`; };
const parse = s => { const [a,b] = s.split('T'); const [y,m,d] = a.split('-').map(Number); const [h,mi] = (b||'23:59').split(':').map(Number); return new Date(y, m-1, d, h, mi); };
const eur = v => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
const EXT = '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5L3 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

const CFG = (() => { try { return JSON.parse($('#atlas-cfg').textContent); } catch(_) { return {}; } })();
const SEC = CFG.sec || {};
const SECORDER = CFG.secOrder || Object.keys(SEC);
const secOf = id => SEC[id] || {nome: 'Portugal', cor: '#bdbdbd'};

function statusOf(due){
  const now = new Date();
  if (due >= now) return 'aberto';
  return (now - due) <= 365*DAY ? 'encerrado' : 'arquivo';
}
const LABEL = {aberto:'Propostas abertas', encerrado:'Prazo encerrado', arquivo:'Arquivo'};
/* cor do prazo: verde com mais de 15 dias, amarelo nos últimos 15, vermelho depois de fechar */
const urgOf = (due, st) => st !== 'aberto' ? 'vermelho' : (daysTo(due) > 15 ? 'verde' : 'amarelo');
/* parecer: o Pedro pediu que a recomendação nomeie a OA (17 Nov. 2026) */
const REC = {sim: ['Recomendado pela OA', '✓', 'Recomendados pela OA', 'Recomendado pela Ordem dos Arquitectos'],
             nao: ['Não recomendado pela OA', '✕', 'Não recomendados pela OA', 'Não recomendado pela Ordem dos Arquitectos'],
             sem: ['Sem parecer', '–', 'Sem parecer', 'Sem parecer da Ordem dos Arquitectos']};
function recLabels(){
  document.querySelectorAll('.fb[data-k="rec"]').forEach(b => {
    const r = REC[b.dataset.v]; if (!r) return;
    const t = [...b.childNodes].find(n => n.nodeType === 3);
    if (t) t.textContent = r[2] + ' '; b.title = r[3];
    const lab = b.parentNode.querySelector('.lab'); if (lab) lab.textContent = 'Parecer da OA';
  });
}
const daysTo = due => Math.round((new Date(due.getFullYear(), due.getMonth(), due.getDate()) - today0()) / DAY);
function dueText(due, st){
  const days = daysTo(due);
  if (st === 'aberto') return `Entrega até <b>${fmt(due)}</b> · ${days === 0 ? 'termina hoje' : days === 1 ? 'termina amanhã' : `faltam ${days} dias`}`;
  const ago = -days, mo = Math.round(ago/30.4);
  const rel = ago < 31 ? `há ${ago} dia${ago===1?'':'s'}` : ago < 365 ? `há ${Math.max(1,mo)} ${mo > 1 ? 'meses' : 'mês'}` : 'há mais de um ano';
  return `Entrega a ${fmt(due)}, encerrou ${rel}`;
}

/* ---------- dados: cópia embutida e versão do repositório ---------- */
function snap(id){ try { return JSON.parse($('#' + id).textContent); } catch(_) { return null; } }
async function fresh(name, local){
  if (!CFG.data) return local;
  try {
    const r = await fetch(CFG.data + name + '?t=' + Math.floor(Date.now() / 36e5), {cache: 'no-store'});
    if (!r.ok) return local;
    const d = await r.json();
    return (!local || (d.actualizado || '') >= (local.actualizado || '')) ? d : local;
  } catch(_) { return local; }
}

/* ---------- concursos ---------- */
function concursoCard(c){
  const s = secOf(c.sec), due = parse(c.entrega), st = statusOf(due), u = urgOf(due, st);
  const rec = c.recomendacao || 'sem', days = daysTo(due);
  const figs = [];
  const pt = c.premios_total || (c.premios && c.premios.length ? c.premios.reduce((a,p) => a + p[1], 0) : null);
  if (c.premios && c.premios.length) {
    const f = c.premios[0];
    figs.push(['Prémios', eur(pt), c.premios_nota || (/º$/.test(f[0]) ? `${f[0]} prémio ${eur(f[1])}` : `${f[0]} ${eur(f[1])}`)]);
  }
  if (c.valor_base) figs.push(['Valor base do projecto', eur(c.valor_base), 'mais IVA']);
  if (c.custo_obra) figs.push(['Custo máximo da obra', eur(c.custo_obra), 'mais IVA']);
  if (c.esclarecimentos) figs.push(['Esclarecimentos até', fmt(parse(c.esclarecimentos)), '']);
  const fonte = (CFG.fontesC || {})[c.fonte] || {nome: c.fonte};
  const meta = [c.promotor, c.local, c.programa].filter(Boolean).join(' · ');
  const links = `<a class="lnk dark" href="${esc(c.url)}" target="_blank" rel="noopener">Ver em ${esc(fonte.curto || fonte.nome)} ${EXT}</a>` +
    (c.links || []).map(([t,uu]) => `<a class="lnk" href="${esc(uu)}" target="_blank" rel="noopener">${esc(t)} ${EXT}</a>`).join('');
  // marcador de tempo: dias que faltam, ou fecho
  let tm;
  if (st === 'aberto') tm = `<div class="tm" data-u="${u}" title="Entrega até ${fmt(due)}"><b>${days}</b><span>${days === 1 ? 'dia' : 'dias'}</span></div>`;
  else tm = `<div class="tm" data-u="vermelho" title="Prazo encerrado a ${fmt(due)}"><b>✕</b><span>fechado</span></div>`;
  // barra do tempo decorrido entre a publicação e a entrega
  let bar = '';
  if (c.publicado) {
    const p0 = parse(c.publicado), total = due - p0;
    const frac = st === 'aberto' ? Math.min(1, Math.max(0, (Date.now() - p0) / (total || 1))) : 1;
    bar = `<div class="tbar" data-u="${u}" aria-hidden="true"><i style="width:${(frac * 100).toFixed(1)}%"></i></div>
<div class="tdates"><span>Publicado a ${fmt(p0)}</span><span>Entrega a ${fmt(due)}</span></div>`;
  }
  const q = fold([c.titulo, c.promotor, c.local, c.programa, c.tipo, s.nome, REC[rec][0]].join(' '));
  const el = document.createElement('article');
  el.className = 'cc'; el.style.setProperty('--c', s.cor);
  Object.assign(el.dataset, {st, u, rec, sec: c.sec || '', prog: c.programa || '', q});
  el._due = due;
  el.id = 'c-' + (c.id || ''); el._c = c;           /* para o mapa dos concursos (concursos-mapa.js) */
  el.innerHTML = `<div class="band"></div><div class="in">
<div class="top"><span class="st" data-s="${st}" data-u="${u}">${LABEL[st]}</span><span class="rec" data-r="${rec}" title="${REC[rec][3]}"><b>${REC[rec][1]}</b>${REC[rec][0]}</span></div>
<div class="due">${dueText(due, st)}</div>
<h3><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.titulo)}</a></h3>
${meta ? `<div class="meta">${esc(meta)}</div>` : ''}
${bar}
${c.tipo ? `<div class="tipo">${esc(c.tipo)}</div>` : ''}
${figs.length ? '<div class="figs">' + figs.map(([a,b,x]) => `<div class="fg"><small>${esc(a)}</small><b>${esc(b)}</b>${x ? `<span>${esc(x)}</span>` : ''}</div>`).join('') + '</div>' : ''}
${c.nota ? `<p class="note">${esc(c.nota)}</p>` : ''}
<div class="lnks">${links}</div>
<div class="src">Fonte: ${esc(fonte.nome)}</div></div>${tm}`;
  return el;
}
function renderConcursos(d){
  const list = $('#clist'); if (!list) return;
  const rank = {aberto:0, encerrado:1, arquivo:2};
  const cards = (d.concursos || []).map(concursoCard)
    .sort((a,b) => rank[a.dataset.st] - rank[b.dataset.st] || (a.dataset.st === 'aberto' ? a._due - b._due : b._due - a._due));
  const order = [...SECORDER, ''];
  const groups = order.map(id => {
    const own = cards.filter(cd => (cd.dataset.sec || '') === id);
    if (!own.length) return null;
    const s = id ? secOf(id) : {nome: 'Outras localizações', cor: '#bdbdbd'};
    const g = document.createElement('section');
    g.className = 'cgroup'; g.dataset.group = id || 'outras'; g.style.setProperty('--c', s.cor);
    g.innerHTML = `<h2 class="cgh"><i></i>${esc(s.nome)}<span class="gn num"></span></h2><div class="clist-in"></div>`;
    $('.clist-in', g).append(...own);
    return g;
  }).filter(Boolean);
  list.replaceChildren(...groups);
  const sel = $('select[data-k="prog"]');
  if (sel) {
    const progs = [...new Set((d.concursos || []).map(c => c.programa).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt'));
    sel.innerHTML = '<option value="all">Todos os programas</option>' + progs.map(p => `<option>${esc(p)}</option>`).join('');
  }
  const upd = $('#upd-c'); if (upd && d.actualizado) upd.textContent = fmtLong(d.actualizado);
  const fl = $('#fontes-c');
  if (fl && d.fontes) fl.innerHTML = d.fontes.map(f => `<div class="fonte"><span class="pill ${f.estado === 'ligada' ? 'dark' : 'out'}">${f.estado === 'ligada' ? 'Ligada' : 'A ligar'}</span><b>${esc(f.nome)}</b><p>${esc(f.nota)}</p><a href="${esc(f.url)}" target="_blank" rel="noopener">Abrir a fonte ${EXT}</a></div>`).join('');
}

/* ---------- notícias ---------- */
/* por ordem do calendário, agrupadas por mês (pedido do Pedro, 18 Nov. 2026); cada notícia leva a cor da sua região,
   cinzento se for nacional (sem região própria) e verde se for internacional (no estrangeiro) */
const NEXTRA = {NAC: {nome: 'Nacional', cor: '#8c8c8c'}, INT: {nome: 'Internacional', cor: '#2F9E44'}};
const MESF = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nsecOf = id => SEC[id] || NEXTRA[id] || NEXTRA.NAC;
const nsecId = n => (SEC[n.sec] || NEXTRA[n.sec]) ? n.sec : 'NAC';
function renderNoticias(d){
  const box = $('#nlist'); if (!box) return;
  const fontes = Object.fromEntries((d.fontes || []).map(f => [f.id, f]));
  const ns = (d.noticias || []).slice().sort((a,b) => b.d.localeCompare(a.d));
  const order = [...SECORDER, 'NAC', 'INT'];
  const meses = [...new Set(ns.map(n => n.d.slice(0, 7)))];
  box.innerHTML = meses.map(ym => {
    const items = ns.filter(n => n.d.startsWith(ym));
    const [yy, mo] = ym.split('-').map(Number);
    return `<section class="nmes" data-group="${esc(ym)}"><h2 class="nmonth">${MESF[mo - 1]} de ${yy}<span class="gn num"></span></h2><div class="nlist">${items.map(n => {
      const [y, mm, dd] = n.d.split('-').map(Number);
      const f = fontes[n.f] || (n.f === 'inst' ? {nome: 'Ordem dos Arquitectos'} : {nome: ''});   /* a origem das notícias institucionais passa a ser indicada (pedido do Pedro, 27 Dez. 2026) */
      const id = nsecId(n), s = nsecOf(id);
      /* fotografia pequena à direita, na altura do texto, para não aumentar o espaço de cada notícia (pedido do Pedro, 18 Nov. 2026) */
      const th = n.img ? `<a class="th" href="${esc(n.u)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="${esc(n.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="var a=this.parentNode,e=a.parentNode;e.classList.remove('ci');a.remove()"></a>` : '';
      const q = fold([n.t, n.m, n.tema, f.nome, s.nome].join(' '));
      return `<article class="ni sc${th ? ' ci' : ''}" style="--c:${s.cor}" data-f="${esc(n.f)}" data-tema="${esc(n.tema)}" data-sec="${esc(id)}" data-q="${esc(q)}">
<div class="dt"><b>${dd}</b>${MES[mm-1]}<span class="yr">${y}</span></div>
<div><div class="tg"><span class="pill rg"><i></i>${esc(s.nome)}</span>${f.nome ? `<span class="pill f-${esc(n.f)}">${esc(f.nome)}</span>` : ''}<span class="pill out">${esc(n.tema)}</span></div>
<h3><a href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}</a></h3>
${n.m ? `<div class="m">${esc(n.m)}</div>` : ''}</div>${th}</article>`;
    }).join('')}</div></section>`;
  }).join('');
  const fr = $('#fontes-n');
  if (fr && (d.fontes || []).length) {
    const on = ($('.fb[data-k="f"][aria-pressed="true"]', fr) || {}).dataset?.v || 'all';
    fr.innerHTML = '<span class="lab">Fonte</span>' + [{id: 'all', nome: 'Todas'}, ...d.fontes].map(f =>
      `<button class="fb" type="button" data-k="f" data-v="${esc(f.id)}" aria-pressed="${f.id === on ? 'true' : 'false'}">${esc(f.nome)}${f.id === 'all' ? '' : ' <span class="n num"></span>'}</button>`).join('');
  }
  const F = $('.filters[data-for=".ni"]');
  let rb = $('#regs');
  if (!rb && F) { rb = document.createElement('div'); rb.className = 'frow'; rb.id = 'regs'; F.insertBefore(rb, $('#temas', F) || F.firstChild); }
  if (rb) {
    const used = new Set(ns.map(nsecId));
    rb.innerHTML = '<span class="lab">Região</span><button class="fb" type="button" data-k="sec" data-v="all" aria-pressed="true">Todas</button>' +
      order.filter(id => used.has(id) || SEC[id]).map(id => { const s = nsecOf(id);
        return `<button class="fb" type="button" data-k="sec" data-v="${esc(id)}" aria-pressed="false" style="--c:${s.cor}"><i></i>${esc(s.nome)} <span class="n num"></span></button>`; }).join('');
  }
  const tb = $('#temas');
  if (tb) {
    const temas = [...new Set(ns.map(n => n.tema))].sort((a,b) => a.localeCompare(b, 'pt'));
    tb.innerHTML = '<span class="lab">Tema</span><button class="fb" type="button" data-k="tema" data-v="all" aria-pressed="true">Todos</button>' +
      temas.map(t => `<button class="fb" type="button" data-k="tema" data-v="${esc(t)}" aria-pressed="false">${esc(t)} <span class="n num"></span></button>`).join('');
  }
  const upd = $('#upd-n'); if (upd && d.actualizado) upd.textContent = fmtLong(d.actualizado);
  const ld = $('main p.lead');                         /* fontes da Imprensa, também nas páginas publicadas antes do Dezeen (18 Nov. 2026) */
  if (ld && d.excluidas) ld.textContent = 'Arquitectura, urbanismo e vida nas cidades, a partir da secção de arquitectura do Construir, das obras em Portugal publicadas no ArchDaily, do Lisboa Para Pessoas e do ECO, com a actualidade internacional da Arquitectura Viva e do Dezeen. ' + d.excluidas;
  const pu = upd && upd.parentNode;                    /* páginas publicadas antes de 18 Nov. 2026 ainda dizem «arrumadas por região» */
  if (pu && pu.textContent.includes('arrumadas por região'))
    pu.innerHTML = pu.innerHTML.replace(/As notícias estão arrumadas por região[^.]*\./, 'As notícias seguem a ordem do calendário e cada uma tem a cor da sua região, cinzenta quando não se prende a uma região e verde quando se passa no estrangeiro.');
}

/* ---------- entrada: prazos, últimas notícias e contagens ---------- */
function renderHome(c, n){
  const mc = $('#mini-c');
  if (mc && c) {
    const open = (c.concursos || []).map(x => ({x, due: parse(x.entrega)})).filter(o => statusOf(o.due) === 'aberto').sort((a,b) => a.due - b.due);
    mc.innerHTML = open.length ? open.slice(0,4).map(({x, due}) => { const dd = daysTo(due);
      return `<a href="${esc(mc.dataset.href)}"><span class="d" data-u="${dd > 15 ? 'verde' : 'amarelo'}">${dd}<small>${dd === 1 ? 'dia' : 'dias'}</small></span><span><b>${esc(x.titulo)}</b><span>${esc(x.local || '')} · entrega até ${fmt(due)}</span></span></a>`; }).join('')
      : '<p class="empty">Sem concursos com propostas abertas.</p>';
    $$('[data-open-count]').forEach(e => e.textContent = open.length);
    $$('[data-total-count]').forEach(e => e.textContent = (c.concursos || []).length);
  }
  const mn = $('#mini-n');
  if (mn && n) {
    const fontes = Object.fromEntries((n.fontes || []).map(f => [f.id, f]));
    const ns = (n.noticias || []).slice().sort((a,b) => b.d.localeCompare(a.d));
    mn.innerHTML = ns.slice(0,4).map(x => { const [, mm, dd] = x.d.split('-').map(Number);
      return `<a href="${esc(x.u)}" target="_blank" rel="noopener"><span class="d">${dd}<small>${MES[mm-1]}</small></span><span><b>${esc(x.t)}</b><span>${esc([(fontes[x.f] || {}).nome, x.m].filter(Boolean).join(' · '))}</span></span></a>`; }).join('');
    $$('[data-news-count]').forEach(e => e.textContent = ns.length);
  }
}

/* ---------- filtros ---------- */
function setupFilters(){
  const F = $('.filters[data-for]'); if (!F) return;
  const state = F._state || (F._state = {});
  $$('.fb[data-k]', F).forEach(b => {
    const v = state[b.dataset.k] || 'all';
    b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false');
  });
  const sel = $('select[data-k]', F); if (sel && state[sel.dataset.k]) sel.value = state[sel.dataset.k];
  const items = () => $$(F.dataset.for);
  const count = $('.count', F), empty = $('#empty');
  function match(it, st){
    for (const k in st) { const v = st[k]; if (v && v !== 'all' && k !== 'q' && it.dataset[k] !== v) return false; }
    if (st.q) { const words = fold(st.q).split(/\s+/).filter(Boolean); if (!words.every(w => (it.dataset.q || '').includes(w))) return false; }
    return true;
  }
  function apply(){
    const all = items(); let n = 0;
    all.forEach(it => { const ok = match(it, state); it.hidden = !ok; if (ok) n++; });
    $$('[data-group]').forEach(g => {
      const vis = $$(F.dataset.for, g).filter(it => !it.hidden).length;
      g.hidden = !vis;
      const gn = $('.gn', g); if (gn) gn.textContent = vis;
    });
    if (count) count.textContent = n + (n === 1 ? ' resultado' : ' resultados');
    if (empty) empty.hidden = n > 0;
    $$('.fb[data-k] .n', F).forEach(el => {
      const b = el.closest('.fb'); const k2 = all.filter(it => match(it, Object.assign({}, state, {[b.dataset.k]: b.dataset.v}))).length;
      el.textContent = k2; b.classList.toggle('zero', k2 === 0);
    });
  }
  if (!F._wired) {
    F._wired = true;
    F.addEventListener('click', e => {
      const b = e.target.closest('.fb[data-k]'); if (!b) return;
      $$(`.fb[data-k="${b.dataset.k}"]`, F).forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      state[b.dataset.k] = b.dataset.v; apply();
    });
    F.addEventListener('change', e => { const s = e.target.closest('select[data-k]'); if (s) { state[s.dataset.k] = s.value; apply(); } });
    const q = $('input[data-q]', F); if (q) q.addEventListener('input', () => { state.q = q.value.trim(); apply(); });
  }
  apply();
}

/* ---------- legislação (SILUC) ---------- */
/* abreviaturas que os arquitectos usam e que não aparecem nos títulos do SILUC */
const LEX_SIGLAS = {
  rjue: ['urbanizacao e edificacao', 'urbanizacao e da edificacao'], rgeu: ['regulamento geral das edificacoes urbanas'],
  scie: ['seguranca contra incendio'], rtscie: ['seguranca contra incendio'], rjru: ['reabilitacao urbana'],
  rjigt: ['instrumentos de gestao territorial'], ccp: ['codigo dos contratos publicos'], ren: ['reserva ecologica'],
  ran: ['reserva agricola'], rgr: ['regulamento geral do ruido'], rrae: ['requisitos acusticos'],
  sce: ['certificacao energetica'], reh: ['edificios de habitacao'], recs: ['comercio e servicos'], aia: ['impacte ambiental'],
  nrau: ['arrendamento urbano'], lbsotu: ['politica publica de solos'], pdm: ['planos diretores municipais'],
  ited: ['infraestruturas de telecomunicacoes em edificios'], acessibilidades: ['acessibilidade']};
const LEX_PASSO = 40;
const lexTerr = t => String(t).replace(/^Regi[ãa]o Aut[óo]noma d[aeo]s? /, '');
const lexEv = ev => { const f = fold(ev); return f.startsWith('em vigor') ? 'vigor' : f.startsWith('revog') ? 'revogado' : f ? 'outro' : 'outro'; };
function lexLoad(){
  const box = $('#lex'); if (!box) return null;
  const local = box.dataset.local;
  const get = u => fetch(u, {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null);
  const remote = CFG.data ? get(CFG.data + 'legislacao.json?t=' + Math.floor(Date.now() / 36e5)) : Promise.resolve(null);
  return Promise.all([remote, get(local)]).then(([a, b]) => {
    if (a && b) return (a.actualizado || '') >= (b.actualizado || '') ? a : b;
    return a || b;
  });
}
function lexItem(d, temas, ficha){
  const [y, m, dd] = (d.d || '----').split('-');
  const ev = lexEv(d.ev);
  const fs = fold(d.s), ft = fold(d.t);
  const sm = d.s && fs !== ft && !fs.startsWith(ft.slice(0, 60)) ? `<p class="sm">${esc(d.s)}</p>` : '';
  const terr = (d.terr || []).filter(t => fold(t) !== 'portugal');
  const tm = (d.temas || []).map(i => temas[i]).filter(Boolean);
  const meta = [tm.join(' · '), (d.sub || []).filter(x => !tm.includes(x)).slice(0, 3).join(', ')].filter(Boolean).join(' — ');
  const vig = d.fv ? `Vigorou até ${fmtLong(d.fv)}` : (d.iv ? `Em vigor desde ${fmtLong(d.iv)}` : '');
  return `<article class="lx" data-ev="${ev}">
<div class="dt">${d.d ? `<b>${Number(dd)}</b>${MES[Number(m)-1]}<span class="yr">${y}</span>` : '<b>–</b>'}</div>
<div><div class="tg"><span class="pill dark">${esc(d.tipo)}${d.num ? ' ' + esc(d.num) : ''}</span><span class="ev" data-ev="${ev}">${esc(d.ev || 'Sem estado')}</span>${terr.map(t => `<span class="pill out">${esc(lexTerr(t))}</span>`).join('')}</div>
<h3><a href="${esc(ficha + d.id)}" target="_blank" rel="noopener">${esc(d.t)}</a></h3>
${sm}${meta ? `<div class="m">${esc(meta)}</div>` : ''}
<div class="lk">${vig ? `<span class="vg">${esc(vig)}</span>` : ''}<a href="${esc(ficha + d.id)}" target="_blank" rel="noopener">Ficha no SILUC ↗</a>${d.dr ? `<a href="${esc(d.dr)}" target="_blank" rel="noopener">Diário da República ↗</a>` : ''}${d.pdf ? `<a href="${esc(d.pdf)}" target="_blank" rel="noopener">PDF ↗</a>` : ''}</div>
${lexRel(d, ficha)}
</div></article>`;
}
/* «Alterado por», «Regulamentado por», «Retificado por», «Regulamenta» e «Adaptado às RA por», lidos da ficha do SILUC */
const LEX_REL = [['alt', 'Alterações'], ['reg', 'Regulamentação'], ['ret', 'Rectificações'], ['regu', 'Regulamenta'], ['ra', 'Adaptação às regiões autónomas']];
const lexRelLink = (x, ficha) => x[3] && /^\d+$/.test(x[3]) ? ficha + x[3] : (x[2] || '');
const lexDia = s => s ? fmt(parse(s)) : '';
function lexRel(d, ficha){
  const grupos = LEX_REL.filter(([k]) => (d[k] || []).length);
  if (!grupos.length) return '';
  const alt = d.alt || [], ult = alt.slice().sort((a, b) => (b[1] || '').localeCompare(a[1] || ''))[0];
  const resumo = [alt.length ? `Alterado ${alt.length === 1 ? 'uma vez' : alt.length + ' vezes'}${ult ? `, a última pelo ${esc(ult[0])}` : ''}` : '',
    (d.reg || []).length ? `${d.reg.length === 1 ? 'uma portaria ou diploma' : d.reg.length + ' diplomas'} de regulamentação` : ''].filter(Boolean).join(' · ');
  const lista = ([k, nome]) => `<div class="rg"><b>${nome}</b><ol${(d[k] || []).length > 8 ? ' class="many"' : ''}>${(d[k] || []).slice().sort((a, b) => (b[1] || '').localeCompare(a[1] || '')).map(x => {
      const u = lexRelLink(x, ficha);
      return `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(x[0])}</a>` : esc(x[0])}${x.includes('revogado') ? ' <span class="rv">revogado</span>' : ''}</li>`; }).join('')}</ol></div>`;
  return `<details class="rel"><summary>${resumo || 'Diplomas relacionados'}</summary>${grupos.map(lista).join('')}</details>`;
}
function renderLegislacao(L){
  const box = $('#lex'); if (!box || !L) return;
  const temas = Object.fromEntries((L.temas || []).map(t => [t.id, t.nome]));
  const ficha = (L.fonte && L.fonte.ficha) || 'https://www.siluc.pt/siluc/detalhe/';
  const relq = d => LEX_REL.map(([k]) => (d[k] || []).map(x => x[0]).join(' ')).join(' ');
  const ds = (L.diplomas || []).map(d => Object.assign(d, {_q: fold([d.t, d.s, d.tipo, d.num, (d.cls||[]).join(' '), (d.sub||[]).join(' '), (d.temas||[]).map(i => temas[i]).join(' '), relq(d)].join(' ')), _ev: lexEv(d.ev), _terr: (d.terr || []).map(fold)}));
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('#upd-l', L.actualizado ? fmtLong(L.actualizado) : '');
  set('#tot-l', (L.total || ds.length).toLocaleString('pt-PT'));
  /* alterações recentes: alterações e regulamentação publicadas nos últimos seis meses (agrupadas pelo diploma que
     altera), mais os diplomas novos no SILUC; seguem o tema e o âmbito escolhidos nos filtros. Sem relações lidas,
     mostram as fichas mudadas nos últimos 30 dias */
  const base = L.actualizado ? parse(L.actualizado) : today0();
  const lim = new Date(base - 183 * DAY + 12 * 36e5).toISOString().slice(0, 10);
  const lim30 = new Date(base - 30 * DAY + 12 * 36e5).toISOString().slice(0, 10);
  const temRel = ds.some(d => d._r || d.alt || d.reg);
  const rb = $('#lex-rec'), rs = $('#lex-rec-n');
  let recTodas = false;
  const renderRec = (ok) => {
    if (!rb) return;
    const ev = new Map(), base_ = ds.filter(ok);
    for (const d of base_) for (const [k, verbo] of [['alt', 'altera'], ['reg', 'regulamenta']]) for (const x of d[k] || []) {
      if (!x[1] || x[1] < lim) continue;
      if (!ev.has(x[0])) ev.set(x[0], {dt: x[1], t: x[0], verbo, alvos: [], u: lexRelLink(x, ficha)});
      ev.get(x[0]).alvos.push(d);
    }
    const usados = new Set([...ev.values()].map(e => e.u));
    for (const d of base_) if (d.d && d.d >= lim && !usados.has(ficha + d.id))
      ev.set('novo' + d.id, {dt: d.d, t: `${d.tipo} n.º ${d.num || ''}`.trim(), verbo: 'novo', alvos: [d], u: ficha + d.id});
    let rec = [...ev.values()].sort((a, b) => b.dt.localeCompare(a.dt));
    if (!temRel) rec = base_.filter(d => d.mod && d.mod >= lim30).sort((a, b) => b.mod.localeCompare(a.mod)).map(d => ({dt: d.mod, t: `${d.tipo} n.º ${d.num || ''}`, verbo: 'ficha', alvos: [d], u: ficha + d.id}));
    const fraseV = {altera: 'altera', regulamenta: 'regulamenta', novo: '', ficha: ''};
    const mostra = recTodas ? rec : rec.slice(0, 9);
    rb.innerHTML = mostra.map(e => {
      const alvo = e.alvos[0], mais = e.alvos.length - 1;
      const etiqueta = e.verbo === 'altera' ? 'alteração' : e.verbo === 'regulamenta' ? 'regulamentação' : e.verbo === 'novo' ? 'diploma novo' : 'ficha actualizada';
      const titulo = (e.verbo === 'novo' || e.verbo === 'ficha') ? alvo.t : alvo.t + (mais > 0 ? ` e mais ${mais}` : '');
      return `<a href="${esc(e.u || ficha + alvo.id)}" target="_blank" rel="noopener"><span class="w">${esc(fmt(parse(e.dt)))} · ${etiqueta}</span><b>${esc(titulo)}</b><span class="n">${fraseV[e.verbo] ? esc(e.t.replace(/, de .*$/, '')) + ' ' + fraseV[e.verbo] : esc(e.t)}</span></a>`;
    }).join('') + (rec.length > 9 ? `<button type="button" class="recmore">${recTodas ? 'Mostrar só as mais recentes' : 'Mostrar todas (' + rec.length + ')'}</button>` : '')
      || '<p class="empty">Sem alterações nos últimos seis meses para os filtros escolhidos.</p>';
    if (rs) rs.textContent = rec.length ? (temRel ? `${rec.length} nos últimos seis meses` : `${rec.length} nos últimos 30 dias`) : '';
  };
  /* filtros */
  const state = {tema: 'all', sub: '', ev: 'all', terr: 'all', tipo: '', q: '', n: LEX_PASSO};
  const cnt = (f) => ds.filter(f).length;
  const tb = $('#lex-temas');
  tb.innerHTML = '<span class="lab">Tema</span><button class="fb" type="button" data-k="tema" data-v="all" aria-pressed="true">Todos</button>' +
    (L.temas || []).map(t => `<button class="fb" type="button" data-k="tema" data-v="${esc(t.id)}" aria-pressed="false">${esc(t.nome)} <span class="n num"></span></button>`).join('');
  const evs = [['all', 'Todos'], ['vigor', 'Em vigor'], ['revogado', 'Revogados'], ['outro', 'Outros']].filter(([k]) => k === 'all' || cnt(d => d._ev === k));
  $('#lex-ev').hidden = evs.length <= 2;
  $('#lex-ev').innerHTML = '<span class="lab">Estado</span>' + evs.map(([k, t], i) => `<button class="fb" type="button" data-k="ev" data-v="${k}" aria-pressed="${i ? 'false' : 'true'}">${t} ${k === 'all' ? '' : '<span class="n num"></span>'}</button>`).join('');
  const terrs = [...new Set(ds.flatMap(d => d.terr || []))].filter(t => fold(t) !== 'portugal').sort((a, b) => a.localeCompare(b, 'pt'));
  $('#lex-terr').innerHTML = '<span class="lab">Âmbito</span><button class="fb" type="button" data-k="terr" data-v="all" aria-pressed="true">Todos</button><button class="fb" type="button" data-k="terr" data-v="portugal" aria-pressed="false">Nacional <span class="n num"></span></button>' +
    terrs.map(t => `<button class="fb" type="button" data-k="terr" data-v="${esc(fold(t))}" aria-pressed="false">${esc(lexTerr(t))} <span class="n num"></span></button>`).join('');
  const tipos = Object.entries(ds.reduce((a, d) => (a[d.tipo] = (a[d.tipo] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]);
  $('#lex-tipo').innerHTML = '<option value="">Todos os tipos</option>' + tipos.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join('');
  const subSel = $('#lex-sub');
  const fillSub = () => {
    const t = (L.temas || []).find(t => t.id === state.tema);
    subSel.hidden = !t || !(t.sub || []).length;
    subSel.innerHTML = '<option value="">Todos os subtemas</option>' + (t ? t.sub : []).map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    state.sub = '';
  };
  /* cada palavra vale por si ou pela expansão da sigla; o número do diploma e o título contam mais na ordenação */
  const words = q => fold(q).split(/\s+/).filter(Boolean).map(w => [w, ...(LEX_SIGLAS[w.replace(/[^a-z0-9\-\/]/g, '')] || [])]);
  const hasW = (d, alts) => alts.some(a => d._q.includes(a));
  const score = d => { let n = 0; const ft = fold(d.t), fn = fold(d.num);
    for (const alts of state._w) { if (alts.some(a => fn === a || fn.startsWith(a + '/') || fn === a.replace(/^n\.?o?/, ''))) n += 8; if (alts.some(a => ft.includes(a))) n += 3; if (alts.some(a => ft.includes('(' + a + ')'))) n += 6; if (alts.slice(1).some(a => ft.startsWith(a))) n += 8; }
    const fq = fold(state.q).trim(); if (fq.length > 3 && ft.includes(fq)) n += 10;
    if (n && /^(regime juridico|regulamento geral|regulamento tecnico|codigo)/.test(ft)) n += 2;
    return n; };
  const match = (d, skip) => (skip === 'tema' || state.tema === 'all' || (d.temas || []).includes(state.tema))
    && (!state.sub || (d.sub || []).includes(state.sub))
    && (skip === 'ev' || state.ev === 'all' || d._ev === state.ev)
    && (skip === 'terr' || state.terr === 'all' || (state.terr === 'portugal' ? (!d._terr.length || d._terr.includes('portugal')) : d._terr.includes(state.terr)))
    && (!state.tipo || d.tipo === state.tipo)
    && (!state._w.length || state._w.every(alts => hasW(d, alts)));
  const list = $('#lex-list'), more = $('#lex-more'), empty = $('#lex-empty'), count = $('#lex-count');
  const apply = (keep) => {
    state._w = words(state.q);
    if (!keep) state.n = LEX_PASSO;
    renderRec(d => (state.tema === 'all' || (d.temas || []).includes(state.tema)) && (!state.sub || (d.sub || []).includes(state.sub))
      && (state.terr === 'all' || (state.terr === 'portugal' ? (!d._terr.length || d._terr.includes('portugal')) : d._terr.includes(state.terr))));
    let hits = ds.filter(d => match(d));
    if (state._w.length) hits = hits.map(d => [score(d), d]).sort((a, b) => b[0] - a[0] || (b[1].d || '').localeCompare(a[1].d || '')).map(x => x[1]);
    list.innerHTML = hits.slice(0, state.n).map(d => lexItem(d, temas, ficha)).join('');
    more.hidden = hits.length <= state.n;
    more.textContent = `Mostrar mais ${Math.min(LEX_PASSO, hits.length - state.n)} de ${(hits.length - state.n).toLocaleString('pt-PT')}`;
    empty.hidden = hits.length > 0;
    count.textContent = `${hits.length.toLocaleString('pt-PT')} ${hits.length === 1 ? 'diploma' : 'diplomas'}`;
    $$('.fb[data-k] .n', box).forEach(n => {
      const b = n.closest('.fb'), k = b.dataset.k, v = b.dataset.v, old = state[k];
      state[k] = v; const c = ds.filter(d => match(d)).length; state[k] = old;
      n.textContent = c.toLocaleString('pt-PT'); b.classList.toggle('zero', !c);
    });
  };
  if (!box.dataset.wired) {
    box.dataset.wired = '1';
    box.addEventListener('click', e => {
      const b = e.target.closest('.fb[data-k]'); if (!b) return;
      $$(`.fb[data-k="${b.dataset.k}"]`, box).forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      state[b.dataset.k] = b.dataset.v; if (b.dataset.k === 'tema') fillSub(); apply();
    });
    subSel.addEventListener('change', () => { state.sub = subSel.value; apply(); });
    $('#lex-tipo').addEventListener('change', e => { state.tipo = e.target.value; apply(); });
    let tq; $('#lex-q').addEventListener('input', e => { clearTimeout(tq); tq = setTimeout(() => { state.q = e.target.value.trim(); apply(); }, 120); });
    more.addEventListener('click', () => { state.n += LEX_PASSO; apply(true); });
    if (rb) rb.addEventListener('click', e => { if (e.target.closest('.recmore')) { recTodas = !recTodas; apply(true); } });
  }
  /* «#q=163/2006»: pesquisa vinda de outra página do ATLAS (por exemplo, dos verificadores) */
  const hq = /[#&]q=([^&]+)/.exec(location.hash);
  if (hq) { try { state.q = decodeURIComponent(hq[1]); } catch(_) { state.q = hq[1]; } const qi = $('#lex-q'); if (qi) qi.value = state.q; }
  fillSub(); apply();
  box.classList.add('ready');
}

/* ---------- fotógrafos de arquitectura (Divisare) ---------- */
/* fotógrafo em destaque, escolhido ao acaso mas igual para todos durante o dia (pedido do Pedro, 18 Nov. 2026) */
function fotoDoDia(fs){
  const cand = (fs || []).filter(f => f.foto && f.foto.src).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (!cand.length) return null;
  let dia; try { dia = new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Lisbon'}); } catch(_) { dia = new Date().toISOString().slice(0, 10); }
  let h = 2166136261; for (const ch of dia + '·atlas') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return cand[(h >>> 0) % cand.length];
}
const foSec = id => id === 'NAC' ? {nome: 'Outros lugares', cor: '#8c8c8c'} : nsecOf(id);
const foCid = f => String(f.c || '').split(' e ')[0];
/* portfolio dentro do ATLAS (pedido do Pedro, 18 Nov. 2026): as fichas deixam de levar ao Divisare e abrem o portfolio
   do fotógrafo numa janela, com a fotografia de capa de cada obra, o crédito do fotógrafo e a ligação ao seu sítio */
const FOTOS = {};
const imgW = (src, w) => String(src || '').replace(/\/images\/[^/]+\/v/, `/images/w_${w},q_auto,f_auto/v`);
const foHost = w => w ? w.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '') : '';
const foSub = o => [o.l, o.a ? 'arquitectura de ' + o.a : ''].filter(Boolean).join(' · ');
function foObras(f){
  const os = (f.obras || []).map(o => Object.assign({}, o));
  if (f.foto && f.foto.src && os.length && !os.some(o => o.i)) os[0].i = f.foto.src;   /* dados anteriores às capas de cada obra */
  return os;
}
function foCard(f){
  FOTOS[f.id] = f;
  const id = nsecId(f), s = foSec(id);
  const obras = foObras(f).slice(0, 4);
  const q = fold([f.n, f.c, s.nome, ...(f.obras || []).map(o => [o.t, o.l, o.a].join(' '))].join(' '));
  const lis = obras.map((o, k) => { const sub = foSub(o);
    return `<li><button type="button" class="fob" data-port="${esc(f.id)}" data-k="${k}">${esc(o.t)}</button>${sub ? `<span>${esc(sub)}</span>` : ''}</li>`; }).join('');
  const ft = f.foto && f.foto.src ? `<button type="button" class="fport" data-port="${esc(f.id)}" data-k="0" aria-label="Abrir o portfolio de ${esc(f.n)}"><img src="${esc(f.foto.src)}" alt="${esc((f.foto.t || 'Obra') + ', fotografia de ' + f.n)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('sem')"><span>Portfolio</span></button>` : '';
  return `<article class="fo${ft ? ' cfoto' : ''}" id="f-${esc(f.id)}" style="--c:${s.cor}" data-sec="${esc(id)}" data-c="${esc(foCid(f))}" data-q="${esc(q)}">
<div class="fh">${ft}<div class="fn"><h3><button type="button" class="fnome" data-port="${esc(f.id)}" data-k="0">${esc(f.n)}</button></h3><span class="pill rg"><i></i>${esc(f.c || s.nome)}</span></div></div>
${lis ? `<ol class="fobras">${lis}</ol>` : '<p class="fsem">Sem obras publicadas.</p>'}
<div class="lnks">${ft ? `<button type="button" class="lnk dark" data-port="${esc(f.id)}" data-k="0">Ver portfolio</button>` : ''}${f.w ? `<a class="lnk" href="${esc(f.w)}" target="_blank" rel="noopener">${esc(foHost(f.w))} ${EXT}</a>` : ''}</div>
<div class="src">Fonte: <a href="${esc(f.u || FO_FONTE)}" target="_blank" rel="noopener">Divisare</a></div>
</article>`;
}
let PORT = null;
function portfolio(id, k){
  const f = FOTOS[id]; if (!f) return;
  const slides = foObras(f).map((o, idx) => Object.assign({idx}, o)).filter(o => o.i);
  if (!slides.length) return;
  let dlg = $('#fport-dlg');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'fport-dlg'; dlg.className = 'fpdlg'; document.body.appendChild(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); mostrarFoto(PORT.k + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); mostrarFoto(PORT.k - 1); } });
  }
  const s = foSec(nsecId(f));
  PORT = {f, slides, k: Math.max(0, slides.findIndex(o => o.idx === k))};
  dlg.style.setProperty('--c', s.cor);
  dlg.setAttribute('aria-label', 'Portfolio de ' + f.n);
  dlg.innerHTML = `<div class="fpd-h"><div><span class="fdia-t">Portfolio</span><h2>${esc(f.n)}</h2><span class="pill rg"><i></i>${esc(f.c || s.nome)}</span></div><div class="fpd-a">${f.w ? `<a class="lnk" href="${esc(f.w)}" target="_blank" rel="noopener">${esc(foHost(f.w))} ${EXT}</a>` : ''}<button type="button" class="fpd-x" aria-label="Fechar">×</button></div></div>
<figure class="fpd-f"><div class="fpd-img"><img alt="" referrerpolicy="no-referrer" decoding="async"><button type="button" class="fpd-n ant" aria-label="Fotografia anterior">‹</button><button type="button" class="fpd-n seg" aria-label="Fotografia seguinte">›</button></div>
<figcaption><b class="fpd-t"></b><span class="fpd-s"></span><span class="fpd-c">© ${esc(f.n)} · Fonte: <a class="fpd-src" href="${esc(f.u || FO_FONTE)}" target="_blank" rel="noopener">Divisare</a></span></figcaption></figure>
<div class="fpd-th">${slides.map((o, i) => `<button type="button" data-i="${i}" aria-label="${esc(o.t)}"><img src="${esc(o.i)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>`;
  $('.fpd-x', dlg).onclick = () => dlg.close();
  $('.fpd-n.ant', dlg).onclick = () => mostrarFoto(PORT.k - 1);
  $('.fpd-n.seg', dlg).onclick = () => mostrarFoto(PORT.k + 1);
  $$('.fpd-th button', dlg).forEach(b => b.onclick = () => mostrarFoto(+b.dataset.i));
  if (slides.length < 2) { $$('.fpd-n', dlg).forEach(b => b.hidden = true); $('.fpd-th', dlg).hidden = true; }
  mostrarFoto(PORT.k);
  if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }
  $('.fpd-x', dlg).focus();
}
function mostrarFoto(i){
  const dlg = $('#fport-dlg'); if (!PORT || !dlg) return;
  const n = PORT.slides.length; PORT.k = ((i % n) + n) % n;
  const o = PORT.slides[PORT.k], img = $('.fpd-img img', dlg);
  img.classList.add('car');
  img.onload = () => img.classList.remove('car');
  img.onerror = () => { if (img.src !== o.i) img.src = o.i; else img.classList.remove('car'); };   /* se a imagem grande falhar, fica a pequena */
  img.src = imgW(o.i, 1600); img.alt = `${o.t}, fotografia de ${PORT.f.n}`;
  $('.fpd-t', dlg).textContent = o.t; $('.fpd-s', dlg).textContent = foSub(o);
  const fsrc = $('.fpd-src', dlg); if (fsrc) fsrc.href = o.u || PORT.f.u || FO_FONTE;   /* fonte de cada obra (pedido do Pedro, 28 Dez. 2026) */
  $$('.fpd-th button', dlg).forEach((b, j) => b.setAttribute('aria-current', j === PORT.k ? 'true' : 'false'));
  const th = $$('.fpd-th button', dlg)[PORT.k]; if (th && th.scrollIntoView) th.scrollIntoView({block: 'nearest', inline: 'center'});
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-port]'); if (b) { e.preventDefault(); portfolio(b.dataset.port, +b.dataset.k || 0); } });
function renderFotografos(d){
  const box = $('#flist'); if (!box) return;
  const fs = d.fotografos || [];
  if (!fs.length) { box.innerHTML = '<p class="empty">A lista de fotógrafos ainda está a ser recolhida.</p>'; return; }
  const grupos = [...SECORDER, 'NAC'].filter(id => fs.some(f => nsecId(f) === id));
  /* por ordem alfabética (pedido do Pedro, 18 Nov. 2026), com uma letra a abrir cada grupo; a região fica na cor e no filtro */
  const az = fs.slice().sort((a, b) => a.n.localeCompare(b.n, 'pt', {sensitivity: 'base', ignorePunctuation: true}));
  const letra = f => { const c = fold(f.n).replace(/[^a-z0-9]/g, '').charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
  const letras = [...new Set(az.map(letra))];
  box.innerHTML = letras.map(L => `<section class="fgrp" data-group="${esc(L)}"><h2 class="nmonth fl">${esc(L)}<span class="gn num"></span></h2><div class="fgrid">${az.filter(f => letra(f) === L).map(foCard).join('')}</div></section>`).join('');
  const rb = $('#regs-f');
  if (rb) rb.innerHTML = '<span class="lab">Região</span><button class="fb" type="button" data-k="sec" data-v="all" aria-pressed="true">Todas</button>' +
    grupos.map(id => { const s = foSec(id);
      return `<button class="fb" type="button" data-k="sec" data-v="${esc(id)}" aria-pressed="false" style="--c:${s.cor}"><i></i>${esc(s.nome)} <span class="n num"></span></button>`; }).join('');
  const sel = $('#cid-f');
  if (sel) {
    const conta = {}; fs.forEach(f => { const c = foCid(f); if (c) conta[c] = (conta[c] || 0) + 1; });
    sel.innerHTML = '<option value="all">Todas as cidades</option>' + Object.keys(conta).sort((a, b) => a.localeCompare(b, 'pt'))
      .map(c => `<option value="${esc(c)}">${esc(c)} (${conta[c]})</option>`).join('');
  }
  const upd = $('#upd-f'); if (upd && d.actualizado) upd.textContent = fmtLong(d.actualizado);
  const tot = $('#tot-f'); if (tot) tot.textContent = fs.length;
  const dia = fotoDoDia(fs), el = dia && document.getElementById('f-' + dia.id);
  if (el) { el.classList.add('dia'); const fn = $('.fn', el); if (fn) fn.insertAdjacentHTML('afterbegin', '<span class="fdia-t">Fotógrafo do dia</span>'); }
  /* destaque do dia no topo da página */
  const F = $('.filters[data-for=".fo"]');
  let dest = $('#fdest');
  if (dia && F) {
    if (!dest) { dest = document.createElement('section'); dest.id = 'fdest'; dest.className = 'fdest'; F.parentNode.insertBefore(dest, F); }
    const s2 = foSec(nsecId(dia));
    const obras = foObras(dia).slice(0, 3).map((o, k) => `<li><button type="button" class="fob" data-port="${esc(dia.id)}" data-k="${k}">${esc(o.t)}</button>${foSub(o) ? `<span>${esc(foSub(o))}</span>` : ''}</li>`).join('');
    dest.style.setProperty('--c', s2.cor);
    dest.innerHTML = `<button type="button" class="fdest-img" data-port="${esc(dia.id)}" data-k="0" aria-label="Abrir o portfolio de ${esc(dia.n)}"><img src="${esc(imgW(dia.foto.src, 1400))}" alt="${esc((dia.foto.t || 'Obra') + ', fotografia de ' + dia.n)}" decoding="async" referrerpolicy="no-referrer" onerror="if(this.src!=='${esc(dia.foto.src)}')this.src='${esc(dia.foto.src)}';else this.parentNode.classList.add('sem')"></button>
<div class="fdest-t"><span class="fdia-t">Fotógrafo do dia</span><h2><button type="button" class="fnome" data-port="${esc(dia.id)}" data-k="0">${esc(dia.n)}</button></h2><span class="pill rg"><i></i>${esc(dia.c || s2.nome)}</span>
${obras ? `<ol class="fobras">${obras}</ol>` : ''}
<div class="lnks"><button type="button" class="lnk dark" data-port="${esc(dia.id)}" data-k="0">Ver portfolio</button>${dia.w ? `<a class="lnk" href="${esc(dia.w)}" target="_blank" rel="noopener">${esc(foHost(dia.w))} ${EXT}</a>` : ''}<a class="lnk" href="#f-${esc(dia.id)}">Ver na lista</a></div><div class="src">Fonte: <a href="${esc(dia.u || FO_FONTE)}" target="_blank" rel="noopener">Divisare</a></div></div>`;
  } else if (dest) dest.remove();
  const alvo = /^#f-[\w-]+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
  if (alvo && !box.dataset.saltou) { box.dataset.saltou = '1'; setTimeout(() => alvo.scrollIntoView({behavior: 'smooth', block: 'center'}), 150); }
  /* textos das páginas publicadas antes do portfolio no ATLAS */
  const pu = upd && upd.parentNode;
  if (pu && pu.textContent.includes('ordem do Divisare')) pu.innerHTML = pu.innerHTML.replace(/Cada fotógrafo tem a cor[^.]*\./, 'A lista segue a ordem alfabética e cada fotógrafo tem a cor da região onde trabalha.');
  const ld = $('main.fotp p.lead');
  if (ld && /Divisare/.test(ld.textContent)) ld.textContent = FO_LEAD;
  const sn = $('main.fotp .srcnote');
  if (sn && /Guardamos|mostrada a partir/.test(sn.innerHTML)) sn.textContent = FO_NOTA;
}
const FO_LEAD = 'Fotógrafos de arquitectura que trabalham em Portugal. Cada ficha abre o portfolio do fotógrafo, com as obras que fotografou mais recentemente, e leva ao seu sítio.';
const FO_NOTA = 'As fotografias são de cada fotógrafo, que detém os respectivos direitos, e foram publicadas originalmente no Divisare.';
const FO_FONTE = 'https://divisare.com/photographers/europe/southern-europe/portugal';   /* fonte dos Fotógrafos, visível em cada ficha (pedido do Pedro, 28 Dez. 2026) */
$$('p').forEach(p => { if (p.textContent.includes('arquitectura em Portugal e publica no Divisare')) p.innerHTML = p.innerHTML.replace(/Os Fotógrafos reúnem quem fotografa arquitectura em Portugal e publica no Divisare, com ligação às obras de cada um\./, 'Os Fotógrafos reúnem quem fotografa arquitectura em Portugal, com o portfolio de cada um.'); });

/* o separador «Notícias» passou a chamar-se «Imprensa» (pedido do Pedro, 18 Nov. 2026): corrige as páginas publicadas antes */
(function(){
  $$('.atabs a[href*="noticias"]').forEach(a => { if (a.textContent.trim() === 'Notícias') a.textContent = 'Imprensa'; });
  /* «Roteiros» passou a «Guias de Arquitectura», com o subtítulo «Roteiros Intersecções» (18 Nov. 2026) */
  $$('.atabs a[href*="roteiros"], .atabs a[href*="Lx7XNvU4"]').forEach(a => { if (a.textContent.trim() === 'Roteiros') a.innerHTML = '<span class="lg">Guias de Arquitectura</span><span class="sh">Guias</span>'; });
  /* nomes curtos na barra só quando os longos não cabem (28 Dez. 2026, «Fotógrafos de Arquitectura») */
  const navT = $('.atabs');
  if (navT && navT.querySelector('.lg')) {
    const stT = document.createElement('style');
    stT.textContent = '.atabs.curto .lg{display:none}.atabs.curto .sh{display:inline}'
      + '.atabs.aperta{gap:3px}.atabs.aperta a{padding:10px 9px;gap:6px}.atabs.aperta2 a{padding:9px 7px;gap:5px;font-size:13.5px}';
    document.head.appendChild(stT);
    const cabe = () => navT.scrollWidth <= navT.clientWidth + 1;
    const ajustaT = () => {
      navT.classList.remove('curto', 'aperta', 'aperta2');
      const lg = navT.querySelector('.lg');
      if (!cabe() && lg && getComputedStyle(lg).display !== 'none') navT.classList.add('curto');
      if (!cabe() && innerWidth >= 1100) navT.classList.add('aperta');      /* nos ecrãs estreitos a barra continua a deslizar */
      if (!cabe() && innerWidth >= 1100) navT.classList.add('aperta2');
    };
    ajustaT(); addEventListener('resize', ajustaT); if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustaT);
  }
  $$('.tile h2').forEach(h => { const t = h.firstChild, sm = h.querySelector('small'); if (t && t.nodeType === 3 && t.textContent.trim() === 'Roteiros') { t.textContent = 'Guias de Arquitectura'; if (sm) sm.textContent = 'Roteiros Intersecções'; } });
  $$('.tile[href*="noticias"] h2').forEach(h => { const t = h.firstChild; if (t && t.nodeType === 3 && t.textContent.trim() === 'Notícias') t.textContent = 'Imprensa'; });
  $$('a.more-l[href*="noticias"]').forEach(a => { if (a.textContent.trim() === 'Todas as notícias') a.textContent = 'Toda a imprensa'; });
  if ($('#nlist')) {
    const h1 = $('h1.h1'); if (h1 && h1.textContent.trim() === 'Notícias') h1.textContent = 'Imprensa';
    const k = $('.kicker'); if (k && k.lastChild && k.lastChild.nodeType === 3 && k.lastChild.textContent.trim() === 'Imprensa') k.lastChild.textContent = 'Notícias de arquitectura';
    if (document.title.startsWith('Notícias')) document.title = document.title.replace(/^Notícias/, 'Imprensa');
  }
  $$('p').forEach(p => { if (p.textContent.includes('Os Concursos e as Notícias')) p.innerHTML = p.innerHTML.replace('Os Concursos e as Notícias', 'Os Concursos e a Imprensa'); });
  $$('p').forEach(p => { if (p.textContent.includes('Os Roteiros compilam')) p.innerHTML = p.innerHTML.replace('Os Roteiros compilam as obras publicadas nas revistas Intersecções.', 'Os Guias de Arquitectura reúnem os Roteiros Intersecções, com as obras publicadas nas revistas Intersecções.'); });
})();

/* ---------- arranque ---------- */
const sc = snap('snap-concursos'), sn = snap('snap-noticias');
if ($('#clist') && sc) { recLabels(); renderConcursos(sc); setupFilters(); fresh('concursos.json', sc).then(d => { if (d !== sc) { renderConcursos(d); setupFilters(); } }); }
if ($('#nlist') && sn) { renderNoticias(sn); setupFilters(); fresh('noticias.json', sn).then(d => { if (d !== sn) { renderNoticias(d); setupFilters(); } }); }
const sf = snap('snap-fotografos');
if ($('#flist') && sf) { renderFotografos(sf); setupFilters(); fresh('fotografos.json', sf).then(d => { if (d !== sf) { renderFotografos(d); setupFilters(); } }); }
if ($('[data-foto-count]')) fresh('fotografos.json', null).then(d => { const n = d && (d.fotografos || []).length; if (n) $$('[data-foto-count]').forEach(e => e.textContent = n); });
if ($('#lex')) { const p = lexLoad(); p && p.then(L => { if (L) renderLegislacao(L); else { const er = $('#lex-erro'); if (er) er.hidden = false; } }); }
if ($('#mini-c') || $('#mini-n')) {
  renderHome(sc, sn);
  Promise.all([fresh('concursos.json', sc), fresh('noticias.json', sn)]).then(([c, n]) => { if (c !== sc || n !== sn) renderHome(c, n); });
}
})();

/* ---------------------------------------------------------------- rodapé e medição anónima das visitas (pedido do Pedro, 27 Dez. 2026)
   Rodapé com a ligação aos princípios e nota legal. Contagem, no GoatCounter, das ligações seguidas para fora do ATLAS,
   dos PDF abertos e do tempo aproximado em cada página, sem cookies e sem identificar quem visita. */
(function(){
  /* Rodapé com o grupo «Legal» e o painel de preferências de cookies e privacidade (28 Dez. 2026).
     O ATLAS não usa cookies; o painel mostra o que algumas ferramentas guardam no navegador,
     deixa apagá-lo e deixa recusar a contagem anónima das visitas (marca «skipgc» do GoatCounter). */
  if (!document.getElementById('atlas-css-rodape')) {
    const st = document.createElement('style'); st.id = 'atlas-css-rodape';
    st.textContent = `
.atlas-rodape{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,max-content));gap:22px 64px;align-items:start}
.atlas-rodape .rp-col{display:grid;gap:9px;align-content:start}
.atlas-rodape .rp-col b{font:800 12px/1.2 var(--body);letter-spacing:.08em;text-transform:uppercase;color:var(--ink);margin-bottom:3px}
.atlas-rodape .rp-col a{font:500 14px/1.35 var(--body);color:var(--ink-2)}
.atlas-rodape button.rp-link{all:unset;cursor:pointer;font:500 14px/1.35 var(--body);color:var(--ink-2)}
.atlas-rodape button.rp-link:hover,.atlas-rodape button.rp-link:focus-visible{text-decoration:underline;color:var(--ink)}
#atlas-prefs-dlg{border:0;border-radius:22px;padding:0;max-width:min(560px,calc(100vw - 32px));width:100%;box-shadow:0 24px 70px rgba(0,0,0,.28);color:var(--ink);background:var(--paper,#fff)}
#atlas-prefs-dlg::backdrop{background:rgba(20,20,20,.45)}
.ap-box{padding:24px 26px 22px;display:grid;gap:14px;font:400 14.5px/1.55 var(--body)}
.ap-box h2{margin:0;font:800 20px/1.25 var(--display,var(--body))}
.ap-box h3{margin:6px 0 0;font:800 14px/1.3 var(--body)}
.ap-box p{margin:0}
.ap-row{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;padding:12px 14px;border-radius:14px;background:rgba(0,0,0,.035)}
.ap-row small{display:block;color:var(--ink-2);font-size:13px;line-height:1.45;margin-top:3px}
.ap-sw{flex:none;position:relative;width:44px;height:26px}
.ap-sw input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer;z-index:1}
.ap-sw span{position:absolute;inset:0;border-radius:99px;background:#c9c6bf;transition:background .15s;pointer-events:none}
.ap-sw span::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s}
.ap-sw input:checked+span{background:var(--verde,#1f9d55)}
.ap-sw input:checked+span::after{transform:translateX(18px)}
.ap-sw input:focus-visible+span{outline:2px solid var(--ink);outline-offset:2px}
.ap-sw.fixo span{background:var(--verde,#1f9d55);opacity:.55}.ap-sw.fixo span::after{transform:translateX(18px)}
.ap-lista{margin:0;padding-left:18px;font-size:13.5px;color:var(--ink-2)}
.ap-lista li{margin:3px 0}
.ap-lista code{font-size:12.5px}
.ap-acc{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-top:4px}
.ap-acc button{font:700 14px/1 var(--body);padding:11px 18px;border-radius:99px;border:0;cursor:pointer}
.ap-acc .ap-ok{background:var(--ink);color:#fff}
.ap-acc .ap-del{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px #d9d6cf}
.ap-msg{font-size:13px;color:var(--verde,#1f9d55)}
.ap-msg:empty{display:none}
.ap-box a{color:var(--ink)}
.ap-inline .ap-box{padding:22px;border-radius:20px;background:var(--paper,#fff);box-shadow:var(--sh)}
@media (max-width:640px){.atlas-rodape{grid-template-columns:1fr 1fr;gap:20px 24px}}
`;
    document.head.appendChild(st);
  }
  const AP_CHAVES = [
    ['atlas-honorarios-v1', 'Calculadora de honorários: a proposta que está a preparar, para não se perder ao fechar a página.'],
    ['atlas-honorarios', 'Versão anterior da calculadora de honorários: os mesmos dados.'],
    ['atlas-obs-respondido', 'Observatório: a data em que respondeu ao questionário, para não lho pedir outra vez.'],
    ['atlas-bo-token', 'Área de gestão do Observatório: a chave de acesso, só no computador de quem gere o sítio e só se escolher guardá-la.'],
    ['skipgc', 'A sua escolha de não ser contado nas estatísticas, se a fizer.']
  ];
  const apLe = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const apHTML = dentro => {
    const contar = apLe('skipgc') !== 't';
    const usadas = AP_CHAVES.filter(([k]) => apLe(k) !== null);
    return `<div class="ap-box">
<h2 id="ap-tit">Preferências de cookies e privacidade</h2>
<p>O ATLAS não usa cookies. Algumas ferramentas guardam dados no seu próprio navegador para funcionarem, e as visitas são contadas sem o identificar. Aqui pode ver o que está guardado, apagá-lo e recusar a contagem.</p>
<div class="ap-row"><div><h3>Necessários para as ferramentas</h3><small>Ficam só neste navegador e não são enviados para lado nenhum. ${usadas.length ? 'Neste momento estão guardados:' : 'Neste momento não há nada guardado.'}</small>${usadas.length ? `<ul class="ap-lista">${usadas.map(([k, t]) => `<li>${t} <code>${k}</code></li>`).join('')}</ul>` : ''}</div><span class="ap-sw fixo" title="Sempre activos"><span></span></span></div>
<div class="ap-row"><div><h3>Estatísticas anónimas de visitas</h3><small>Conta as páginas vistas, a origem da visita e o tempo aproximado em cada página, com o GoatCounter, sem cookies e sem guardar o seu endereço IP.</small></div><label class="ap-sw"><input type="checkbox" id="ap-gc${dentro ? '-i' : ''}" ${contar ? 'checked' : ''} aria-label="Contar as minhas visitas nas estatísticas anónimas"><span></span></label></div>
<p class="ap-msg" aria-live="polite"></p>
<div class="ap-acc"><button type="button" class="ap-del">Apagar os dados do ATLAS neste navegador</button>${dentro ? '' : '<button type="button" class="ap-ok">Fechar</button>'}</div>
<p style="font-size:13px;color:var(--ink-2)">Mais pormenores na <a href="/privacidade/">política de privacidade e cookies</a>.</p>
</div>`;
  };
  const apLiga = (raiz, fecha) => {
    const msg = raiz.querySelector('.ap-msg'), gc = raiz.querySelector('input[type=checkbox]');
    gc.addEventListener('change', () => {
      try { if (gc.checked) localStorage.removeItem('skipgc'); else localStorage.setItem('skipgc', 't'); } catch (e) {}
      msg.textContent = gc.checked ? 'As suas visitas voltam a ser contadas.' : 'As suas visitas deixam de ser contadas neste navegador.';
    });
    raiz.querySelector('.ap-del').addEventListener('click', () => {
      try { Object.keys(localStorage).filter(k => k.indexOf('atlas-') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) {}
      const novo = document.createElement('div'); novo.innerHTML = apHTML(!fecha);
      const box = raiz.querySelector('.ap-box'); box.replaceWith(novo.firstElementChild); apLiga(raiz, fecha);
      raiz.querySelector('.ap-msg').textContent = 'Os dados do ATLAS guardados neste navegador foram apagados.';
    });
    const ok = raiz.querySelector('.ap-ok'); if (ok && fecha) ok.addEventListener('click', fecha);
  };
  const apAbre = () => {
    let d = document.getElementById('atlas-prefs-dlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'atlas-prefs-dlg'; d.setAttribute('aria-labelledby', 'ap-tit'); document.body.appendChild(d);
      d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
    d.innerHTML = apHTML(false); apLiga(d, () => d.close());
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  };
  window.atlasPreferencias = apAbre;
  const apIn = document.getElementById('atlas-prefs-inline');
  if (apIn) { apIn.classList.add('ap-inline'); apIn.innerHTML = apHTML(true); apLiga(apIn, null); }
  if (location.hash === '#preferencias-cookies') setTimeout(apAbre, 300);

  if (!document.querySelector('.atlas-rodape') && !/\/principios\/obrigado/.test(location.pathname)) {
    const f = document.createElement('footer'); f.className = 'atlas-rodape';
    f.innerHTML = '<div class="rp-col"><b>ATLAS</b><a href="/">Menu principal</a><a href="/principios/">Princípios e nota legal</a><a href="/principios/#contacto">Contacto</a></div>'
      + '<div class="rp-col"><b>Legal</b><a href="/termos/">Termos de utilização</a><a href="/privacidade/">Política de privacidade e cookies</a><button type="button" class="rp-link" id="rp-prefs">Preferências de cookies</button></div>';
    const m = document.querySelector('main'); if (m && m.parentNode) m.parentNode.insertBefore(f, m.nextSibling); else document.body.appendChild(f);
    f.querySelector('#rp-prefs').addEventListener('click', apAbre);
  }
  const gc = (path, title) => { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({path: path.slice(0, 250), title: (title || path).slice(0, 200), event: true}); } catch (e) {} };
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
    let u; try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
    const txt = (a.textContent || '').replace(/\s+/g, ' ').trim();
    if (u.protocol === 'mailto:') return gc('email' + location.pathname, 'Email a partir de ' + location.pathname);
    if (!/^https?:$/.test(u.protocol)) return;
    if (u.host !== location.host) return gc('saida/' + u.host + u.pathname.replace(/\/$/, ''), txt || u.host);
    if (/\.pdf$/i.test(u.pathname)) return gc('pdf' + u.pathname, txt || u.pathname);
  }, true);
  let ativo = 0, desde = document.visibilityState === 'visible' ? Date.now() : 0, feito = false;
  const fim = () => {
    if (desde) { ativo += Date.now() - desde; desde = 0; }
    if (feito) return; feito = true;
    const s = ativo / 1000;
    const faixa = s < 10 ? 'menos de 10 s' : s < 30 ? '10 a 30 s' : s < 120 ? '30 s a 2 min' : s < 600 ? '2 a 10 min' : 'mais de 10 min';
    gc('tempo' + location.pathname + ' (' + faixa + ')', 'Tempo na página: ' + faixa);
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') fim(); else if (!feito) desde = Date.now(); });
  addEventListener('pagehide', fim);
})();
