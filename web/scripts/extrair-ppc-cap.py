#!/usr/bin/env python3
"""Extrai as fichas de disciplinas (ementário) de PPCs em PDF de outros cursos do
CAP para o formato de data/ppc-*.json (ver web/src/lib/ppc-schema.ts).

Requer PyMuPDF (`pip install pymupdf`, de preferência num venv).

Uso:
  python3 extrair-ppc-cap.py <formato> <entrada.pdf> <saida.json> [--ano N]

Formatos (cada PPC tem um leiaute de ficha diferente):
  rotulado   fichas "Unidade Curricular:/COMPONENTE CURRICULAR:" (civil, quim, tele 2024)
  tabela     ficha em tabela "INFORMAÇÕES BÁSICAS" (tele 2010)

Decisões (combinadas com a coordenação):
  - horas-aula são tratadas como horas (padrão da Mecatrônica): civil 2017 "66/72" -> 72;
    quim 2016 "36ha / 33h" -> 36.
  - o ano do PPC é o do campo "Currículo" das fichas (pode diferir do ano do arquivo).
"""
import json
import re
import sys
from collections import Counter

import pymupdf

JUNK = re.compile(
    r"^(UNIVERSIDADE FEDERAL|Instituída pela Lei|PRÓ-REITORIA|COORDENADORIA|COENQUI|"
    r"CONEP|Parecer N|Aprovado em|\d{1,3}\s*$|\d+[º°]\s*PERÍODO|\d+\.\s*EMENTÁRIO|EMENTÁRIO|"
    r"\d+(\.\d+)*\.?\s*(Disciplinas|Ementário)|[-]|Campus Alto Paraopeba, Rodovia|"
    r"ANEXO\b|TELECOMUNICAÇÕES\s*$|Ouro Branco/MG|\(31\)|www\.|DISCIPLINAS OPTATIVAS|DISCIPLINAS OBRIGAT)",
    re.I,
)
SECOES = {
    "EMENTA": "ementa",
    "OBJETIVOS": "objetivos",
    "OBJETIVO": "objetivos",
    "COMPETÊNCIAS E HABILIDADES": None,
    "BIBLIOGRAFIA BÁSICA": "basica",
    "BIBLIOGRAFIA COMPLEMENTAR": "complementar",
    "BIBLIOGRAFIA COMPLEMENAR": "complementar",  # erro de digitação no PPC de Bioprocessos
}


def linhas_pdf(path):
    """Linhas visuais do PDF; spans da mesma linha (inclusive sobrescritos) são fundidos."""
    doc = pymupdf.open(path)
    rows = []
    for pn, page in enumerate(doc, 1):
        ls = []
        for b in page.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                sp = [
                    (
                        s["text"],
                        bool(s["flags"] & 16) or "Bold" in s["font"],
                        bool(s["flags"] & 2) or "Italic" in s["font"] or "Oblique" in s["font"],
                    )
                    for s in l["spans"]
                    if s["text"]
                ]
                if sp and "".join(t for t, _, _ in sp).strip():
                    ls.append(dict(b=list(l["bbox"]), sp=sp))
        ls.sort(key=lambda l: (l["b"][1], l["b"][0]))
        grupos = []
        for l in ls:
            cy = (l["b"][1] + l["b"][3]) / 2
            for g in grupos:
                gc = (g["b"][1] + g["b"][3]) / 2
                if g["b"][1] - 0.5 <= cy <= g["b"][3] + 0.5 or l["b"][1] <= gc <= l["b"][3]:
                    g["ls"].append(l)
                    g["b"] = [
                        min(g["b"][0], l["b"][0]),
                        min(g["b"][1], l["b"][1]),
                        max(g["b"][2], l["b"][2]),
                        max(g["b"][3], l["b"][3]),
                    ]
                    break
            else:
                grupos.append(dict(b=list(l["b"]), ls=[l]))
        grupos.sort(key=lambda g: g["b"][1])
        for g in grupos:
            g["ls"].sort(key=lambda l: l["b"][0])
            sp = [s for l in g["ls"] for s in l["sp"]]
            cells = ["".join(t for t, _, _ in l["sp"]).strip() for l in g["ls"]]
            rows.append(
                dict(
                    page=pn,
                    sp=sp,
                    text="".join(t for t, _, _ in sp).strip(),
                    cells=cells,
                    xs=[l["b"][0] for l in g["ls"]],
                )
            )
    return rows


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def junta_linhas(linhas):
    out = ""
    for l in linhas:
        l = l.strip()
        if not l:
            continue
        if out and re.search(r"[A-Za-zÀ-ú]-$", out) and re.match(r"[a-zà-ú]", l):
            out = out[:-1] + l  # hifenização de quebra de linha
        elif out:
            out += " " + l
        else:
            out = l
    return norm(out)


