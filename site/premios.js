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
    return {k: n <= 15 ? 'perto' : 'aberto', ord: n, dias: n, txt: n === 0 ? 'Termina hoje' : n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`, sub: `prazo a ${fmt(pz)}`};
  }
  return {k: 'anunciar', ord: 7e9, txt: p.modo === 'nomeação' ? 'Por nomeação' : 'Prazo por anunciar', sub: e.notas || ''};
}
const ESTRELAS = n => { n = Math.max(1, Math.min(5, Math.round(n || 0))); return `<span class="prm-est" role="img" aria-label="${n} ${n === 1 ? 'estrela' : 'estrelas'} em 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`; };

let DADOS = null;
const F = {amb: '', tipo: '', tema: '', insc: '', din: '', est: '', min: 0, q: '', ord: 'prazo'};

if (!document.getElementById('prm-css-barra')) {
  const st = document.createElement('style'); st.id = 'prm-css-barra';
  st.textContent = `
.prm-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 0}
.prm-bar .qbox{flex:1 1 280px;max-width:420px;margin:0}
.prm-sel{position:relative;display:inline-flex}
.prm-sel select{appearance:none;-webkit-appearance:none;font:600 13.5px/1.2 var(--body);color:var(--ink);padding:9px 32px 9px 14px;border:1.5px solid var(--rule);border-radius:var(--pill);background:var(--paper);cursor:pointer;field-sizing:content;max-width:210px;text-overflow:ellipsis}
.prm-sel::after{content:"";position:absolute;right:13px;top:50%;width:7px;height:7px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY(-70%) rotate(45deg);pointer-events:none;color:var(--ink-2)}
.prm-sel select:hover{border-color:${COR}}
.prm-sel select:focus-visible{outline:2px solid ${COR};outline-offset:2px}
.prm-sel.on select{background:${COR};border-color:${COR};color:#fff}
.prm-sel.on::after{color:#fff}
.prm-sel.ord select{background:transparent;border-color:transparent;padding-left:6px;color:var(--ink-2)}
.prm-sel.ord{margin-left:auto}
.prm-limpa{border:0;background:none;font:700 13px/1.2 var(--body);color:${COR};text-decoration:underline;cursor:pointer;padding:6px 4px}
.prm-limpa[hidden]{display:none}
.prm-leg{margin:12px 0 0}
.prm-c[data-k]{border-top-color:var(--rule)}
.prm-c[data-k="aberto"]{border-top-color:var(--verde)}
.prm-c[data-k="perto"]{border-top-color:var(--amarelo)}
.prm-c[data-k="breve"]{border-top-color:var(--verde-l)}
.prm-c[data-k="fechado"]{border-top-color:var(--vermelho)}
.prm-prazo b{justify-self:end;display:inline-block;padding:5px 11px;border-radius:var(--pill);font:800 13px/1.2 var(--body);background:var(--fechado);color:var(--ink-2)}
.prm-prazo[data-k="aberto"] b{background:var(--verde);color:#fff}
.prm-prazo[data-k="perto"] b{background:var(--amarelo);color:#1b1b1b}
.prm-prazo[data-k="breve"] b{background:var(--verde-l);color:#17713d;box-shadow:inset 0 0 0 1.5px var(--verde)}
.prm-prazo[data-k="fechado"] b{background:var(--vermelho);color:#fff}
.prm-prazo[data-k="anunciar"] b,.prm-prazo[data-k="extinto"] b{background:var(--fechado);color:var(--ink-2)}
.prm-pills .pill.gr,.prm-pills .pill.pg{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--rule)}
@media (max-width:640px){.prm-prazo b{justify-self:start}}
@media (max-width:640px){.prm-bar{display:grid;grid-template-columns:1fr 1fr}.prm-bar .qbox{grid-column:1/-1;max-width:none}.prm-sel{display:block}.prm-sel select{width:100%;max-width:none;field-sizing:fixed}.prm-sel.ord{margin-left:0}.prm-limpa{text-align:left}}
`;
  document.head.appendChild(st);
}

box.innerHTML = `
<div class="prm-bar" role="search" aria-label="Filtrar prémios">
  <label class="qbox"><svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="#1b1b1b" stroke-width="1.6"/><path d="M9.4 9.4L13 13" stroke="#1b1b1b" stroke-width="1.6" stroke-linecap="round"/></svg><input id="prm-q" type="search" placeholder="Procurar prémio, júri ou vencedor" aria-label="Procurar"></label>
  <span id="prm-filtros" style="display:contents"></span>
  <button type="button" class="prm-limpa" id="prm-limpa" hidden>Limpar filtros</button>
  <span class="prm-sel ord"><select id="prm-ord" aria-label="Ordenar"><option value="prazo">Ordenar por prazo</option><option value="estrelas">Ordenar por estrelas</option><option value="nome">Ordenar por nome</option><option value="valor">Ordenar por valor</option></select></span>
</div>
<div class="legend prm-leg"><span><i style="background:var(--verde)"></i>Mais de 15 dias para a entrega</span><span><i style="background:var(--amarelo)"></i>15 dias ou menos</span><span><i style="background:var(--verde-l);box-shadow:inset 0 0 0 1.5px var(--verde)"></i>Abre em breve</span><span><i style="background:var(--vermelho)"></i>Prazo encerrado</span><span><i style="background:var(--fechado);box-shadow:inset 0 0 0 1px var(--rule)"></i>Por anunciar ou por nomeação</span></div>
<p class="prm-n" id="prm-n">A carregar os prémios…</p>
<div class="prm-list" id="prm-list"></div>
<details class="prm-crit" id="prm-crit"><summary>Como se classificam os prémios</summary><div id="prm-crit-t"></div></details>`;

const SELS = [];
function sel(campo, rotulo, opcoes){
  const w = document.createElement('span'); w.className = 'prm-sel';
  w.innerHTML = `<select aria-label="${esc(rotulo)}"><option value="">${esc(rotulo)}</option>${opcoes.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>`;
  const s = w.firstChild;
  s.addEventListener('change', () => {
    F[campo] = campo === 'min' ? +(s.value || 0) : s.value;
    w.classList.toggle('on', !!s.value); desenha();
    if (s.value) conta('premios/filtro/' + campo + '/' + s.value);
  });
  $('#prm-filtros').appendChild(w); SELS.push([campo, w, s]);
}
function limpaVisivel(){ $('#prm-limpa').hidden = !SELS.some(([, , s]) => s.value) && !F.q; }
$('#prm-limpa').addEventListener('click', () => {
  SELS.forEach(([campo, w, s]) => { s.value = ''; w.classList.remove('on'); F[campo] = campo === 'min' ? 0 : ''; });
  F.q = ''; $('#prm-q').value = ''; desenha();
});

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
  limpaVisivel();
}

