"""Verifica que os mapas e READMEs não divergem do código.

Só stdlib, sem rede e sem banco. Uso: `python backend/scripts/verificar_docs.py [--raiz CAMINHO]`.
Sai com código 1 se houver divergência. A sintaxe dos blocos Mermaid é checada à parte
(`docs/mermaid/validar.mjs`), porque exige o pacote `mermaid`.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

# Rotas que não precisam aparecer nos mapas: coringa e redirecionamentos.
ROTAS_ISENTAS = {"*", "/metodologia", "/monitoramento-equipamentos/entradas", "/"}


def tabelas_do_codigo(raiz: Path) -> set[str]:
    nomes: set[str] = set()
    for arq in (raiz / "backend/app/db").glob("models*.py"):
        nomes |= set(re.findall(r'__tablename__\s*=\s*"([^"]+)"', arq.read_text()))
    return nomes


def cabeca_alembic(raiz: Path) -> str:
    revs: dict[str, set[str]] = {}
    for arq in (raiz / "backend/alembic/versions").glob("*.py"):
        t = arq.read_text()
        r = re.search(r'^revision[^=]*=\s*"([^"]+)"', t, re.M)
        if not r:
            continue
        d = re.search(r"^down_revision[^=]*=\s*(.+)$", t, re.M)
        revs[r.group(1)] = set(re.findall(r'"([^"]+)"', d.group(1))) if d else set()
    filhos = set().union(*revs.values()) if revs else set()
    cabecas = [r for r in revs if r not in filhos]
    return cabecas[0] if len(cabecas) == 1 else ",".join(sorted(cabecas))


def tabelas_do_mapa(texto: str) -> set[str]:
    m = re.search(r"## 1\. Como o banco se divide(.*?)\n## 2\.", texto, re.S)
    if not m:
        return set()
    tabela = "\n".join(ln for ln in m.group(1).splitlines() if ln.startswith("|"))
    return set(re.findall(r"`([a-z_0-9]+)`", tabela))


def tabelas_do_dicionario(raiz: Path) -> list[str]:
    nomes: list[str] = []
    for arq in (raiz / "docs/dicionario-dados").glob("*.md"):
        nomes += re.findall(r"^## `([^`]+)`", arq.read_text(), re.M)
    return nomes


def rotas_do_app(texto: str) -> set[str]:
    rotas = set()
    for p in re.findall(r'path="([^"]+)"', texto):
        rotas.add(p if p.startswith(("/", "*")) else "/" + p)
    return rotas


def horarios_cron(raiz: Path) -> set[str]:
    horas: set[str] = set()
    for arq in (raiz / ".github/workflows").glob("*.yml"):
        for minuto, horas_lista in re.findall(r'cron:\s*"(\d+) ([\d,]+) ', arq.read_text()):
            for hora in horas_lista.split(","):
                horas.add(f"{int(hora):02d}:{int(minuto):02d}")
    return horas


def links_quebrados(arquivo: Path) -> list[str]:
    ruins = []
    for alvo in re.findall(r"\]\(([^)\s]+)\)", arquivo.read_text()):
        if alvo.startswith(("http", "#", "mailto:")):
            continue
        caminho = alvo.split("#")[0]
        if caminho and not (arquivo.parent / caminho).exists():
            ruins.append(f"{arquivo}: {alvo}")
    return ruins


def verificar(raiz: Path) -> list[str]:
    erros: list[str] = []
    mapas = sorted((raiz / "docs/mermaid").glob("*.md"))
    textos = {m: m.read_text() for m in mapas}
    todos = "\n".join(textos.values())

    # Tabelas
    codigo = tabelas_do_codigo(raiz)
    banco = textos.get(raiz / "docs/mermaid/banco-de-dados.md", "")
    mapa = tabelas_do_mapa(banco) - {"alembic_version"}
    for t in sorted(codigo - mapa):
        erros.append(f"tabela no código e fora do mapa do banco: {t}")
    for t in sorted(mapa - codigo):
        erros.append(f"tabela no mapa do banco e fora do código: {t}")
    dic = tabelas_do_dicionario(raiz)
    for t in sorted((codigo | {"alembic_version"}) - set(dic)):
        erros.append(f"tabela sem página no dicionário: {t}")
    for t in sorted({x for x in dic if dic.count(x) > 1}):
        erros.append(f"tabela repetida no dicionário: {t}")
    for t in sorted(set(dic) - codigo - {"alembic_version"}):
        erros.append(f"tabela do dicionário que não existe no código: {t}")
    total = len(codigo) + 1
    for arq in (raiz / "README.md", raiz / "docs/mermaid/README.md", raiz / "docs/dicionario-dados/README.md"):
        for n in re.findall(r"(\d+) tabelas(?! da revisão anterior| de negócio)", arq.read_text()):
            if int(n) >= 20 and int(n) != total:  # ignora contagens parciais ("4 tabelas novas")
                erros.append(f"{arq.relative_to(raiz)}: diz {n} tabelas, o código tem {total}")

    # Cabeça do Alembic
    cabeca = cabeca_alembic(raiz)
    for arq in (raiz / "docs/dicionario-dados/README.md", raiz / "docs/mermaid/banco-de-dados.md"):
        if cabeca not in arq.read_text():
            erros.append(f"{arq.relative_to(raiz)}: não cita a cabeça do Alembic {cabeca}")

    # Rotas
    app = (raiz / "frontend/src/App.tsx").read_text()
    for rota in sorted(rotas_do_app(app) - ROTAS_ISENTAS):
        if rota not in todos:
            erros.append(f"rota do App.tsx fora dos mapas: {rota}")

    # Cron
    citados = set(re.findall(r"(\d{2}:\d{2}) UTC", (raiz / "README.md").read_text() + todos))
    reais = horarios_cron(raiz)
    for h in sorted(citados - reais):
        erros.append(f"horário UTC citado e sem cron nos workflows: {h}")
    texto_geral = (raiz / "README.md").read_text() + todos
    for h in sorted(reais):
        if h not in texto_geral:
            erros.append(f"cron dos workflows sem citação em README ou mapa: {h} UTC")

    # Links
    for arq in [
        raiz / "README.md",
        raiz / "frontend/README.md",
        raiz / "backend/README.md",
        *mapas,
        raiz / "docs/dicionario-dados/README.md",
    ]:
        erros += [e.replace(str(raiz) + "/", "") for e in links_quebrados(arq)]
    return erros


def main() -> int:
    raiz = Path(sys.argv[sys.argv.index("--raiz") + 1]) if "--raiz" in sys.argv else Path(__file__).resolve().parents[2]
    erros = verificar(raiz)
    for e in erros:
        print("DIVERGÊNCIA:", e)
    print(f"{len(erros)} divergência(s)")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.exit(main())