RESTO_CABECALHO = re.compile(
    r"\s*(?:\d+\s*[º°]\s*PERÍODO|(?:PRÓ-)?REITORIA DE ENSINO DE GRADUAÇÃO.*|DE GRADUAÇÃO – PROEN.*)\s*$"
)


def para_segmentos(spans):
    """spans [(texto,bold,italic)] -> segmentos mesclados, sem espaços nas bordas de bold/italic."""
    segs = []
    for t, b, i in spans:
        if not t:
            continue
        if not t.strip():
            b = i = False
        if segs and segs[-1][1] == b and segs[-1][2] == i:
            segs[-1][0] += t
        else:
            segs.append([t, b, i])
    # move espaços das bordas das partes formatadas para texto simples
    res = []
    for t, b, i in segs:
        if b or i:
            lead = t[: len(t) - len(t.lstrip())]
            trail = t[len(t.rstrip()) :]
            core = t.strip()
            if lead:
                res.append([lead, False, False])
            if core:
                res.append([core, b, i])
            if trail:
                res.append([trail, False, False])
        else:
            res.append([t, b, i])
    # mescla simples adjacentes e normaliza espaços
    fin = []
    for t, b, i in res:
        if fin and fin[-1][1] == b and fin[-1][2] == i:
            fin[-1][0] += t
        else:
            fin.append([t, b, i])
    texto = "".join(t for t, _, _ in fin)
    # colapsa espaços múltiplos preservando fronteiras
    saida = []
    prev_space = True  # trim início
    for t, b, i in fin:
        t2 = re.sub(r"\s+", " ", t)
        if prev_space and t2.startswith(" "):
            t2 = t2.lstrip(" ")
        if t2:
            prev_space = t2.endswith(" ")
            saida.append([t2, b, i])
    if saida:
        saida[-1][0] = saida[-1][0].rstrip()
        if not saida[-1][0]:
            saida.pop()
    # resto de cabeçalho/rodapé de página colado na última referência
    completo = "".join(t for t, _, _ in saida)
    m = RESTO_CABECALHO.search(completo)
    if m:
        saida = [list(x) for x in fatia([tuple(x) for x in saida], 0, m.start())]
    return [
        {"texto": t, **({"bold": True} if b else {}), **({"italic": True} if i else {})}
        for t, b, i in saida
    ]


# numeração "1.", "1)", "1-", e as duplicadas por sobreposição de texto do PDF ("1)1)", "2.1)");
# vale o ÚLTIMO número do marcador
INICIO_NUM = re.compile(r"^\s*(\d{1,2}(?:\s*[\.\)]\s*\d{1,2})*)\s*[\.\)\-]\s*(?![a-zà-ú])")


def numero_marcador(txt):
    return int(re.findall(r"\d+", txt)[-1])
# autor em caixa alta seguido de prenome ("STEWART, James.", "ANTON, H;") ou entidade
# em caixa alta seguida de ponto ("ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR ...")
INICIO_AUTOR = re.compile(
    r"^(?:[A-ZÀ-Ú][A-ZÀ-Ú'’\-]+(?:\s+(?:[A-ZÀ-Ú'’\-\.]+|de|da|do|dos|das|e)){0,6}\s*,\s*(?:[A-ZÀ-Ú][a-zà-ú]|[A-ZÀ-Ú]\.)"
    r"|[A-ZÀ-Ú][A-ZÀ-Ú\s\.\-]{5,}\.\s+[A-ZÀ-Ú])"
)
MARCADOR_INLINE = re.compile(r"(?<=[\s;])(\d{1,2}(?:\s*[\.\)]\s*\d{1,2})*)\s*[\.\)\-]\s*(?!Ed\b|Vol|v\.)(?=[A-ZÀ-Ú\"“(])")


