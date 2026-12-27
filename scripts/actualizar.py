#!/usr/bin/env python3
"""Recolha diária do ATLAS: concursos (plataforma Encomenda, Portal BASE com os anúncios do Diário da República, e TED) e notícias (Construir, ArchDaily, Lisboa Para Pessoas,
ECO, Arquitectura Viva, Dezeen e as notícias institucionais, que a página não identifica).

Lê data/concursos.json e data/noticias.json, junta o que é novo e grava-os de volta.
O que já lá está (incluindo o que foi revisto à mão) nunca é apagado nem reescrito,
salvo a data de entrega de um concurso, que pode ter sido prorrogada.
Se uma fonte falhar, as fichas dessa fonte ficam como estavam.
"""
import html, json, re, sys, time, unicodedata
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
HOJE = datetime.now(timezone.utc).date()
UA = {'User-Agent': 'Mozilla/5.0 (compatible; ATLAS-recolha/1.0; +https://atlas-arquitectura.netlify.app)',
      'Accept-Language': 'pt-PT,pt;q=0.9'}
LOG = []

def log(*a):
    msg = ' '.join(str(x) for x in a)
    LOG.append(msg); print(msg, flush=True)

def fold(s):
    return unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()

def get(url, tentativas=3, **kw):
    for i in range(tentativas):
        try:
            r = requests.get(url, headers=UA, timeout=30, **kw)
            if r.status_code >= 500 and i < tentativas - 1:
                time.sleep(8 * (i + 1)); continue
            r.raise_for_status()
            return r
        except requests.ConnectionError:
            if i == tentativas - 1: raise
            time.sleep(8 * (i + 1))

def load(name):
    return json.loads((DATA / name).read_text(encoding='utf-8'))

