#!/usr/bin/env python3
"""Pós-processa a saída bruta de extrair-ppc-cap.py para o PPC 2018 de Bioprocessos
(`bio 2018.pdf`) e grava data/ppc-bioprocessos-2018.json.

O PPC 2018 tem fichas com "Unidade Acadêmica" em branco, nomes em MAIÚSCULAS,
requisitos às vezes quebrados em duas colunas e a ficha de Fenômenos Térmicos com
período diferente da matriz. Aqui normalizamos isso (decisões abaixo).

Uso:
  python3 extrair-ppc-cap.py rotulado "public/ppcs-cursos-cap/bioprocessos/bio 2018.pdf" /tmp/bio2018.json --ano 2018
  python3 scripts/posprocessar-bio-2018.py /tmp/bio2018.json ../data/ppc-bioprocessos-2018.json

Decisões:
  - nome: capitalização do PPC 2023 quando a disciplina existe lá (mesmo nome); senão
    capitalização automática (preposições em minúsculas) + overrides;
  - unidade acadêmica: a do PPC 2023 para o mesmo nome (a ficha 2018 vem em branco);
    senão tabela abaixo; senão DQBIO (padrão do curso);
  - Fenômenos Térmicos e Fluidos: período 3º (matriz; a ficha diz 4º);
  - pré/correquisito vazio -> "Não há"; requisitos quebrados reconstruídos à mão.
"""
import json
import re
import sys
import unicodedata

entrada, saida = sys.argv[1:3]
raw = json.load(open(entrada, encoding="utf8"))
ref23 = json.load(open("../data/ppc-bioprocessos-2023.json", encoding="utf8"))["disciplinas"]


def chave(s):
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


por_chave_23 = {chave(d["componente_curricular"]): d for d in ref23}

MINUSCULAS = {"de", "da", "do", "das", "dos", "e", "a", "à", "ao", "aos", "em", "na", "no", "para", "por", "com"}
SIGLAS = {"I", "II", "III", "IV", "A", "B", "CEP", "EES", "LIBRAS", "TCC"}


def capitaliza(nome):
    out = []
    ws = nome.split()
    for i, w in enumerate(ws):
        up = w.upper()
        if up in ("A", "B") and i != len(ws) - 1:
            out.append(w.lower())  # "a"/"à" preposição; "A"/"B" só como sufixo final
        elif up in SIGLAS or re.fullmatch(r"\(.*\)", up) and up.strip("()") in SIGLAS:
            out.append(w if re.fullmatch(r"\(.*\)", w) else up)
        elif i > 0 and w.lower() in MINUSCULAS:
            out.append(w.lower())
        else:
            out.append(w[:1].upper() + w[1:].lower())
    return " ".join(out)


# nomes com tratamento especial (chave = nome bruto normalizado)
NOMES = {
    "fisica experimental": "Física Experimental",
    "individuos grupos e sociedade global": "Indivíduos, Grupos e Sociedade Global",
    "linguas brasileiras de sinais libras na formacao de professores": "Línguas Brasileiras de Sinais – LIBRAS – na Formação de Professores",
    "termodinamica no software engineering equation solver ees": "Termodinâmica no software Engineering Equation Solver (EES)",
    "controle estatistico de processo cep aplicado a bioprocessos": "Controle Estatístico de Processo (CEP) Aplicado a Bioprocessos",
}

UNIDADES = {
    "Fisiologia Microbiana": "DQBIO",
    "Genética Microbiana": "DQBIO",
    "Equações Diferenciais B": "DEFIM",
    "Meio Ambiente e Gestão para a Sustentabilidade": "DTECH",
    "Indivíduos, Grupos e Sociedade Global": "DTECH",
    "Eletrotécnica": "DETEM",
    "Física Experimental": "DEFIM",
}

REQUISITOS = {
    # ficha com as duas colunas embaralhadas pelo PDF
    "Laboratório Biotecnológico": (
        "Mínimo de 3000 h de curso cursada, Separação e Purificação de Produtos Biotecnológicos, "
        "Enzimologia Industrial, Microbiologia Industrial, Biotecnologia Ambiental, "
        "Análise Instrumental Aplicada a Bioprocessos, Análise Instrumental Aplicada a Bioprocessos Experimental",
        None,
    ),
    "Tópicos em Biotecnologia": ("Mínimo de 1800 h de curso cursada", None),
    "Análise e Otimização de Processos": ("Mínimo de 1800 h de curso cursada", None),
    "Química Inorgânica Experimental": (
        "Química Geral, Química Geral Experimental, Princípios de Química Orgânica, "
        "Princípios de Química Orgânica Experimental, Fundamentos de Físico-Química Experimental, "
        "Química Analítica Aplicada a Bioprocessos, Química Analítica Aplicada a Bioprocessos Experimental, "
        "Análise Instrumental Aplicada a Bioprocessos Experimental",
        None,
    ),
}

PERIODOS = {"Fenômenos Térmicos e Fluidos": "3º"}

# TCC II: a ficha traz só o total (36 h); o TCC I é 0 teórica / 36 prática
CH_FIXA = {"Trabalho de Conclusão de Curso II": (0, 36)}

saidas = []
avisos = []
for d in raw["disciplinas"]:
    bruto = d["componente_curricular"]
    k = chave(bruto)
    if not k:  # título de duas linhas: "CONTROLE ESTATÍSTICO ... APLICADO A / BIOPROCESSOS" (a extração perde a linha)
        k = "controle estatistico de processo cep aplicado a bioprocessos"
    if k in NOMES:
        nome = NOMES[k]
    elif k in por_chave_23:
        nome = por_chave_23[k]["componente_curricular"]
    else:
        nome = capitaliza(bruto)
    ref = por_chave_23.get(chave(nome))
    d = dict(d)
    d["componente_curricular"] = nome
    d["curriculo"] = "2018"
    d["unidade_academica"] = (
        UNIDADES.get(nome) or (ref["unidade_academica"] if ref else None) or "DQBIO"
    )
    if nome in PERIODOS:
        d["periodo"] = PERIODOS[nome]
    pre, co = d["pre_requisito"], d["correquisito"]
    if nome in REQUISITOS:
        pre, co_novo = REQUISITOS[nome]
        co = co_novo or co
    pre = re.sub(r"\bmínimo de\s*(\d)", r"Mínimo de \1", pre)
    d["pre_requisito"] = pre.strip() or "Não há"
    d["correquisito"] = co.strip() or "Não há"
    if nome in CH_FIXA:
        d["ch_teorica"], d["ch_pratica"] = CH_FIXA[nome]
    if not ref and d["natureza"] == "Obrigatória":
        avisos.append(f"sem correspondente em 2023: {nome}")
    saidas.append(d)

json.dump(
    {"ppc": {"ano": 2018, "rotulo": "Estrutura Curricular 2018"}, "disciplinas": saidas},
    open(saida, "w", encoding="utf8"),
    ensure_ascii=False,
    indent=2,
)
print(f"{len(saidas)} disciplinas -> {saida}")
for a in avisos:
    print("AVISO", a)