def fatia(spans, a, b):
    out, pos = [], 0
    for t, bo, it in spans:
        ini, fim = max(a, pos), min(b, pos + len(t))
        if ini < fim:
            out.append((t[ini - pos : fim - pos], bo, it))
        pos += len(t)
    return out


def divide_inline(spans, n0):
    """Entradas numeradas coladas na mesma linha ("... 2008. 4. MITRA ...") viram refs separadas."""
    txt = "".join(t for t, _, _ in spans)
    cortes, esperado = [], n0 + 1
    for m in MARCADOR_INLINE.finditer(txt):
        if numero_marcador(m.group(1)) != esperado:
            continue
        if re.search(r"(?i)\b(vol|v|ed|n|tomo|volume|edição)\.?$", txt[: m.start()].rstrip()):
            continue
        cortes.append((m.start(), m.end()))
        esperado += 1
    if not cortes:
        return [spans]
    partes, ini = [], 0
    for cs, ce in cortes:
        partes.append(fatia(spans, ini, cs))
        ini = ce
    partes.append(fatia(spans, ini, len(txt)))
    return partes


def quebra_referencias(rows):
    """rows: linhas (dicts) da seção de bibliografia -> lista de listas de spans."""
    if not rows:
        return []
    numerado = bool(INICIO_NUM.match(rows[0]["text"]))
    primeiro = numero_marcador(INICIO_NUM.match(rows[0]["text"]).group(1)) if numerado else 1
    refs = []
    for r in rows:
        txt = r["text"]
        if numerado:
            m = INICIO_NUM.match(txt)
            novo = bool(m) and numero_marcador(m.group(1)) == primeiro + len(refs)
        else:
            novo = not refs or bool(INICIO_AUTOR.match(txt))
        if novo or not refs:
            refs.append([])
        if refs[-1]:
            refs[-1].append(("\n", False, False))
        refs[-1].extend(r["sp"])
    out = []
    for spans in refs:
        sp2 = []
        for k, (t, b, i) in enumerate(spans):
            if t == "\n":
                prev = "".join(x for x, _, _ in sp2)
                nxt = spans[k + 1][0] if k + 1 < len(spans) else ""
                if re.search(r"[A-Za-zÀ-ú]-$", prev) and re.match(r"[a-zà-ú]", nxt.lstrip()):
                    continue  # emenda palavra hifenizada
                sp2.append((" ", False, False))
            else:
                sp2.append((t, b, i))
        if numerado:
            txt = "".join(t for t, _, _ in sp2)
            m = INICIO_NUM.match(txt)
            n0 = numero_marcador(m.group(1)) if m else primeiro + len(out)
            if m:
                sp2 = fatia(sp2, m.end(), len(txt))
            partes = divide_inline(sp2, n0)
        else:
            partes = [sp2]
        for pt in partes:
            tx = "".join(t for t, _, _ in pt).strip()
            if len(tx) == 1:
                continue  # resíduo do PPC (ex.: "5. c")
            # sobra de numeração automática do Word ("2." + "2000.") -> junta à anterior
            if numerado and out and (not tx or re.match(r"^\d{4}\.?$", tx)):
                out[-1] = out[-1] + [(" ", False, False)] + pt
            else:
                out.append(pt)
    return out


def num(s):
    if s is None:
        return None
    m = re.search(r"\d+", s)
    return int(m.group()) if m else 0


def horas(campo, formato):
    """Extrai horas de "66/72", "36ha / 33,0h", "60h", "-"."""
    if campo is None:
        return None
    c = campo.strip()
    if c in ("", "-", "–"):
        return 0
    m = re.match(r"^(\d+(?:,\d+)?)\s*h?\s*/\s*(\d+)\s*h?a?$", c, re.I)  # bio 2018: "66h/72ha" -> 72 (horas-aula)
    if m:
        return int(m.group(2))
    m = re.match(r"^(\d+(?:,\d+)?)\s*/\s*(\d+(?:,\d+)?)$", c)  # civil 2017: horas/horas-aula
    if m:
        return round(float(m.group(2).replace(",", ".")))
    m = re.match(r"^(\d+)\s*ha\b", c)  # quim 2016: horas-aula / horas
    if m:
        return int(m.group(1))
    m = re.match(r"^(\d+)\s*h?\b", c)
    return int(m.group(1)) if m else 0


