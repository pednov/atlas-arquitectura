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
    <form class="pdm-go" id="pdm-go"><input id="pdm-morada" type="search" placeholder="Morada, lugar ou coordenadas (38.7223, -9.1393)" aria-label="Morada, lugar ou coordenadas"><button class="btn" type="submit">Ir</button></form>
    <div class="pdm-capas" id="pdm-capas"></div>
    <div class="pdm-mapa" id="pdm-mapa" aria-label="Mapa"></div>
    <details class="pdm-leg"><summary>Legenda da carta de ordenamento</summary><ul>${CORES.map(([n, c]) => `<li><i style="background:${c}"></i>${esc(n)}</li>`).join('')}<li><i style="background:${COR_URB}"></i>Outro solo urbano</li><li><i style="background:${COR_RUS}"></i>Outro solo rústico</li></ul><p>As cores agrupam as categorias de espaço que a DGT harmonizou a partir de cada PDM. A designação exacta de cada mancha, a do próprio plano, aparece na consulta do ponto.</p></details>
    <div class="pdm-info">
      <div class="pdm-ficha" id="pdm-ficha"><p class="pdm-dica">Escolha um concelho na lista, ou clique num ponto do mapa do continente para ver o regime do solo e as condicionantes que a DGT regista nesse sítio.</p></div>
      <div class="pdm-ponto" id="pdm-ponto" aria-live="polite"></div>
    </div>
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
  try { const r = await fetch(RUAS); if (r.ok) return {st: await r.json(), ruas: true}; } catch(_) {}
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
    ESTADO.gl = L.maplibreGL({style: st, interactive: false,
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
