"""Testes do verificador de documentação (sem banco)."""

from pathlib import Path

from scripts import verificar_docs as v


def _monta(tmp: Path, *, tabela_mapa: str = "`a`", dicionario: str = "## `a`\n\n## `alembic_version`\n") -> Path:
    (tmp / "backend/app/db").mkdir(parents=True)
    (tmp / "backend/app/db/models.py").write_text('__tablename__ = "a"\n')
    (tmp / "backend/alembic/versions").mkdir(parents=True)
    (tmp / "backend/alembic/versions/x_1.py").write_text('revision = "r1"\ndown_revision = None\n')
    (tmp / "backend/alembic/versions/x_2.py").write_text('revision = "r2"\ndown_revision = "r1"\n')
    (tmp / "docs/mermaid").mkdir(parents=True)
    (tmp / "docs/dicionario-dados").mkdir(parents=True)
    (tmp / ".github/workflows").mkdir(parents=True)
    (tmp / ".github/workflows/w.yml").write_text('on:\n  schedule:\n    - cron: "17 2,14 * * *"\n')
    (tmp / "frontend/src").mkdir(parents=True)
    (tmp / "frontend/src/App.tsx").write_text('<Route path="/rota-nova" /><Route path="*" />')
    banco = f"## 1. Como o banco se divide\n\n| d | t |\n|---|---|\n| x | {tabela_mapa} |\n\n## 2. Fim\nr2\n"
    (tmp / "docs/mermaid/banco-de-dados.md").write_text(banco + "/rota-nova\n")
    (tmp / "docs/dicionario-dados/a.md").write_text(dicionario)
    (tmp / "docs/dicionario-dados/README.md").write_text("2 tabelas r2\n")
    (tmp / "docs/mermaid/README.md").write_text("02:17 e 14:17 UTC\n")
    (tmp / "README.md").write_text("2 tabelas\n")
    (tmp / "frontend/README.md").write_text("")
    (tmp / "backend/README.md").write_text("")
    return tmp


def test_cabeca_alembic(tmp_path: Path) -> None:
    assert v.cabeca_alembic(_monta(tmp_path)) == "r2"


def test_sem_divergencia(tmp_path: Path) -> None:
    assert v.verificar(_monta(tmp_path)) == []


def test_tabela_fora_do_mapa(tmp_path: Path) -> None:
    erros = v.verificar(_monta(tmp_path, tabela_mapa="`b`"))
    assert any("fora do mapa do banco: a" in e for e in erros)
    assert any("fora do código: b" in e for e in erros)


def test_tabela_sem_pagina_no_dicionario(tmp_path: Path) -> None:
    erros = v.verificar(_monta(tmp_path, dicionario="## `alembic_version`\n"))
    assert any("sem página no dicionário: a" in e for e in erros)


def test_rota_fora_dos_mapas(tmp_path: Path) -> None:
    raiz = _monta(tmp_path)
    (raiz / "docs/mermaid/banco-de-dados.md").write_text(
        "## 1. Como o banco se divide\n\n| d | t |\n|---|---|\n| x | `a` |\n\n## 2. Fim\nr2\n"
    )
    assert any("/rota-nova" in e for e in v.verificar(raiz))


def test_cron_e_link_quebrado(tmp_path: Path) -> None:
    raiz = _monta(tmp_path)
    (raiz / "README.md").write_text("2 tabelas [x](nao-existe.md) 09:00 UTC\n")
    erros = v.verificar(raiz)
    assert any("09:00" in e for e in erros)
    assert any("nao-existe.md" in e for e in erros)