ANY = (
    r"(?:CURSO\s*:|Grau Acad[êe]mico\s*:|Turno\s*:|Curr[íi]culo\s*:|(?:Unidade|Componente) Curricular\s*:|"
    r"Natureza\s*:|Unidade Acad[êe]mica\s*:|Per[íi]odo\s*:|Carga Hor[áa]ria|C[óo]digo|Te[óo]rica\s*:|"
    r"Pr[áa]tica\s*:|Total\s*:|Pr[ée][\s-]*requisito\s*:|Co[r\-]*e?\s*quisito\s*:)"
)


def pega(h, rotulo):
    """Valor do campo `rotulo:` em h até o próximo rótulo conhecido."""
    m = re.search(rotulo + r"\s*:?\s*(.*?)\s*(?=" + ANY + r"|$)", h, re.I)
    return m.group(1).strip() if m else None


ROTULOS_HEADER = [
    r"CURSO\s*:",
    r"Grau Acad[êe]mico\s*:",
    r"Turno\s*:",
    r"Curr[íi]culo\s*:",
    r"(?:Unidade|Componente) Curricular\s*:",
    r"Natureza\s*:",
    r"Unidade Acad[êe]mica\s*:",
    r"Per[íi]odo\s*:",
    r"Carga Hor[áa]ria[^:]*?(?=\s*C[óo]digo|\s*Te[óo]rica|$)",
    r"C[óo]digo[^:\d]*(?::|\b(?=[A-Z]{1,4}\s?\d))",
    r"Te[óo]rica\s*:",
    r"Pr[áa]tica\s*:",
    r"Total\s*:",
    r"Pr[ée][\s-]*requisito\s*:",
    r"Co[\s-]*requisito\s*:",
]


SEP_ESPACO = "--sep-espaco" in sys.argv  # PPCs em que itens quebrados em várias linhas são nomes, não listas


def cabecalho_linhas(rows):
    """Textos das linhas do cabeçalho. Uma linha sem rótulo é a continuação de um
    valor quebrado em duas linhas (ex.: pré-requisito longo, "Noturno/Integral"
    abaixo de "TURNO:"); ela volta para a célula mais próxima pela posição
    horizontal."""
    out = []  # [(cells, xs)]
    for r in rows:
        t = r["text"]
        if out and not re.search(r":|C[óo]digo|Carga Hor", t):
            cells, xs = out[-1]
            ok = True
            for x, ct in zip(r["xs"], r["cells"]):
                cand = [k for k in range(len(cells)) if xs[k] <= x + 3]
                if not cand:
                    ok = False
                    break
                k = max(cand, key=lambda k: xs[k])
                # valores de (co)requisito em linhas separadas são itens distintos,
                # exceto quando a linha anterior termina em conectivo (nome quebrado)
                sep = " "
                if not SEP_ESPACO and re.search(r"requisito\s*:", cells[k], re.I) and re.search(r"requisito\s*:\s*\S", cells[k], re.I):
                    ant = cells[k].rstrip()
                    if not re.search(r"(;|\.|,|\+|\b(?:de|da|do|das|dos|e|ou|para|em|a|à|ao|na|no|com|por))$", ant, re.I) and not re.match(r"[a-zà-ú]", ct):
                        sep = "; "
                cells[k] = cells[k] + sep + ct
            if ok:
                continue
        out.append((list(r["cells"]), list(r["xs"])))
    return [re.sub(r"(Co-requisito)(?=Co-requisito)", "", norm(" ".join(c))) for c, _ in out]