def save(name, obj):
    (DATA / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

CONC = load('concelhos.json')                      # nome do concelho -> região
CONC_F = {fold(k): v for k, v in CONC.items()}
REGRAS = load('regras.json')
BLOQ = {x.rstrip('/') for x in REGRAS.get('bloquear_urls', [])}

def limpar(s):
    """Retira do texto as referências à Ordem dos Arquitectos e às suas secções (regra editorial do ATLAS)."""
    s = html.unescape(re.sub(r'<[^>]+>', '', str(s or ''))).strip()
    for pat in REGRAS['limpar']:
        s = re.sub(pat, '', s, flags=re.I).strip(' –-,·')
    return re.sub(r'\s{2,}', ' ', s).strip()

def _nome(nome_f):
    return next(k for k in CONC if fold(k) == nome_f)

def regiao_do_local(local):
    """Campo de localização (só lugares, por exemplo «Moreira, Maia»): o último concelho reconhecido."""
    for parte in reversed([p.strip() for p in re.split(r'[,;/]', local or '') if p.strip()]):
        f = re.sub(r'[^a-z0-9]+', ' ', fold(parte)).strip()
        if f in CONC_F: return _nome(f), CONC_F[f]
    return None, None

def regiao_inicio(t):
    """Título que abre com o nome de um concelho («Porto abre guerra aos devolutos», «Setúbal, Maia e Coimbra lideram»)."""
    ft = re.sub(r'[^a-z0-9]+', ' ', fold(t)).strip() + ' '
    best = None
    for nome_f, sec in CONC_F.items():
        if ft.startswith(nome_f + ' ') and (best is None or len(nome_f) > len(best[0])): best = (nome_f, sec)
    return (_nome(best[0]), best[1]) if best else (None, None)

def regiao_de(*textos):
    """Concelho citado como lugar («em Lisboa», «no Porto», «in Beloura»), para não confundir apelidos com concelhos."""
    for t in textos:
        ft = ' ' + re.sub(r'[^a-z0-9]+', ' ', fold(t)) + ' '
        best = None
        for nome_f, sec in CONC_F.items():
            m = re.search(r' (?:em|in|no|na|nos|nas) ' + re.escape(nome_f) + ' ', ft)
            if m and (best is None or m.start() < best[0] or (m.start() == best[0] and len(nome_f) > len(best[1]))):
                best = (m.start(), nome_f, sec)
        if best: return _nome(best[1]), best[2]
    return None, None

def excluir(*textos):
    t = ' '.join(textos)
    return any(re.search(p, t, flags=re.I) for p in REGRAS['excluir'])

# ---------------------------------------------------------------- notícias: região, Nacional ou Internacional
ESTR = {re.sub(r'[^a-z0-9]+', ' ', fold(x)).strip(): x for x in REGRAS.get('estrangeiro', [])}
# distritos, regiões e alguns lugares que não são concelhos (em português e em inglês, como aparecem no ArchDaily)
LUGARES = {'acores': 'ACORES', 'azores': 'ACORES', 'madeira': 'MAD', 'algarve': 'ALG', 'faro district': 'ALG',
           'lisbon': 'LVT', 'lisbon district': 'LVT', 'setubal district': 'LVT', 'santarem district': 'LVT',
           'oporto': 'NORTE', 'porto district': 'NORTE', 'braga district': 'NORTE', 'viana do castelo district': 'NORTE',
           'vila real district': 'NORTE', 'braganca district': 'NORTE', 'aveiro district': 'CENTRO', 'coimbra district': 'CENTRO',
           'leiria district': 'CENTRO', 'viseu district': 'CENTRO', 'guarda district': 'CENTRO', 'castelo branco district': 'CENTRO',
           'evora district': 'ALT', 'beja district': 'ALT', 'portalegre district': 'ALT', 'alentejo': 'ALT',
           'comporta': 'ALT', 'melides': 'ALT', 'douro': 'NORTE', 'minho': 'NORTE'}

def estrangeiro_de(*textos):
    """País ou cidade estrangeira citada como lugar («na Argélia», «em Paris», «in Madrid»), ou como parte do campo de lugar."""
    for t in textos:
        ft = ' ' + re.sub(r'[^a-z0-9]+', ' ', fold(t)) + ' '
        for nf, nome in ESTR.items():
            if re.search(r' (?:em|en|in|no|na|nos|nas|para o|para a|ao|a) ' + re.escape(nf) + ' ', ft):
                return nome
        for parte in re.split(r'[·,;/]', t or ''):
            if re.sub(r'[^a-z0-9]+', ' ', fold(parte)).strip() in ESTR:
                return parte.strip()
    return None

def lugar_sec(lugar):
    """Região de um lugar escrito por extenso («Olhão», «Santa Bárbara, Açores», «Lisbon»)."""
    _, sec = regiao_do_local(lugar)
    if sec: return sec
    for parte in reversed([p for p in re.split(r'[,;/]', lugar or '') if p.strip()]):
        f = re.sub(r'[^a-z0-9]+', ' ', fold(parte)).strip()
        if f in LUGARES: return LUGARES[f]
    return None

def seccao_noticia(sec, *textos):
    """Região (se houver), senão Internacional quando a notícia se passa no estrangeiro, senão Nacional."""
    if sec: return sec, None
    est = estrangeiro_de(*textos)
    return ('INT', est) if est else ('NAC', None)

# ---------------------------------------------------------------- imagens: sem retratos de pessoas
_cascade = None
def tem_pessoas(url):
    """True se a imagem mostra rostos em destaque (retrato ou fotografia de grupo). Em caso de dúvida, True."""
    global _cascade
    try:
        import cv2, numpy as np
        if _cascade is None:
            _cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
        img = cv2.imdecode(np.frombuffer(get(url).content, np.uint8), cv2.IMREAD_GRAYSCALE)
        if img is None: return True
        h, w = img.shape[:2]
        if h > w * 1.08: return True                       # imagens ao alto são quase sempre retratos
        k = 600 / max(w, h)
        if k < 1: img = cv2.resize(img, (int(w * k), int(h * k)))
        faces = _cascade.detectMultiScale(img, scaleFactor=1.1, minNeighbors=6, minSize=(24, 24))
        grandes = [f for f in faces if f[2] >= img.shape[1] * 0.06]
        return len(grandes) > 0
    except Exception as ex:
        log('  imagem não verificada:', url, ex)
        return True

# ---------------------------------------------------------------- tema das notícias
TEMAS = [('Concurso', r'\bconcurso'), ('Prémio', r'pr[eé]mio|\bvence|distingu|awards?\b|galard|men[cç][aã]o honrosa|masterprize'),
         ('Exposição', r'exposi[cç]|trienal|bienal|\bmostra\b'), ('Habitação', r'habita[cç]|\bcasas\b|\bfogos\b'),
         ('Património', r'patrim[oó]n|restauro|reabilita'), ('Debate', r'debate|confer[eê]ncia|semin[aá]rio|col[oó]quio'),
         ('Instituições', r'\bacervo|protocolo|esp[oó]lio|arquivo'), ('Espaço público', r'\blargo\b|\bpra[cç]a\b|espa[cç]o p[uú]blico|jardim'),
         ('Mobilidade', r'mobilidade|\bmetro\b|autocarro|ciclovia|bicicleta|tr[aâ]nsito|estacionamento|\bcarris\b|ferrovi'),
         ('Urbanismo', r'urban|\bPDM\b|loteament|licenciament|planeamento|\bbairro')]
def tema_de(texto):
    for t, p in TEMAS:
        if re.search(p, texto, flags=re.I): return t
    return 'Obra'

NOME = r"[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\w'’\.\-]+(?:\s+(?:de|da|do|dos|das|e|&)?\s*[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9][\w'’\.\-]+){0,3}"
def autoria_de(texto):
    m = re.search(r'(?:arquitect[oa]s?|atelier|est[uú]dio|gabinete)\s+(' + NOME + ')', texto)
    return m.group(1).strip(' .,') if m else ''

# ---------------------------------------------------------------- concursos: plataforma Encomenda
ENC = 'https://encomenda.oasrs.org'
def encomenda(existentes):
    novos, vistos = [], set()
    pub, acompanhados = {}, set()                       # data de publicação e concursos acompanhados pela plataforma
    for path in ['/concursos/oasrs', '/concursos', '/concursos?page=2', '/concursos/outros']:
        try:
            soup = BeautifulSoup(get(ENC + path).text, 'html.parser')
        except Exception as ex:
            log('Encomenda: falhou', path, ex); continue
        for a in soup.select('a[href*="/concursos/detalhe/"]'):
            u = a['href'].split('?')[0]
            if u.startswith('/'): u = ENC + u
            m = re.search(r'(\d{4}-\d{2}-\d{2})', a.get_text(' ', strip=True))
            if m: pub.setdefault(u, m.group(1))
            if path == '/concursos/oasrs': acompanhados.add(u)
            vistos.add(u)
    log('Encomenda:', len(vistos), 'fichas na listagem')
    por_url = {c['url']: c for c in existentes}
    for u in sorted(vistos):
        try:
            soup = BeautifulSoup(get(u).text, 'html.parser')
        except Exception as ex:
            log('  ficha falhou', u, ex); continue
        bh = soup.select_one('#billhead')
        if not bh: continue
        titulo_orig = bh.select_one('h2').get_text(' ', strip=True) if bh.select_one('h2') else ''
        titulo = limpar(titulo_orig)
        info = {}
        for m in bh.select('.middle, .entrega'):
            sp = [x.get_text(' ', strip=True) for x in m.select('span')]
            if len(sp) >= 2: info[fold(sp[0])] = sp[1]
        entrega = next((v for k, v in info.items() if re.fullmatch(r'\d{4}-\d{2}-\d{2}', v)), None)
        if not titulo or not entrega: continue
        if u in por_url:                                   # já existe: só se actualiza o prazo
            c = por_url[u]
            if c['entrega'][:10] != entrega:
                log('  prazo alterado', titulo, c['entrega'][:10], '->', entrega)
                c['entrega'] = entrega + c['entrega'][10:] if len(c['entrega']) > 10 else entrega
            continue
        local = limpar(info.get('localizacao', ''))
        concelho, sec = regiao_do_local(local)
        if not sec: concelho, sec = regiao_do_local(titulo.rsplit(',', 1)[-1])
        if local and fold(titulo).endswith(fold(', ' + local)):
            titulo = titulo[: -len(local) - 2].strip()
        analise = re.match(r'an[aá]lise\s*[–-]\s*', titulo, flags=re.I)
        if analise: titulo = titulo[analise.end():]
        # recomendação: «sim» para concursos acompanhados (lista «em curso» da plataforma ou assessoria indicada no título),
        # «nao» para procedimentos analisados com reservas, None quando não há apreciação
        rec = 'nao' if analise else ('sim' if (u in acompanhados or re.search(r'assessoria', titulo_orig, flags=re.I)) else None)
        texto = soup.select_one('#info').get_text(' ', strip=True) if soup.select_one('#info') else ''
        ft = fold(texto)
        tipo = ('Concurso de ideias' if 'concurso de ideias' in ft or 'concurso publico de ideias' in ft else
                'Aquisição de serviços' if 'aquisicao de servicos' in ft else
                'Concurso de concepção' if 'concep' in ft or 'conce' in ft else 'Concurso')
        links = []
        for a in soup.select('#info a[href]'):
            t = limpar(a.get_text(' ', strip=True)); h = a['href']
            if '/media/' in h and re.search(r'an[uú]ncio|termos|programa|regulamento', t, flags=re.I):
                links.append([t[:40], h])
        c = {'id': re.sub(r'[^a-z0-9]+', '-', fold(titulo)).strip('-')[:60], 'titulo': titulo,
             'promotor': limpar(info.get('promotor', '')) or None, 'concelho': concelho, 'sec': sec,
             'local': local or None, 'programa': limpar(info.get('programa', '')) or None, 'tipo': tipo,
             'entrega': entrega, 'esclarecimentos': None, 'premios': [], 'valor_base': None, 'custo_obra': None,
             'fonte': 'encomenda', 'url': u, 'links': links[:4], 'recomendacao': rec, 'publicado': pub.get(u), 'auto': True}
        if analise:
            c['nota'] = 'Procedimento analisado na plataforma Encomenda. Ver a análise na ficha original.'
        if excluir(titulo, c['promotor'] or ''): continue
        if entrega < (HOJE - timedelta(days=30)).isoformat():
            continue                                       # procedimento antigo, já fora de prazo
        log('  novo concurso:', titulo, entrega, sec)
        novos.append(c)
    return novos

# ---------------------------------------------------------------- notícias: Construir (WordPress)
def construir(existentes):
    urls = {n['u'].rstrip('/') for n in existentes}
    api = 'https://backoffice.construir.pt/wp-json/wp/v2/posts?categories=3&per_page=40&_embed=wp:featuredmedia'
    try:
        posts = get(api).json()
    except Exception as ex:
        log('Construir: falhou', ex); return []
    novos = []
    for p in posts:
        u = p['link'].replace('://www.', '://').rstrip('/')
        if u in urls or u in BLOQ: continue
        t = limpar(p['title']['rendered'])
        ex = html.unescape(re.sub(r'<[^>]+>', ' ', p.get('excerpt', {}).get('rendered', ''))).strip()
        if excluir(t, ex):
            log('  excluída:', t); continue
        img = None
        try:
            md = p['_embedded']['wp:featuredmedia'][0]['media_details']
            sz = md.get('sizes', {})
            pick = sz.get('newsletter-medium') or sz.get('medium') or sz.get('website-medium-vertical')
            cand = pick['source_url'] if pick else None
            if cand and md.get('height', 0) <= md.get('width', 1) * 1.08 and not tem_pessoas(cand):
                img = cand
        except Exception:
            pass
        local, sec = regiao_de(t, ex)
        sec, fora = seccao_noticia(sec, t, ex)
        autor = limpar(autoria_de(ex))
        m = ' · '.join(x for x in [autor, local or fora] if x)
        n = {'d': p['date'][:10], 'f': 'construir', 'tema': tema_de(t + ' ' + ex), 't': t, 'm': m, 'u': u, 'sec': sec, 'auto': True}
        if img: n['img'] = img
        log('  nova notícia (Construir):', n['d'], t, '| imagem' if img else '| sem imagem')
        novos.append(n)
    return novos

# ---------------------------------------------------------------- notícias de cidade: Lisboa Para Pessoas e ECO
# Pedido do Pedro (18 Nov. 2026): urbanismo, arquitectura, viver em cidades e problemas urbanos. Guardamos título, data,
# imagem e ligação, sem resumos, e no máximo CIDADE_MAX notícias de cada fonte.
CIDADE_MAX = 15
URBANO = r'urban|arquitect|arquitet|habita|\bcasas?\b|rendas?\b|cidade|bairro|c[aâ]mara|autarqu|\bobras?\b|reabilit|mobilidade|\bmetro\b|ciclov|espa[cç]o p[uú]blico|\bPDM\b|licenciament|loteament|constru[cç]|jardim|pra[cç]a|\bruas?\b|cal[cç]ad|patrim[oó]n'
NEGOCIO = r'\b(investidor|investidores|fundos?|aquisi[cç][aã]o|adquire|vende|vendas|compra|lucros?|receitas|bolsa|a[cç][oõ]es|resultados|fatura[cç][aã]o|IPO)\b'
# no ECO, o título tem de falar de cidade, casa ou obra; fica de fora a finança da habitação e o que não é urbano
ECO_FORA = r'euribor|\bjuros\b|cr[eé]dito|\bbancos?\b|seguradora|\bgreve\b|hospita|urg[eê]ncias|tripulantes|airlines|f[aá]brica'
def eco_ok(t):
    return bool(re.search(URBANO, t, flags=re.I)) and not re.search(NEGOCIO, t, flags=re.I) and not re.search(ECO_FORA, t, flags=re.I)

LPP = 'https://lisboaparapessoas.pt'
LPP_TEMA = {200: 'Habitação', 563: 'Mobilidade', 11: 'Cidade', 80: 'Opinião', 86: 'Cidadania', 547: 'Exposição'}
def lisboaparapessoas(existentes):
    urls = {n['u'].rstrip('/') for n in existentes}
    novos = []
    try:
        posts = get(LPP + '/wp-json/wp/v2/posts?per_page=30&_embed=wp:featuredmedia&_fields=date,link,title,categories,_links,_embedded').json()
    except Exception as ex:
        log('Lisboa Para Pessoas: falhou', ex); return []
    for p in posts:
        u = (p.get('link') or '').rstrip('/')
        if not u or u in urls or u in BLOQ: continue
        t = limpar(html.unescape(re.sub(r'<[^>]+>', '', (p.get('title') or {}).get('rendered', ''))).strip())
        if not t or excluir(t):
            log('  excluída (Lisboa Para Pessoas):', t); continue
        cats = p.get('categories') or []
        tema = next((LPP_TEMA[c] for c in cats if c in LPP_TEMA), None) or tema_de(t).replace('Obra', 'Cidade')
        local, sec = regiao_de(t)
        img = None
        try:
            med = (p.get('_embedded') or {}).get('wp:featuredmedia') or []
            sz = (med[0].get('media_details') or {}).get('sizes') or {}
            cand = (sz.get('medium') or sz.get('medium_large') or {}).get('source_url') or med[0].get('source_url')
            if cand and not tem_pessoas(cand): img = cand
        except Exception:
            pass
        n = {'d': p['date'][:10], 'f': 'lpp', 'tema': tema, 't': t, 'm': local or 'Lisboa', 'u': u, 'sec': sec or 'LVT', 'auto': True}
        if img: n['img'] = img
        novos.append(n)
    novos.sort(key=lambda n: n['d'], reverse=True)
    for n in novos[:CIDADE_MAX]:
        log('  nova notícia (Lisboa Para Pessoas):', n['d'], n['t'], '| imagem' if n.get('img') else '| sem imagem')
    return novos[:CIDADE_MAX]

ECO = 'https://eco.sapo.pt'
ECO_TOPICOS = ['habitacao', 'crise-na-habitacao', 'local-online', 'imobiliario']
ECO_CATS = {'Habitação', 'Crise na Habitação', 'Urbanismo', 'Arquitetura', 'Mobilidade', 'Autarquias', 'Obras Públicas', 'Construção', 'Reabilitação Urbana', 'Cidades', 'Ordenamento do Território'}
def eco(existentes):
    from email.utils import parsedate_to_datetime
    urls = {n['u'].rstrip('/') for n in existentes}
    novos, vistos = [], set()
    for top in ECO_TOPICOS:
        try:
            raiz = ET.fromstring(get(f'{ECO}/topico/{top}/feed/').content)
        except Exception as ex:
            log('ECO: falhou o tópico', top, ex); continue
        for it in raiz.iter('item'):
            txt = lambda tag: (it.findtext(tag) or '').strip()
            u = txt('link').split('?')[0].rstrip('/')
            if not u or u in urls or u in BLOQ or u in vistos: continue
            vistos.add(u)
            t = limpar(html.unescape(txt('title')))
            cats = {(c.text or '').strip() for c in it.findall('category')}
            if not t: continue
            if not eco_ok(t) or excluir(t):
                continue
            try:
                d = parsedate_to_datetime(txt('pubDate')).date().isoformat()
            except Exception:
                continue
            img = None
            mi = re.search(r'<img[^>]+src="([^"]+)"', txt('description'))
            if mi:
                cand = mi.group(1).split('?')[0] + '?w=300&fit=crop'
                if not tem_pessoas(cand): img = cand
            local, sec = regiao_de(t)
            if not sec: local, sec = regiao_inicio(t)
            tema = 'Habitação' if cats & {'Habitação', 'Crise na Habitação'} else ('Mobilidade' if 'Mobilidade' in cats else tema_de(t).replace('Obra', 'Cidade'))
            n = {'d': d, 'f': 'eco', 'tema': tema, 't': t, 'm': local or '', 'u': u, 'sec': sec or 'NAC', 'auto': True}
            if img: n['img'] = img
            novos.append(n)
        time.sleep(1)
    novos.sort(key=lambda n: n['d'], reverse=True)
    for n in novos[:CIDADE_MAX]:
        log('  nova notícia (ECO):', n['d'], n['t'], '| imagem' if n.get('img') else '| sem imagem')
    return novos[:CIDADE_MAX]

# ---------------------------------------------------------------- notícias internacionais: Arquitectura Viva
# Pedido do Pedro (17 Nov. 2026). A listagem de artigos é carregada por um pedido interno da própria página
# (POST /listados/obtener_listado_ajax/...), que devolve os cartões em HTML. Guardamos título, data, imagem e
# ligação, sem resumos. Só categorias de actualidade (sem produtos nem empresas) e no máximo AV_MAX notícias.
AV = 'https://arquitecturaviva.com'
AV_CATS = {'44670': None, '42': 'Prémio', '46408': 'Exposição', '37': 'Urbanismo', '43': 'Necrologia'}
AV_MAX = 20
def arquitecturaviva(existentes):
    urls = {n['u'].rstrip('/') for n in existentes}
    ses = requests.Session()
    ses.headers.update(UA); ses.headers['Accept-Language'] = 'es-ES,es;q=0.9'
    try:
        ses.get(AV + '/articulos', timeout=30)
    except Exception as ex:
        log('Arquitectura Viva: falhou', ex); return []
    novos, vistos = [], set()
    for cat, tema_cat in AV_CATS.items():
        datos = f'text_search=&date-range=1980-{HOJE.year}&entidad=articulos&lang=es&orden=reciente&pagina=1&categoria={cat}'
        j = None
        for tentativa in range(3):
            try:
                r = ses.post(AV + '/listados/obtener_listado_ajax/articulos/es/1', data={'datos': datos},
                             headers={'X-Requested-With': 'XMLHttpRequest', 'Referer': AV + '/articulos'}, timeout=40)
                j = r.json(); break
            except Exception as ex:
                if tentativa == 2: log('Arquitectura Viva: falhou a categoria', cat, ex)
                time.sleep(4 * (tentativa + 1))
        if not j: continue
        soup = BeautifulSoup(j.get('items') or '', 'html.parser')
        for a in soup.select('article.result'):
            link = a.get('data-link') or ''
            if not link.startswith('/articulos/'): continue
            u = (AV + link).rstrip('/')
            if u in urls or u in BLOQ or u in vistos: continue
            vistos.add(u)
            t = limpar(html.unescape(a.get('data-titulo') or '').strip())
            try:
                dd, mm, aa = (a.get('data-fecha') or '').split('/'); d = f'{aa}-{mm}-{dd}'
            except ValueError:
                continue
            if not t or excluir(t):
                log('  excluída (Arquitectura Viva):', t); continue
            img = None
            el = a.select_one('.result__img')
            mi = re.search(r"url\(['\"]?([^'\")]+)", (el.get('style') if el else '') or '')
            if mi:
                cand = mi.group(1) if mi.group(1).startswith('http') else AV + mi.group(1)
                if not tem_pessoas(cand): img = cand
            local, sec = regiao_de(re.sub(r'\bOporto\b', 'Porto', re.sub(r'\ben\b', 'em', t)))
            pais = (a.get('data-pais') or '').strip()
            fora = None
            if not sec:
                fora = estrangeiro_de(t) or (pais if pais and fold(pais) != 'portugal' else None)
                sec = 'INT'
            n = {'d': d, 'f': 'arquitecturaviva', 'tema': tema_cat or tema_de(t).replace('Obra', 'Actualidade'),
                 't': t, 'm': local or fora or '', 'u': u, 'sec': sec, 'auto': True}
            if img: n['img'] = img
            novos.append(n)
        time.sleep(1)
    novos.sort(key=lambda n: n['d'], reverse=True)
    for n in novos[:AV_MAX]:
        log('  nova notícia (Arquitectura Viva):', n['d'], n['t'], '| imagem' if n.get('img') else '| sem imagem')
    return novos[:AV_MAX]

# ---------------------------------------------------------------- notícias internacionais: Dezeen
# Pedido do Pedro (18 Nov. 2026). Feed RSS da secção de arquitectura do Dezeen. Guardamos título, data, imagem e
# ligação, sem resumos. O país vem das categorias do próprio Dezeen; sem promoções nem séries da casa.
DZ = 'https://www.dezeen.com'
DZ_MAX = 20
DZ_FORA = {'Promotions', 'Dezeen Showroom', 'Sponsored', 'Partnerships', 'Dezeen Jobs', 'Dezeen Events Guide',
           'Dezeen Agenda', 'Dezeen Debate', 'Dezeen Weekly', 'Dezeen editorial series', 'Lookbooks', 'Products', 'Competitions'}
DZ_TEMA = [('Necrologia', {'Obituaries'}), ('Prémio', {'Awards', 'Pritzker Architecture Prize', 'Stirling Prize', 'RIBA Stirling Prize', 'Dezeen Awards'}),
           ('Exposição', {'Exhibitions', 'Biennales', 'Venice Architecture Biennale', 'Architecture biennales'}),
           ('Entrevista', {'Interviews'}), ('Opinião', {'Opinion'}),
           ('Habitação', {'Housing', 'Social housing', 'Low-cost housing', 'Affordable housing'}),
           ('Património', {'Restorations', 'Renovations', 'Heritage', 'Adaptive reuse', 'Conservation'}),
           ('Urbanismo', {'Urbanism', 'Masterplans', 'Urban design', 'Cities', 'Public spaces'}),
           ('Mobilidade', {'Railway stations', 'Transport', 'Airports', 'Bridges'}), ('Actualidade', {'News'})]
PAISES = {'USA': 'EUA', 'United States': 'EUA', 'UK': 'Reino Unido', 'United Kingdom': 'Reino Unido', 'The Netherlands': 'Países Baixos', 'England': 'Inglaterra', 'Scotland': 'Escócia', 'Wales': 'País de Gales', 'Ireland': 'Irlanda',
          'Northern Ireland': 'Irlanda do Norte', 'Spain': 'Espanha', 'France': 'França', 'Italy': 'Itália', 'Germany': 'Alemanha',
          'Netherlands': 'Países Baixos', 'Belgium': 'Bélgica', 'Switzerland': 'Suíça', 'Austria': 'Áustria', 'Denmark': 'Dinamarca',
          'Sweden': 'Suécia', 'Norway': 'Noruega', 'Finland': 'Finlândia', 'Iceland': 'Islândia', 'Poland': 'Polónia', 'Greece': 'Grécia',
          'Czech Republic': 'República Checa', 'Hungary': 'Hungria', 'Croatia': 'Croácia', 'Slovenia': 'Eslovénia', 'Estonia': 'Estónia',
          'Lithuania': 'Lituânia', 'Latvia': 'Letónia', 'Romania': 'Roménia', 'Bulgaria': 'Bulgária', 'Serbia': 'Sérvia', 'Ukraine': 'Ucrânia',
          'Turkey': 'Turquia', 'Cyprus': 'Chipre', 'Malta': 'Malta', 'Luxembourg': 'Luxemburgo', 'Canada': 'Canadá', 'Mexico': 'México',
          'Brazil': 'Brasil', 'Argentina': 'Argentina', 'Chile': 'Chile', 'Colombia': 'Colômbia', 'Peru': 'Peru', 'Uruguay': 'Uruguai',
          'Ecuador': 'Equador', 'Paraguay': 'Paraguai', 'Costa Rica': 'Costa Rica', 'Guatemala': 'Guatemala', 'Cuba': 'Cuba',
          'China': 'China', 'Hong Kong': 'Hong Kong', 'Taiwan': 'Taiwan', 'Japan': 'Japão', 'South Korea': 'Coreia do Sul', 'India': 'Índia',
          'Sri Lanka': 'Sri Lanka', 'Bangladesh': 'Bangladesh', 'Pakistan': 'Paquistão', 'Nepal': 'Nepal', 'Vietnam': 'Vietname',
          'Thailand': 'Tailândia', 'Indonesia': 'Indonésia', 'Malaysia': 'Malásia', 'Singapore': 'Singapura', 'Philippines': 'Filipinas',
          'Cambodia': 'Camboja', 'Australia': 'Austrália', 'New Zealand': 'Nova Zelândia', 'United Arab Emirates': 'Emirados Árabes Unidos',
          'Saudi Arabia': 'Arábia Saudita', 'Qatar': 'Catar', 'Israel': 'Israel', 'Lebanon': 'Líbano', 'Jordan': 'Jordânia', 'Iran': 'Irão',
          'Egypt': 'Egipto', 'Morocco': 'Marrocos', 'South Africa': 'África do Sul', 'Kenya': 'Quénia', 'Nigeria': 'Nigéria', 'Ghana': 'Gana',
          'Senegal': 'Senegal', 'Rwanda': 'Ruanda', 'Burkina Faso': 'Burkina Faso', 'Ethiopia': 'Etiópia', 'Tanzania': 'Tanzânia',
          'Mozambique': 'Moçambique', 'Angola': 'Angola', 'Cape Verde': 'Cabo Verde', 'Guinea-Bissau': 'Guiné-Bissau'}
def dezeen(existentes):
    from email.utils import parsedate_to_datetime
    urls = {n['u'].rstrip('/') for n in existentes}
    try:
        raiz = ET.fromstring(get(DZ + '/architecture/feed/').content)
    except Exception as ex:
        log('Dezeen: falhou', ex); return []
    novos = []
    for it in raiz.iter('item'):
        txt = lambda tag: (it.findtext(tag) or '').strip()
        u = txt('link').split('?')[0].rstrip('/')
        if not u or u in urls or u in BLOQ: continue
        t = limpar(html.unescape(txt('title')))
        cats = [(c.text or '').strip() for c in it.findall('category')]
        if not t or set(cats) & DZ_FORA or re.match(r'(Dezeen (Agenda|Debate|Weekly|Daily|launches)|This week|Competition:)', t, flags=re.I) or excluir(t):
            continue
        try:
            d = parsedate_to_datetime(txt('pubDate')).date().isoformat()
        except Exception:
            continue
        img = None
        enc = it.find('enclosure')
        cand = enc.get('url') if enc is not None else None
        if not cand:
            mi = re.search(r'<img[^>]+src="([^"]+)"', txt('description'))
            cand = mi.group(1) if mi else None
        if cand and not tem_pessoas(cand): img = cand
        tema = next((tm for tm, cs in DZ_TEMA if cs & set(cats)), 'Obra')
        if 'Portugal' in cats:
            lugar = next((c for c in cats if lugar_sec(c)), '')
            local, sec = regiao_de(re.sub(r'\bLisbon\b', 'Lisboa', re.sub(r'\bOporto\b', 'Porto', re.sub(r'\bin\b', 'em', t))))
            sec = (sec or (lugar_sec(lugar) if lugar else None)
                   or next((v for k, v in LUGARES.items() if re.search(r'\b' + k + r'\b', fold(t))), None) or 'NAC')
            m = local or lugar.replace('Lisbon', 'Lisboa').replace('Oporto', 'Porto')
        else:
            sec = 'INT'
            m = next((PAISES[c] for c in cats if c in PAISES), None) or estrangeiro_de(t) or ''
        n = {'d': d, 'f': 'dezeen', 'tema': tema, 't': t, 'm': m, 'u': u, 'sec': sec, 'auto': True}
        if img: n['img'] = img
        novos.append(n)
    novos.sort(key=lambda n: n['d'], reverse=True)
    for n in novos[:DZ_MAX]:
        log('  nova notícia (Dezeen):', n['d'], n['t'], '| imagem' if n.get('img') else '| sem imagem')
    return novos[:DZ_MAX]

# ---------------------------------------------------------------- notícias institucionais (pedido do Pedro, 19 Nov. 2026)
# Entram na Imprensa sem que a página diga de onde vêm: a fonte não figura na lista das fontes nem em cada notícia.
# As notícias da vida interna da instituição (órgãos, eleições, assembleias, quotas) ficam de fora,
# tal como as que a citam pelo nome (regra editorial do ATLAS, em regras.json).
INST = 'https://www.ordemdosarquitectos.org'
INST_MAX = 20
INST_SEC = {'norte': 'NORTE', 'centro': 'CENTRO', 'lvt': 'LVT', 'alentejo': 'ALT', 'algarve': 'ALG', 'acores': 'ACORES', 'madeira': 'MAD'}
INST_FORA = (r'tomada de posse|tomou posse|\b[oó]rg[aã]os\b|elei[cç][oõ]|eleitora|assembleia|plen[aá]ri|\bquotas?\b|mandato|'
             r'conselho (?:diretivo|directivo|nacional|regional|fiscal|de disciplina)|\bmembros\b|\bsec[cç][aã]o regional|delega[cç][aã]o|n[uú]cleo|'
             r'cancelamento|\badiad|\bcomunicado|aviso|parecer|regulamento interno|or[cç]amento|relat[oó]rio (?:e contas|de atividades|final de mandato)|'
             r'\bestatuto|\bdeontolog|\bseguro\b|forma[cç][aã]o cont[ií]nua|\bcurso\b|\bwebinar|horário|encerra|\bsede\b|\bbolsa de emprego|'
             r'presidente|cessante|institui[cç][aã]o|mensagem|mensadem|bastonári|homenagem|condol[eê]ncias|faleceu|protocolo')
INST_NOMES = ['Açores', 'Madeira', 'Algarve', 'Alentejo', 'Portugal', 'Região Autónoma', 'Lisboa e Vale do Tejo']
def titulo_inst(t):
    """Título limpo: sem marcas de ênfase (*texto*) e, se vier em maiúsculas, em frase, com os lugares em maiúscula."""
    t = re.sub(r'\s{2,}', ' ', re.sub(r'[*_]{1,2}', '', t)).strip(' -–')
    letras = re.sub(r'[^A-Za-zÀ-ÿ]', '', t)
    if letras and (t.isupper() or sum(c.islower() for c in letras) == 0 or (t[:1].islower())):
        t = t.lower()
        t = t[:1].upper() + t[1:]
        for nome in list(CONC) + INST_NOMES:
            if len(nome) > 3: t = re.sub(r'(?<![\w])' + re.escape(nome.lower()) + r'(?![\w])', nome, t)
    return t
def institucional(existentes):
    urls = {n['u'].rstrip('/') for n in existentes}
    novos = []
    for p in (1, 2):
        try:
            texto = get(f'{INST}/noticias?p={p}').text
            m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', texto, flags=re.S)
            itens = json.loads(m.group(1))['props']['pageProps']['noticias']['data']
        except Exception as ex:
            log('Notícias institucionais: falhou', ex); break
        for i in itens:
            slug = i.get('slug')
            if not slug: continue
            u = f'{INST}/noticias/{slug}'
            if u in urls or u in BLOQ or any(n['u'] == u for n in novos): continue
            t0 = html.unescape(str(i.get('titulo') or '')).strip()
            sin0 = html.unescape(re.sub(r'<[^>]+>', ' ', str(i.get('sinopse') or ''))).strip()
            if not t0 or excluir(t0, sin0) or re.search(INST_FORA, t0 + ' ' + sin0, flags=re.I):
                continue
            t, sin = titulo_inst(limpar(t0)), limpar(sin0)
            d = str(i.get('data_publicacao') or i.get('publishedAt') or '')[:10]
            if not re.match(r'\d{4}-\d{2}-\d{2}$', d): continue
            local, sec = regiao_de(t, sin)
            sec = sec or INST_SEC.get(fold(i.get('seccao_codigo') or ''))
            sec, est = seccao_noticia(sec, t, sin)
            img = None
            try:
                a = (i.get('imagem') or {}).get('data') or i.get('imagem') or {}
                a = a.get('attributes') or a
                f = (a.get('formats') or {})
                src = ((f.get('small') or f.get('medium') or {}).get('url')) or a.get('url')
                if src:
                    src = src if src.startswith('http') else 'https://ordemdosarquitectos.org/backend' + src
                    if not tem_pessoas(src): img = src
            except Exception:
                pass
            tema = tema_de(t + ' ' + sin)
            n = {'d': d, 'f': 'inst', 'tema': 'Actualidade' if tema == 'Obra' else tema, 't': t, 'm': local or est or '', 'u': u, 'sec': sec, 'auto': True}
            if img: n['img'] = img
            log('  nova notícia (institucional):', d, t, '| imagem' if img else '| sem imagem')
            novos.append(n)
    return novos[:INST_MAX]

# ---------------------------------------------------------------- notícias: ArchDaily (obras em Portugal)
def archdaily(existentes):
    ids = {re.search(r'archdaily\.com/(\d+)/', n['u']).group(1) for n in existentes if 'archdaily' in n['u'] and re.search(r'archdaily\.com/(\d+)/', n['u'])}
    try:
        page = get('https://www.archdaily.com/country/portugal').text
    except Exception as ex:
        log('ArchDaily: falhou', ex); return []
    links, lista = [], []
    for m in re.finditer(r'https://www\.archdaily\.com/(\d{6,8})/([a-z0-9\-]+)(\?ad_campaign=normal-tag)?', page):
        par = (m.group(1), 'https://www.archdaily.com/' + m.group(1) + '/' + m.group(2))
        if m.group(3) and par not in lista: lista.append(par)
        if par not in links: links.append(par)
    links = lista + [x for x in links if x not in lista]    # primeiro a lista principal, depois o resto (cada ficha é verificada)
    log('ArchDaily:', len(links), 'obras na página de Portugal')
    novos = []
    for aid, u in links[:30]:
        if aid in ids: continue
        try:
            soup = BeautifulSoup(get(u).text, 'html.parser')
        except Exception as ex:
            log('  ficha falhou', u, ex); continue
        meta = lambda prop: (soup.find('meta', attrs={'property': prop}) or soup.find('meta', attrs={'name': prop}) or {}).get('content')
        titulo = (meta('og:title') or '').replace(' | ArchDaily', '').strip()
        if not titulo or ' / ' not in titulo or titulo.lower().startswith('ad classics'):
            continue                                       # só fichas de obra («Obra / Autor»), não artigos
        texto = str(soup)
        if 'archdaily.com/country/portugal' not in texto:
            log('  fora de Portugal:', titulo); continue
        nome, _, autor = titulo.partition(' / ')
        pub = meta('article:published_time') or ''
        if not pub:
            for s in soup.find_all('script', attrs={'type': 'application/ld+json'}):
                mm = re.search(r'"datePublished"\s*:\s*"([\d\-]{10})', s.string or '')
                if mm: pub = mm.group(1); break
        d = pub[:10] if re.match(r'\d{4}-\d{2}-\d{2}', pub) else HOJE.isoformat()
        img = meta('og:image')
        if img and tem_pessoas(img): img = None
        # lugar da obra: «Completed in 2026 in Olhão, Portugal.» na descrição, ou «Santa Bárbara,Açores,Portugal» nos metadados
        desc = meta('og:description') or meta('description') or ''
        mm = re.search(r'\bin ([^.]+?),\s*Portugal\b', desc)
        lugar = mm.group(1).rsplit(' in ', 1)[-1].strip() if mm else ''
        sec = lugar_sec(lugar) if lugar else None
        if not sec:
            for mm in re.finditer(r'([A-Za-zÀ-ÿ\' .\-]{2,40}(?:,\s*[A-Za-zÀ-ÿ\' .\-]{2,40}){1,2}),\s*Portugal\b', texto):
                sec = lugar_sec(mm.group(1))
                if sec:
                    lugar = lugar or mm.group(1).split(',')[0].strip(); break
        if not sec:
            _, sec = regiao_de(nome, desc)
        sec = sec or 'NAC'                                 # todas as obras desta página são em Portugal
        m = ' · '.join(x for x in [limpar(autor), lugar] if x)
        n = {'d': d, 'f': 'archdaily', 'tema': 'Obra', 't': limpar(nome), 'm': m, 'u': u.split('?')[0], 'sec': sec, 'auto': True}
        if img: n['img'] = img
        log('  nova obra (ArchDaily):', d, titulo)
        novos.append(n)
    return novos

# ---------------------------------------------------------------- concursos públicos: Portal BASE (anúncios do Diário da República) e TED
# Pedido do Pedro, 27 Dez. 2026: «o separador de concursos tem de ser constantemente actualizado porque há concursos a sair
# diariamente». A Encomenda publica poucos; os procedimentos de projecto saem todos os dias no Diário da República, 2.ª série,
# e o Portal BASE reúne esses anúncios com o código CPV. O TED traz os que passam os limiares europeus (também saem no DR,
# por isso só entram os que o BASE ainda não trouxe).
# O BASE tem uma firewall (WebKnight) que bloqueia quem faz muitos pedidos seguidos: poucos pedidos, com pausa entre eles,
# e pára ao primeiro bloqueio.

BASE = 'https://www.base.gov.pt/Base4/pt'
BASE_PAUSA = 2.5
# serviços de arquitectura e afins (7120 a 7125), urbanismo e arquitectura paisagista (7140 a 7142)
CPV_ARQ = ['71200000', '71210000', '71220000', '71221000', '71222000', '71223000', '71230000', '71240000', '71241000',
           '71242000', '71243000', '71244000', '71245000', '71246000', '71247000', '71248000', '71250000', '71251000',
           '71400000', '71410000', '71420000', '71421000']
CPV_PREF = ('7120', '7121', '7122', '7123', '7124', '7125', '7140', '7141', '7142')
OBRA = (r'edif[ií]c|escola|escolar|liceu|habita[cç]|fogos|requalifica|reabilita|remodela|amplia[cç]|arquitet|arquitect|equipament|'
        r'museu|biblioteca|teatro|cine|audit[oó]rio|centro de sa[uú]de|unidade de sa[uú]de|hospital|lar\b|creche|pavilh|mercado|'
        r'piscina|jardim|parque urbano|pra[cç]a|largo|espa[cç]o p[uú]blico|frente ribeirinha|pal[aá]cio|convento|igreja|quartel|'
        r'tribunal|pa[cç]os do concelho|resid[eê]ncia')
NAO_OBRA = (r'\brede[s]? de|abastecimento de [aá]gua|saneamento|drenagem|[aá]guas residuais|estrada|rodovi|ferrovi|\bETAR\b|'
            r'barragem|reservat[oó]rio|aplicacional|software|inform[aá]tic|impress[aã]o|seguran[cç]a em fase|coordena[cç][aã]o de seguran|'
            r'fiscaliza|via de liga[cç]|variante|rotunda|n[oó] de liga|portos? de pesca|molhe|quebra-mar|dragagem')
GENERICAS = set('concurso publico internacional limitado previa qualificacao concecao concepcao aquisicao servico servicos elaboracao '
                'projeto projetos projecto projectos execucao prestacao destinado destinada para de da do das dos e a o em no na nos '
                'nas com ao aos procedimento estudo estudos previo previa especialidades arquitetura arquitectura engenharia lote lotes '
                'adjudicar por relativo relativa referente servicos tecnicos tecnico'.split())

def _ddmmaaaa(s):
    m = re.match(r'(\d{2})-(\d{2})-(\d{4})', s or '')
    return f'{m.group(3)}-{m.group(2)}-{m.group(1)}' if m else None

def _eur(s):
    if not s: return None
    s = str(s).strip()
    try: return round(float(s))                                         # «215868.75» (ficheiro do IMPIC)
    except ValueError: pass
    try: return round(float(re.sub(r'[^\d,]', '', s).replace(',', '.')))  # «160.750,00 €» (página do BASE)
    except ValueError: return None

def _chave(t):
    return {w for w in re.findall(r'[a-z0-9]+', fold(t)) if len(w) > 2 and w not in GENERICAS}

def titulo_publico(t):
    """Designação do anúncio arrumada para a ficha: sem a referência interna à cabeça, sem fórmulas e sem maiúsculas a gritar."""
    t = limpar(re.sub(r'\s+', ' ', t or '')).strip(' .;')
    t = re.sub(r'^[A-Z0-9][A-Z0-9/_.\-ºª ]{2,30}?\s*[-–:]\s+(?=[A-Za-zÀ-ú])', '', t)          # «CP/2026/36_DEGA - », «CT-26/01420: »
    t = re.sub(r'^(concurso p[uú]blico( internacional)?|procedimento),?\s+(destinad[oa] [àa]|para a|para)\s+', '', t, flags=re.I)
    t = re.sub(r'^presta[cç][aã]o de servi[cç]os (para|de) (a )?', '', t, flags=re.I)
    t = re.sub(r'^(\w+) d[eoa]s? (?=\1\b)', '', t, flags=re.I)                 # «Elaboração de Elaboração do Projeto…»
    letras = [c for c in t if c.isalpha()]
    if letras and sum(c.isupper() for c in letras) / len(letras) > .7:
        t = t.lower()
    return (t[:1].upper() + t[1:]) if t else t

def programa_de(t):
    f = fold(t)
    for prog, rx in [('Ensino', r'escol|liceu|jardim de infancia|ensino|universidad|faculdade|instituto superior'),
                     ('Saúde e acção social', r'saude|hospital|\busf\b|\bucc\b|cuidados|\blar\b|creche|residencia senior|apoio social'),
                     ('Habitação', r'habitac|fogos|moradia|realojamento|residencia(s)? (de estudantes|universitaria)|bairro'),
                     ('Cultura', r'museu|biblioteca|teatro|cine|cultur|auditorio|arquivo|palacio|convento|patrimonio|monumento'),
                     ('Desporto', r'pavilhao|piscina|desportiv|estadio|campo de jogos'),
                     ('Espaço público', r'praca|largo|jardim|parque|espaco publico|requalificacao urbana|frente ribeirinha|percurso|ciclovia|marginal|avenida|rua'),
                     ('Equipamento público', r'mercado|pacos do concelho|edificio municipal|quartel|tribunal|bombeiros|esquadra|loja do cidadao|cemiterio'),
                     ('Urbanismo', r'plano de pormenor|plano de urbanizacao|plano diretor|loteamento|urbanismo')]:
        if re.search(rx, f): return prog
    return None

def tipo_publico(modelo, contrato, t):
    f = fold(' '.join([modelo or '', t or '']))
    if 'ideias' in f: return 'Concurso de ideias'
    if 'concec' in f or 'concep' in f: return (modelo or 'Concurso de concepção').replace('conceção', 'concepção')
    return f'{modelo or "Procedimento"} para aquisição de serviços de projecto'

def _local(*textos):
    """Concelho citado («no concelho de Oeiras», «em Moreira, Maia») ou entidade («Município da Maia»)."""
    for t in textos:
        ft = fold(t)
        m = re.search(r'(?:munic[i]pio|camara municipal|junta de freguesia) d[eoa]s? ([a-z \-]+)', ft)
        if m:
            nome = re.sub(r'\s+', ' ', m.group(1)).strip()
            for k, sec in sorted(CONC_F.items(), key=lambda kv: -len(kv[0])):
                if nome.startswith(k): return _nome(k), sec
        m = re.search(r'concelho d[eoa]s? ([a-z \-]+)', ft)
        if m:
            for k, sec in sorted(CONC_F.items(), key=lambda kv: -len(kv[0])):
                if m.group(1).strip().startswith(k): return _nome(k), sec
    c, s = regiao_de(*textos)
    if s: return c, s
    for t in textos:
        c, s = regiao_do_local(t)
        if s: return c, s
    ft = ' '.join(fold(t) for t in textos)
    if re.search(r'ilha (de |do |da )?(sao miguel|terceira|faial|pico|flores|graciosa|santa maria|sao jorge|corvo)|acores|acoriano', ft): return None, 'ACORES'
    if re.search(r'madeira|porto santo|madeirense', ft): return None, 'MAD'
    ent = ' ' + re.sub(r'[^a-z0-9]+', ' ', fold(textos[-1] if textos else '')) + ' '   # concelho no nome da entidade («Lisboa Ocidental, SRU»)
    for k, sec in sorted(CONC_F.items(), key=lambda kv: -len(kv[0])):
        if len(k) >= 5 and f' {k} ' in ent: return _nome(k), sec
    return None, None

class Bloqueado(Exception):
    pass

def _base_sessao():
    s = requests.Session(); s.headers.update(UA)
    r = s.get(BASE + '/pesquisa/?type=anuncios', timeout=30)
    m = re.search(r"version['\"]?\s*[:=]\s*['\"]?(\d+\.\d+)", r.text)
    return s, (m.group(1) if m else '138.0')

def _base_post(s, versao, dados):
    time.sleep(BASE_PAUSA)
    r = s.post(BASE + '/resultados/', data=dict(dados, version=versao), timeout=40,
               headers={'X-Requested-With': 'XMLHttpRequest', 'Referer': BASE + '/pesquisa/?type=anuncios'})
    if r.status_code == 999 or 'WebKnight' in r.text[:600]:
        raise Bloqueado('firewall do BASE')
    r.raise_for_status()
    return r.json()

def _base_pesquisa(s, versao, desde, ate, **filtro):
    q = '&'.join(f'{k}={requests.utils.quote(str(v))}' for k, v in
                 dict({'texto': '', 'desdedatapublicacao': desde, 'atedatapublicacao': ate}, **filtro).items())
    itens, p = [], 0
    while p < 5:
        d = _base_post(s, versao, {'type': 'search_anuncios', 'query': q, 'sort': '-drPublicationDate', 'page': p, 'size': 100})
        itens += d.get('items', [])
        if (p + 1) * 100 >= d.get('total', 0): break
        p += 1
    return itens

PROJ = r'projet|projecto|arquitet|arquitect|estudo pr[eé]vio|anteprojet|conce[cç][aã]o'
NAO_PROJ = (r'manuten[cç][aã]o|assist[eê]ncia t[eé]cnica|geot[eé]cn|geol[oó]g|autoprote[cç]|capacidade de carga|levantamento topogr|'
            r'certifica[cç][aã]o energ|auditoria|inspe[cç][aã]o')

def aceita_projecto(cpvs, modelo, t):
    """Procedimento de projecto de arquitectura, urbanismo ou paisagismo (lista de códigos CPV, modelo do anúncio, designação)."""
    if re.search(NAO_OBRA, t, flags=re.I) or re.search(NAO_PROJ, t, flags=re.I): return False
    if 'conce' in fold(modelo) and not (cpvs and cpvs[0].startswith('45')): return True
    if any(c.startswith(CPV_PREF) for c in cpvs): return True
    if any(c.startswith('71') for c in cpvs) and re.search(PROJ, t, flags=re.I) and re.search(OBRA, t, flags=re.I):
        return not (re.search(r'especialidades', t, flags=re.I) and not re.search(r'arquitet|arquitect', t, flags=re.I))
    return False

def base_aceita(d):
    cpv = re.sub(r'\D', '', (d.get('cpvs') or '')[:10])[:8]
    return aceita_projecto([cpv] if cpv else [], d.get('modelType'), d.get('contractDesignation') or '')

# Ficheiro aberto do IMPIC no dados.gov.pt (pedido do Pedro, 27 Dez. 2026: «via A»): todos os anúncios do Portal BASE de cada ano,
# em domínio público, refeito pelo IMPIC cerca de duas vezes por mês. Ligação de transferência de cada ano, como aparece na página
# do conjunto de dados («Transferir ficheiro»); em Janeiro de cada ano é preciso juntar a ligação do ficheiro do ano novo.
IMPIC_FICHEIROS = {2026: 'https://dados.gov.pt/api/1/datasets/r/1002987e-8985-492f-9215-e732fffdbc83/'}

def impic(C, vistos):
    """Anúncios do Diário da República com serviços de arquitectura, lidos no ficheiro de dados abertos do IMPIC."""
    estado = vistos.setdefault('impic', {})
    fichas = []
    for ano in sorted({HOJE.year, (HOJE - timedelta(days=60)).year}):
        url = IMPIC_FICHEIROS.get(ano)
        if not url:
            log(f'IMPIC: falta a ligação do ficheiro de {ano} (anuncios{ano}.json no dados.gov.pt)'); continue
        try:
            h = requests.head(url, headers=UA, timeout=60, allow_redirects=True)
            marca = ' '.join(filter(None, [h.headers.get('ETag'), h.headers.get('Last-Modified'), h.headers.get('Content-Length')]))
            if marca and estado.get(str(ano)) == marca:
                log(f'IMPIC: ficheiro de {ano} igual ao da última leitura ({h.headers.get("Last-Modified") or marca})'); continue
            r = requests.get(url, headers=UA, timeout=300, allow_redirects=True); r.raise_for_status()
            anuncios = r.json()
        except Exception as ex:
            log(f'IMPIC: falhou o ficheiro de {ano}', repr(ex)); continue
        desde = (HOJE - timedelta(days=60)).isoformat()
        conhecidos = {c.get('dr_id') for c in C['concursos'] if c.get('dr_id')}
        n = 0
        for a in anuncios:
            pub = a.get('dataPublicacao') or ''
            if pub < desde or str(a.get('IdIncm')) in conhecidos: continue
            t = a.get('descricaoAnuncio') or ''
            cpvs = [re.sub(r'\D', '', c[:10])[:8] for c in a.get('CPVs') or []]
            if not aceita_projecto(cpvs, a.get('modeloAnuncio'), t): continue
            entrega = (a.get('DataLimitePropostas') or '')[:10] or None
            if not entrega and a.get('PrazoPropostas') and pub:
                try: entrega = (date.fromisoformat(pub) + timedelta(days=int(a['PrazoPropostas']))).isoformat()
                except (ValueError, TypeError): entrega = None
            if not entrega: continue
            ent = a.get('designacaoEntidade') or ''
            concelho, sec = _local(t, ent)
            links = [['Anúncio no DR', a['url']]] if a.get('url') else []
            if a.get('PecasProcedimento'): links.append(['Peças na plataforma', a['PecasProcedimento']])
            n += 1
            fichas.append({'titulo': titulo_publico(t), 'promotor': limpar(ent) or None, 'concelho': concelho, 'sec': sec, 'local': concelho,
                           'programa': programa_de(t), 'tipo': tipo_publico(a.get('modeloAnuncio'), (a.get('tiposContrato') or [None])[0], t),
                           'entrega': entrega, 'esclarecimentos': None, 'premios': [], 'valor_base': _eur(a.get('PrecoBase')), 'custo_obra': None,
                           'fonte': 'dr', 'url': a.get('url') or '', 'links': links, 'recomendacao': None, 'publicado': pub, 'auto': True,
                           'dr_id': str(a.get('IdIncm')), 'alteracao': bool(re.search(r'altera|retifica|rectifica', fold(a.get('tipoActo'))))})
        log(f'IMPIC: {len(anuncios)} anúncios no ficheiro de {ano}, {n} de arquitectura publicados desde {desde}')
        if marca: estado[str(ano)] = marca
    return fichas

def base(C, vistos):
    """Anúncios de procedimento com serviços de arquitectura publicados no Diário da República, lidos no Portal BASE."""
    tem = [c for c in C['concursos'] if c.get('base_id')]
    desde = (HOJE - timedelta(days=12 if tem else 45)).isoformat()
    ate = HOJE.isoformat()
    try:
        s, versao = _base_sessao()
        cand = {}
        for cpv in CPV_ARQ:
            for it in _base_pesquisa(s, versao, desde, ate, cpv=cpv): cand[it['id']] = it
        n_cpv = len(cand)
        for txt in ['conceção', 'projeto', 'projetos', 'arquitetura']:
            for it in _base_pesquisa(s, versao, desde, ate, texto=txt): cand.setdefault(it['id'], it)
        log(f'BASE: {n_cpv} anúncios pelos códigos CPV de arquitectura e {len(cand) - n_cpv} pelo texto, desde {desde}')
        conhecidos = {c['base_id'] for c in tem} | set(vistos.get('base', {}))
        novos = []
        for i, it in sorted(cand.items()):
            if i in conhecidos: continue
            d = _base_post(s, versao, {'type': 'detail_anuncios', 'id': i})
            vistos.setdefault('base', {})[i] = HOJE.isoformat()
            if not base_aceita(d): continue
            novos.append((it, d))
    except Bloqueado as ex:
        log('BASE: interrompido,', ex, '(fica para a próxima recolha)'); return []
    except Exception as ex:
        log('BASE: falhou', repr(ex)); return []
    fichas = []
    for it, d in novos:
        t = d.get('contractDesignation') or it.get('contractDesignation') or ''
        pub = _ddmmaaaa(d.get('drPublicationDate') or it.get('drPublicationDate'))
        entrega = _ddmmaaaa(it.get('proposalDeadline') or '') or _ddmmaaaa(d.get('proposalDeadline') or '')
        m = re.match(r'\s*(\d+)\s*dias', str(d.get('proposalDeadline') or it.get('proposalDeadline') or ''))
        if not entrega and m and pub:
            entrega = (date.fromisoformat(pub) + timedelta(days=int(m.group(1)))).isoformat()
        if not entrega: continue
        ent = '; '.join(e.get('description', '') for e in d.get('contractingEntities') or []) or it.get('contractingEntity', '')
        concelho, sec = _local(t, ent)
        links = []
        if d.get('reference'): links.append(['Anúncio no DR', d['reference']])
        if d.get('contractingProcedureUrl'): links.append(['Peças na plataforma', d['contractingProcedureUrl']])
        fichas.append({'titulo': titulo_publico(t), 'promotor': limpar(ent) or None, 'concelho': concelho, 'sec': sec,
                       'local': concelho, 'programa': programa_de(t), 'tipo': tipo_publico(d.get('modelType'), d.get('contractType'), t),
                       'entrega': entrega, 'esclarecimentos': None, 'premios': [], 'valor_base': _eur(d.get('basePrice') or it.get('basePrice')),
                       'custo_obra': None, 'fonte': 'base', 'url': f'{BASE}/detalhe/?type=anuncios&id={it["id"]}', 'links': links,
                       'recomendacao': None, 'publicado': pub, 'auto': True, 'base_id': it['id'],
                       'proc': d.get('contractingProcedureId'), 'alteracao': 'altera' in fold(d.get('type'))})
    return fichas

TED_API = 'https://api.ted.europa.eu/v3/notices/search'
NUTS_SEC = {'PT11': 'NORTE', 'PT16': 'CENTRO', 'PT19': 'CENTRO', 'PT17': 'LVT', 'PT1A': 'LVT', 'PT1B': 'LVT', 'PT1D': 'LVT',
            'PT18': 'ALT', 'PT1C': 'ALT', 'PT15': 'ALG', 'PT20': 'ACORES', 'PT30': 'MAD'}

def ted(C):
    """Anúncios de concurso portugueses com serviços de arquitectura no TED (Jornal Oficial da União Europeia)."""
    tem = [c for c in C['concursos'] if c.get('ted')]
    desde = (HOJE - timedelta(days=21 if tem else 60)).strftime('%Y%m%d')
    q = (f'classification-cpv IN ({" ".join(CPV_ARQ)}) AND buyer-country IN (PRT) AND publication-date >= {desde} '
         'AND notice-type IN (cn-standard cn-social cn-desg pin-cfc-standard pin-cfc-social)')
    campos = ['publication-number', 'publication-date', 'notice-title', 'buyer-name', 'buyer-city', 'notice-type',
              'deadline-receipt-tender-date-lot', 'deadline-receipt-request', 'classification-cpv', 'place-of-performance']
    try:
        r = requests.post(TED_API, json={'query': q, 'fields': campos, 'limit': 100, 'page': 1, 'scope': 'ALL'},
                          headers={'User-Agent': UA['User-Agent']}, timeout=60)
        r.raise_for_status(); avisos = r.json().get('notices', [])
    except Exception as ex:
        log('TED: falhou', repr(ex)); return []
    log(f'TED: {len(avisos)} anúncios portugueses com serviços de arquitectura desde {desde}')
    conhecidos = {c['ted'] for c in tem}
    fichas = []
    for n in avisos:
        num = n.get('publication-number')
        if not num or num in conhecidos: continue
        cpvs = n.get('classification-cpv') or []
        tit = (n.get('notice-title') or {}).get('por') or next(iter((n.get('notice-title') or {}).values()), '')
        t = tit.split(' – ', 2)[-1] if tit.count(' – ') >= 2 else tit
        if cpvs and cpvs[0].startswith('45') and n.get('notice-type') != 'cn-desg': continue        # empreitadas
        if re.search(NAO_OBRA, t, flags=re.I): continue
        if cpvs and not cpvs[0].startswith(CPV_PREF) and not re.search(OBRA, t, flags=re.I): continue
        prazos = sorted(set(x[:10] for x in (n.get('deadline-receipt-tender-date-lot') or []) + (n.get('deadline-receipt-request') or [])))
        if not prazos: continue
        futuros = [x for x in prazos if x >= HOJE.isoformat()]
        entrega = futuros[0] if futuros else prazos[-1]
        comprador = '; '.join(sum(((n.get('buyer-name') or {}).get(k, []) for k in ('por',)), [])) or \
                    '; '.join(sum((v for v in (n.get('buyer-name') or {}).values()), []))
        cidade = ' '.join(sum((v for v in (n.get('buyer-city') or {}).values()), [])) if isinstance(n.get('buyer-city'), dict) else ''
        concelho, sec = _local(t, comprador, cidade)
        if not sec:
            for p in n.get('place-of-performance') or []:
                if p[:4] in NUTS_SEC: sec = NUTS_SEC[p[:4]]; break
        tipo = 'Concurso de concepção' if n.get('notice-type') == 'cn-desg' else 'Concurso público para aquisição de serviços de projecto'
        fichas.append({'titulo': titulo_publico(t), 'promotor': limpar(comprador) or None, 'concelho': concelho, 'sec': sec,
                       'local': concelho, 'programa': programa_de(t), 'tipo': tipo, 'entrega': entrega, 'esclarecimentos': None,
                       'premios': [], 'valor_base': None, 'custo_obra': None, 'fonte': 'ted',
                       'url': f'https://ted.europa.eu/pt/notice/-/detail/{num}', 'links': [['Anúncio no TED', f'https://ted.europa.eu/pt/notice/-/detail/{num}']],
                       'recomendacao': None, 'publicado': (n.get('publication-date') or '')[:10] or None, 'auto': True, 'ted': num})
    return fichas

def _mesmo(a, b):
    """Duas fichas do mesmo procedimento (fontes diferentes): mesma região, títulos parecidos e prazos próximos."""
    if a.get('proc') and a.get('proc') == b.get('proc'): return True
    if a.get('sec') and b.get('sec') and a['sec'] != b['sec']: return False
    ka, kb = _chave(a['titulo']), _chave(b['titulo'])
    if not ka or not kb: return False
    jac = len(ka & kb) / len(ka | kb); cob = len(ka & kb) / min(len(ka), len(kb))
    perto = abs((date.fromisoformat(a['entrega'][:10]) - date.fromisoformat(b['entrega'][:10])).days) <= 45
    return (jac >= .5 or cob >= .8) and perto

def juntar_publicos(C, novos):
    """Junta as fichas do BASE e do TED às que já existem, sem repetir procedimentos (a ficha que já lá está fica e ganha as ligações)."""
    entram = []
    usados = {fold(c['id']) for c in C['concursos']}
    for f in novos:
        alvo = next((c for c in C['concursos'] + entram if _mesmo(c, f)), None)
        if alvo:
            for lk in f['links']:                       # uma ligação de cada tipo (o TED repete o procedimento nas rectificações)
                if lk[0] not in {x[0] for x in alvo.get('links', [])} and lk[1] not in {x[1] for x in alvo.get('links', [])}:
                    alvo.setdefault('links', []).append(lk)
            for k in ('base_id', 'ted', 'proc', 'dr_id'):
                if f.get(k) and not alvo.get(k): alvo[k] = f[k]
            if not alvo.get('valor_base') and f.get('valor_base'): alvo['valor_base'] = f['valor_base']
            if f['entrega'] > alvo['entrega'][:10] and (f.get('alteracao') or (f.get('publicado') or '') > (alvo.get('publicado') or '')):
                log('  prazo alterado', alvo['titulo'][:60], alvo['entrega'][:10], '->', f['entrega'])
                alvo['entrega'] = f['entrega']
            continue
        if excluir(f['titulo'], f['promotor'] or ''): continue
        if f['entrega'] < (HOJE - timedelta(days=30)).isoformat(): continue       # procedimento antigo, já fora de prazo
        base_id = re.sub(r'[^a-z0-9]+', '-', fold(f['titulo'])).strip('-')[:60] or 'concurso'
        i, n = base_id, 2
        while i in usados: i, n = f'{base_id}-{n}', n + 1
        usados.add(i)
        f = dict({'id': i}, **{k: v for k, v in f.items() if k != 'alteracao'})
        log(f'  novo concurso ({f["fonte"]}):', f['titulo'][:90], f['entrega'], f['sec'])
        entram.append(f)
    return entram

# ---------------------------------------------------------------- principal
def main():
    C = load('concursos.json'); N = load('noticias.json')
    antes_c = json.dumps(C, sort_keys=True); antes_n = json.dumps(N, sort_keys=True)

    novos_c = encomenda(C['concursos'])
    C['concursos'] += novos_c
    # concursos públicos do Diário da República (pelo Portal BASE) e do TED (pedido do Pedro, 27 Dez. 2026)
    VP = DATA / 'concursos-vistos.json'
    vistos = json.loads(VP.read_text(encoding='utf-8')) if VP.exists() else {}
    # o Portal BASE bloqueia a leitura automática (firewall, 27 Dez. 2026): os anúncios do DR vêm do ficheiro aberto do IMPIC
    publicos = juntar_publicos(C, impic(C, vistos) + ted(C))
    novos_c += publicos; C['concursos'] += publicos
    vistos['base'] = {k: v for k, v in vistos.get('base', {}).items() if v >= (HOJE - timedelta(days=90)).isoformat()}
    VP.write_text(json.dumps(vistos, ensure_ascii=False, sort_keys=True) + '\n', encoding='utf-8')
    NOTAS = {'base': ('Anúncios de procedimentos de serviços de arquitectura, urbanismo e arquitectura paisagista, lidos no ficheiro de dados abertos '
                      'que o IMPIC publica no dados.gov.pt, refeito cerca de duas vezes por mês.', 'BASE', 'https://dados.gov.pt/pt/datasets/contratos-publicos-portal-base-impic-anuncios-de-2012-a-2026/'),
             'dr': ('Os anúncios da 2.ª série chegam pelo ficheiro de dados abertos do IMPIC, com a ligação ao anúncio publicado.', 'Diário da República', None),
             'ted': ('Concursos portugueses acima dos limiares europeus, lidos todos os dias.', 'TED', None)}
    for f in C['fontes']:
        if f['id'] in NOTAS:
            f['estado'] = 'ligada'; f['nota'], f['curto'], u = NOTAS[f['id']]
            if u: f['url'] = u
    limite_c = (HOJE - timedelta(days=550)).isoformat()      # fichas encerradas há mais de 18 meses saem
    limite_auto = (HOJE - timedelta(days=60)).isoformat()    # as do BASE e do TED saem dois meses depois do prazo
    C['concursos'] = [c for c in C['concursos'] if c['entrega'][:10] >= (limite_auto if c.get('fonte') in ('base', 'ted', 'dr') else limite_c)]

    novos_n = (construir(N['noticias']) + archdaily(N['noticias']) + lisboaparapessoas(N['noticias'])
               + eco(N['noticias']) + arquitecturaviva(N['noticias']) + dezeen(N['noticias']) + institucional(N['noticias']))
    for fid, nome, url in [('lpp', 'Lisboa Para Pessoas', LPP), ('eco', 'ECO', ECO + '/topico/habitacao/'),
                           ('arquitecturaviva', 'Arquitectura Viva', AV + '/articulos'), ('dezeen', 'Dezeen', DZ + '/architecture/')]:
        if not any(f['id'] == fid for f in N['fontes']):
            N['fontes'].append({'id': fid, 'nome': nome, 'url': url})
    bloq = {x.rstrip('/') for x in REGRAS.get('bloquear_urls', [])}
    limite_n = (HOJE - timedelta(days=120)).isoformat()      # notícias com mais de 4 meses saem
    todas = []
    for n in N['noticias'] + novos_n:
        if n['d'] < limite_n or n['u'].rstrip('/') in bloq: continue
        if n.get('auto') and excluir(n['t'], n.get('m', '')):   # regras novas valem também para o que a recolha já trouxe
            log('  retirada:', n['t']); continue
        if n['f'] == 'inst':                                 # as regras das notícias institucionais valem também para as já guardadas
            n['t'] = titulo_inst(n['t'])
            if n.get('tema') == 'Obra': n['tema'] = 'Actualidade'
            if re.search(INST_FORA, n['t'], flags=re.I):
                log('  retirada (institucional):', n['t']); continue
        if n['f'] == 'eco' and n.get('auto'):
            if not eco_ok(n['t']):
                log('  retirada (ECO):', n['t']); continue
            if n.get('sec') == 'NAC' and not n.get('m'):
                local, sec = regiao_inicio(n['t'])
                if sec: n['sec'], n['m'] = sec, local
        if not n.get('sec'): n['sec'] = 'NAC'
        todas.append(n)
    vistos, N['noticias'] = set(), []
    for n in sorted(todas, key=lambda n: n['d'], reverse=True):
        if n['u'] not in vistos:
            vistos.add(n['u']); N['noticias'].append(n)
    # fontes com limite próprio, para não tomarem o lugar das notícias de arquitectura
    LIMITE = {'arquitecturaviva': AV_MAX, 'dezeen': DZ_MAX, 'lpp': CIDADE_MAX, 'eco': CIDADE_MAX, 'inst': INST_MAX}
    conta, ficam = {}, []
    for n in N['noticias']:
        conta[n['f']] = conta.get(n['f'], 0) + 1
        if conta[n['f']] <= LIMITE.get(n['f'], 10**6): ficam.append(n)
    N['noticias'] = ficam[:160]

    mudou_c = json.dumps(C, sort_keys=True) != antes_c
    mudou_n = json.dumps(N, sort_keys=True) != antes_n
    # a data mostrada nas páginas é a da última verificação das fontes, mesmo quando não há nada novo
    C['actualizado'] = HOJE.isoformat(); save('concursos.json', C)
    N['actualizado'] = HOJE.isoformat(); save('noticias.json', N)
    log(f'Concursos: {len(novos_c)} novos, {len(C["concursos"])} no total. Notícias: {len(novos_n)} novas, {len(N["noticias"])} no total.')
    log('Sem alterações.' if not (mudou_c or mudou_n) else 'Dados gravados.')
    (ROOT / 'ultima-recolha.txt').write_text(f'{datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC\n' + '\n'.join(LOG) + '\n', encoding='utf-8')

if __name__ == '__main__':
    main()
