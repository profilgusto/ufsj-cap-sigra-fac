#!/usr/bin/env python3
"""Converte referências com marcação leve (**negrito**, *itálico*) em
segmentos do schema do JSON de PPC e as anexa a data/ppc-*.json.

Uso: python3 scripts/md-segmentos.py <entrada.py-dict.json> <data/ppc-2023.json>
A entrada é um JSON com o mesmo formato do PPC, exceto que as bibliografias
são listas de strings com marcação em vez de segmentos.
"""
import json
import re
import sys


def para_segmentos(texto: str):
    """'A **B** *C*' -> [{texto:'A '},{texto:'B',bold:true},{texto:' ',},{texto:'C',italic:true}]"""
    partes = re.split(r"(\*\*.+?\*\*|\*.+?\*)", texto)
    segs = []
    for p in partes:
        if not p:
            continue
        if p.startswith("**") and p.endswith("**"):
            segs.append({"texto": p[2:-2], "bold": True})
        elif p.startswith("*") and p.endswith("*"):
            segs.append({"texto": p[1:-1], "italic": True})
        else:
            segs.append({"texto": p})
    return segs


def converter_bibliografia(refs: list[str]):
    return [
        {"ordem": i + 1, "segmentos": para_segmentos(r)} for i, r in enumerate(refs)
    ]


def main():
    entrada, destino = sys.argv[1], sys.argv[2]
    with open(entrada) as f:
        novas = json.load(f)
    with open(destino) as f:
        ppc = json.load(f)

    existentes = {d["componente_curricular"] for d in ppc["disciplinas"]}
    adicionadas = 0
    for d in novas:
        d["bibliografia_basica"] = converter_bibliografia(d["bibliografia_basica"])
        d["bibliografia_complementar"] = converter_bibliografia(
            d["bibliografia_complementar"]
        )
        if d["componente_curricular"] in existentes:
            print(f"já existe, pulando: {d['componente_curricular']}")
            continue
        ppc["disciplinas"].append(d)
        adicionadas += 1

    with open(destino, "w") as f:
        json.dump(ppc, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{adicionadas} disciplinas adicionadas; total {len(ppc['disciplinas'])}.")


if __name__ == "__main__":
    main()