def fichas_rotuladas(rows, parar_em=None):
    nomes = [
        i
        for i, r in enumerate(rows)
        if re.match(r"^(Unidade|Componente) Curricular\s*:", r["text"], re.I)
    ]
    # início de cada ficha: linha "CURSO:" logo antes do nome
    inicios = []
    for n in nomes:
        s = n
        for k in range(n - 1, max(n - 8, -1), -1):
            if re.match(r"^CURSO\s*:", rows[k]["text"], re.I):
                s = k
                break
        inicios.append(s)
    fichas = []
    for idx, n in enumerate(nomes):
        fim = inicios[idx + 1] if idx + 1 < len(inicios) else len(rows)
        corpo = rows[inicios[idx] : fim]
        # separa cabeçalho (até EMENTA) do resto
        e = next((k for k, r in enumerate(corpo) if r["text"].strip().upper() == "EMENTA"), None)
        if e is not None and idx + 1 == len(nomes) and parar_em:
            # última ficha: o texto seguinte do PPC (anexos etc.) não é bibliografia
            for k in range(e, len(corpo)):
                if re.match(parar_em, corpo[k]["text"].strip()):
                    corpo = corpo[:k]
                    break
        if e is None:
            fichas.append(dict(erro="sem EMENTA", nome=rows[n]["text"], page=rows[n]["page"]))
            continue
        h = " ".join(cabecalho_linhas(corpo[:e]))
        d = {}
        d["nome"] = pega(h, r"(?:Unidade|Componente) Curricular")
        d["natureza"] = pega(h, r"Natureza")
        d["unidade"] = pega(h, r"Unidade Acad[êe]mica")
        d["periodo"] = pega(h, r"Per[íi]odo")
        d["curriculo"] = pega(h, r"Curr[íi]culo")
        d["grau"] = pega(h, r"Grau Acad[êe]mico")
        d["turno"] = pega(h, r"Turno")
        m = re.search(r"C[óo]digo(?:\s+(?:CONTAC|SIGAA))?\s*:?\s*([A-Z]{2,5}\s?\d{2,5})\b", h)
        d["codigo"] = m.group(1).replace(" ", "") if m else None
        d["teorica"] = pega(h, r"Te[óo]rica")
        d["pratica"] = pega(h, r"Pr[áa]tica")
        d["total"] = pega(h, r"Total")
        d["pre"] = pega(h, r"Pr[ée][\s-]*requisito")
        d["co"] = pega(h, r"Co[r\-]*e?\s*quisito")
        d["page"] = rows[n]["page"]
        d["secoes"] = corpo[e:]
        fichas.append(d)
    return fichas


