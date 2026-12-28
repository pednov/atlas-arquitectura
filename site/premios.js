/* ATLAS · Prémios de arquitectura (Dez. 2026)
   Lista em data/premios.json, verificada à mão nas fontes oficiais de cada prémio.
   O tempo que falta para cada prazo é calculado no dia em que se abre a página. */
(function(){
'use strict';
const box = document.getElementById('prm');
if (!box || box.dataset.ok) return;
box.dataset.ok = '1';
const COR = '#8A6A00';
const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const dia = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const fmt = d => d ? `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}` : '';
const hoje = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const conta = (path, title) => { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({path, title: title || path, event: true}); } catch(_) {} };

const AMB = {municipal: 'Portugal', regional: 'Portugal', nacional: 'Portugal', 'ibérico': 'Ibérico e lusófono', 'lusófono': 'Ibérico e lusófono', europeu: 'Europeu', internacional: 'Internacional'};
const AMB_ORD = ['Portugal', 'Ibérico e lusófono', 'Europeu', 'Internacional'];
const INSC = p => { const t = fold(p.inscricao && p.inscricao.tipo); return p.modo === 'nomeação' || /nomeac/.test(t) ? 'nomeacao' : /paga/.test(t) ? 'paga' : /gratuit/.test(t) ? 'gratuita' : 'nd'; };
const TIPO = {obra: 'Obra construída', projecto: 'Projecto por construir', carreira: 'Carreira', jovens: 'Jovens arquitectos', estudantes: 'Estudantes', investigacao: 'Investigação e viagem'};
const TIPO_ORD = ['obra', 'projecto', 'carreira', 'jovens', 'investigacao', 'estudantes'];
const TEMA = {reabilitacao: 'Reabilitação e património', habitacao: 'Habitação', espaco_publico: 'Espaço público e paisagem', interiores: 'Interiores', sustentabilidade: 'Sustentabilidade', material: 'Materiais', igualdade: 'Arquitectas'};
const DIN = p => { const v = String(p.valor_premio || ''); return !v ? 'nd' : (/\d/.test(v) && /(€|US\$|£|euros|bolsa)/i.test(v)) ? 'sim' : 'nao'; };
const INSC_TXT = {gratuita: 'Inscrição gratuita', paga: 'Inscrição paga', nomeacao: 'Por nomeação', nd: 'Inscrição por confirmar'};

/* estado do prazo, calculado hoje */
function estado(p){
  const e = p.proxima_edicao || {}, h = hoje();
  if (e.estado === 'extinto') return {k: 'extinto', ord: 9e9, txt: 'Prémio extinto', sub: p.ultima_edicao && p.ultima_edicao.ano ? `última edição em ${p.ultima_edicao.ano}` : ''};
  const ab = dia(e.abertura), pz = dia(e.prazo);
  if (pz) {
    const n = Math.round((pz - h) / 864e5);
    if (n < 0) return {k: 'fechado', ord: 8e9 - n, txt: 'Prazo encerrado', sub: `fechou a ${fmt(pz)}`};
    if (ab && ab > h) { const a = Math.round((ab - h) / 864e5); return {k: 'breve', ord: n, dias: n, txt: `Abre daqui a ${a} ${a === 1 ? 'dia' : 'dias'}`, sub: `candidaturas de ${fmt(ab)} a ${fmt(pz)}`}; }
    return {k: n <= 7 ? 'urgente' : n <= 30 ? 'perto' : 'aberto', ord: n, dias: n, txt: n === 0 ? 'Termina hoje' : n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`, sub: `prazo a ${fmt(pz)}`};
  }
  return {k: 'anunciar', ord: 7e9, txt: p.modo === 'nomeação' ? 'Por nomeação' : 'Prazo por anunciar', sub: e.notas || ''};
}
const ESTRELAS = n => { n = Math.max(1, Math.min(5, Math.round(n || 0))); return `<span class="prm-est" role="img" aria-label="${n} ${n === 1 ? 'estrela' : 'estrelas'} em 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`; };

let DADOS = null;
const F = {amb: '', tipo: '', tema: '', insc: '', din: '', est: '', min: 0, q: '', ord: 'prazo'};

box.innerHTML = `
<div class="filters prm-f">
  <div class="frow" id="prm-amb"><span class="lab">Âmbito</span></div>
  <div class="frow" id="prm-tipo"><span class="lab">Distingue</span></div>
  <div class="frow" id="prm-tema"><span class="lab">Tema</span></div>
  <div class="frow" id="prm-insc"><span class="lab">Inscrição</span></div>
  <div class="frow" id="prm-din"><span class="lab">Prémio</span></div>
  <div class="frow" id="prm-est"><span class="lab">Prazo</span></div>
  <div class="frow" id="prm-min"><span class="lab">Classificação</span></div>
  <div class="frow"><span class="lab">Procurar</span><label class="qbox"><svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="#1b1b1b" stroke-width="1.6"/><path d="M9.4 9.4L13 13" stroke="#1b1b1b" stroke-width="1.6" stroke-linecap="round"/></svg><input id="prm-q" type="search" placeholder="Prémio, organizador ou júri" aria-label="Procurar"></label>
  <label class="prm-ordl">Ordenar por <select id="prm-ord"><option value="prazo">prazo mais próximo</option><option value="estrelas">classificação</option><option value="nome">nome</option><option value="valor">valor do prémio</option></select></label></div>
</div>
<p class="prm-n" id="prm-n">A carregar os prémios…</p>
<div class="prm-list" id="prm-list"></div>
<details class="prm-crit" id="prm-crit"><summary>Como se classificam os prémios</summary><div id="prm-crit-t"></div></details>`;

function chips(id, opcoes, campo){
  const el = $('#' + id);
  el.insertAdjacentHTML('beforeend', opcoes.map(([v, t]) => `<button type="button" class="chip${String(F[campo]) === String(v) ? ' on' : ''}" data-v="${esc(v)}">${esc(t)}</button>`).join(''));
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    F[campo] = campo === 'min' ? +b.dataset.v : b.dataset.v;
    [...el.querySelectorAll('.chip')].forEach(x => x.classList.toggle('on', x === b));
    desenha();
  });
}

function valorNum(p){
  const s = String(p.valor_premio || '').replace(/\s/g, '').replace(/\.(?=\d{3})/g, '');
  const m = /(\d{3,}(?:,\d+)?)/.exec(s); if (!m) return 0;
  let v = parseFloat(m[1].replace(',', '.'));
  if (/US\$|USD|\$/.test(s)) v *= .92; else if (/£|GBP/.test(s)) v *= 1.17; else if (/CHF/.test(s)) v *= 1.05; else if (/(¥|JPY|ienes)/i.test(s)) v *= .006;
  return v;
}

function cartao(p){
  const st = estado(p), ins = INSC(p), i = p.inscricao || {}, e = p.proxima_edicao || {}, u = p.ultima_edicao || {};
  const fontes = [p.fonte].concat(p.fontes || []).filter((x, k, a) => x && /^https?:\/\//.test(x) && a.indexOf(x) === k);
  const host = x => { try { return new URL(x).hostname.replace(/^www\./, ''); } catch(_) { return x; } };
  return `<article class="prm-c" data-k="${st.k}">
<div class="prm-top">
  <div class="prm-tit"><h2>${esc(p.nome)}</h2><p>${esc(p.organizador || '')}</p></div>
  <div class="prm-prazo" data-k="${st.k}"><b>${esc(st.txt)}</b>${st.sub ? `<span>${esc(st.sub)}</span>` : ''}</div>
</div>
<div class="prm-pills">${ESTRELAS(p.estrelas)}<span class="pill">${esc(AMB[p.ambito] || p.ambito || '')}</span>${TIPO[p.tipo] ? `<span class="pill">${esc(TIPO[p.tipo])}</span>` : ''}${(p.temas || []).filter(t => TEMA[t]).map(t => `<span class="pill">${esc(TEMA[t])}</span>`).join('')}${p.periodicidade ? `<span class="pill">${esc(p.periodicidade)}</span>` : ''}<span class="pill ${ins === 'paga' ? 'pg' : ins === 'gratuita' ? 'gr' : ''}">${esc(INSC_TXT[ins])}${ins === 'paga' && i.valor ? ' · ' + esc(i.valor) : ''}</span>${p.desde ? `<span class="pill out">desde ${esc(p.desde)}</span>` : ''}</div>
<dl class="prm-dl">
${p.valor_premio ? `<div><dt>Prémio</dt><dd>${esc(p.valor_premio)}</dd></div>` : ''}
${p.quem_pode ? `<div><dt>Quem pode concorrer</dt><dd>${esc(p.quem_pode)}</dd></div>` : ''}
${p.juri ? `<div><dt>Júri</dt><dd>${esc(p.juri)}</dd></div>` : ''}
${u.ano ? `<div><dt>Última edição</dt><dd>${esc(u.ano)}${u.vencedor ? ': ' + esc(u.vencedor) : ''}</dd></div>` : ''}
${i.notas && ins !== 'nomeacao' ? `<div><dt>Inscrição</dt><dd>${esc(i.notas)}</dd></div>` : ''}
${p.porque ? `<div><dt>Classificação</dt><dd>${esc(p.porque)}</dd></div>` : ''}
${p.notas ? `<div><dt>Notas</dt><dd>${esc(p.notas)}</dd></div>` : ''}
</dl>
<div class="prm-pe">${fontes.map((x, k) => `<a href="${esc(x)}" target="_blank" rel="noopener">${k ? esc(host(x)) : 'Página oficial'} ↗</a>`).join('')}<span>Verificado a ${esc(fmt(dia(p.verificado)) || p.verificado || '')}</span></div>
</article>`;
}

function desenha(){
  if (!DADOS) return;
  const q = fold(F.q);
  let ps = DADOS.premios.filter(p => {
    const st = estado(p);
    if (F.amb && AMB[p.ambito] !== F.amb) return false;
    if (F.tipo && p.tipo !== F.tipo) return false;
    if (F.tema && !(p.temas || []).includes(F.tema)) return false;
    if (F.insc && INSC(p) !== F.insc) return false;
    if (F.din && DIN(p) !== F.din) return false;
    if (F.est === 'abertos' && !['aberto', 'perto', 'urgente', 'breve'].includes(st.k)) return false;
    if (F.est === 'anunciar' && st.k !== 'anunciar') return false;
    if (F.est === 'ativos' && ['extinto'].includes(st.k)) return false;
    if (F.min && (p.estrelas || 0) < F.min) return false;
    if (q && !fold([p.nome, p.organizador, p.juri, p.quem_pode, (p.ultima_edicao || {}).vencedor].join(' ')).includes(q)) return false;
    return true;
  });
  const cmp = {
    prazo: (a, b) => estado(a).ord - estado(b).ord || (b.estrelas || 0) - (a.estrelas || 0),
    estrelas: (a, b) => (b.estrelas || 0) - (a.estrelas || 0) || estado(a).ord - estado(b).ord,
    nome: (a, b) => a.nome.localeCompare(b.nome, 'pt'),
    valor: (a, b) => valorNum(b) - valorNum(a)
  }[F.ord];
  ps = ps.sort(cmp);
  const abertos = DADOS.premios.filter(p => ['aberto', 'perto', 'urgente', 'breve'].includes(estado(p).k)).length;
  $('#prm-n').textContent = `${ps.length} de ${DADOS.premios.length} prémios · ${abertos} com prazo a correr ou a abrir`;
  $('#prm-list').innerHTML = ps.map(cartao).join('') || '<p class="empty">Nenhum prémio corresponde aos filtros escolhidos.</p>';
}

async function carrega(){
  const raw = 'https://raw.githubusercontent.com/pednov/atlas-arquitectura/main/data/premios.json?t=' + Math.floor(Date.now() / 3e5);
  for (const u of [raw, box.dataset.local]) {
    if (!u) continue;
    try { const r = await fetch(u); if (r.ok) { DADOS = await r.json(); break; } } catch(_) {}
  }
  if (!DADOS) { $('#prm-n').textContent = 'Não foi possível carregar a lista de prémios.'; return; }
  const ambs = AMB_ORD.filter(a => DADOS.premios.some(p => AMB[p.ambito] === a));
  chips('prm-amb', [['', 'Todos']].concat(ambs.map(a => [a, a])), 'amb');
  const tipos = TIPO_ORD.filter(t => DADOS.premios.some(p => p.tipo === t));
  if (tipos.length > 1) chips('prm-tipo', [['', 'Todos']].concat(tipos.map(t => [t, TIPO[t]])), 'tipo'); else $('#prm-tipo').remove();
  const temas = Object.keys(TEMA).filter(t => DADOS.premios.some(p => (p.temas || []).includes(t)));
  if (temas.length) chips('prm-tema', [['', 'Todos']].concat(temas.map(t => [t, TEMA[t]])), 'tema'); else $('#prm-tema').remove();
  chips('prm-din', [['', 'Todos'], ['sim', 'Com valor em dinheiro'], ['nao', 'Troféu, medalha ou honorífico']], 'din');
  chips('prm-insc', [['', 'Todas'], ['gratuita', 'Gratuita'], ['paga', 'Paga'], ['nomeacao', 'Por nomeação']], 'insc');
  chips('prm-est', [['', 'Todos'], ['abertos', 'A correr ou a abrir'], ['anunciar', 'Por anunciar'], ['ativos', 'Sem os extintos']], 'est');
  chips('prm-min', [['0', 'Todas'], ['3', '3 ★ ou mais'], ['4', '4 ★ ou mais'], ['5', '5 ★']], 'min');
  const c = DADOS.criterios || {};
  $('#prm-crit-t').innerHTML = (c.texto ? `<p>${esc(c.texto)}</p>` : '') + (c.niveis ? `<ul>${Object.keys(c.niveis).sort((a, b) => b - a).map(k => `<li>${ESTRELAS(+k)} ${esc(c.niveis[k])}</li>`).join('')}</ul>` : '');
  const upd = document.getElementById('prm-upd'); if (upd && DADOS.actualizado) upd.textContent = fmt(dia(DADOS.actualizado));
  desenha();
}
$('#prm-q').addEventListener('input', e => { F.q = e.target.value; desenha(); });
$('#prm-ord').addEventListener('change', e => { F.ord = e.target.value; desenha(); conta('premios/ordem/' + F.ord); });
carrega();
})();