async function carrega(){
  const raw = 'https://raw.githubusercontent.com/pednov/atlas-arquitectura/main/data/premios.json?t=' + Math.floor(Date.now() / 3e5);
  for (const u of [raw, box.dataset.local]) {
    if (!u) continue;
    try { const r = await fetch(u); if (r.ok) { DADOS = await r.json(); break; } } catch(_) {}
  }
  if (!DADOS) { $('#prm-n').textContent = 'Não foi possível carregar a lista de prémios.'; return; }
  const ambs = AMB_ORD.filter(a => DADOS.premios.some(p => AMB[p.ambito] === a));
  sel('amb', 'Âmbito', ambs.map(a => [a, a]));
  const tipos = TIPO_ORD.filter(t => DADOS.premios.some(p => p.tipo === t));
  if (tipos.length > 1) sel('tipo', 'Distingue', tipos.map(t => [t, TIPO[t]]));
  const temas = Object.keys(TEMA).filter(t => DADOS.premios.some(p => (p.temas || []).includes(t)));
  if (temas.length) sel('tema', 'Tema', temas.map(t => [t, TEMA[t]]));
  sel('insc', 'Inscrição', [['gratuita', 'Inscrição gratuita'], ['paga', 'Inscrição paga'], ['nomeacao', 'Por nomeação']]);
  sel('din', 'Prémio', [['sim', 'Com valor em dinheiro'], ['nao', 'Troféu, medalha ou honorífico']]);
  sel('est', 'Prazo', [['abertos', 'Prazo a correr ou a abrir'], ['anunciar', 'Prazo por anunciar']]);
  sel('min', 'Estrelas', [['3', '3 ★ ou mais'], ['4', '4 ★ ou mais'], ['5', '5 ★']]);
  const c = DADOS.criterios || {};
  $('#prm-crit-t').innerHTML = (c.texto ? `<p>${esc(c.texto)}</p>` : '') + (c.niveis ? `<ul>${Object.keys(c.niveis).sort((a, b) => b - a).map(k => `<li>${ESTRELAS(+k)} ${esc(c.niveis[k])}</li>`).join('')}</ul>` : '');
  const upd = document.getElementById('prm-upd'); if (upd && DADOS.actualizado) upd.textContent = fmt(dia(DADOS.actualizado));
  desenha();
}
$('#prm-q').addEventListener('input', e => { F.q = e.target.value; desenha(); });
$('#prm-ord').addEventListener('change', e => { F.ord = e.target.value; desenha(); conta('premios/ordem/' + F.ord); });
carrega();
})();