def fichas_tabela(rows, parar_em=None):
    """Tele 2010: tabela INFORMAÇÕES BÁSICAS (Currículo | Unidade curricular | Campus),
    Carga Horária, Tipo | Habilitação | Pré-requisito | Co-requisito."""
    inicios = [i for i, r in enumerate(rows) if r["text"].strip() == "INFORMAÇÕES BÁSICAS"]
    fichas = []
    for idx, s in enumerate(inicios):
        fim = inicios[idx + 1] - 2 if idx + 1 < len(inicios) else len(rows)
        corpo = rows[s:fim]
        e = next((k for k, r in enumerate(corpo) if r["text"].strip().upper() == "EMENTA"), None)
        if e is not None and idx + 1 == len(inicios) and parar_em:
            for k in range(e, len(corpo)):
                if re.match(parar_em, corpo[k]["text"].strip()):
                    corpo = corpo[:k]
                    break
        if e is None:
            fichas.append(dict(erro="sem EMENTA", nome="?", page=rows[s]["page"]))
            continue
        head = corpo[1:e]
        d = dict(page=rows[s]["page"], secoes=corpo[e:], grau="Bacharelado")
        mt = re.search(r"Turno\s*:\s*(.+)", rows[s - 1]["text"])
        turno = norm(mt.group(1)) if mt else ""
        d["turno"] = "Noturno/Integral" if re.match(r"No(?:turno|ite)", turno) else turno
        # linhas por posição: [0] cabeçalho Currículo, [1] valores, extras de nome, "Carga Horária",
        # "Período/Código", horas (Teórica...), valores horas, "Tipo...", valores tipo
        i_carga = next(k for k, r in enumerate(head) if r["text"].startswith("Carga Hor"))
        vals = head[1]
        d["curriculo"] = vals["cells"][0]
        nome = vals["cells"][1]
        for extra in head[2:i_carga]:  # nome quebrado em mais de uma linha
            nome += " " + extra["text"]
        d["nome"] = nome
        i_per = i_carga + 1
        per = head[i_per + 1]  # período, Teórica., Prática., Total., código
        d["periodo"] = per["cells"][0]
        d["codigo"] = re.sub(r"\s+", "", per["cells"][-1])
        hh = head[i_per + 2]["cells"]
        d["teorica"], d["pratica"], d["total"] = hh[0], hh[1], hh[2]
        i_tipo = next(k for k, r in enumerate(head) if r["text"].startswith("Tipo"))
        pre, co, nat = [], [], ""
        for r in head[i_tipo:]:
            for x, c in zip(r["xs"], r["cells"]):
                if re.match(r"^(Tipo|Habilita[çc][ãa]o|Pr[ée]\s*-\s*requisito|Co-requisito)", c):
                    continue
                if x < 150:
                    nat = c
                elif x < 340:
                    d["grau"] = c
                elif x < 440:
                    pre.append(c)
                else:
                    co.append(c)
        d["natureza"] = nat
        d["pre"] = " ".join(pre)
        d["co"] = " ".join(co)
        d["unidade"] = None
        fichas.append(d)
    # códigos -> nomes (pré/co-requisitos vêm como códigos, ex.: BCT101)
    cod = {f["codigo"]: norm(f["nome"]).rstrip(".") for f in fichas if "codigo" in f and f["codigo"]}
    sub = lambda t: re.sub(r"\b([A-Z]{3})\s?(\d{3})\b", lambda m: cod.get(m.group(1) + m.group(2), m.group(0)), t)
    for f in fichas:
        for k in ("pre", "co"):
            if f.get(k):
                f[k] = sub(f[k])
    return fichas


def monta_secoes(secoes):
    """Percorre as linhas após EMENTA e separa em ementa/objetivos/básica/complementar."""
    atual = None
    dados = {"ementa": [], "objetivos": [], "basica": [], "complementar": []}
    for r in secoes:
        t = r["text"].strip()
        tu = re.sub(r"\s+", " ", t.upper())
        sem_esp = {re.sub(r"\s+", "", k): v for k, v in SECOES.items()}
        if tu in SECOES or re.sub(r"\s+", "", tu) in sem_esp:
            atual = SECOES[tu] if tu in SECOES else sem_esp[re.sub(r"\s+", "", tu)]
            continue
        if JUNK.match(t):
            continue
        if atual:
            dados[atual].append(r)
    return dados


