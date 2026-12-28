/* ATLAS · PDM, planos directores municipais (Dez. 2026)
   Dados lidos no momento da consulta na API de dados abertos da DGT (OGC API, ogcapi.dgterritorio.gov.pt):
   CRUS, Carta do Regime de Uso do Solo, extraída das plantas de ordenamento dos PDM em vigor (CC BY 4.0);
   SRUP, servidões e restrições de utilidade pública; CAOP 2025, limites dos municípios.
   Os documentos que fazem fé (regulamento e plantas) estão no SNIT e no Diário da República. */
(function(){
'use strict';
const API = 'https://ogcapi.dgterritorio.gov.pt';
const RUAS = 'https://tiles.openfreemap.org/styles/positron';
const box = document.getElementById('pdm');
if (!box || box.dataset.ok) return;
box.dataset.ok = '1';

const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dataPT = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const nomeProprio = s => String(s || '').toLowerCase().replace(/(^|[\s\-(])([\wÀ-ÿ])/g, (a, b, c) => b + c.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, w => w.toLowerCase());
const conta = (path, title) => { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({path, title: title || path, event: true}); } catch(_) {} };

/* regiões autónomas: a API da DGT não as cobre (CAOP e CRUS são do continente) */
const ILHAS = {
  'Santa Maria': [36.97, -25.10, 11], 'São Miguel': [37.78, -25.50, 10], 'Terceira': [38.72, -27.21, 11], 'Graciosa': [39.05, -28.01, 12],
  'São Jorge': [38.65, -28.05, 10], 'Pico': [38.47, -28.33, 10], 'Faial': [38.58, -28.70, 11], 'Flores': [39.45, -31.19, 11], 'Corvo': [39.70, -31.11, 13],
  'Madeira': [32.75, -16.95, 10], 'Porto Santo': [33.07, -16.34, 12]
};
const RA_A = 'Região Autónoma dos Açores', RA_M = 'Região Autónoma da Madeira';
const NOME_ILHA = {'Santa Maria': 'Ilha de Santa Maria', 'São Miguel': 'Ilha de São Miguel', 'Terceira': 'Ilha Terceira', 'Graciosa': 'Ilha Graciosa',
  'São Jorge': 'Ilha de São Jorge', 'Pico': 'Ilha do Pico', 'Faial': 'Ilha do Faial', 'Flores': 'Ilha das Flores', 'Corvo': 'Ilha do Corvo',
  'Madeira': 'Ilha da Madeira', 'Porto Santo': 'Ilha do Porto Santo'};
const MUN_ILHAS = [
  ['4101', 'Vila do Porto', 'Santa Maria', RA_A], ['4201', 'Lagoa', 'São Miguel', RA_A], ['4202', 'Nordeste', 'São Miguel', RA_A], ['4203', 'Ponta Delgada', 'São Miguel', RA_A],
  ['4204', 'Povoação', 'São Miguel', RA_A], ['4205', 'Ribeira Grande', 'São Miguel', RA_A], ['4206', 'Vila Franca do Campo', 'São Miguel', RA_A],
  ['4301', 'Angra do Heroísmo', 'Terceira', RA_A], ['4302', 'Praia da Vitória', 'Terceira', RA_A], ['4401', 'Santa Cruz da Graciosa', 'Graciosa', RA_A],
  ['4501', 'Calheta', 'São Jorge', RA_A], ['4502', 'Velas', 'São Jorge', RA_A], ['4601', 'Lajes do Pico', 'Pico', RA_A], ['4602', 'Madalena', 'Pico', RA_A],
  ['4603', 'São Roque do Pico', 'Pico', RA_A], ['4701', 'Horta', 'Faial', RA_A], ['4801', 'Lajes das Flores', 'Flores', RA_A], ['4802', 'Santa Cruz das Flores', 'Flores', RA_A],
  ['4901', 'Corvo', 'Corvo', RA_A],
  ['3101', 'Calheta', 'Madeira', RA_M], ['3102', 'Câmara de Lobos', 'Madeira', RA_M], ['3103', 'Funchal', 'Madeira', RA_M], ['3104', 'Machico', 'Madeira', RA_M],
  ['3105', 'Ponta do Sol', 'Madeira', RA_M], ['3106', 'Porto Moniz', 'Madeira', RA_M], ['3107', 'Ribeira Brava', 'Madeira', RA_M], ['3108', 'Santa Cruz', 'Madeira', RA_M],
  ['3109', 'Santana', 'Madeira', RA_M], ['3110', 'São Vicente', 'Madeira', RA_M], ['3201', 'Porto Santo', 'Porto Santo', RA_M]
].map(([d, n, ilha, r]) => ({d, n, dist: NOME_ILHA[ilha], ilha, r, ra: true}));

/* servidões e restrições de utilidade pública da DGT consultadas no ponto (só colecções de áreas) */
const SRUP = [
  ['srup_ren_areal', 'Reserva Ecológica Nacional (REN)'],
  ['srup_ran', 'Reserva Agrícola Nacional (RAN)'],
  ['srup_areas_protegidas', 'Área protegida'],
  ['srup_zec', 'Rede Natura 2000, zona especial de conservação'],
  ['srup_zpe', 'Rede Natura 2000, zona de protecção especial'],
  ['srup_perigosidade_inc_rural', 'Perigosidade de incêndio rural'],
  ['srup_aeronautica', 'Servidão aeronáutica'],
  ['srup_defesa_militar_zonas', 'Servidão militar'],
  ['srup_albufeiras', 'Albufeira de águas públicas classificada'],
  ['srup_aquiferos', 'Protecção de captação de águas subterrâneas'],
  ['srup_arvores_areal', 'Árvore de interesse público']
];

/* cores da carta de ordenamento: convenções habituais das plantas, por categoria de espaço */
const CORES = [
  ['Espaço central', '#c0392b', ['central']],
  ['Espaço habitacional', '#e2695b', ['habitac']],
  ['Baixa densidade', '#f0a899', ['baixa densidade']],
  ['Urbanizável ou a urbanizar', '#f6c89f', ['urbaniz', 'expans']],
  ['Espaço verde urbano', '#7cc47f', ['verde']],
  ['Actividades económicas e indústria', '#9c6fc1', ['atividade', 'actividade', 'industr']],
  ['Uso especial, equipamentos e turismo', '#5b84c8', ['uso especial', 'equipamento', 'infraestrutur', 'infra-estrutur', 'turis', 'militar']],
  ['Aglomerado rural e edificação dispersa', '#e3b866', ['aglomerado', 'dispers']],
  ['Espaço cultural', '#d98cb3', ['cultural']],
  ['Recursos geológicos e energéticos', '#a47b5a', ['explora', 'recursos', 'extra', 'miner']],
  ['Espaço natural e paisagístico', '#3f8f5f', ['natural', 'paisag']],
  ['Espaço florestal', '#93b874', ['florest', 'silv']],
  ['Espaço agrícola', '#efdc7a', ['agric', 'agrí', 'agro']]
];
const COR_URB = '#e7a39a', COR_RUS = '#dfe5c8';
function corDe(classe, cat){
  const c = fold(cat);
  for (const [, cor, ks] of CORES) if (ks.some(k => c.includes(fold(k)))) return cor;
  return /urbano/i.test(classe || '') ? COR_URB : COR_RUS;
}
function exprCor(){
  const cat = ['downcase', ['coalesce', ['get', 'categoria_2021'], '']];
  const e = ['case'];
  for (const [, cor, ks] of CORES) { e.push(['any', ...ks.map(k => ['in', k, cat])]); e.push(cor); }
  e.push(['==', ['get', 'classe_2021'], 'Solo Urbano']); e.push(COR_URB);
  e.push(COR_RUS);
  return e;
}

/* ---------- geometria ---------- */
function anel(x, y, r){
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
function dentro(lon, lat, g){
  if (!g) return false;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return polys.some(p => p.length && anel(lon, lat, p[0]) && !p.slice(1).some(h => anel(lon, lat, h)));
}
const NO_CONTINENTE = (lat, lon) => lat > 36.85 && lat < 42.2 && lon > -9.6 && lon < -6.1;

/* ---------- API da DGT ---------- */
async function json(u, sinal){
  const r = await fetch(u, {signal: sinal});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
/* no máximo 4 pedidos de cada vez, e uma segunda tentativa se a DGT falhar */
let ATIVOS = 0; const FILA = [];
function vez(){ return new Promise(ok => { if (ATIVOS < 4) { ATIVOS++; ok(); } else FILA.push(ok); }); }
function larga(){ const n = FILA.shift(); if (n) n(); else ATIVOS--; }
async function api(u, sinal){
  for (let tent = 0; ; tent++) {
    await vez();
    try { return await json(u, sinal); }
    catch(ex) { if (tent >= 1 || (sinal && sinal.aborted)) throw ex; }
    finally { larga(); }
    await new Promise(ok => setTimeout(ok, 500 + Math.random() * 400));
  }
}
/* a carta de ordenamento vem com a geometria (para a desenhar e confirmar o ponto);
   as servidões vêm sem ela, porque algumas (a REN de um concelho inteiro) são enormes:
   conta a intersecção com um quadrado de cerca de 1 m à volta do ponto, feita pela DGT */
async function noPonto(col, lon, lat, sinal){
  const comGeo = col === 'crus', d = comGeo ? 0.00002 : 0.00001;
  const j = await api(`${API}/collections/${col}/items?f=json&limit=50&bbox=${lon - d},${lat - d},${lon + d},${lat + d}${comGeo ? '' : '&skipGeometry=true'}`, sinal);
  const fs = j.features || [];
  return comGeo ? fs.filter(f => dentro(lon, lat, f.geometry)) : fs;
}
const TPL = {};
async function modeloTiles(col){
  if (col in TPL) return TPL[col];
  try {
    const j = await api(`${API}/collections/${col}/tiles?f=json`);
    const ls = (j.links || []).concat(...(j.tilesets || []).map(t => t.links || []));
    const t = ls.find(l => /\{tileMatrix\}/.test(l.href || ''));
    TPL[col] = t ? t.href.replace('{tileMatrixSetId}', 'WebMercatorQuad').replace('{tileMatrix}', '{z}').replace('{tileRow}', '{y}').replace('{tileCol}', '{x}') : null;
  } catch(_) { TPL[col] = null; }
  return TPL[col];
}

/* ---------- interface ---------- */
box.innerHTML = `
<div class="pdm-grid">
  <aside class="pdm-side">
    <label class="pdm-q"><svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.4 9.4L13 13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input id="pdm-q" type="search" placeholder="Procurar concelho" autocomplete="off" aria-label="Procurar concelho"></label>
    <div class="pdm-reg" id="pdm-reg" role="group" aria-label="Região"></div>
    <p class="pdm-n" id="pdm-n">A carregar os concelhos…</p>
    <ul class="pdm-list" id="pdm-list" aria-label="Concelhos"></ul>
  </aside>
  <section class="pdm-main">
    <section class="mf" id="pdm-mf-box">
      <h2 class="mf-t">Relatório de condicionantes de uma morada</h2>
      <p class="mf-d">Preencha todos os campos. A morada é localizada no mapa, onde pode acertar o ponto antes de gerar o relatório. Só no continente.</p>
      <form class="mf-f" id="pdm-mf" novalidate>
        <label><span>Distrito</span><select id="mf-dist" required><option value="">A carregar…</option></select></label>
        <label><span>Concelho</span><select id="mf-conc" required disabled><option value="">Escolha primeiro o distrito</option></select></label>
        <label><span>Cidade ou localidade</span><input id="mf-loc" required autocomplete="address-level2"></label>
        <label><span>Código postal</span><input id="mf-cp" required inputmode="numeric" placeholder="0000-000" maxlength="8" autocomplete="postal-code"></label>
        <label class="mf-w"><span>Rua, avenida, largo ou travessa</span><input id="mf-rua" required autocomplete="address-line1"></label>
        <label><span>Número de porta</span><input id="mf-num" required placeholder="por exemplo 39 ou 12-A" maxlength="12"></label>
        <div class="mf-act"><button class="btn" type="submit">Localizar a morada</button><span class="mf-msg" id="mf-msg" aria-live="polite"></span></div>
      </form>
      <div class="mf-conf" id="mf-conf" hidden><p id="mf-prec"></p><div class="mf-act"><button class="btn" type="button" id="mf-gera">Gerar o relatório</button><button class="lnk" type="button" id="mf-corr">Corrigir os dados</button></div></div>
    </section>
    <form class="pdm-go" id="pdm-go"><input id="pdm-morada" type="search" placeholder="Ir para um lugar ou coordenadas (38.7223, -9.1393)" aria-label="Lugar ou coordenadas"><button class="btn" type="submit">Ir</button></form>
    <div class="pdm-capas" id="pdm-capas"></div>
    <div class="pdm-mapa" id="pdm-mapa" aria-label="Mapa"></div>
    <details class="pdm-leg"><summary>Legenda da carta de ordenamento</summary><ul>${CORES.map(([n, c]) => `<li><i style="background:${c}"></i>${esc(n)}</li>`).join('')}<li><i style="background:${COR_URB}"></i>Outro solo urbano</li><li><i style="background:${COR_RUS}"></i>Outro solo rústico</li></ul><p>As cores agrupam as categorias de espaço que a DGT harmonizou a partir de cada PDM. A designação exacta de cada mancha, a do próprio plano, aparece na consulta do ponto.</p></details>
    <div class="pdm-info">
      <div class="pdm-ficha" id="pdm-ficha"><p class="pdm-dica">Escolha um concelho na lista, ou clique num ponto do mapa do continente para ver o regime do solo e as condicionantes que a DGT regista nesse sítio.</p></div>
      <div class="pdm-ponto" id="pdm-ponto" aria-live="polite"></div>
    </div>
    <div class="pdm-rel" id="pdm-rel"></div>
  </section>
</div>`;

const ESTADO = {lista: [], reg: '', q: '', sel: null, mapa: null, gl: null, realce: null, limite: null, marca: null, ctrl: null};
const CAPAS = [
  ['ord', 'Ordenamento (CRUS)', true],
  ['ren', 'REN', false],
  ['ran', 'RAN', false],
  ['natura', 'Rede Natura 2000', false],
  ['lim', 'Limites dos concelhos', true]
];
$('#pdm-capas').innerHTML = CAPAS.map(([k, n, on]) => `<label class="pdm-capa"><input type="checkbox" data-capa="${k}"${on ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('') + '<span class="pdm-z" id="pdm-z"></span>';

/* ---------- lista de concelhos ---------- */
const ORDEM_REG = ['Norte', 'Centro', 'Oeste e Vale do Tejo', 'Grande Lisboa', 'Península de Setúbal', 'Alentejo', 'Algarve', RA_A, RA_M];
const CURTO = {[RA_A]: 'Açores', [RA_M]: 'Madeira', 'Península de Setúbal': 'Setúbal', 'Oeste e Vale do Tejo': 'Oeste e Tejo'};
async function carregaLista(){
  let cont = [];
  try {
    /* a API devolve no máximo 100 municípios por pedido: lê as páginas até ter os 278 */
    const vistos = new Set();
    for (let off = 0, total = Infinity; off < total && off < 1000; off += 100) {
      const j = await api(`${API}/collections/municipios/items?f=json&limit=100&offset=${off}&skipGeometry=true`);
      const fs = j.features || [];
      if (isFinite(j.numberMatched)) total = j.numberMatched;
      fs.map(f => f.properties).filter(p => p && p.dtmn && !vistos.has(String(p.dtmn))).forEach(p => { vistos.add(String(p.dtmn)); cont.push({d: String(p.dtmn), n: p.municipio, dist: p.distrito_ilha, r: p.nuts2, ra: false}); });
      if (fs.length < 100) break;
    }
  } catch(ex) { console.error(ex); }
  ESTADO.lista = cont.concat(MUN_ILHAS).sort((a, b) => a.n.localeCompare(b.n, 'pt') || a.r.localeCompare(b.r, 'pt'));
  const regs = ORDEM_REG.filter(r => ESTADO.lista.some(m => m.r === r)).concat([...new Set(ESTADO.lista.map(m => m.r))].filter(r => !ORDEM_REG.includes(r)));
  $('#pdm-reg').innerHTML = `<button type="button" class="chip on" data-reg="">Todas</button>` + regs.map(r => `<button type="button" class="chip" data-reg="${esc(r)}">${esc(CURTO[r] || r)}</button>`).join('');
  if (!cont.length) $('#pdm-n').insertAdjacentHTML('afterend', '<p class="pdm-erro">A lista do continente não respondeu; a API da DGT pode estar em baixo. Os concelhos das regiões autónomas continuam disponíveis.</p>');
  desenhaLista();
  preencheDistritos();
  const h = lerHash();
  if (h.c) { const m = ESTADO.lista.find(x => x.d === h.c); if (m) escolhe(m, !h.p); }
  if (h.p) consulta(h.p[0], h.p[1], true);
}
function desenhaLista(){
  const q = fold(ESTADO.q);
  const vis = ESTADO.lista.filter(m => (!ESTADO.reg || m.r === ESTADO.reg) && (!q || fold(m.n).includes(q) || fold(m.dist).includes(q)));
  $('#pdm-n').textContent = vis.length === ESTADO.lista.length ? `${vis.length} concelhos` : `${vis.length} de ${ESTADO.lista.length} concelhos`;
  $('#pdm-list').innerHTML = vis.map(m => `<li><button type="button" data-d="${m.d}" class="${ESTADO.sel && ESTADO.sel.d === m.d ? 'on' : ''}"><b>${esc(m.n)}</b><span>${esc(m.dist || '')}</span></button></li>`).join('') || '<li class="pdm-vazio">Nenhum concelho corresponde à pesquisa.</li>';
}
$('#pdm-q').addEventListener('input', e => { ESTADO.q = e.target.value; desenhaLista(); });
$('#pdm-reg').addEventListener('click', e => {
  const b = e.target.closest('[data-reg]'); if (!b) return;
  ESTADO.reg = b.dataset.reg;
  [...$('#pdm-reg').children].forEach(x => x.classList.toggle('on', x === b));
  desenhaLista();
});
$('#pdm-list').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  const m = ESTADO.lista.find(x => x.d === b.dataset.d); if (m) escolhe(m, true);
});

/* ---------- ficha do concelho ---------- */
const LIGA = {
  snit: ['https://snit-sgt.dgterritorio.gov.pt/igt', 'Regulamento, plantas e dinâmicas no SNIT', 'Escolha a região, o concelho e o tipo «PDM». Cada alteração liga ao Diário da República e às peças publicadas.'],
  geo: ['https://snit-mais.dgterritorio.gov.pt/portalsnit/', 'Plantas georreferenciadas no Geoportal do SNIT', 'Planta de ordenamento e planta de condicionantes sobre o mapa, com a ficha de metadados.'],
  pcgt: ['https://pcgt.dgterritorio.gov.pt/lista-procedimentos', 'Procedimentos em curso', 'Revisões, alterações e discussões públicas que ainda não estão em vigor (plataforma PCGT da DGT).']
};
const ligacao = k => { const [u, t, d] = LIGA[k]; return `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a><span>${esc(d)}</span></li>`; };
let FICHA_TOK = 0;
async function escolhe(m, voar){
  ESTADO.sel = m; desenhaLista();
  if (voar) limpaPonto();
  const fd = $('#mf-dist'), fc = $('#mf-conc');
  if (voar && fd && fc && !m.ra && [...fd.options].some(o => o.value === m.dist)) { fd.value = m.dist; fd.dispatchEvent(new Event('change')); fc.value = m.d; }
  conta('pdm/concelho/' + fold(m.n).replace(/\s+/g, '-'), 'PDM · ' + m.n);
  escreveHash();
  const tok = ++FICHA_TOK;
  const f = $('#pdm-ficha');
  f.innerHTML = `<div class="pdm-fh"><h2 class="h2">${esc(m.n)}</h2><span>${esc([m.dist, m.r].filter(Boolean).join(' · '))}</span></div>
<div class="pdm-pdm" id="pdm-pdm">${m.ra ? `<p>A consulta por ponto e a carta de ordenamento cobrem só o continente: a DGT não publica estes dados das regiões autónomas na sua API aberta. O PDM em vigor e as suas alterações estão listados no SNIT.</p>` : '<p class="pdm-prog">A ler o PDM na DGT…</p>'}</div>
<ul class="pdm-links">${ligacao('snit')}${m.ra ? '' : ligacao('geo')}${ligacao('pcgt')}</ul>`;
  if (m.ra) {
    if (ESTADO.limite && ESTADO.mapa) { ESTADO.mapa.removeLayer(ESTADO.limite); ESTADO.limite = null; }
    const c = ILHAS[m.ilha]; if (c && voar && ESTADO.mapa) ESTADO.mapa.setView([c[0], c[1]], c[2]);
    return;
  }
  try {
    const [cr, lim] = await Promise.all([
      api(`${API}/collections/crus/items?f=json&limit=1&dtcc=${m.d}&sortby=-data_pub_origem&skipGeometry=true`),
      voar ? api(`${API}/collections/municipios/items?f=json&limit=1&dtmn=${m.d}`) : Promise.resolve(null)
    ]);
    if (tok !== FICHA_TOK) return;
    const p = cr.features && cr.features[0] && cr.features[0].properties;
    $('#pdm-pdm').innerHTML = p ? `<dl class="pdm-dl">
<div><dt>Planta de ordenamento</dt><dd>versão publicada a ${esc(dataPT(p.data_pub_origem)) || 'data não indicada'}${p.escala_origem ? `, à escala ${esc(p.escala_origem.replace('/', ':'))}` : ''}</dd></div>
${p.registo_ou_deposito ? `<div><dt>Depósito na DGT</dt><dd>${esc(p.registo_ou_deposito)}</dd></div>` : ''}
${p.situacao_pdm ? `<div><dt>Situação</dt><dd>${esc(p.situacao_pdm)}</dd></div>` : ''}
</dl><p class="pdm-nota">A data é a da última dinâmica que alterou a planta de ordenamento. Pode haver alterações posteriores ao regulamento ou a outras peças: a lista completa e as publicações no Diário da República estão no SNIT.</p>`
      : `<p>A DGT não tem a carta de ordenamento deste concelho na API aberta. O PDM em vigor está listado no SNIT.</p>`;
    if (lim && lim.features && lim.features[0] && ESTADO.mapa) {
      if (ESTADO.limite) ESTADO.mapa.removeLayer(ESTADO.limite);
      ESTADO.limite = L.geoJSON(lim.features[0], {interactive: false, style: {color: '#1b1b1b', weight: 2.2, opacity: .85, fill: false, dashArray: '6 4'}}).addTo(ESTADO.mapa);
      ESTADO.mapa.fitBounds(ESTADO.limite.getBounds(), {padding: [24, 24]});
    }
  } catch(ex) {
    console.error(ex);
    if (tok === FICHA_TOK) $('#pdm-pdm').innerHTML = '<p class="pdm-erro">A API da DGT não respondeu. Tente de novo dentro de momentos, ou consulte o PDM directamente no SNIT.</p>';
  }
}

/* ---------- consulta por ponto ---------- */
function limpaPonto(){
  if (ESTADO.ctrl) ESTADO.ctrl.abort();
  ESTADO.ponto = null;
  const out = $('#pdm-ponto'); if (out) out.innerHTML = '';
  if (ESTADO.mapa) {
    if (ESTADO.realce) { ESTADO.mapa.removeLayer(ESTADO.realce); ESTADO.realce = null; }
    if (ESTADO.marca) { ESTADO.mapa.removeLayer(ESTADO.marca); ESTADO.marca = null; }
    ESTADO.mapa.closePopup();
  }
}
function servidaoHTML(nome, f){
  const p = f.properties || {};
  const det = [p.designacao, p.tipologia, p.classifica].filter((x, i, a) => x && String(x).trim() && a.indexOf(x) === i && fold(x) !== fold(nome)).map(esc).join(' · ');
  const lei = [p.serv_lei, p.serv_dr ? 'DR ' + p.serv_dr : '', dataPT(p.serv_data)].filter(Boolean).join(', ');
  const url = /^https?:\/\//i.test(p.serv_hiperligacao || '') ? p.serv_hiperligacao : '';
  return `<li><b>${esc(nome)}</b>${det ? `<span>${det}</span>` : ''}${lei ? `<small>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(lei)}</a>` : esc(lei)}</small>` : ''}</li>`;
}
async function consulta(lat, lon, deHash){
  const out = $('#pdm-ponto');
  if (!NO_CONTINENTE(lat, lon)) {
    out.innerHTML = '<p class="pdm-erro">A consulta por ponto só cobre o continente. Para as regiões autónomas, use o SNIT.</p>';
    return;
  }
  if (ESTADO.ctrl) ESTADO.ctrl.abort();
  const ctrl = ESTADO.ctrl = new AbortController();
  if (ESTADO.marca) ESTADO.marca.setLatLng([lat, lon]); else if (ESTADO.mapa) ESTADO.marca = L.circleMarker([lat, lon], {radius: 7, color: '#fff', weight: 2.5, fillColor: '#1b1b1b', fillOpacity: 1}).addTo(ESTADO.mapa);
  if (deHash && ESTADO.mapa) ESTADO.mapa.setView([lat, lon], Math.max(ESTADO.mapa.getZoom(), 15));
  ESTADO.ponto = [lat, lon]; escreveHash();
  conta('pdm/ponto', 'PDM · consulta por ponto');
  const coord = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  out.innerHTML = `<div class="pdm-ph"><h3>Ponto ${esc(coord)}</h3></div><p class="pdm-prog">A consultar a DGT…</p>`;
  const pedidos = [noPonto('crus', lon, lat, ctrl.signal)].concat(SRUP.map(([c]) => noPonto(c, lon, lat, ctrl.signal)));
  const res = await Promise.allSettled(pedidos);
  if (ctrl.signal.aborted) return;
  const cr = res[0].status === 'fulfilled' ? res[0].value : null;
  const falhas = SRUP.filter((_, i) => res[i + 1].status !== 'fulfilled').map(s => s[1]);
  const srv = [];
  SRUP.forEach(([col, nome], i) => {
    const r = res[i + 1]; if (r.status !== 'fulfilled') return;
    r.value.forEach(f => {
      const p = f.properties || {};
      /* perigosidade: só conta quando a DGT indica a classe no ponto */
      if (col === 'srup_perigosidade_inc_rural') { if (!p.tipologia) return; f = {properties: {tipologia: 'classe ' + String(p.tipologia).toLowerCase(), serv_dr: p.serv_dr, serv_data: p.serv_data, serv_hiperligacao: p.serv_hiperligacao}}; }
      srv.push([nome, f]);
    });
  });
  const c = cr && cr[0] && cr[0].properties;
  if (ESTADO.realce) { ESTADO.mapa.removeLayer(ESTADO.realce); ESTADO.realce = null; }
  if (cr && cr[0] && ESTADO.mapa) ESTADO.realce = L.geoJSON(cr[0], {interactive: false, style: {color: '#1b1b1b', weight: 2.5, fillColor: corDe(c.classe_2021, c.categoria_2021), fillOpacity: .25}}).addTo(ESTADO.mapa);
  const mC = c && c.dtcc ? ESTADO.lista.find(x => x.d === String(c.dtcc)) : null;
  const conc = mC ? mC.n : c && c.municipio ? nomeProprio(c.municipio) : '';
  let h = `<div class="pdm-ph"><h3>Ponto ${esc(coord)}${conc ? ' · ' + esc(conc) : ''}</h3><button type="button" class="lnk" id="pdm-copia">Copiar resumo</button></div>`;
  if (res[0].status !== 'fulfilled') h += '<p class="pdm-erro">A carta de ordenamento da DGT não respondeu para este ponto.</p>';
  else if (!c) h += '<p>A carta de ordenamento da DGT não tem informação para este ponto (pode ser água, um limite entre manchas ou um concelho sem carta na API).</p>';
  else h += `<div class="pdm-ord"><i style="background:${corDe(c.classe_2021, c.categoria_2021)}"></i><div><b>${esc(c.classe_2021 || '')}${c.categoria_2021 ? ' · ' + esc(c.categoria_2021) : ''}</b>
${c.designacao_no_plano ? `<span>No PDM: «${esc(c.designacao_no_plano)}»</span>` : ''}
<small>Planta de ordenamento publicada a ${esc(dataPT(c.data_pub_origem) || '—')}${c.escala_origem ? ', escala ' + esc(c.escala_origem.replace('/', ':')) : ''}${c.registo_ou_deposito ? ', depósito ' + esc(c.registo_ou_deposito) : ''}</small></div></div>`;
  h += `<h4>Condicionantes nos dados da DGT</h4>` + (srv.length ? `<ul class="pdm-srv">${srv.map(([n, f]) => servidaoHTML(n, f)).join('')}</ul>` : '<p>Nenhuma das servidões e restrições que a DGT publica abrange este ponto.</p>');
  if (falhas.length) h += `<p class="pdm-erro">Sem resposta para: ${esc(falhas.join('; '))}.</p>`;
  h += `<p class="pdm-nota">Informação de apoio, harmonizada pela DGT. Não substitui a planta de ordenamento, a planta de condicionantes nem o regulamento publicados. As servidões da DGT não esgotam a planta de condicionantes do PDM: faltam, por exemplo, o domínio hídrico e o património cultural classificado.</p>`;
  out.innerHTML = h;
  if (ESTADO.mapa) {
    const el = document.createElement('div'); el.className = 'pdm-pop';
    el.innerHTML = `<b>${c ? esc((c.classe_2021 || '') + (c.categoria_2021 ? ' · ' + c.categoria_2021 : '')) : 'Sem carta de ordenamento neste ponto'}</b><span>${srv.length ? srv.length + (srv.length === 1 ? ' condicionante' : ' condicionantes') + ' nos dados da DGT' : 'Sem condicionantes nos dados da DGT'}</span><button type="button">Ver o detalhe</button>`;
    el.querySelector('button').addEventListener('click', () => out.scrollIntoView({behavior: 'smooth', block: 'start'}));
    L.popup({maxWidth: 280, autoPan: true, offset: [0, -4]}).setLatLng([lat, lon]).setContent(el).openOn(ESTADO.mapa);
  }
  if (c && c.dtcc && (!ESTADO.sel || ESTADO.sel.d !== String(c.dtcc))) {
    const m = ESTADO.lista.find(x => x.d === String(c.dtcc));
    if (m) escolhe(m, false);
  }
  const resumo = [
    `Ponto ${coord}${conc ? ' (' + conc + ')' : ''}`,
    c ? `Ordenamento (CRUS, DGT): ${c.classe_2021 || ''}${c.categoria_2021 ? ', ' + c.categoria_2021 : ''}${c.designacao_no_plano ? '; no PDM: «' + c.designacao_no_plano + '»' : ''}. Planta de ordenamento publicada a ${dataPT(c.data_pub_origem) || '—'}.` : 'Ordenamento: sem informação na CRUS.',
    'Condicionantes nos dados da DGT: ' + (srv.length ? srv.map(([n, f]) => n + (f.properties && f.properties.designacao && fold(f.properties.designacao) !== fold(n) ? ' (' + f.properties.designacao + ')' : '')).join('; ') : 'nenhuma') + '.',
    `Fonte: DGT, dados abertos (CRUS e SRUP), consulta a ${new Date().toLocaleDateString('pt-PT')}. Não substitui as plantas e o regulamento publicados.`
  ].join('\n');
  const bt = $('#pdm-copia');
  if (bt) bt.addEventListener('click', async () => { try { await navigator.clipboard.writeText(resumo); bt.textContent = 'Copiado'; } catch(_) { bt.textContent = 'Não foi possível copiar'; } setTimeout(() => { bt.textContent = 'Copiar resumo'; }, 2200); });
}

/* ---------- relatório de condicionantes de uma morada ---------- */
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
function ptTM06(lat, lon){   /* ETRS89 / PT-TM06 (EPSG:3763), projecção transversa de Mercator no elipsóide GRS80 */
  const a = 6378137, f = 1 / 298.257222101, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), rad = Math.PI / 180;
  const lat0 = 39.66825833333333 * rad, lon0 = -8.133108333333334 * rad;
  const M = p => a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const p = lat * rad, sn = Math.sin(p), cs = Math.cos(p), t = Math.tan(p);
  const N = a / Math.sqrt(1 - e2 * sn * sn), T = t * t, C = ep2 * cs * cs, A = (lon * rad - lon0) * cs;
  const x = N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120);
  const y = M(p) - M(lat0) + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720);
  return [x, y];
}
const fmtM = v => v.toLocaleString('pt-PT', {minimumFractionDigits: 2, maximumFractionDigits: 2});

document.head.insertAdjacentHTML('beforeend', `<style id="pdm-css-rel">
.mf{padding:18px 20px;border-radius:var(--r3);background:var(--paper);box-shadow:var(--sh);border-top:4px solid #3B5BDB}
.mf-t{margin:0 0 4px;font:800 18px/1.25 var(--body)}
.mf-d{margin:0 0 12px;font-size:13.5px;color:var(--ink-2)}
.mf-f{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 12px}
.mf-f label{display:grid;gap:4px;font:600 12.5px/1.2 var(--body);color:var(--ink-2)}
.mf-f .mf-w{grid-column:span 2}
.mf-f input,.mf-f select{font:500 14.5px/1.2 var(--body);color:var(--ink);padding:9px 11px;border:1.5px solid var(--rule);border-radius:10px;background:var(--paper);min-width:0}
.mf-f input:focus,.mf-f select:focus{outline:none;border-color:var(--ink)}
.mf-f [aria-invalid="true"]{border-color:#b02a37;background:#fff5f5}
.mf-act{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin-top:4px}
.mf .btn{border:0;border-radius:var(--pill);padding:11px 18px;font:700 14px/1 var(--body);background:var(--ink);color:#fff;cursor:pointer}
.mf .btn[disabled]{opacity:.5;cursor:wait}
.mf .lnk{border:0;background:none;padding:0;font:700 13.5px/1 var(--body);color:#3B5BDB;cursor:pointer}
.mf-msg{font-size:13px;color:var(--ink-2)}
.mf-msg.erro{color:#b02a37}
.mf-conf{margin-top:12px;padding:12px 14px;border-radius:var(--r2);background:color-mix(in srgb,#3B5BDB 6%,#fff)}
.mf-conf p{margin:0 0 8px;font-size:14px;line-height:1.5}
.pdm-pin{background:none;border:0}
.pdm-pin span{display:block;width:26px;height:26px;margin:0 auto;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#d6336c;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)}
.pdm-rel:empty{display:none}
.rel{padding:26px 30px;border-radius:var(--r3);background:#fff;box-shadow:var(--sh);color:#1b1b1b}
.rel-h{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;padding-bottom:14px;border-bottom:2px solid #1b1b1b;margin-bottom:16px}
.rel-marca b{display:block;font:800 20px/1 var(--body);letter-spacing:.12em}
.rel-marca span{font-size:12px;color:#555}
.rel-h h2{margin:0;font:800 22px/1.2 var(--body);text-align:right}
.rel-h p{margin:4px 0 0;font-size:12.5px;color:#555;text-align:right}
.rel h3{margin:18px 0 8px;font:800 15px/1.3 var(--body);text-transform:uppercase;letter-spacing:.04em;color:#3B5BDB}
.rel-dl{display:grid;gap:5px;margin:0}
.rel-dl div{display:grid;grid-template-columns:200px 1fr;gap:12px}
.rel-dl dt{font:700 13px/1.45 var(--body);color:#555}
.rel-dl dd{margin:0;font-size:14px;line-height:1.45}
.rel-mapa{margin:14px 0 0}
.rel-mapa img{display:block;width:100%;height:auto;border:1px solid #d0d0d0;border-radius:6px}
.rel-mapa figcaption{margin-top:5px;font-size:12px;color:#555}
.rel-ord{display:flex;gap:10px;align-items:flex-start}
.rel-ord i{flex:none;width:16px;height:16px;margin-top:3px;border-radius:3px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
.rel ul{margin:0;padding-left:18px;display:grid;gap:7px;font-size:14px;line-height:1.45}
.rel ul small{display:block;color:#555;font-size:12.5px}
.rel a{color:#3B5BDB;word-break:break-word}
.rel .rel-vazio{margin:0;font-size:14px}
.rel-nota p{margin:0 0 6px;font-size:12.5px;line-height:1.5;color:#444}
.rel-fonte{margin:16px 0 0;padding-top:10px;border-top:1px solid #d0d0d0;font-size:11.5px;color:#666}
.rel-act{display:flex;gap:16px;align-items:center;margin-top:12px}
.rel-act .btn{border:0;border-radius:var(--pill);padding:11px 18px;font:700 14px/1 var(--body);background:var(--ink);color:#fff;cursor:pointer}
.rel-act .lnk{border:0;background:none;padding:0;font:700 13.5px/1 var(--body);color:#3B5BDB;cursor:pointer}
@media (max-width:900px){.mf-f{grid-template-columns:1fr 1fr}.mf-f .mf-w{grid-column:1/-1}.rel{padding:18px}.rel-dl div{grid-template-columns:1fr;gap:0}.rel-h{flex-direction:column}.rel-h h2,.rel-h p{text-align:left}}
@media (max-width:520px){.mf-f{grid-template-columns:1fr}}
@media print{
  html.pdm-imp body>*:not(main){display:none!important}
  html.pdm-imp main>*:not(#pdm){display:none!important}
  html.pdm-imp .pdm-side,html.pdm-imp .pdm-main>*:not(#pdm-rel),html.pdm-imp .rel-act{display:none!important}
  html.pdm-imp .pdm-grid{display:block!important}
  html.pdm-imp main{padding:0!important;margin:0!important;max-width:none!important}
  html.pdm-imp .rel{box-shadow:none;padding:0;border-radius:0}
  html.pdm-imp .rel h3{break-after:avoid}
  html.pdm-imp .rel-mapa{break-inside:avoid}
  @page{margin:14mm}
}
</style>`);

const MOR = {dados: null, lat: null, lon: null, prec: '', osm: null, marca: null};
const PREC = {
  porta: 'Morada localizada pelo número de porta no OpenStreetMap.',
  rua: 'O número de porta não consta do OpenStreetMap: o ponto está na rua indicada. Arraste o marcador para a porta certa antes de gerar o relatório.',
  local: 'Só foi possível localizar a localidade. Arraste o marcador para a porta certa antes de gerar o relatório.',
  ajustado: 'Ponto acertado à mão no mapa.'
};
const PREC_CURTA = {porta: 'pelo número de porta (OpenStreetMap)', rua: 'pela rua (OpenStreetMap); número de porta não encontrado', local: 'pela localidade (OpenStreetMap)', ajustado: 'ponto acertado à mão no mapa'};

function preencheDistritos(){
  const sel = $('#mf-dist'); if (!sel) return;
  const nomeDist = m => m.ra ? m.r : m.dist;
  const ds = [...new Set(ESTADO.lista.map(nomeDist).filter(Boolean))].sort((a, b) => (a.startsWith('Região') - b.startsWith('Região')) || a.localeCompare(b, 'pt'));
  sel.innerHTML = '<option value="">Escolha o distrito</option>' + ds.map(d => `<option>${esc(d)}</option>`).join('');
  sel.addEventListener('change', () => {
    const cs = ESTADO.lista.filter(m => nomeDist(m) === sel.value);
    const cc = $('#mf-conc');
    cc.innerHTML = cs.length ? '<option value="">Escolha o concelho</option>' + cs.map(m => `<option value="${m.d}">${esc(m.n)}</option>`).join('') : '<option value="">Escolha primeiro o distrito</option>';
    cc.disabled = !cs.length;
    if (ESTADO.sel && cs.some(m => m.d === ESTADO.sel.d)) cc.value = ESTADO.sel.d;
  });
}

const msg = (t, erro) => { const el = $('#mf-msg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };
const RX_CP = /^\s*(\d{4})\s*-?\s*(\d{3})\s*$/;
const RX_NUM = /^\s*\d{1,5}\s*[A-Za-z]?(\s*[-/]\s*\d{0,5}\s*[A-Za-z]?)?\s*$/;
function lerForm(){
  const v = id => $(id).value.trim();
  const campos = [['#mf-dist', v('#mf-dist'), 'o distrito'], ['#mf-conc', v('#mf-conc'), 'o concelho'], ['#mf-loc', v('#mf-loc'), 'a cidade ou localidade'],
    ['#mf-cp', RX_CP.test(v('#mf-cp')) ? v('#mf-cp') : '', 'o código postal no formato 0000-000'], ['#mf-rua', v('#mf-rua'), 'a rua'],
    ['#mf-num', RX_NUM.test(v('#mf-num')) ? v('#mf-num') : '', 'o número de porta (por exemplo 39 ou 12-A)']];
  const falta = campos.filter(c => !c[1]);
  campos.forEach(([id, val]) => $(id).setAttribute('aria-invalid', val ? 'false' : 'true'));
  if (falta.length) { msg('Falta indicar ' + falta.map(c => c[2]).join(', ') + '.', true); $(falta[0][0]).focus(); return null; }
  const m = RX_CP.exec(v('#mf-cp'));
  const conc = ESTADO.lista.find(x => x.d === v('#mf-conc'));
  return {dist: v('#mf-dist'), conc, loc: v('#mf-loc'), cp: `${m[1]}-${m[2]}`, rua: v('#mf-rua'), num: v('#mf-num').replace(/\s+/g, '')};
}
['#mf-dist', '#mf-conc', '#mf-loc', '#mf-cp', '#mf-rua', '#mf-num'].forEach(id => $(id).addEventListener('input', e => e.target.setAttribute('aria-invalid', 'false')));

let ULT_NOM = 0;
async function nominatim(ps){
  const espera = ULT_NOM + 1100 - Date.now(); if (espera > 0) await sleep(espera);   /* regra do Nominatim: no máximo um pedido por segundo */
  ULT_NOM = Date.now();
  return json('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=pt&accept-language=pt&' + new URLSearchParams(ps).toString());
}
const numN = s => fold(s).replace(/[\s\-/]/g, '');
async function concelhoNoPonto(lat, lon){
  const d = 0.00001;
  const j = await api(`${API}/collections/municipios/items?f=json&limit=2&skipGeometry=true&bbox=${lon - d},${lat - d},${lon + d},${lat + d}`);
  const p = j.features && j.features[0] && j.features[0].properties;
  return p ? String(p.dtmn) : null;
}
async function geocodifica(D){
  const tent = [
    {street: `${D.num} ${D.rua}`, city: D.loc, postalcode: D.cp, country: 'Portugal'},
    {street: `${D.num} ${D.rua}`, city: D.loc, country: 'Portugal'},
    {q: `${D.rua} ${D.num}, ${D.cp} ${D.loc}, ${D.conc.n}, Portugal`},
    {street: D.rua, city: D.loc, country: 'Portugal'},
    {q: `${D.rua}, ${D.loc}, ${D.conc.n}, Portugal`}
  ];
  const fora = new Set(), vistos = new Set();
  for (const ps of tent) {
    const r = await nominatim(ps);
    if (!r.length) continue;
    const cp4 = D.cp.slice(0, 4);
    const cand = r.filter(x => !vistos.has(x.place_id)).map(x => {
      const ad = x.address || {};
      return {x, hn: !!ad.house_number && numN(ad.house_number) === numN(D.num), cp: String(ad.postcode || '').startsWith(cp4), casa: x.category === 'building' || (x.category === 'place' && x.type === 'house'), rua: !!ad.road};
    }).sort((a, b) => (b.hn - a.hn) || (b.cp - a.cp) || (b.casa - a.casa));
    for (const c of cand.slice(0, 3)) {
      vistos.add(c.x.place_id);
      const lat = +c.x.lat, lon = +c.x.lon;
      if (!NO_CONTINENTE(lat, lon)) continue;
      const d = await concelhoNoPonto(lat, lon).catch(() => null);
      if (d === D.conc.d) return {lat, lon, prec: c.hn ? 'porta' : c.rua ? 'rua' : 'local', osm: c.x, cpOk: c.cp};
      if (d) fora.add(d);
    }
  }
  return {erro: fora.size ? 'fora' : 'nada', fora: [...fora]};
}

function poeMarca(){
  if (!ESTADO.mapa) return;
  if (MOR.marca) ESTADO.mapa.removeLayer(MOR.marca);
  MOR.marca = L.marker([MOR.lat, MOR.lon], {draggable: true, autoPan: true, title: 'Morada', icon: L.divIcon({className: 'pdm-pin', html: '<span></span>', iconSize: [26, 34], iconAnchor: [13, 32]})}).addTo(ESTADO.mapa);
  MOR.marca.on('dragend', () => {
    const ll = MOR.marca.getLatLng(); MOR.lat = ll.lat; MOR.lon = ll.lng; MOR.prec = 'ajustado';
    $('#mf-prec').textContent = PREC.ajustado + ' Quando estiver na porta certa, gere o relatório.';
    $('#pdm-rel').innerHTML = ''; document.documentElement.classList.remove('pdm-imp');
  });
  ESTADO.mapa.setView([MOR.lat, MOR.lon], 18);
}

$('#pdm-mf').addEventListener('submit', async e => {
  e.preventDefault();
  const D = lerForm(); if (!D) return;
  $('#mf-conf').hidden = true; $('#pdm-rel').innerHTML = ''; document.documentElement.classList.remove('pdm-imp');
  if (D.conc.ra) { msg('O relatório só cobre o continente: a DGT não publica estes dados das regiões autónomas. O PDM em vigor está no SNIT.', true); return; }
  const bt = e.target.querySelector('button[type="submit"]'); bt.disabled = true;
  msg('A procurar a morada…');
  try {
    const g = await geocodifica(D);
    if (g.erro) {
      const nomes = g.fora.map(d => (ESTADO.lista.find(m => m.d === d) || {}).n).filter(Boolean);
      msg(g.erro === 'fora' ? `Encontrei esta rua, mas no concelho de ${nomes.join(' e ')}, não em ${D.conc.n}. Confirme o concelho, a localidade e o nome da rua.` : 'Não encontrei esta morada. Confirme o nome da rua e da localidade (escreva-os por extenso, sem abreviaturas) ou localize o sítio no mapa.', true);
      return;
    }
    Object.assign(MOR, {dados: D, lat: g.lat, lon: g.lon, prec: g.prec, osm: g.osm});
    msg('');
    if (ESTADO.sel !== D.conc) escolhe(D.conc, false);
    poeMarca();
    $('#mf-prec').textContent = PREC[g.prec] + (g.prec === 'porta' && !g.cpOk ? ' O código postal indicado não coincide com o do OpenStreetMap: confirme no mapa.' : '') + ' Confirme no mapa que o marcador está no sítio certo.';
    $('#mf-conf').hidden = false;
    conta('pdm/morada', 'PDM · morada localizada');
  } catch(ex) {
    console.error(ex);
    msg('A pesquisa de moradas não respondeu. Tente de novo dentro de momentos.', true);
  } finally { bt.disabled = false; }
});
$('#mf-corr').addEventListener('click', () => { $('#mf-conf').hidden = true; $('#mf-rua').focus(); });
$('#mf-gera').addEventListener('click', () => relatorio());

/* imagem do mapa: junta a tela da carta (WebGL) e a das marcas (Leaflet) e desenha o marcador e uma escala */
function esperaMapa(){
  return new Promise(ok => {
    let feito = false; const fim = () => { if (!feito) { feito = true; ok(); } };
    setTimeout(fim, 6000);
    const gl = ESTADO.gl && ESTADO.gl.getMaplibreMap && ESTADO.gl.getMaplibreMap();
    if (!gl) return setTimeout(fim, 800);
    setTimeout(() => { gl.once('idle', () => setTimeout(fim, 150)); gl.triggerRepaint(); }, 450);
  });
}
function imagemMapa(){
  const box = $('#pdm-mapa'), dpr = Math.min(window.devicePixelRatio || 1, 2);
  let r0 = box.getBoundingClientRect();
  const p0 = ESTADO.mapa.latLngToContainerPoint([MOR.lat, MOR.lon]);
  const W = r0.width, H = Math.min(r0.height, Math.round(W * 0.6));   /* formato horizontal, centrado no ponto */
  const ox = 0, oy = Math.max(0, Math.min(r0.height - H, p0.y - H / 2));
  const cv = document.createElement('canvas'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const c = cv.getContext('2d'); c.scale(dpr, dpr);
  c.fillStyle = '#f4f2ee'; c.fillRect(0, 0, W, H);
  c.save(); c.translate(-ox, -oy);
  box.querySelectorAll('canvas').forEach(k => { const r = k.getBoundingClientRect(); try { c.drawImage(k, r.left - r0.left, r.top - r0.top, r.width, r.height); } catch(_) {} });
  c.restore();
  const p = {x: p0.x - ox, y: p0.y - oy};
  r0 = {width: W, height: H};
  c.save(); c.translate(p.x, p.y - 17); c.rotate(-Math.PI / 4);
  c.fillStyle = '#d6336c'; c.strokeStyle = '#fff'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, 12); c.arc(0, 0, 12, Math.PI / 2, 2 * Math.PI, false); c.lineTo(12, 12); c.closePath(); c.fill(); c.stroke(); c.restore();
  const z = ESTADO.mapa.getZoom(), mpp = 40075016.686 * Math.cos(MOR.lat * Math.PI / 180) / Math.pow(2, z + 8);
  const m = [10, 20, 25, 50, 100, 200, 250, 500].find(v => v / mpp >= 70) || 500, w = m / mpp;
  c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(10, r0.height - 34, w + 54, 24);
  c.fillStyle = '#1b1b1b'; c.fillRect(16, r0.height - 18, w, 4);
  c.font = '600 12px Figtree, Arial, sans-serif'; c.fillText(m + ' m', 22 + w, r0.height - 14);
  c.font = '700 12px Figtree, Arial, sans-serif'; c.fillText('N ↑', r0.width - 34, 20);
  try { return cv.toDataURL('image/png'); } catch(_) { return ''; }
}

async function relatorio(){
  const D = MOR.dados; if (!D || MOR.lat == null) return;
  const out = $('#pdm-rel'), lat = MOR.lat, lon = MOR.lon;
  const bt = $('#mf-gera'); bt.disabled = true;
  out.innerHTML = '<div class="rel"><p class="pdm-prog">A preparar o relatório com os dados da DGT…</p></div>';
  out.scrollIntoView({behavior: 'smooth', block: 'start'});
  conta('pdm/relatorio', 'PDM · relatório de morada');
  const dLat = 25 / 111320, dLon = 25 / (111320 * Math.cos(lat * Math.PI / 180));
  const env = `${lon - dLon},${lat - dLat},${lon + dLon},${lat + dLat}`;
  const qEnv = col => api(`${API}/collections/${col}/items?f=json&limit=100&skipGeometry=true&bbox=${env}`).then(j => j.features || []);
  const d1 = 0.00001;
  const pedidos = [noPonto('crus', lon, lat),
    api(`${API}/collections/freguesias/items?f=json&limit=2&skipGeometry=true&bbox=${lon - d1},${lat - d1},${lon + d1},${lat + d1}`).then(j => j.features || [])]
    .concat(SRUP.map(([c]) => noPonto(c, lon, lat)), [qEnv('crus')], SRUP.map(([c]) => qEnv(c)));
  const res = await Promise.allSettled(pedidos);
  const ok = i => res[i].status === 'fulfilled' ? res[i].value : null;
  const cr = ok(0), fr = ok(1), c = cr && cr[0] && cr[0].properties, fp = fr && fr[0] && fr[0].properties;
  const n = SRUP.length;
  const falhas = [];
  if (!cr) falhas.push('carta de ordenamento');
  const norm = (col, f) => {
    const p = f.properties || {};
    if (col === 'srup_perigosidade_inc_rural') return p.tipologia ? {properties: {tipologia: 'classe ' + String(p.tipologia).toLowerCase(), serv_dr: p.serv_dr, serv_data: p.serv_data, serv_hiperligacao: p.serv_hiperligacao}} : null;
    return f;
  };
  const chave = (col, f) => col + '|' + fold((f.properties || {}).designacao || '') + '|' + fold((f.properties || {}).tipologia || '');
  const noLocal = [], naEnv = [], vistos = new Set();
  SRUP.forEach(([col, nome], i) => {
    const v = ok(2 + i); if (!v) { falhas.push(nome); return; }
    v.forEach(f => { const g = norm(col, f); if (g) { const k = chave(col, g); if (!vistos.has(k)) { vistos.add(k); noLocal.push([nome, g]); } } });
  });
  SRUP.forEach(([col, nome], i) => {
    const v = ok(3 + n + i); if (!v) return;
    v.forEach(f => { const g = norm(col, f); if (g) { const k = chave(col, g); if (!vistos.has(k)) { vistos.add(k); naEnv.push([nome, g]); } } });
  });
  const crEnv = (ok(2 + n) || []).map(f => f.properties || {}).filter(p => !c || p.designacao_no_plano !== c.designacao_no_plano);
  const catEnv = [...new Map(crEnv.map(p => [fold(p.designacao_no_plano || p.categoria_2021), p])).values()];

  /* mapa: concelho, ponto e mancha do PDM em evidência */
  if (ESTADO.realce) { ESTADO.mapa.removeLayer(ESTADO.realce); ESTADO.realce = null; }
  if (cr && cr[0]) ESTADO.realce = L.geoJSON(cr[0], {interactive: false, style: {color: '#1b1b1b', weight: 2.5, fillColor: corDe(c.classe_2021, c.categoria_2021), fillOpacity: .2}}).addTo(ESTADO.mapa);
  if (ESTADO.marca) { ESTADO.mapa.removeLayer(ESTADO.marca); ESTADO.marca = null; }
  ESTADO.mapa.closePopup();
  ESTADO.mapa.setView([lat, lon], 18, {animate: false});
  await esperaMapa();
  const img = imagemMapa();

  const [x, y] = ptTM06(lat, lon);
  const agora = new Date();
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const quando = `${agora.getDate()} de ${MESES[agora.getMonth()]} de ${agora.getFullYear()}, ` + agora.toLocaleTimeString('pt-PT', {hour: '2-digit', minute: '2-digit'});
  const morada = `${D.rua}, ${D.num}`, local = `${D.cp} ${D.loc}`;
  const servLi = ([nome, f]) => servidaoHTML(nome, f).replace(/^<li>/, '<li>').replace(/<span>/, ' · <span>');
  const linkTxt = (u, t) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a><small>${esc(u)}</small></li>`;
  const h = `<article class="rel" id="pdm-rel-doc">
<header class="rel-h"><div class="rel-marca"><b>ATLAS</b><span>Apoio aos arquitectos</span></div><div><h2>Relatório de condicionantes</h2><p>Consulta de ${esc(quando)}</p></div></header>
<h3>Morada</h3>
<dl class="rel-dl">
<div><dt>Morada</dt><dd>${esc(morada)}</dd></div>
<div><dt>Código postal e localidade</dt><dd>${esc(local)}</dd></div>
<div><dt>Concelho e distrito</dt><dd>${esc(D.conc.n)}, distrito de ${esc(D.dist)}</dd></div>
${fp ? `<div><dt>Freguesia (CAOP 2025)</dt><dd>${esc(fp.freguesia)}</dd></div>` : ''}
<div><dt>Coordenadas WGS84</dt><dd>${lat.toFixed(6)}, ${lon.toFixed(6)}</dd></div>
<div><dt>Coordenadas PT-TM06</dt><dd>M ${fmtM(x)} m · P ${fmtM(y)} m (ETRS89, EPSG:3763)</dd></div>
<div><dt>Localização do ponto</dt><dd>${esc(PREC_CURTA[MOR.prec] || '')}</dd></div>
</dl>
${img ? `<figure class="rel-mapa"><img src="${img}" alt="Planta de localização da morada sobre a carta do regime de uso do solo"><figcaption>Planta de localização sobre a carta do regime de uso do solo da DGT, com a mancha do PDM em que o ponto se encontra. Norte para cima; escala gráfica no canto.</figcaption></figure>` : ''}
<h3>Ordenamento do PDM no local</h3>
${c ? `<div class="rel-ord"><i style="background:${corDe(c.classe_2021, c.categoria_2021)}"></i><dl class="rel-dl" style="flex:1">
<div><dt>Classe e categoria</dt><dd>${esc(c.classe_2021 || '')}${c.categoria_2021 ? ', ' + esc(c.categoria_2021) : ''}</dd></div>
${c.designacao_no_plano ? `<div><dt>Designação no PDM</dt><dd>${esc(c.designacao_no_plano)}</dd></div>` : ''}
<div><dt>Planta de ordenamento</dt><dd>versão publicada a ${esc(dataPT(c.data_pub_origem) || '—')}${c.escala_origem ? ', escala ' + esc(c.escala_origem.replace('/', ':')) : ''}</dd></div>
${c.registo_ou_deposito ? `<div><dt>Depósito na DGT</dt><dd>${esc(c.registo_ou_deposito)}</dd></div>` : ''}
</dl></div>` : `<p class="rel-vazio">${cr ? 'A carta de ordenamento da DGT não tem informação para este ponto.' : 'A carta de ordenamento da DGT não respondeu.'}</p>`}
<h3>Condicionantes no local</h3>
${noLocal.length ? `<ul>${noLocal.map(servLi).join('')}</ul>` : '<p class="rel-vazio">Nenhuma das servidões e restrições de utilidade pública que a DGT publica abrange este ponto.</p>'}
<h3>Na envolvente próxima (cerca de 25 m)</h3>
${catEnv.length || naEnv.length ? `<ul>${catEnv.map(p => `<li><b>Outra mancha do PDM</b> · <span>${esc(p.designacao_no_plano || ((p.classe_2021 || '') + ', ' + (p.categoria_2021 || '')))}</span></li>`).join('')}${naEnv.map(servLi).join('')}</ul><p class="rel-vazio" style="margin-top:6px;font-size:12.5px;color:#555">A parcela pode estender-se a estas áreas: confirme os limites nas plantas do PDM.</p>` : '<p class="rel-vazio">Sem outras manchas do PDM nem outras servidões num raio de cerca de 25 m.</p>'}
${falhas.length ? `<p class="pdm-erro">Sem resposta da DGT para: ${esc(falhas.join('; '))}. Repita o relatório dentro de momentos.</p>` : ''}
<h3>Documentos do PDM</h3>
<ul>${linkTxt(LIGA.snit[0], 'Regulamento, plantas e alterações em vigor (SNIT, DGT)')}${linkTxt(LIGA.geo[0], 'Plantas de ordenamento e de condicionantes georreferenciadas (Geoportal do SNIT)')}${linkTxt(LIGA.pcgt[0], 'Procedimentos em curso, revisões e discussões públicas (PCGT)')}</ul>
<section class="rel-nota"><h3>Limitações</h3>
<p>Este relatório é informação de apoio, tirada dos dados abertos da Direcção-Geral do Território: a Carta do Regime de Uso do Solo, que harmoniza as plantas de ordenamento dos PDM, e as servidões e restrições de utilidade pública que a DGT publica. Não substitui a planta de ordenamento, a planta de condicionantes nem o regulamento do PDM em vigor, que são os documentos que fazem fé, nem as informações e certidões da câmara municipal.</p>
<p>As servidões da DGT não esgotam a planta de condicionantes do PDM. Faltam, por exemplo, o domínio hídrico, o património cultural classificado e as suas zonas de protecção, e as servidões de redes e infra-estruturas municipais.</p>
<p>A morada foi localizada com o OpenStreetMap${MOR.prec === 'ajustado' ? ' e o ponto foi acertado à mão' : ''}. O resultado diz respeito a esse ponto e a uma envolvente de cerca de 25 m, não aos limites da parcela.</p>
</section>
<p class="rel-fonte">Fontes: DGT, dados abertos (OGC API): CRUS, SRUP e CAOP 2025, consultados a ${esc(quando)}. Localização: Nominatim, © contribuidores do OpenStreetMap. Mapa de fundo: OpenFreeMap, © OpenMapTiles, dados © OpenStreetMap. Relatório gerado no ATLAS, atlas-arquitectura.netlify.app.</p>
</article>
<div class="rel-act"><button type="button" class="btn" id="rel-imp">Imprimir ou guardar em PDF</button><button type="button" class="lnk" id="rel-cop">Copiar o texto</button></div>`;
  out.innerHTML = h;
  document.documentElement.classList.add('pdm-imp');
  bt.disabled = false;
  $('#rel-imp').addEventListener('click', () => window.print());
  const texto = () => {
    const linhas = [`ATLAS · Relatório de condicionantes (${quando})`, '', `Morada: ${morada}, ${local}`, `Concelho: ${D.conc.n}, distrito de ${D.dist}` + (fp ? `; freguesia ${fp.freguesia}` : ''),
      `Coordenadas WGS84: ${lat.toFixed(6)}, ${lon.toFixed(6)}; PT-TM06: M ${fmtM(x)} m, P ${fmtM(y)} m`, `Localização: ${PREC_CURTA[MOR.prec] || ''}`, '',
      c ? `Ordenamento: ${c.classe_2021 || ''}${c.categoria_2021 ? ', ' + c.categoria_2021 : ''}${c.designacao_no_plano ? '; no PDM: «' + c.designacao_no_plano + '»' : ''}; planta de ordenamento publicada a ${dataPT(c.data_pub_origem) || '—'}${c.registo_ou_deposito ? ', depósito ' + c.registo_ou_deposito : ''}.` : 'Ordenamento: sem informação na carta da DGT.',
      'Condicionantes no local: ' + (noLocal.length ? noLocal.map(([nm, f]) => nm + (f.properties.designacao && fold(f.properties.designacao) !== fold(nm) ? ' (' + f.properties.designacao + ')' : f.properties.tipologia ? ' (' + f.properties.tipologia + ')' : '')).join('; ') : 'nenhuma nos dados da DGT') + '.',
      'Na envolvente de cerca de 25 m: ' + (catEnv.length || naEnv.length ? catEnv.map(p => p.designacao_no_plano || p.categoria_2021).concat(naEnv.map(([nm]) => nm)).join('; ') : 'sem outras manchas nem servidões') + '.', '',
      'Informação de apoio a partir dos dados abertos da DGT. Não substitui as plantas e o regulamento do PDM em vigor (SNIT) nem as informações da câmara municipal.'];
    return linhas.join('\n');
  };
  $('#rel-cop').addEventListener('click', async e => { const b = e.target; try { await navigator.clipboard.writeText(texto()); b.textContent = 'Copiado'; } catch(_) { b.textContent = 'Não foi possível copiar'; } setTimeout(() => { b.textContent = 'Copiar o texto'; }, 2200); });
}

/* ---------- morada ou coordenadas ---------- */
$('#pdm-go').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('#pdm-morada').value.trim(); if (!v) return;
  const m = /^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/.exec(v);
  if (m) { const lat = parseFloat(m[1].replace(',', '.')), lon = parseFloat(m[2].replace(',', '.')); ESTADO.mapa.setView([lat, lon], 16); consulta(lat, lon); return; }
  const out = $('#pdm-ponto');
  try {
    const r = await json('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pt&accept-language=pt&q=' + encodeURIComponent(v));
    if (!r.length) { out.innerHTML = '<p class="pdm-erro">Não encontrei essa morada. Experimente escrever a rua, o número e a localidade, ou as coordenadas.</p>'; return; }
    const lat = +r[0].lat, lon = +r[0].lon;
    ESTADO.mapa.setView([lat, lon], 17);
    consulta(lat, lon);
  } catch(ex) { out.innerHTML = '<p class="pdm-erro">A pesquisa de moradas não respondeu. Pode navegar no mapa e clicar no sítio.</p>'; }
});

/* ---------- estado no endereço, para partilhar ---------- */
function lerHash(){
  const h = new URLSearchParams(location.hash.slice(1));
  const p = (h.get('p') || '').split(',').map(Number);
  return {c: h.get('c') || '', p: p.length === 2 && p.every(isFinite) ? p : null};
}
function escreveHash(){
  const h = new URLSearchParams();
  if (ESTADO.sel) h.set('c', ESTADO.sel.d);
  if (ESTADO.ponto) h.set('p', ESTADO.ponto.map(x => x.toFixed(5)).join(','));
  history.replaceState(null, '', '#' + h.toString().replace(/%2C/g, ','));
}

/* ---------- mapa ---------- */
const carregaJS = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
async function estiloBase(){
  try {
    const r = await fetch(RUAS);
    if (r.ok) {
      const st = await r.json();
      /* nomes em português: o estilo original prefere o nome inglês («Lisbon») */
      st.layers.forEach(l => { const tf = l.layout && l.layout['text-field']; if (tf && /name_en|name:latin/.test(JSON.stringify(tf))) l.layout['text-field'] = ['coalesce', ['get', 'name:pt'], ['get', 'name']]; });
      return {st, ruas: true};
    }
  } catch(_) {}
  return {st: {version: 8, sources: {}, layers: [{id: 'fundo', type: 'background', paint: {'background-color': '#f4f2ee'}}]}, ruas: false};
}
async function iniciaMapa(){
  if (typeof L === 'undefined') { $('#pdm-mapa').innerHTML = '<p class="pdm-erro">Não foi possível carregar o mapa.</p>'; return; }
  const mapa = ESTADO.mapa = L.map('pdm-mapa', {zoomControl: true, minZoom: 6, maxZoom: 19, preferCanvas: true}).setView([39.6, -8.0], 7);
  mapa.attributionControl.setPrefix(false);
  mapa.on('click', e => consulta(e.latlng.lat, e.latlng.lng));
  const z = () => { const el = $('#pdm-z'); if (el) el.textContent = mapa.getZoom() < 9 ? 'Aproxime o mapa para ver a carta de ordenamento' : ''; };
  mapa.on('zoomend', z); z();
  try {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css'; document.head.appendChild(css);
    await carregaJS('https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js');
    await carregaJS('https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.1.4/dist/leaflet-maplibre-gl.js');
    const [{st, ruas}, tCrus, tRen, tRan, tZec, tZpe, tMun] = await Promise.all([estiloBase(), modeloTiles('crus'), modeloTiles('srup_ren_areal'), modeloTiles('srup_ran'), modeloTiles('srup_zec'), modeloTiles('srup_zpe'), modeloTiles('municipios')]);
    const antes = (st.layers.find(l => l.type === 'symbol') || {}).id;
    const camadas = [];
    const fonte = (id, t, min) => { if (t) st.sources[id] = {type: 'vector', tiles: [t], minzoom: min, maxzoom: 16}; return !!t; };
    if (fonte('crus', tCrus, 9)) {
      camadas.push({id: 'ord-fill', type: 'fill', source: 'crus', 'source-layer': 'crus', minzoom: 9, paint: {'fill-color': exprCor(), 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, .62, 15, .5, 18, .35]}});
      camadas.push({id: 'ord-line', type: 'line', source: 'crus', 'source-layer': 'crus', minzoom: 13, paint: {'line-color': '#ffffff', 'line-width': .7, 'line-opacity': .8}});
    }
    if (fonte('ren', tRen, 9)) {
      camadas.push({id: 'ren-fill', type: 'fill', source: 'ren', 'source-layer': 'srup_ren_areal', minzoom: 9, layout: {visibility: 'none'}, paint: {'fill-color': '#2b8a3e', 'fill-opacity': .22}});
      camadas.push({id: 'ren-line', type: 'line', source: 'ren', 'source-layer': 'srup_ren_areal', minzoom: 11, layout: {visibility: 'none'}, paint: {'line-color': '#2b8a3e', 'line-width': 1, 'line-dasharray': [2, 1.5]}});
    }
    if (fonte('ran', tRan, 9)) {
      camadas.push({id: 'ran-fill', type: 'fill', source: 'ran', 'source-layer': 'srup_ran', minzoom: 9, layout: {visibility: 'none'}, paint: {'fill-color': '#d9480f', 'fill-opacity': .2}});
      camadas.push({id: 'ran-line', type: 'line', source: 'ran', 'source-layer': 'srup_ran', minzoom: 11, layout: {visibility: 'none'}, paint: {'line-color': '#d9480f', 'line-width': 1, 'line-dasharray': [2, 1.5]}});
    }
    [['zec', tZec, 'srup_zec'], ['zpe', tZpe, 'srup_zpe']].forEach(([id, t, sl]) => {
      if (fonte(id, t, 7)) {
        camadas.push({id: id + '-fill', type: 'fill', source: id, 'source-layer': sl, minzoom: 7, layout: {visibility: 'none'}, paint: {'fill-color': '#1c7ed6', 'fill-opacity': .14}});
        camadas.push({id: id + '-line', type: 'line', source: id, 'source-layer': sl, minzoom: 7, layout: {visibility: 'none'}, paint: {'line-color': '#1c7ed6', 'line-width': 1.1}});
      }
    });
    if (fonte('mun', tMun, 6)) camadas.push({id: 'lim-line', type: 'line', source: 'mun', 'source-layer': 'cont_municipios', minzoom: 6, paint: {'line-color': '#495057', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .5, 12, 1.4], 'line-opacity': .7}});
    const ia = antes ? st.layers.findIndex(l => l.id === antes) : st.layers.length;
    st.layers.splice(ia, 0, ...camadas);
    ESTADO.gl = L.maplibreGL({style: st, interactive: false, canvasContextAttributes: {preserveDrawingBuffer: true}, preserveDrawingBuffer: true,
      attribution: (ruas ? 'Ruas: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a>, dados © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · ' : '') + 'Ordenamento e servidões: <a href="https://www.dgterritorio.gov.pt/dados-abertos" target="_blank" rel="noopener">DGT</a>'}).addTo(mapa);
    if (!tCrus) $('#pdm-z').textContent = 'A carta de ordenamento da DGT não respondeu; a consulta por ponto pode também falhar.';
  } catch(ex) {
    console.error(ex);
    $('#pdm-z').textContent = 'Não foi possível desenhar a carta de ordenamento neste navegador; a consulta por ponto continua a funcionar.';
  }
}
$('#pdm-capas').addEventListener('change', e => {
  const k = e.target.dataset.capa; if (!k || !ESTADO.gl) return;
  const gl = ESTADO.gl.getMaplibreMap && ESTADO.gl.getMaplibreMap(); if (!gl) return;
  const ids = {ord: ['ord-fill', 'ord-line'], ren: ['ren-fill', 'ren-line'], ran: ['ran-fill', 'ran-line'], natura: ['zec-fill', 'zec-line', 'zpe-fill', 'zpe-line'], lim: ['lim-line']}[k] || [];
  ids.forEach(id => { if (gl.getLayer(id)) gl.setLayoutProperty(id, 'visibility', e.target.checked ? 'visible' : 'none'); });
});

iniciaMapa().finally(carregaLista);
})();