def principal():
    fmt, pdf, saida = sys.argv[1:4]
    ano_forcado = int(sys.argv[sys.argv.index("--ano") + 1]) if "--ano" in sys.argv else None
    rows = linhas_pdf(pdf)
    parar_em = sys.argv[sys.argv.index("--parar-em") + 1] if "--parar-em" in sys.argv else None
    fichas = fichas_rotuladas(rows, parar_em) if fmt == "rotulado" else fichas_tabela(rows, parar_em)
    disciplinas, avisos = [], []
    for f in fichas:
        if "erro" in f:
            avisos.append(f"p.{f['page']}: {f['nome']}: {f['erro']}")
            continue
        s = monta_secoes(f["secoes"])
        nome = norm(f["nome"] or "").rstrip(".").strip()
        ch_t = horas(f.get("teorica"), fmt)
        ch_p = horas(f.get("pratica"), fmt)
        ch_total = horas(f.get("total"), fmt)
        if ch_total is None or (ch_total == 0 and ch_t is not None):
            ch_total = (ch_t or 0) + (ch_p or 0)
        if not ch_t and not ch_p:
            ch_t = ch_p = None  # PPC não discrimina teórica/prática
        elif ch_t + ch_p != ch_total:
            avisos.append(f"p.{f['page']}: {nome}: T{ch_t}+P{ch_p} != total {ch_total} (usei {ch_t + ch_p})")
            ch_total = ch_t + ch_p
        pre = norm(f.get("pre") or "")
        co = norm(f.get("co") or "")
        # quebra de linha com ordem visual invertida: "docente no plano de ensino. A ser definido pelo"
        pre = re.sub(r"^docente no plano de ensino\.?\s+(A ser definido pelo)$", r"\1 docente no plano de ensino.", pre)
        co = re.sub(r"^docente no plano de ensino\.?\s+(A ser definido pelo)$", r"\1 docente no plano de ensino.", co)
        pre = re.sub(r";\s+(Curriculares|Unitárias)", r" \1", pre)
        pre = re.sub(r"^[-–—]\s*", "", pre).strip()
        co = re.sub(r"^[-–—]\s*", "", co).strip()
        nao_ha = lambda x: "Não há" if x.lower() in ("", "-", "–", "—", "não há", "nao ha", "nenhum", "não há.") else x
        basica = [
            {"ordem": k + 1, "segmentos": para_segmentos(sp)}
            for k, sp in enumerate(quebra_referencias(s["basica"]))
        ]
        compl = [
            {"ordem": k + 1, "segmentos": para_segmentos(sp)}
            for k, sp in enumerate(quebra_referencias(s["complementar"]))
        ]
        periodo = re.sub(r"^(\d+)[o°]$", r"\1º", norm(f.get("periodo") or ""))
        natureza = (f.get("natureza") or "").strip().capitalize()
        if natureza.startswith("Obrig"):
            natureza = "Obrigatória"
        elif natureza.startswith("Optativ"):
            natureza = "Optativa"
        if natureza not in ("Obrigatória", "Optativa"):
            natureza = "Obrigatória" if re.match(r"^\d+º$", periodo) else "Optativa"
            avisos.append(f"p.{f['page']}: {nome}: natureza '{f.get('natureza')}' inválida; usei {natureza}")
        if natureza == "Optativa":
            periodo = "–"
        d = {
            "componente_curricular": nome,
            "periodo": periodo or "–",
            "curriculo": norm(f.get("curriculo") or ""),
            "unidade_academica": norm(f.get("unidade") or "") or "–",
            "grau": norm(f.get("grau") or "Bacharelado") or "Bacharelado",
            "natureza": natureza,
            "turno": ("Noturno/Integral" if norm(f.get("turno") or "").upper() == "NOTURNO/INTEGRAL" else norm(f.get("turno") or "") or None),
            "codigo_sigaa": f.get("codigo"),
            "ch_total": ch_total,
            "ch_teorica": ch_t,
            "ch_pratica": ch_p,
            "pre_requisito": nao_ha(pre),
            "correquisito": nao_ha(co),
            "ementa": junta_linhas([r["text"] for r in s["ementa"]]),
            "objetivos": junta_linhas([r["text"] for r in s["objetivos"]]),
            "bibliografia_basica": basica,
            "bibliografia_complementar": compl,
            "pagina_ppc": f["page"],
        }
        for campo in ("ementa",):
            if not d[campo]:
                avisos.append(f"p.{f['page']}: {nome}: {campo} vazio")
        if not d["objetivos"]:
            avisos.append(f"p.{f['page']}: {nome}: objetivos vazio")
        if not basica:
            avisos.append(f"p.{f['page']}: {nome}: bibliografia básica vazia")
        if not compl:
            avisos.append(f"p.{f['page']}: {nome}: bibliografia complementar vazia")
        if any(x["componente_curricular"] == nome for x in disciplinas):
            avisos.append(f"p.{f['page']}: {nome}: nome duplicado no PPC (violaria a unicidade); descartada a ocorrência da p.{f['page']}")
            continue
        disciplinas.append(d)
    anos = Counter(d["curriculo"] for d in disciplinas)
    ano = ano_forcado or int(anos.most_common(1)[0][0])
    for d in disciplinas:
        d["curriculo"] = str(ano)
    json.dump(
        {"ppc": {"ano": ano, "rotulo": f"Estrutura Curricular {ano}"}, "disciplinas": disciplinas},
        open(saida, "w"),
        ensure_ascii=False,
        indent=2,
    )
    print(f"{len(disciplinas)} disciplinas -> {saida}; currículos vistos: {dict(anos)}")
    for a in avisos:
        print("AVISO", a)


if __name__ == "__main__":
    principal()
