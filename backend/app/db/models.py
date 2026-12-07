"""Modelos SQLAlchemy -- espelho de docs/design/schema_sieo.sql e da
Documentacao Tecnica (secao Banco de Dados). Fonte de verdade do schema
passa a ser este arquivo + as migrations do Alembic, nao mais o .sql cru.
"""

from __future__ import annotations

import enum
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy import Enum as PgEnum
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

# ----------------------------------------------------------------------------
# Enums (Python) -- mapeados para os tipos ENUM do Postgres pelo mesmo nome
# ----------------------------------------------------------------------------


class UserRole(str, enum.Enum):
    admin = "admin"
    gestor = "gestor"
    colaborador = "colaborador"
    leitor = "leitor"


class UserStatus(str, enum.Enum):
    active = "active"
    inactive = "inactive"
    suspended = "suspended"


class ConfigDecisionKey(str, enum.Enum):
    chave_macrorregiao = "chave_macrorregiao"
    denominador_oferta = "denominador_oferta"
    metrica_cobertura = "metrica_cobertura"


class ReferenceFileType(str, enum.Enum):
    accelerator = "accelerator"
    population = "population"


class PropostaCandidataStatus(str, enum.Enum):
    """Estado legado do antigo fluxo de revisão de propostas.

    Não participa mais de regras, filtros ou APIs; será removido apenas após
    reconciliação e migration de dados específica.
    """

    pendente = "pendente"
    aceita = "aceita"
    rejeitada = "rejeitada"


class NotificacaoTipo(str, enum.Enum):
    """Origem determina a entidade do identificador polimórfico.

    Proposta, instrumento, convênio, captura de fonte e candidato do Radar
    têm sequences independentes. Resolver a tabela por tipo, nunca por
    coincidência de PK; ver repositories/notificacoes.py e modelo_er.md.
    """

    proposta_candidata = "proposta_candidata"
    atualizacao_api = "atualizacao_api"
    edicao_manual = "edicao_manual"
    # Plan Mode notificacoes-escopo 2026-09-25 -- fim de vigencia do
    # convenio a 3 meses (Convenio.data_final_vigencia). entidade_id aponta
    # pra Convenio.id (4o valor no esquema polimorfico, ver
    # scripts/job_alerta_vigencia.py).
    alerta_vigencia = "alerta_vigencia"
    # Inclusão explícita no monitoramento interno; entidade_id é
    # InstrumentoEquipamento.id e destinatários são gestor/admin ativos.
    inclusao_monitoramento = "inclusao_monitoramento"
    # Falha ou resposta parcial de uma fonte oficial; entidade_id é
    # FonteCaptura.id e destinatários são gestor/admin ativos.
    fonte_indisponivel = "fonte_indisponivel"
    # Entrada na carteira, não inclusão no acompanhamento pós-repasse.
    aprovacao_carteira = "aprovacao_carteira"
    # Descoberta confirmada; entidade_id é CandidatoLegadoRegistro.id,
    # não Convenio.id nem InstrumentoEquipamento.id.
    convenio_descoberto = "convenio_descoberto"
    # Entrega registrada antes do controle por unidade, sem vínculo inequívoco a um item;
    # entidade_id é InstrumentoEquipamento.id (titular, suplente, gestor e admin).
    entrega_legada_revisao = "entrega_legada_revisao"
    # Prazos (D-1, D0, D+1): entidade_id é InstrumentoEquipamento.id; a ação ou a previsão
    # específica vai em `Notificacao.chave_dedup` (scripts/job_prazos_monitoramento.py).
    prazo_acao = "prazo_acao"
    prazo_inauguracao = "prazo_inauguracao"
    # Previsão de entrega por item: entidade_id é InstrumentoEquipamento.id; o item vai em `chave_dedup`.
    prazo_previsao_entrega = "prazo_previsao_entrega"


class IncaEstimateLevel(str, enum.Enum):
    uf = "uf"
    capital = "capital"


class ExecutionMode(str, enum.Enum):
    manual = "manual"
    automatic = "automatic"


class ExecutionStatus(str, enum.Enum):
    draft = "draft"
    published = "published"
    archived = "archived"


class DeficitStatus(str, enum.Enum):
    deficient = "deficient"
    not_deficient = "not_deficient"
    not_available = "not_available"


class MarcoGrupo(str, enum.Enum):
    """3 blocos que a propria equipe de monitoramento ja usa (planilha
    "Monitoramento Base de Dados - Convenio FAF TED", aba Instrucional,
    2026-09-03): a fase macro do instrumento (o que "Situacao"/"Fase"/
    "Execucao Fisica %" da planilha cobrem), o cronograma fisico do
    equipamento em si (fabricacao/porto/entrega/instalacao/obra -- nao
    existe em NENHUM sistema federal, so acompanhamento manual) e os
    processos regulatorios (ANSN -- matricula, licenca de operacao,
    descomissionamento/casamata -- so relevante pra equipamento que emite
    radiacao: Acelerador Linear, Braquiterapia, PET-CT, Gama Camara)."""

    fase_geral = "fase_geral"
    cronograma_fisico = "cronograma_fisico"
    regulatorio = "regulatorio"


# ----------------------------------------------------------------------------
# 2. Identidade e acesso
# ----------------------------------------------------------------------------


class User(Base):
    __tablename__ = "user"
    __table_args__ = (UniqueConstraint("email", name="uq_user_email"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    email: Mapped[str] = mapped_column(
        String, nullable=False, comment="Dado pessoal (LGPD): e-mail de login do usuário."
    )
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    role: Mapped[UserRole] = mapped_column(
        PgEnum(UserRole, name="user_role", native_enum=True),
        nullable=False,
        server_default=UserRole.colaborador.value,
    )
    status: Mapped[UserStatus] = mapped_column(
        PgEnum(UserStatus, name="user_status", native_enum=True),
        nullable=False,
        server_default=UserStatus.active.value,
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failed_login_attempts: Mapped[int] = mapped_column(nullable=False, server_default="0")
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    activation_token_hash: Mapped[str | None] = mapped_column(String, unique=True)
    activation_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AuditLog(Base):
    __tablename__ = "audit_log"
    __table_args__ = (
        Index("ix_audit_log_created_at", "created_at"),
        Index("ix_audit_log_entity_name_created_at", "entity_name", "created_at"),
        Index("ix_audit_log_user_id_created_at", "user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    entity_name: Mapped[str] = mapped_column(String, nullable=False)
    entity_id: Mapped[int | None] = mapped_column(BigInteger)
    action: Mapped[str] = mapped_column(String, nullable=False)
    details: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RefreshToken(Base):
    """Sessao de refresh do Bloco 2 (Plan Mode seguranca 2026-09-16) --
    token opaco (nao-JWT) entregue ao cliente num cookie HttpOnly; so o
    HASH fica aqui (mesmo principio de `User.password_hash`: nunca guardar
    o segredo em claro). `token_hash` e o que da pra revogar/rotacionar sem
    precisar decodificar/validar assinatura -- so lookup direto. Rotacao
    real (Bloco 2): usar um refresh marca `revoked_at` nele e cria uma nova
    linha; reuso de um token ja revogado precisa falhar (nao e so
    "renovar", e furto de sessao se acontecer)."""

    __tablename__ = "refresh_token"

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("user.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # Timeout por inatividade/absoluto (2026-10-05, ver `Settings.
    # refresh_idle_timeout_minutes`/`refresh_absolute_timeout_minutes`).
    # `last_used_at` e' atualizado a cada rotacao (idle); `session_started_at`
    # e' copiado do login original pra toda a cadeia de rotacoes, nunca
    # resetado (absoluto) -- sem os dois campos nao da pra distinguir "uso
    # continuo" de "sessao recem-aberta".
    last_used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    session_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        Index("idx_refresh_token_user", "user_id"),
        UniqueConstraint("token_hash", name="uq_refresh_token_token_hash"),
    )


# ----------------------------------------------------------------------------
# 3. Decisoes de negocio
# ----------------------------------------------------------------------------


class ConfigDecision(Base):
    """Append-only (SCD Type 2) -- nunca faz UPDATE de `value`. Trocar a
    decisao de uma chave e sempre um INSERT de linha nova + fechar
    `valid_to` da linha vigente anterior, numa unica transacao (ver
    `app.config_decisions.registrar_decisao`). Substitui o par
    ConfigDecision (mutavel) + ConfigDecisionHistory (append-only)
    que existia antes -- evitava duas escritas em tabelas separadas
    poderem ficar fora de sincronia (mesma classe de bug que o
    audit_log gravado fora da transacao principal). "Vigente" = linha
    com valid_to IS NULL; o indice unico parcial abaixo garante no
    banco que so existe uma vigente por chave."""

    __tablename__ = "config_decision"
    __table_args__ = (
        Index(
            "uq_config_decision_key_vigente",
            "key",
            unique=True,
            postgresql_where=text("valid_to IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    key: Mapped[ConfigDecisionKey] = mapped_column(
        PgEnum(ConfigDecisionKey, name="config_decision_key", native_enum=True),
        nullable=False,
    )
    value: Mapped[str] = mapped_column(String, nullable=False)
    confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    confirmed_by: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # NULL = vigente. Preenchido com now() no exato INSERT que a substitui
    # (ver registrar_decisao) -- nunca um UPDATE solto depois.
    valid_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# ----------------------------------------------------------------------------
# 4. Dados de referencia internos
# ----------------------------------------------------------------------------


class ReferenceFile(Base):
    __tablename__ = "reference_file"

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    type: Mapped[ReferenceFileType] = mapped_column(
        PgEnum(ReferenceFileType, name="reference_file_type", native_enum=True),
        nullable=False,
    )
    reference_period: Mapped[date | None] = mapped_column(Date)
    original_file: Mapped[str] = mapped_column(String, nullable=False)
    uploaded_by: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")


class FonteDado(Base):
    """Catálogo estruturado de proveniência, sem apagar o texto legado."""

    __tablename__ = "fonte_dado"
    __table_args__ = (UniqueConstraint("codigo", name="uq_fonte_dado_codigo"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    codigo: Mapped[str] = mapped_column(String, nullable=False)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    tipo: Mapped[str] = mapped_column(String, nullable=False)
    url_referencia: Mapped[str | None] = mapped_column(String)
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")
    # `Mapped[datetime | None]` (não `datetime`) -- a migration que criou a
    # tabela (e6f7a8b9c0d1) não marcou NOT NULL explícito; o modelo precisa
    # bater com o schema real aplicado (test_schema_migrations.py), não
    # editar a migration já aplicada.
    criado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=func.now())


class FonteCaptura(Base):
    """Histórico de cada rodada de coleta de uma fonte oficial.

    Alimenta o frescor visível na UI ("última captura confirmada") e o alerta
    de fonte indisponível. Descoberta publica sucesso junto dos dados; falhas
    são gravadas em sessão própria para sobreviver ao rollback. Uma
    rodada com erro ou resposta parcial nunca apaga o último dado confirmado:
    o job só aplica o que a fonte publicou."""

    __tablename__ = "fonte_captura"
    __table_args__ = (
        Index("idx_fonte_captura_fonte_iniciado", "fonte", "iniciado_em"),
        CheckConstraint("status IN ('ok', 'parcial', 'erro')", name="ck_fonte_captura_status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    # Código estável do job/fonte, ex. "siconv_legado", "transferegov_verificacao".
    fonte: Mapped[str] = mapped_column(String, nullable=False)
    iniciado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    finalizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False)
    itens_verificados: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    itens_alterados: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    avisos_criados: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    erro: Mapped[str | None] = mapped_column(String)
    # Contagens por tabela/campo, itens sem resposta etc. Sem dado pessoal.
    detalhes: Mapped[dict | None] = mapped_column(JSONB)


class AcceleratorRow(Base):
    __tablename__ = "accelerator_row"
    __table_args__ = (CheckConstraint("operational_qty >= 0", name="ck_accelerator_row_operational_qty"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    reference_file_id: Mapped[int] = mapped_column(
        ForeignKey("reference_file.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    cnes_code: Mapped[str] = mapped_column(String, nullable=False)
    facility_name: Mapped[str] = mapped_column(String, nullable=False)
    state: Mapped[str] = mapped_column(String(2), nullable=False)
    ibge_code: Mapped[str] = mapped_column(String, nullable=False)
    operational_qty: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")


class CnesEstabelecimento(Base):
    """Espelho local (silver) da base pública do CNES -- achado 2026-09-16,
    pedido do usuário: vincular CNES a todos os instrumentos/propostas, "só
    poderá editar por outro cnes válido na base de dados". Sincronizado por
    `scripts/sincronizar_cnes_referencia.py` a partir do parquet
    `s3://dept-oncologia-dados/silver/cnes_estabelecimentos.parquet`
    (635 mil estabelecimentos, fornecido pelo usuário -- as APIs públicas
    do CNES/DataSUS/ElastiCNES não são alcançáveis do ambiente de
    desenvolvimento, testado ao vivo 2026-09-16).

    Só os campos usados pra exibição/validação (nome, endereço, CNPJ,
    município) -- não duplica todo o schema do parquet (28 colunas, boa
    parte irrelevante aqui como REGIAO_SAUDE/MACRORREGIAO). Usada em 2
    papéis: (1) validar edição manual do campo `cnes` em
    InstrumentoEquipamento/PropostaCandidata (PATCH só aceita CNES que
    exista aqui), (2) alimentar o endpoint de busca
    (GET /monitoramento/cnes-referencia) que vira um seletor no front, não
    campo de texto livre.

    Desde 2026-09-16 (bloco 7 da constituição database) também é alvo de FK
    física a partir de `convenio`/`instrumento_equipamento`/
    `proposta_candidata` -- a validação da aplicação continua como defesa
    adicional, não substituta."""

    __tablename__ = "cnes_estabelecimento"
    __table_args__ = (
        CheckConstraint("cnes ~ '^[0-9]{7}$'", name="ck_cnes_estabelecimento_cnes_formato"),
        CheckConstraint(
            "cnpj IS NULL OR cnpj ~ '^[0-9]{14}$'",
            name="ck_cnes_estabelecimento_cnpj_formato",
        ),
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="ck_cnes_estabelecimento_latitude",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="ck_cnes_estabelecimento_longitude",
        ),
        # GIN/trigram (Plan Mode database, Bloco 3): sustenta o ILIKE '%...%'
        # de GET /monitoramento/cnes-referencia -- medido em banco descartavel
        # de 635 mil linhas, pior caso caiu de ~227ms (Seq Scan) pra ~0,3ms.
        # postgresql_ops so tem efeito quando a extensao pg_trgm ja existe
        # (migration efd3e49db7f8 cria as duas juntas).
        Index(
            "idx_cnes_estabelecimento_nome_trgm",
            "nome_estabelecimento",
            postgresql_using="gin",
            postgresql_ops={"nome_estabelecimento": "gin_trgm_ops"},
        ),
    )

    cnes: Mapped[str] = mapped_column(String(7), primary_key=True)
    nome_estabelecimento: Mapped[str] = mapped_column(String, nullable=False)
    cnpj: Mapped[str | None] = mapped_column(
        String, comment="Dado cadastral do estabelecimento (CNES); pessoa jurídica."
    )
    municipio: Mapped[str | None] = mapped_column(String)
    municipio_normalizado: Mapped[str | None] = mapped_column(String)
    uf: Mapped[str | None] = mapped_column(String(2))
    cep: Mapped[str | None] = mapped_column(String, comment="Endereço do estabelecimento (CNES).")
    logradouro: Mapped[str | None] = mapped_column(String)
    # Achado 2026-09-16, pedido do usuário: "vamos precisar de dados como
    # latitude e longitude... para validar o cnes dos novos instrumentos/
    # propostas". Só vinha do parquet S3 até aqui -- `sincronizar_cnes_
    # referencia_api.py` (ElastiCNES, roda sem precisar de credencial nova,
    # ver docstring do script) também popula isso, pros CNES que a base
    # local ainda não tinha ou pra refrescar os que já tinha.
    latitude: Mapped[float | None] = mapped_column(Numeric)
    longitude: Mapped[float | None] = mapped_column(Numeric)
    # Qual sincronização escreveu por último ('s3'/'elasticnes') -- achado
    # 2026-09-16, pedido do usuário: "o cnes deve ser atualizado pela API"
    # (ElastiCNES, periódico) em vez de só a carga inicial do S3. Útil pra
    # saber se um registro nunca foi tocado pela API (ex.: só tem cep/
    # logradouro do S3, nunca confirmado contra fonte viva).
    fonte_sincronizacao: Mapped[str | None] = mapped_column(String)
    sincronizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Convenio(Base):
    """1 linha por convênio do universo de "Instrumentos firmados" --
    achado 2026-09-16, pedido do usuário: "vamos parar de usar json
    estático, coloque tudo no banco". Substitui o merge client-side de
    convenios.json (Portal da Transparência) + siconv.json (SICONV legado)
    + transferegov.json (TransfereGov novo, cruzado por CNPJ) que
    `frontend/src/lib/mesclar-convenios.ts` fazia -- mesma regra de qual
    fonte vence em cada campo (Portal pra identificação/objeto/datas,
    SICONV pra valores financeiros quando disponível, ver
    scripts/importar_convenios_banco.py), agora aplicada 1x na carga em vez
    de toda visita à página.

    Os campos abaixo são só o que já era usado pra filtro/ordenação/exibição
    de camada 1 (ver ConvenioUnificado em types/monitoramento.ts) --
    `siconv_raw`/`transferegov_raw` guardam o restante (itens do plano de
    aplicação, empenhos, propostas expandidas etc.) como veio das fontes,
    mesmo padrão de `PropostaCandidata.metas_resumo` (JSON cru > normalizar
    uma árvore de profundidade variável em tabelas relacionais)."""

    __tablename__ = "convenio"
    __table_args__ = (
        Index("idx_convenio_cnes", "cnes"),
        Index("idx_convenio_municipio_normalizado", "municipio_normalizado"),
        Index("idx_convenio_codigo_ibge_municipio", "codigo_ibge_municipio"),
        Index("idx_convenio_fonte_dado", "fonte_dado_id"),
        UniqueConstraint("numero", name="uq_convenio_numero"),
        CheckConstraint(
            "convenente_cnpj IS NULL OR convenente_cnpj ~ '^[0-9]{14}$'",
            name="ck_convenio_convenente_cnpj_formato",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    numero: Mapped[str] = mapped_column(String, nullable=False)
    # Exclusão de escopo preserva a fonte e evita reentrada na descoberta.
    fora_escopo_equipamentos: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    numero_instrumento: Mapped[str | None] = mapped_column(String)
    ano_instrumento: Mapped[int | None] = mapped_column(Integer)
    objeto: Mapped[str | None] = mapped_column(String)
    situacao: Mapped[str | None] = mapped_column(String)
    situacao_portal: Mapped[str | None] = mapped_column(String)
    situacao_contratacao: Mapped[str | None] = mapped_column(String)
    convenente_nome: Mapped[str] = mapped_column(String, nullable=False)
    # Nulo pra PERSUS/PRONON (achado 2026-09-18, correção do Plan Mode
    # monitoramento-ingestao: essas fontes chegam por CNES e não publicam
    # CNPJ, mesma regra já aplicada em InstrumentoEquipamento.cnpj_convenente
    # -- nunca preencher com sentinela ou CNPJ inventado).
    convenente_cnpj: Mapped[str | None] = mapped_column(
        String, comment="CNPJ do convenente (pessoa jurídica); só dígitos."
    )
    convenente_tipo: Mapped[str | None] = mapped_column(String)
    municipio: Mapped[str | None] = mapped_column(String)
    municipio_normalizado: Mapped[str | None] = mapped_column(String)
    uf: Mapped[str | None] = mapped_column(String(2))
    codigo_ibge: Mapped[str | None] = mapped_column(String)
    codigo_ibge_municipio: Mapped[str | None] = mapped_column(String(6))
    regiao: Mapped[str | None] = mapped_column(String)
    orgao: Mapped[str | None] = mapped_column(String)
    unidade_gestora: Mapped[str | None] = mapped_column(String)
    subfuncao: Mapped[str | None] = mapped_column(String)
    funcao: Mapped[str | None] = mapped_column(String)
    tipo_instrumento: Mapped[str | None] = mapped_column(String)
    numero_processo: Mapped[str | None] = mapped_column(String)
    programa: Mapped[str | None] = mapped_column(String)
    data_publicacao: Mapped[date | None] = mapped_column(Date)
    data_inicio_vigencia: Mapped[date | None] = mapped_column(Date)
    data_final_vigencia: Mapped[date | None] = mapped_column(Date)
    data_conclusao: Mapped[date | None] = mapped_column(Date)
    data_ultima_liberacao: Mapped[date | None] = mapped_column(Date)
    valor_global: Mapped[float | None] = mapped_column(Numeric)
    valor_repasse: Mapped[float | None] = mapped_column(Numeric)
    valor_empenhado: Mapped[float | None] = mapped_column(Numeric)
    valor_desembolsado: Mapped[float | None] = mapped_column(Numeric)
    valor_contrapartida: Mapped[float | None] = mapped_column(Numeric)
    valor_saldo_conta: Mapped[float | None] = mapped_column(Numeric)
    valor_ultima_liberacao: Mapped[float | None] = mapped_column(Numeric)
    # Soma de VL_PAGO (siconv_pagamento, aba Fornecedores do card) --
    # achado 2026-09-16, pré-computado na carga pra camada 1 (sempre
    # visível) do card de convênio não precisar do payload cru
    # (`siconv_raw`) só pra mostrar isso -- mesmo raciocínio de
    # `equipamentos_tags`/`programa` abaixo. None quando o convênio não
    # tem nenhum pagamento registrado (nunca 0 -- distinção real, "sem
    # dado" != "pago zero").
    valor_pago_fornecedor: Mapped[float | None] = mapped_column(Numeric)
    pagamentos_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    financeiro_fonte_confiavel: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    # EQUIPAMENTOS_ALVO detectados nos itens (mesmos 14 padrões de
    # equipamento-tags.ts) -- pré-computado na carga pra filtrar sem
    # reprocessar itens a cada request.
    equipamentos_tags: Mapped[list | None] = mapped_column(JSONB)
    # CNES -- achado 2026-09-16, ver docstring de CnesEstabelecimento.
    # `cnes_metodo` é auditoria de como foi resolvido na carga original
    # (planilha/cnpj_exato/cnpj_multi_municipio/manual/nome_endereco) --
    # fica None quando o CNES foi editado manualmente depois (PATCH), pra
    # não afirmar um método que não é mais verdade.
    cnes: Mapped[str | None] = mapped_column(
        String(7),
        ForeignKey("cnes_estabelecimento.cnes", ondelete="SET NULL", onupdate="RESTRICT"),
    )
    cnes_metodo: Mapped[str | None] = mapped_column(String)
    # Correção 2026-09-18 (Plan Mode monitoramento-ingestao): FAF/TED/
    # PERSUS I/PERSUS II/PRONON entram aqui também -- "Instrumentos
    # firmados" é o universo completo de repasse, não só SICONV/
    # TransfereGov. `None` (backfilled "Convênio" pelos 403 originais)
    # distingue o universo de origem; nunca editável a mão, só carga.
    tipo_contratacao: Mapped[str | None] = mapped_column(String)
    tipologia: Mapped[str | None] = mapped_column(String(3))
    # Proveniência da carga pra fonte que não é SICONV/Portal/TransfereGov
    # (ex. "PERSUS I · Apresentação PER-SUS.xlsx · sha256:..."). Nulo pros
    # 403 convênios reais (proveniência já é o próprio merge de 3 fontes).
    origem_dado: Mapped[str | None] = mapped_column(String)
    fonte_dado_id: Mapped[int | None] = mapped_column(
        ForeignKey("fonte_dado.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    # Chave estável de upsert pra origem sem número oficial (NUP SEI dígitos
    # p/ FAF/TED; "PERSUS1-{cnes}-{tipologia}" etc.) -- nunca exposta na API/
    # UI, só usada pelos scripts de carga pra reencontrar o registro em
    # reexecuções sem duplicar nem sem precisar que `numero` (aleatório
    # pra essas origens, ver scripts/lib_identificadores.py) fique estável
    # sozinho. Nula pros 403 convênios reais (`numero` já é estável).
    chave_origem: Mapped[str | None] = mapped_column(String, unique=True)
    siconv_raw: Mapped[dict | None] = mapped_column(
        JSONB, comment="Payload bruto do SICONV; contém CEP, endereço e telefone do item. Nunca expor inteiro na API."
    )
    transferegov_raw: Mapped[dict | None] = mapped_column(
        JSONB, comment="Payload bruto do TransfereGov; pode conter dados de contato. Nunca expor inteiro na API."
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class MunicipalityPopulationRow(Base):
    __tablename__ = "municipality_population_row"
    __table_args__ = (
        CheckConstraint("resident_population >= 0", name="ck_municipality_population_row_resident_population"),
        CheckConstraint("ans_population >= 0", name="ck_municipality_population_row_ans_population"),
        CheckConstraint(
            "sus_dependent_population >= 0", name="ck_municipality_population_row_sus_dependent_population"
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    reference_file_id: Mapped[int] = mapped_column(
        ForeignKey("reference_file.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    ibge_code: Mapped[str] = mapped_column(String, nullable=False)
    resident_population: Mapped[int] = mapped_column(Integer, nullable=False)
    ans_population: Mapped[int] = mapped_column(Integer, nullable=False)
    sus_dependent_population: Mapped[int] = mapped_column(Integer, nullable=False)


class IncaEstimate(Base):
    __tablename__ = "inca_estimate"
    __table_args__ = (CheckConstraint("estimated_cases >= 0", name="ck_inca_estimate_estimated_cases"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    level: Mapped[IncaEstimateLevel] = mapped_column(
        PgEnum(IncaEstimateLevel, name="inca_estimate_level", native_enum=True),
        nullable=False,
    )
    uf: Mapped[str] = mapped_column(String(2), nullable=False)
    capital_ibge_code: Mapped[str | None] = mapped_column(String)
    estimated_cases: Mapped[int] = mapped_column(Integer, nullable=False)
    triennium: Mapped[str] = mapped_column(String, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")


# ----------------------------------------------------------------------------
# 5. Execucao e competencia
# ----------------------------------------------------------------------------


class Competency(Base):
    """Bug real encontrado em 2026-08-21: `label` (AAAA-MM) sozinho era
    UNIQUE, sem distinguir familia de equipamento -- ao rodar o pipeline de
    RESSONANCIA numa competencia que o TOMOGRAFO ja tinha usado, a rotina de
    "so a ultima execucao da competencia fica publicada" (ver
    scripts/run_pipeline_tomografo.py) apagou a execucao de TOMOGRAFO
    daquele mes inteira (MacroCoverage/MunicipalityCoverage/EquipmentOfferRow),
    porque as duas familias compartilhavam a mesma Competency. Corrigido:
    unique agora e (label, equipment_family)."""

    __tablename__ = "competency"
    __table_args__ = (UniqueConstraint("label", "equipment_family"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    label: Mapped[str] = mapped_column(String, nullable=False)
    equipment_family: Mapped[str] = mapped_column(String, nullable=False, server_default="TOMOGRAFO")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    published_execution_id: Mapped[int | None] = mapped_column(
        ForeignKey(
            "execution.id",
            ondelete="RESTRICT",
            onupdate="RESTRICT",
            use_alter=True,
            name="fk_competency_published_execution",
        )
    )


class Execution(Base):
    __tablename__ = "execution"
    __table_args__ = (UniqueConstraint("competency_id", "version"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    competency_id: Mapped[int] = mapped_column(
        ForeignKey("competency.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    mode: Mapped[ExecutionMode] = mapped_column(
        PgEnum(ExecutionMode, name="execution_mode", native_enum=True),
        nullable=False,
    )
    status: Mapped[ExecutionStatus] = mapped_column(
        PgEnum(ExecutionStatus, name="execution_status", native_enum=True),
        nullable=False,
        server_default=ExecutionStatus.draft.value,
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    executed_by: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    error: Mapped[str | None] = mapped_column(String)
    config_chave_macrorregiao: Mapped[str] = mapped_column(String, nullable=False)
    config_denominador_oferta: Mapped[str] = mapped_column(String, nullable=False)
    accelerator_file_id: Mapped[int | None] = mapped_column(
        ForeignKey("reference_file.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    population_file_id: Mapped[int | None] = mapped_column(
        ForeignKey("reference_file.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    active_sources: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_by: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))


# ----------------------------------------------------------------------------
# 6. Resultado calculado
# ----------------------------------------------------------------------------


class MacroCoverage(Base):
    __tablename__ = "macro_coverage"
    # toda leitura parte de (execucao + familia) -- sem isso o Postgres varre
    # a tabela inteira a cada request do Dashboard/Mapa.
    __table_args__ = (
        Index("idx_macro_coverage_execution_family", "execution_id", "equipment_family"),
        CheckConstraint("population IS NULL OR population >= 0", name="ck_macro_coverage_population"),
        CheckConstraint(
            "population_residente IS NULL OR population_residente >= 0", name="ck_macro_coverage_population_residente"
        ),
        CheckConstraint("population_ans IS NULL OR population_ans >= 0", name="ck_macro_coverage_population_ans"),
        CheckConstraint("required_qty IS NULL OR required_qty >= 0", name="ck_macro_coverage_required_qty"),
        CheckConstraint("available_qty IS NULL OR available_qty >= 0", name="ck_macro_coverage_available_qty"),
        CheckConstraint("existing_qty IS NULL OR existing_qty >= 0", name="ck_macro_coverage_existing_qty"),
        CheckConstraint("facility_count IS NULL OR facility_count >= 0", name="ck_macro_coverage_facility_count"),
        CheckConstraint("estimated_need IS NULL OR estimated_need >= 0", name="ck_macro_coverage_estimated_need"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    execution_id: Mapped[int] = mapped_column(
        ForeignKey("execution.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    macro_code: Mapped[str] = mapped_column(String, nullable=False)
    macro_name: Mapped[str] = mapped_column(String, nullable=False)
    state: Mapped[str] = mapped_column(String(2), nullable=False)
    equipment_family: Mapped[str] = mapped_column(String, nullable=False)
    # populacao SUS-dependente (IBGE ao vivo - ANS do arquivo de referencia,
    # nunca negativa) -- e o denominador de DEMANDA usado no calculo
    # (estimated_need/required_qty), consistente com D-02 (oferta ja e so
    # SUS). population_residente/population_ans ficam so pra transparencia
    # no front (breakdown "quantos dependem do SUS de quantos no total").
    population: Mapped[int | None] = mapped_column(Integer)
    population_residente: Mapped[int | None] = mapped_column(Integer)
    population_ans: Mapped[int | None] = mapped_column(Integer)
    estimated_need: Mapped[float | None] = mapped_column(Numeric)
    required_qty: Mapped[int | None] = mapped_column(Integer)
    available_qty: Mapped[int | None] = mapped_column(Integer)
    existing_qty: Mapped[int | None] = mapped_column(Integer)
    facility_count: Mapped[int | None] = mapped_column(Integer)
    balance: Mapped[int | None] = mapped_column(Integer)
    deficit_status: Mapped[DeficitStatus] = mapped_column(
        PgEnum(DeficitStatus, name="deficit_status", native_enum=True),
        nullable=False,
    )


class MunicipalityCoverage(Base):
    """Mesmo calculo de MacroCoverage, granularizado por municipio (chave
    IBGE) em vez de macrorregiao -- alimenta a tabela "Cobertura Assistencial"
    do Dashboard quando o filtro escolhido afunila ate Municipio/CNES
    (decisao 2026-08-21). Guarda tambem macro_code/health_region_code pra
    filtrar e pra "Regiao de Saude" poder ser agregada a partir daqui em
    tempo de leitura (GROUP BY health_region_code), sem precisar de uma
    terceira tabela pre-computada."""

    __tablename__ = "municipality_coverage"
    __table_args__ = (
        Index("idx_municipality_coverage_execution_family", "execution_id", "equipment_family"),
        Index("idx_municipality_coverage_execution_health_region", "execution_id", "health_region_code"),
        Index("idx_municipality_coverage_execution_macro", "execution_id", "macro_code"),
        CheckConstraint("population IS NULL OR population >= 0", name="ck_municipality_coverage_population"),
        CheckConstraint(
            "population_residente IS NULL OR population_residente >= 0",
            name="ck_municipality_coverage_population_residente",
        ),
        CheckConstraint(
            "population_ans IS NULL OR population_ans >= 0", name="ck_municipality_coverage_population_ans"
        ),
        CheckConstraint("required_qty IS NULL OR required_qty >= 0", name="ck_municipality_coverage_required_qty"),
        CheckConstraint("available_qty IS NULL OR available_qty >= 0", name="ck_municipality_coverage_available_qty"),
        CheckConstraint("existing_qty IS NULL OR existing_qty >= 0", name="ck_municipality_coverage_existing_qty"),
        CheckConstraint(
            "facility_count IS NULL OR facility_count >= 0", name="ck_municipality_coverage_facility_count"
        ),
        CheckConstraint(
            "estimated_need IS NULL OR estimated_need >= 0", name="ck_municipality_coverage_estimated_need"
        ),
        CheckConstraint(
            "distance_km_nearest_equipment IS NULL OR distance_km_nearest_equipment >= 0",
            name="ck_municipality_coverage_distance_km_nearest_equipment",
        ),
        CheckConstraint(
            "distance_km_nearest_radiopharma IS NULL OR distance_km_nearest_radiopharma >= 0",
            name="ck_municipality_coverage_distance_km_nearest_radiopharma",
        ),
        CheckConstraint(
            "hours_road_nearest_radiopharma IS NULL OR hours_road_nearest_radiopharma >= 0",
            name="ck_municipality_coverage_hours_road_nearest_radiopharma",
        ),
        CheckConstraint(
            "hours_air_nearest_radiopharma IS NULL OR hours_air_nearest_radiopharma >= 0",
            name="ck_municipality_coverage_hours_air_nearest_radiopharma",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    execution_id: Mapped[int] = mapped_column(
        ForeignKey("execution.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    ibge_code: Mapped[str] = mapped_column(String, nullable=False)
    municipality_name: Mapped[str] = mapped_column(String, nullable=False)
    health_region_code: Mapped[str | None] = mapped_column(String)
    health_region_name: Mapped[str | None] = mapped_column(String)
    macro_code: Mapped[str | None] = mapped_column(String)
    macro_name: Mapped[str | None] = mapped_column(String)
    state: Mapped[str] = mapped_column(String(2), nullable=False)
    equipment_family: Mapped[str] = mapped_column(String, nullable=False)
    population: Mapped[int | None] = mapped_column(Integer)  # SUS-dependente -- ver MacroCoverage
    population_residente: Mapped[int | None] = mapped_column(Integer)
    population_ans: Mapped[int | None] = mapped_column(Integer)
    estimated_need: Mapped[float | None] = mapped_column(Numeric)
    required_qty: Mapped[int | None] = mapped_column(Integer)
    available_qty: Mapped[int | None] = mapped_column(Integer)
    existing_qty: Mapped[int | None] = mapped_column(Integer)
    facility_count: Mapped[int | None] = mapped_column(Integer)
    balance: Mapped[int | None] = mapped_column(Integer)
    deficit_status: Mapped[DeficitStatus] = mapped_column(
        PgEnum(DeficitStatus, name="deficit_status", native_enum=True),
        nullable=False,
    )
    # Distancia (Haversine, km) ate o equipamento SUS geocodificado mais
    # proximo dessa familia, em qualquer macro/UF do pais -- metade
    # geografica do criterio do Tomografo (Caderno 1: "100 mil hab. OU raio
    # de 75 km") que so tinha a parte populacional calculada ate 2026-08-22
    # (ver app/pipeline/geo.py). SO INFORMATIVO por enquanto -- NAO entra em
    # deficit_status, que continua 100% populacional (decisao normativa de
    # aplicar o "OR raio" na classificacao oficial ainda pendente de
    # confirmacao). Nulo pra familias cujo pipeline ainda nao calcula isso
    # (so TOMOGRAFO por enquanto) ou quando nem municipio nem nenhum
    # equipamento da familia tem coordenada.
    distance_km_nearest_equipment: Mapped[float | None] = mapped_column(Numeric)
    # Distancia (Haversine, km) e tempo estimado (horas, formula -- NAO rota
    # real, ver app/pipeline/radiofarmaco.py) ate o produtor de radiofarmaco
    # PET (FDG-18F) mais proximo, em qualquer UF do pais. Criterio normativo
    # (Portaria de Consolidacao GM/MS n. 1/2017, art. 102-106): a meia-vida
    # do FDG e 110 min, o PET_CT deve estar a uma distancia que permita
    # acesso ao radiofarmaco em ate 2h. SO INFORMATIVO -- NAO entra em
    # deficit_status (mesmo tratamento do distance_km_nearest_equipment
    # acima). Nulo pra familias diferentes de PET_CT (unica que roda esse
    # calculo hoje) ou quando o municipio nao tem coordenada de referencia.
    distance_km_nearest_radiopharma: Mapped[float | None] = mapped_column(Numeric)
    hours_road_nearest_radiopharma: Mapped[float | None] = mapped_column(Numeric)
    hours_air_nearest_radiopharma: Mapped[float | None] = mapped_column(Numeric)


class EquipmentOfferRow(Base):
    __tablename__ = "equipment_offer_row"
    # Todas as consultas de leitura filtram por (execution_id, equipment_family)
    # primeiro e depois por um recorte geografico. Os indices compostos abaixo
    # seguem essa ordem para o Postgres conseguir usar o mesmo indice nos dois
    # niveis do filtro, em vez de varrer a tabela (Seq Scan).
    __table_args__ = (
        Index("idx_equipment_offer_row_execution_family", "execution_id", "equipment_family"),
        Index("idx_equipment_offer_row_execution_family_state", "execution_id", "equipment_family", "state"),
        Index("idx_equipment_offer_row_execution_macro", "execution_id", "macro_code"),
        Index("idx_equipment_offer_row_execution_health_region", "execution_id", "health_region_code"),
        Index("idx_equipment_offer_row_execution_municipality", "execution_id", "municipality_name"),
        Index("idx_equipment_offer_row_execution_cnes", "execution_id", "cnes_code"),
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="ck_equipment_offer_row_latitude",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="ck_equipment_offer_row_longitude",
        ),
        CheckConstraint("existing_qty >= 0", name="ck_equipment_offer_row_existing_qty"),
        CheckConstraint("in_use_qty >= 0", name="ck_equipment_offer_row_in_use_qty"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    execution_id: Mapped[int] = mapped_column(
        ForeignKey("execution.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    cnes_code: Mapped[str] = mapped_column(String, nullable=False)
    facility_name: Mapped[str | None] = mapped_column(String)
    ibge_code: Mapped[str] = mapped_column(String, nullable=False)
    municipality_name: Mapped[str | None] = mapped_column(String)
    macro_code: Mapped[str | None] = mapped_column(String)
    macro_name: Mapped[str | None] = mapped_column(String)
    health_region_code: Mapped[str | None] = mapped_column(String)
    health_region_name: Mapped[str | None] = mapped_column(String)
    state: Mapped[str] = mapped_column(String(2), nullable=False)
    equipment_family: Mapped[str] = mapped_column(String, nullable=False)
    equipment_subtype: Mapped[str | None] = mapped_column(String)
    existing_qty: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    in_use_qty: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    sus_flag: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    # `location` do ElastiCNES ("lat,long" em texto) -- nem todo estabelecimento
    # tem coordenada cadastrada (ver COORDENADAS GEOGRAFICAS 1), por isso
    # nullable; usado pra pino exato no Mapa em vez do centroide do municipio.
    latitude: Mapped[float | None] = mapped_column(Numeric)
    longitude: Mapped[float | None] = mapped_column(Numeric)
    # `NATUREZA JURIDICA CATEGORIA` do ElastiCNES (ex.: "PRIVADO", "PUBLICO") --
    # texto cru da fonte, sem enum: e vocabulario do CNES, nao nosso, pode
    # ganhar categoria nova sem passar por migration.
    legal_nature: Mapped[str | None] = mapped_column(String)


# ----------------------------------------------------------------------------
# 8. Monitoramento de equipamento (pos-repasse) -- esforco separado da
# analise de merito de hipo/hipersuficiencia (decisao 2026-09-03). Cobre o
# que nenhum sistema federal (TransfereGov, Portal da Transparencia, SICONV)
# rastreia: o caminho fisico do equipamento apos o dinheiro sair -- entrega,
# instalacao, licenciamento, inauguracao. Ver docs/monitoramento-equipamentos/.
# ----------------------------------------------------------------------------


class MarcoCatalogo(Base):
    """Catalogo FIXO de marcos -- nao e texto livre pro dashboard conseguir
    agregar. Populado por scripts/seed_monitoramento.py a partir do
    vocabulario ja pactuado pela equipe (planilha FAF TED, aba Instrucional)."""

    __tablename__ = "marco_catalogo"
    __table_args__ = (
        CheckConstraint("ordem IS NULL OR ordem >= 0", name="ck_marco_catalogo_ordem"),
        CheckConstraint(
            "execucao_fisica_pct_referencia IS NULL OR (execucao_fisica_pct_referencia >= 0 AND execucao_fisica_pct_referencia <= 1)",
            name="ck_marco_catalogo_execucao_pct",
        ),
        UniqueConstraint("codigo", name="uq_marco_catalogo_codigo"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    codigo: Mapped[str] = mapped_column(String, nullable=False)
    grupo: Mapped[MarcoGrupo] = mapped_column(PgEnum(MarcoGrupo, name="marco_grupo", native_enum=True), nullable=False)
    # Ordem de progressao DENTRO do proprio grupo -- pra grupo=fase_geral
    # deriva "fase atual" (marco de maior ordem com evento registrado); pra
    # grupo=fisico/regulatorio define a sequencia logica do fluxo exibida no
    # cronograma (Plan Mode monitoramento-evolucao 2026-09-19 -- antes so
    # fase_geral tinha ordem populada, cronograma fisico/regulatorio vinha
    # na ordem de insercao do seed, sem sequencia logica garantida).
    ordem: Mapped[int | None] = mapped_column(Integer)
    # So preenchido em grupo=fase_geral -- % de execucao fisica de
    # referencia (0 a 1) que a planilha ja usa.
    execucao_fisica_pct_referencia: Mapped[float | None] = mapped_column(Numeric)
    rotulo: Mapped[str] = mapped_column(String, nullable=False)
    descricao_referencia: Mapped[str | None] = mapped_column(String)


class InstrumentoEquipamento(Base):
    """1 linha por instrumento monitorado -- o "no" que amarra o numero do
    convenio (SICONV/Portal da Transparencia) com o acompanhamento manual.
    Cruzamento com as fontes automaticas (convenios.json/siconv.json/
    transferegov.json) e por `nr_convenio`, feito na aplicacao -- essa
    tabela nao duplica dado que ja vem das APIs (valor, situacao contratual),
    so guarda o que e especifico do monitoramento interno."""

    __tablename__ = "instrumento_equipamento"
    __table_args__ = (
        Index("idx_instrumento_equipamento_cnes", "cnes"),
        Index("idx_instrumento_equipamento_programa_situacao", "programa", "situacao_programa"),
        Index("idx_instrumento_municipio_normalizado", "municipio_normalizado"),
        Index("idx_instrumento_equipamento_fonte_dado", "fonte_dado_id"),
        CheckConstraint(
            "equipamento_vida_util_anos IS NULL OR equipamento_vida_util_anos >= 0",
            name="ck_instrumento_equipamento_vida_util",
        ),
        CheckConstraint(
            "tipologia IS NULL OR tipologia IN ('A', 'CV', 'C', 'EO', 'C.B', 'NA')",
            name="ck_instrumento_equipamento_tipologia",
        ),
        CheckConstraint(
            "investimento_aquisicao IS NULL OR investimento_aquisicao >= 0",
            name="ck_instrumento_equipamento_investimento",
        ),
        CheckConstraint(
            "modalidade_onco IS NULL OR modalidade_onco IN ('Apoio', 'Diagnóstico', 'Rastreamento', 'Tratamento', 'Múltiplas')",
            name="ck_instrumento_equipamento_modalidade_onco",
        ),
        CheckConstraint(
            "cnpj_convenente IS NULL OR cnpj_convenente ~ '^[0-9]{14}$'",
            name="ck_instrumento_equipamento_cnpj_convenente_formato",
        ),
        UniqueConstraint("nr_convenio", name="uq_instrumento_equipamento_nr_convenio"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    nr_convenio: Mapped[str] = mapped_column(String, nullable=False)
    # Mesma chave estável descrita em Convenio.chave_origem, pro mesmo motivo
    # (PERSUS/PRONON/FAF/TED sem número oficial -- `nr_convenio` pra essas
    # origens é aleatório, gerado 1x, e não pode ser reconstruído a partir
    # da fonte). Nula pros convênios/FAF/TED com número real (`nr_convenio`
    # já é estável sozinho).
    chave_origem: Mapped[str | None] = mapped_column(String, unique=True)
    # PERSUS/PRONON chegam por CNES e não publicam CNPJ nesta fonte. Nulo é
    # dado desconhecido; nunca preencher com sentinela ou CNPJ inventado.
    cnpj_convenente: Mapped[str | None] = mapped_column(
        String, comment="CNPJ do convenente (pessoa jurídica); só dígitos."
    )
    nome_convenente: Mapped[str] = mapped_column(String, nullable=False)
    municipio: Mapped[str | None] = mapped_column(String)
    municipio_normalizado: Mapped[str | None] = mapped_column(String)
    uf: Mapped[str | None] = mapped_column(String(2))
    cnes: Mapped[str | None] = mapped_column(
        String(7),
        ForeignKey("cnes_estabelecimento.cnes", ondelete="SET NULL", onupdate="RESTRICT"),
    )
    # "ID MODELO NO SIGEM/TRANSFEREGOV" da planilha -- descricao do
    # equipamento PLANEJADO (o que o SICONV/plano de aplicacao diz que vai
    # ser comprado, ex. "Acelerador Linear so de Fotons (monoenergetico 6
    # MV)"). NUNCA editavel pela pagina de monitoramento (decisao do
    # usuario 2026-09-09: "Não vamos alterar o equipamento que veio do
    # SISCONV") -- so os 4 campos abaixo (equipamento_* fisico) sao.
    equipamento_descricao: Mapped[str | None] = mapped_column(String)
    # Dados do equipamento FISICO de verdade, informados pelo
    # estabelecimento de saude DEPOIS da entrega -- achado 2026-09-09,
    # etapa preparatoria pra futuramente monitorar o equipamento entregue
    # com dado real, nao so o que SICONV/TransfereGov planejaram. Nulos ate
    # o estabelecimento informar (nao ha fonte automatica pra isso, mesma
    # logica documentada no CLAUDE.md pra CNES/ElastiCNES nao ter
    # granularidade por equipamento -- aqui e coleta manual de proposito).
    equipamento_marca: Mapped[str | None] = mapped_column(String)
    equipamento_modelo: Mapped[str | None] = mapped_column(String)
    equipamento_numero_serie: Mapped[str | None] = mapped_column(String)
    equipamento_vida_util_anos: Mapped[int | None] = mapped_column(Integer)
    # Programa (nm_programa da API TransfereGov /parcerias/programa, quando
    # existir correspondencia) e Componente (coluna "COMPONENTES DE
    # FINANCIAMENTO - INVESTUSUS" da planilha, ex. "RADIOTERAPIA", "REDE DE
    # ATENCAO A PESSOA COM DOENCAS CRONICAS - HOSPITAL HABILITADO NA ALTA
    # COMPLEXIDADE EM ONCOLOGIA") -- criterio pra decidir o que entra no
    # escopo de monitoramento. Achado 2026-09-03: nem todo `id_programa` que
    # tem "EQUIPAMENTO" no objeto e Fundo a Fundo/TED (a familia que este
    # monitoramento cobre) -- 46 de 76 propostas testadas eram Pronon/Pronas/
    # Lei de Incentivo (doacao com incentivo fiscal, fluxo sem empenho/
    # desembolso do Tesouro, fora de escopo aqui). `tp_instrumento_programa`
    # guarda o texto da API (ex. "Transferencias Fundo a Fundo da Saude")
    # pra filtrar isso de forma explicita, nao reconstruir a decisao de
    # memoria depois.
    programa: Mapped[str | None] = mapped_column(String)
    tp_instrumento_programa: Mapped[str | None] = mapped_column(String)
    componente: Mapped[str | None] = mapped_column(String)
    ano_instrumento: Mapped[int | None] = mapped_column(Integer)
    # Coluna "TIPO DE CONTRATAÇÃO" da planilha -- achado 2026-09-09 (pedido
    # do usuario: incluir os 28 registros FAF/TED que ficaram de fora do
    # import inicial por nao terem numero de convenio TransfereGov). Nunca
    # editavel a mao (so vem da planilha/import) -- "Convênio" pros 105 do
    # universo de 403, "FAF"/"TED" pros que entram so por NUP SEI (ver
    # comentario em nr_convenio nao existe aqui, mas o import script
    # documenta a resolucao de identificador). None quando a propria
    # planilha nao sabia.
    tipo_contratacao: Mapped[str | None] = mapped_column(String)
    # Metadados de programas que não seguem o contrato SICONV. A origem
    # identifica a proveniência da carga; os demais campos preservam o
    # vocabulário oficial da fonte sem tentar convertê-lo em fase interna.
    origem_dado: Mapped[str | None] = mapped_column(String)
    fonte_dado_id: Mapped[int | None] = mapped_column(
        ForeignKey("fonte_dado.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    tipologia: Mapped[str | None] = mapped_column(String(3))
    investimento_aquisicao: Mapped[float | None] = mapped_column(Numeric(16, 2))
    situacao_programa: Mapped[str | None] = mapped_column(String)
    natureza_servico: Mapped[str | None] = mapped_column(String)
    # Deliberadamente SEM valor_global/valor_repasse/valor_contrapartida/situacao
    # aqui (decisao do usuario, 2026-09-03): esses campos JA existem em API
    # (Portal da Transparencia /convenios/numero) -- guardar uma copia
    # congelada no banco arriscaria ficar desatualizado (ex.: convenio muda
    # de situacao, valor sofre aditivo). app/routers/monitoramento.py busca
    # esses 2 campos AO VIVO via `app.pipeline.portal_transparencia` toda vez
    # que a timeline e exibida -- esta tabela so guarda o que NENHUMA API
    # publica tem (dado de gestao interna).
    tecnico_titular: Mapped[str | None] = mapped_column(String)
    tecnico_suplente: Mapped[str | None] = mapped_column(String)
    nivel_monitoramento: Mapped[str | None] = mapped_column(String)
    # Ate 2026-09-19 existia tambem uma coluna `finalidade` (vocabulario
    # livre: "Ampliação"/"Substituição"/...) tratada como conceito
    # separado de `tipologia`. Plan Mode monitoramento-evolucao 2026-09-19
    # (decisao do usuario: "É a mesma tipologia, use para todos") unificou
    # os dois -- `tipologia` (dicionario fechado acima) passa a valer pra
    # todo tipo_contratacao, nao so PERSUS; `finalidade` foi migrada pra
    # cá (Substituição->EO, Ampliação/Ampliação(cobalto)->A) e removida.
    modalidade_onco: Mapped[str | None] = mapped_column(String)
    # Responsavel tecnico da execucao NA INSTITUICAO/convenente (colunas 42-43
    # da planilha) -- achado 2026-09-09, DIFERENTE de tecnico_titular/suplente
    # acima (que sao da NOSSA equipe DECAN/FNS). Opcional de proposito, sem
    # exigir preenchimento (pedido do usuario: "pode incluir o campo pro
    # contato mas sem obrigacao de preenchimento").
    responsavel_execucao_nome: Mapped[str | None] = mapped_column(String)
    responsavel_execucao_contato: Mapped[str | None] = mapped_column(String)
    # Situacao da PRESTACAO DE CONTAS (SICONV LEGADO, ex. "Prestação de
    # Contas Concluída") -- achado 2026-09-14: campo DIFERENTE do
    # `situacao` buscado ao vivo do Portal da Transparencia (comentario
    # acima), que e status financeiro/orcamentario do convenio ("Normal",
    # "Inadimplente"...), nao da prestacao de contas. So existe pra
    # tipo_contratacao="Convênio" (universo SICONV) -- sincronizado por
    # scripts/job_verificacao_siconv.py (dump CSV bulk, sem endpoint de
    # consulta por numero, com download fresco a cada execução, ver docstring do
    # job). NUNCA usar pra "Parceria TransfereGov" -- ver
    # situacao_parceria_transferegov abaixo, achado 2026-09-15: o
    # TransfereGov NOVO (diferente do que se pensava aqui antes) TEM
    # endpoint de consulta ao vivo por id_proposta/id_parceria (ver
    # app/pipeline/transferegov_parcerias.py) -- so o LEGADO (SICONV) que
    # so tem dump bulk.
    situacao_prestacao_contas: Mapped[str | None] = mapped_column(String)
    # Situacao da PARCERIA no TransfereGov NOVO -- achado 2026-09-15, pedido
    # do usuario: "dá pra gente fazer o mesmo monitoramento de situação dos
    # itens do transfere novo?". So existe pra
    # tipo_contratacao="Parceria TransfereGov" (nr_convenio=cd_parceria ou
    # str(id_proposta), ver PropostaCandidata). Sincronizado por
    # scripts/job_verificacao_transferegov.py -- espelha `in_situacao_parceria`
    # da API AO VIVO (valores confirmados testando o validador do filtro da
    # propria API: 'Em Elaboração'/'Em Análise'/'Em Captação'/'Aprovada'/
    # 'Em Execução'/'Rejeitada'/'Inativa'). IMPORTANTE (achado 2026-09-15,
    # testado ao vivo): NAO existe estado tipo "Concluída"/"Encerrada" aqui
    # -- nao ha conceito de "prestacao de contas" exposto nesta API (dif.
    # do SICONV legado, que tem SIT_CONVENIO com esse estagio explicito).
    # O sinal mais forte de "dinheiro executado de verdade" e a ORDEM DE
    # PAGAMENTO (guardada a parte, ver situacao_ordem_pagamento_transferegov
    # abaixo) -- a situacao da parceria pode continuar "Aprovada" mesmo
    # com ordem de pagamento ja paga.
    situacao_parceria_transferegov: Mapped[str | None] = mapped_column(String)
    # Situacao da ULTIMA ordem de pagamento vinculada a parceria (ex.
    # "Paga") -- sinal de execucao financeira de fato, separado da
    # situacao_parceria_transferegov acima por nao serem a mesma coisa (ver
    # comentario acima). None quando ainda nao ha nenhuma ordem de
    # pagamento emitida.
    situacao_ordem_pagamento_transferegov: Mapped[str | None] = mapped_column(String)
    # Split obra/equipamento (achado 2026-09-27, usuário: "acredito que
    # temos valores para obra, reforma e equipamento" na ingestão manual do
    # PERSUS) -- a aba "Obras" de `data/Controle PERSUS.xlsx` publica "R$
    # Projeto + reajuste" (obra/reforma) e "R$ Equipamento" separados, mas
    # só o TOTAL (`investimento_aquisicao`, de `Convenio.valor_global`) era
    # gravado -- o split nunca tinha sido lido por
    # `scripts/complementar_persus_monitoramento.py`. Nulo pra instrumento
    # sem essa aba (Convênio/FAF/TED, ou PERSUS sem obra casada na
    # planilha) -- nunca preenchido por soma/estimativa.
    valor_obra: Mapped[float | None] = mapped_column(Numeric(16, 2))
    valor_equipamento: Mapped[float | None] = mapped_column(Numeric(16, 2))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PagamentoObraPersus(Base):
    """Pagamento individual da OBRA (empreiteira/construtora) OU da
    FISCALIZAÇÃO do PERSUS -- achado ao vivo 2026-09-27 (usuário: "no itens
    dl e no pagamentos ao fornecedor tem info do equipamento individual" +
    pedido de ligar TODOS os dados disponíveis). Fonte: abas "Pagamentos"
    (`tipo="obra"`, casada pelo código da obra "Cod.") e "Fiscalização"
    (`tipo="fiscalizacao"`, casada por nome do convenente + UF, fuzzy
    restrito a candidato único) de `data/Controle PERSUS.xlsx`.

    Lista append-only (1 pagamento pode se repetir por obra ao longo do
    tempo) -- nunca UPDATE, só INSERT; reimport (carga controlada, não
    sincronização) deduplica por `chave_origem` antes de inserir de novo."""

    __tablename__ = "pagamento_obra_persus"
    __table_args__ = (
        UniqueConstraint("chave_origem", name="uq_pagamento_obra_persus_chave_origem"),
        Index("idx_pagamento_obra_persus_instrumento", "instrumento_id"),
        Index("idx_pagamento_obra_persus_fonte_dado", "fonte_dado_id"),
        CheckConstraint("tipo IN ('obra', 'fiscalizacao')", name="ck_pagamento_obra_persus_tipo"),
        CheckConstraint(
            "fornecedor_cnpj IS NULL OR fornecedor_cnpj ~ '^[0-9]{14}$'",
            name="ck_pagamento_obra_persus_fornecedor_cnpj_formato",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    tipo: Mapped[str] = mapped_column(String, nullable=False, server_default="obra")
    codigo_obra: Mapped[str | None] = mapped_column(String)
    nup_pagamento: Mapped[str | None] = mapped_column(String)
    fornecedor_nome: Mapped[str | None] = mapped_column(String)
    fornecedor_cnpj: Mapped[str | None] = mapped_column(
        String, comment="CNPJ do fornecedor/empreiteira (pessoa jurídica); só dígitos."
    )
    data_nota_fiscal: Mapped[date | None] = mapped_column(Date)
    data_pagamento: Mapped[date | None] = mapped_column(Date)
    valor: Mapped[float | None] = mapped_column(Numeric(16, 2))
    origem_dado: Mapped[str | None] = mapped_column(String)
    fonte_dado_id: Mapped[int | None] = mapped_column(
        ForeignKey("fonte_dado.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    # Hash determinístico da linha de origem -- evita duplicar o mesmo
    # pagamento se o script rodar de novo sobre a mesma planilha.
    chave_origem: Mapped[str] = mapped_column(String, nullable=False)
    # `Mapped[datetime | None]` (não `datetime`) -- mesmo motivo de
    # `FonteDado.criado_em`: a migration (b2c3d4e5f6a7) não marcou NOT
    # NULL explícito, modelo precisa bater com o schema real aplicado.
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=func.now())


class InstrumentoResponsavel(Base):
    """Vínculo de acesso entre colaborador e instrumento monitorado.

    `tecnico_titular`/`tecnico_suplente` permanecem como retrato textual das
    cargas históricas. Esta tabela é a fonte relacional para autorização e
    visualização por pessoa; nunca deduz identidade a partir do texto em
    tempo de requisição.
    """

    __tablename__ = "instrumento_responsavel"
    __table_args__ = (
        CheckConstraint("papel IN ('titular', 'suplente')", name="ck_instrumento_responsavel_papel"),
        UniqueConstraint("instrumento_id", "usuario_id", name="uq_instrumento_responsavel_usuario"),
        UniqueConstraint("instrumento_id", "papel", name="uq_instrumento_responsavel_papel"),
        Index("idx_instrumento_responsavel_usuario", "usuario_id", "instrumento_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    papel: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class UsuarioRegiaoMonitoramento(Base):
    """UFs que o técnico acompanha no monitoramento interno (divisão da equipe).

    Alimenta o painel individual (`/monitoramento/meu-painel`): a região do técnico é a união destas UFs,
    independente de ele ser titular de instrumentos nelas. Não concede nem restringe edição (isso é
    `instrumento_responsavel`).
    """

    __tablename__ = "usuario_regiao_monitoramento"

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("user.id", ondelete="CASCADE", onupdate="RESTRICT"), primary_key=True
    )
    uf: Mapped[str] = mapped_column(String(2), primary_key=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=func.now())


class HabilitacaoOnco(Base):
    """Habilitações em oncologia (rede CACON/UNACON) por estabelecimento e mês de referência.

    Fonte: planilha `REDE_ONCO (DADOS).xlsx`, publicada em parquet no S3 e sincronizada por
    `scripts/sincronizar_habilitacoes_onco.py`. Um instantâneo por `dt_referencia` (AAAAMM): meses
    anteriores nunca são alterados, o que guarda a habilitação vigente em cada época. Só as
    habilitações `REDEONCO_01` a `13` e o ano (`14`); aceleradores ficam no monitoramento.
    `ano_habilitacao` é o ano da ÚLTIMA alteração, não "habilitado desde".
    """

    __tablename__ = "habilitacao_onco"
    __table_args__ = (
        Index("ix_habilitacao_onco_cnes", "cnes"),
        Index("ix_habilitacao_onco_ref_uf", "dt_referencia", "uf"),
    )

    dt_referencia: Mapped[int] = mapped_column(Integer, primary_key=True)
    cnes: Mapped[str] = mapped_column(String(7), primary_key=True)
    estabelecimento: Mapped[str] = mapped_column(String(255))
    cod_ibge: Mapped[int | None] = mapped_column(Integer)
    municipio: Mapped[str | None] = mapped_column(String(120))
    uf: Mapped[str] = mapped_column(String(2))
    alta_complexidade: Mapped[bool] = mapped_column(Boolean, default=False)
    cacon: Mapped[bool] = mapped_column(Boolean, default=False)
    unacon: Mapped[bool] = mapped_column(Boolean, default=False)
    serv_radio: Mapped[bool] = mapped_column(Boolean, default=False)
    cmp_hospitalar: Mapped[bool] = mapped_column(Boolean, default=False)
    ser_hematologia: Mapped[bool] = mapped_column(Boolean, default=False)
    ser_radioterapia: Mapped[bool] = mapped_column(Boolean, default=False)
    ser_oncoped: Mapped[bool] = mapped_column(Boolean, default=False)
    ser_exclusivo_hematologia: Mapped[bool] = mapped_column(Boolean, default=False)
    ser_exclusivo_oncoped: Mapped[bool] = mapped_column(Boolean, default=False)
    sev_cacon_ped: Mapped[bool] = mapped_column(Boolean, default=False)
    ser_hospgeralcironco: Mapped[bool] = mapped_column(Boolean, default=False)
    ano_habilitacao: Mapped[int | None] = mapped_column(SmallInteger)
    carregado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=func.now())


class EventoMarco(Base):
    """Log append-only -- MESMA filosofia do ConfigDecision (nunca UPDATE):
    corrigir um marco e lancar um evento novo, nunca editar um existente.
    "Estado atual" de um instrumento e sempre DERIVADO na aplicacao (o
    evento ATIVO mais recente de cada marco; a fase geral atual = marco de
    grupo=fase_geral com maior `ordem` que tenha evento ativo com
    data_ocorrencia preenchida) -- nao existe coluna de status mutavel
    em `instrumento_equipamento` de proposito, pra nao correr o risco de
    status e historico saírem de sincronia (mesma razao documentada no
    ConfigDecision).

    Plan Mode monitoramento-evolucao 2026-09-19 (decisao do usuario: manter
    append-only em vez de UPDATE mutavel) formalizou "editar"/"excluir"
    dentro dessa mesma filosofia -- nunca sobrescreve uma linha:
    - "Editar" = lancar um evento novo corrigido e apontar o antigo pra ele
      via `substituido_por_id`. O antigo nunca some, so deixa de ser o
      vigente.
    - "Excluir" = marcar `deletado_em`/`deletado_por_id`/`motivo_exclusao`,
      sem DELETE fisico.
    - Evento ATIVO/vigente = `substituido_por_id IS NULL AND deletado_em
      IS NULL`. So eventos ativos entram no calculo de fase/timeline.
    """

    __tablename__ = "evento_marco"
    __table_args__ = (
        Index("idx_evento_marco_instrumento_marco", "instrumento_id", "marco_id", "created_at"),
        Index(
            "idx_evento_marco_ativo",
            "instrumento_id",
            "marco_id",
            postgresql_where=text("substituido_por_id IS NULL AND deletado_em IS NULL"),
        ),
        # Existe também o índice único parcial `uq_evento_marco_fase_geral_ativo` (migration
        # c7d8e9f0a1b2): um único evento ativo por (instrumento, marco) quando o marco é de fase geral.
        # Fica fora do modelo porque o predicado lista os ids dos marcos de fase geral, lidos do catálogo.
        # Cronograma físico e regulatório podem repetir (um evento por equipamento ou por entrega).
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    marco_id: Mapped[int] = mapped_column(
        ForeignKey("marco_catalogo.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    # Obrigatorio (validado no service, nao so no banco -- FK simples nao
    # expressa "so quando marco.grupo != fase_geral") pra marco de grupo
    # fisico/regulatorio: aponta pro MarcoCatalogo (grupo=fase_geral) que
    # esse evento pertence. Nulo quando o proprio evento JA E de
    # grupo=fase_geral (nesse caso ele MESMO e a fase, nao aponta pra si).
    fase_geral_id: Mapped[int | None] = mapped_column(
        ForeignKey("marco_catalogo.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    data_ocorrencia: Mapped[date | None] = mapped_column(Date)
    data_prevista: Mapped[date | None] = mapped_column(Date)
    # So usado em marco de grupo=regulatorio -- vocabulario da propria ANSN/
    # planilha (NI, NA, Em analise, Em diligencia, Deferido, Indeferido), sem
    # enum de proposito: e terminologia externa, pode ganhar variante nova
    # sem exigir migration (mesmo raciocinio do `legal_nature` em
    # EquipmentOfferRow).
    status_regulatorio: Mapped[str | None] = mapped_column(String)
    # Numero de matricula/licenca/processo (ex. matricula ANSN "16981") --
    # achado 2026-09-09: esse numero estava sendo gravado dentro de
    # `status_regulatorio` no seed (gambiarra, ver seed_monitoramento.py e a
    # migration que corrige o dado ja gravado). `status_regulatorio` fica so
    # pro vocabulario de status; numero de documento tem coluna propria.
    numero_documento: Mapped[str | None] = mapped_column(String)
    # Validade da licenca/matricula (licenca de operacao ANSN normalmente
    # tem prazo e precisa renovacao) -- usada pro alerta de vencimento na
    # pagina de monitoramento, nao so registro passivo.
    data_validade: Mapped[date | None] = mapped_column(Date)
    observacao: Mapped[str | None] = mapped_column(String)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Ciclo de vida (Plan Mode 2026-09-19) -- ver docstring da classe.
    atualizado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    substituido_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("evento_marco.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(String)


class AcaoMonitoramento(Base):
    """Tarefa/pendencia da equipe -- DIFERENTE de EventoMarco de proposito
    (achado 2026-09-09, pedido do usuario: "as ações ficaria bom separado
    dos eventos"). EventoMarco e historico fechado contra um catalogo FIXO
    de marcos (fase/cronograma/regulatorio), sempre um registro do que JA
    aconteceu. AcaoMonitoramento e texto livre, sem taxonomia fixa, com
    ESTADO (pendente/concluida) e data de vencimento -- e o que alimenta
    "dividas em acoes por data" na pagina de overview.

    `data_conclusao` continua o UNICO campo pensado pra UPDATE direto
    (marcar concluida). Descricao/data_prevista/responsavel continuam
    imutaveis DEPOIS de criados -- "editar" (Plan Mode monitoramento-
    evolucao 2026-09-19, mesma decisao de EventoMarco: manter append-only)
    cria uma acao nova corrigida e aponta a antiga pra ela via
    `substituido_por_id`; "excluir" marca `deletado_em`/`deletado_por_id`/
    `motivo_exclusao`, sem DELETE fisico. Acao ATIVA/vigente =
    `substituido_por_id IS NULL AND deletado_em IS NULL`."""

    __tablename__ = "acao_monitoramento"
    __table_args__ = (Index("idx_acao_monitoramento_instrumento", "instrumento_id", "data_prevista"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    descricao: Mapped[str] = mapped_column(String, nullable=False)
    data_prevista: Mapped[date | None] = mapped_column(Date)
    # NULL = pendente. Preenchida quando a acao e marcada como concluida
    # (unico UPDATE que esta tabela permite de proposito).
    data_conclusao: Mapped[date | None] = mapped_column(Date)
    # Texto livre legado (dado historico anterior a 2026-09-19, mantido pra
    # nao perder registro antigo). Escrita nova usa `responsavel_id`; leitura
    # cai pra este texto quando `responsavel_id` for nulo.
    responsavel: Mapped[str | None] = mapped_column(String)
    responsavel_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    # Quem CRIOU a acao (marcador de responsavel pedido no Plan Mode
    # 2026-09-19) -- diferente de `responsavel_id` acima, que e quem deve
    # EXECUTAR a acao. Nunca confiar em autor vindo do cliente -- preenchido
    # pelo service a partir do usuario autenticado.
    criado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Ciclo de vida (Plan Mode 2026-09-19) -- ver docstring da classe.
    atualizado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    substituido_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("acao_monitoramento.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(String)


# ----------------------------------------------------------------------------
# 9. Radar de Convenios -- descoberta automatica de proposta nova
# (TransfereGov novo, escopada aos 8 programas-alvo) + notificacao. Fluxo
# completo em docs/arquitetura/fluxo_requisicao.md, schema em
# docs/database/modelo_er.md. Decisao 2026-09-15: nao compara contra
# nr_convenio/cnpj do SICONV legado (universos disjuntos, ver docstring de
# PropostaCandidata.id_proposta) -- SICONV legado so alimenta
# instrumento_equipamento.situacao_prestacao_contas via job de verificacao,
# sem tabela propria (nao ha "candidato" do lado legado, so refresh de
# convenio ja conhecido).
# ----------------------------------------------------------------------------


class PropostaCandidata(Base):
    """1 linha por proposta do TransfereGov novo encontrada pelo job de
    descoberta. Detalhe generoso de proposito
    (metas_resumo) -- a consulta não precisa reconsultar a API ao vivo, so o
    link "ver ao vivo" fica disponivel caso o dado tenha mudado desde a
    captura.

    Quando a equipe inclui a proposta no monitoramento, a interface usa
    `cd_parceria` (quando existir) ou `str(id_proposta)` como identificador
    do instrumento, sem FK física: a ligação é por essa convenção."""

    __tablename__ = "proposta_candidata"
    __table_args__ = (
        Index("idx_proposta_candidata_cnes", "cnes"),
        Index("idx_proposta_municipio_normalizado", "municipio_normalizado"),
        UniqueConstraint("id_proposta", name="uq_proposta_candidata_id_proposta"),
        CheckConstraint(
            "cnpj_ente_recebedor ~ '^[0-9]{14}$'",
            name="ck_proposta_candidata_cnpj_ente_recebedor_formato",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    # Chave de dedup do job de descoberta -- id_proposta e do TransfereGov
    # novo, NUNCA comparado contra nr_convenio do SICONV legado: uma
    # proposta nova de verdade nunca vai estar no legado (sistemas de eras
    # diferentes, sem campo em comum), comparar contra o legado so gera
    # falso-negativo (achado 2026-09-15, corrigindo desenho anterior).
    id_proposta: Mapped[int] = mapped_column(BigInteger, nullable=False)
    cnpj_ente_recebedor: Mapped[str] = mapped_column(
        String, nullable=False, comment="CNPJ do ente recebedor (pessoa jurídica); só dígitos."
    )
    nm_proponente: Mapped[str] = mapped_column(String, nullable=False)
    municipio: Mapped[str | None] = mapped_column(String)
    municipio_normalizado: Mapped[str | None] = mapped_column(String)
    uf: Mapped[str | None] = mapped_column(String(2))
    ds_objeto: Mapped[str] = mapped_column(String, nullable=False)
    nm_programa: Mapped[str] = mapped_column(String, nullable=False)
    id_programa: Mapped[int] = mapped_column(BigInteger, nullable=False)
    # 1 dos 8 COMPONENTES_ALVO (levantamento_convenios_oncologia.py) --
    # sempre preenchido, e o proprio job de descoberta que filtra por
    # id_programa desses 8, nao ha candidato fora do escopo.
    componente_batido: Mapped[str] = mapped_column(String, nullable=False)
    # Casamento contra EQUIPAMENTOS_ALVO (mesmo padrao de
    # frontend/src/lib/equipamento-tags.ts / PADROES_EQUIPAMENTO do
    # levantamento) -- null quando o objeto/item nao bate com nenhum
    # equipamento do roll prioritario (ainda assim vira candidato, o
    # criterio de escopo e o componente, equipamento e informativo extra
    # pedido pelo usuario 2026-09-15).
    equipamento_detectado: Mapped[str | None] = mapped_column(String)
    vl_global_proposta: Mapped[float | None] = mapped_column(Numeric)
    situacao_proposta: Mapped[str | None] = mapped_column(String)
    data_proposta: Mapped[date | None] = mapped_column(Date)
    # meta_proposta/item_proposta capturados no momento da descoberta --
    # estrutura crua da API (Any), sem schema fixo de proposito (o "detalhe
    # completo da fonte é mostrado como veio, nao
    # remapeado campo a campo).
    metas_resumo: Mapped[dict | None] = mapped_column(JSONB)
    # Ja virou `parceria` formalizada na API (proposta -> parceria) no
    # momento da descoberta -- contexto extra de consulta.
    tem_parceria: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    # `cd_parceria` (ex. 202500044035) -- codigo formal da parceria, mais
    # proximo do que seria um "NR_CONVENIO" do sistema novo (ano+sequencia,
    # publicado) do que `id_proposta` (ID interno, so serve de surrogate
    # ate a parceria existir). Preenchido so quando `tem_parceria=true` e a
    # API `/parceria?id_proposta=` devolve pelo menos 1 registro (job de
    # descoberta busca 1x por proposta). Achado 2026-09-15, pedido do
    # usuario ("vamos usar cd_parceria apenas quando existir"). A inclusão
    # explícita no monitoramento o usa como nr_convenio preferencial.
    cd_parceria: Mapped[str | None] = mapped_column(String)
    # CNES -- achado 2026-09-16, pedido do usuário: "vincular um CNES a
    # todos os instrumentos e propostas". Extraído do texto de
    # `metas_resumo` (`nm_etapa` frequentemente embute "... - CNES
    # 0019445", direto da API oficial -- ver job_descoberta_transferegov.py)
    # no momento da descoberta; quando uma proposta tem MAIS de 1 CNES
    # embutido (financia mais de 1 estabelecimento), fica o da etapa com o
    # item de maior valor (mesmo critério de `equipamentoPrincipal()` no
    # front) -- nunca uma lista, sempre 1 único (pedido do usuário: "preciso
    # um cnes único"). None quando a proposta não tem etapa com CNES
    # identificável no texto. Somente leitura na proposta; correções ocorrem
    # no instrumento monitorado após a inclusão explícita.
    cnes: Mapped[str | None] = mapped_column(
        String(7),
        ForeignKey("cnes_estabelecimento.cnes", ondelete="SET NULL", onupdate="RESTRICT"),
    )
    status: Mapped[PropostaCandidataStatus] = mapped_column(
        PgEnum(PropostaCandidataStatus, name="proposta_candidata_status", native_enum=True),
        nullable=False,
        server_default=PropostaCandidataStatus.pendente.value,
    )
    revisado_por: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    revisado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class EvidenciaTransfereGov(Base):
    """Nó auditável da árvore relacional capturada do TransfereGov.

    ``metas_resumo`` continua temporariamente como adaptador de leitura para
    não quebrar o detalhe já publicado. Esta tabela é a fonte relacional da
    evidência: cada nó tem tipo, chave estável e caminho do pai consultáveis
    sem percorrer JSONB. O payload permanece íntegro como prova da resposta
    oficial, não como contrato de domínio.
    """

    __tablename__ = "evidencia_transferegov"
    __table_args__ = (
        UniqueConstraint(
            "proposta_candidata_id",
            "caminho",
            name="uq_evidencia_transferegov_proposta_caminho",
        ),
        Index("idx_evidencia_transferegov_proposta_tipo", "proposta_candidata_id", "tipo_recurso"),
        Index("idx_evidencia_transferegov_chave", "tipo_recurso", "chave_externa"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    proposta_candidata_id: Mapped[int] = mapped_column(
        ForeignKey("proposta_candidata.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    tipo_recurso: Mapped[str] = mapped_column(String, nullable=False)
    chave_externa: Mapped[str] = mapped_column(String, nullable=False)
    caminho: Mapped[str] = mapped_column(String, nullable=False)
    caminho_pai: Mapped[str | None] = mapped_column(String)
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    hash_conteudo: Mapped[str] = mapped_column(String(64), nullable=False)
    capturado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class EquipamentoCatalogo(Base):
    """Dicionário canônico dos equipamentos acompanhados pelo SISGEO."""

    __tablename__ = "equipamento_catalogo"
    __table_args__ = (
        UniqueConstraint("codigo", name="uq_equipamento_catalogo_codigo"),
        UniqueConstraint("nome", name="uq_equipamento_catalogo_nome"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    codigo: Mapped[str] = mapped_column(String, nullable=False)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    prioritario: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    # Famílias cujo item é acompanhado por unidade física (marca, modelo, série) na entrega.
    controle_por_unidade: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    # Famílias cujo equipamento precisa de licença da ANSN (radioterapia, medicina nuclear).
    exige_licenca: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    nome_oficial: Mapped[str | None] = mapped_column(String)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class RenemItem(Base):
    """Item da RENEM (Relação Nacional de Equipamentos e Materiais Permanentes, FNS).

    Uma linha por (código, versão da lista); novas edições entram como nova versão, sem
    apagar a anterior. `catalogo_id` liga o item à família do catálogo quando ela é acompanhada.
    """

    __tablename__ = "renem_item"
    __table_args__ = (
        UniqueConstraint("codigo_item", "versao_lista", name="uq_renem_item_codigo_versao"),
        CheckConstraint("codigo_item ~ '^[0-9]{6}$'", name="ck_renem_item_codigo"),
        Index("idx_renem_item_catalogo", "catalogo_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    codigo_item: Mapped[str] = mapped_column(String(6), nullable=False)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    definicao: Mapped[str | None] = mapped_column(Text)
    classificacao: Mapped[str | None] = mapped_column(String)
    valor_sugerido: Mapped[float | None] = mapped_column(Numeric(16, 4))
    item_dolarizado: Mapped[bool | None] = mapped_column(Boolean)
    versao_lista: Mapped[str] = mapped_column(String, nullable=False)
    catalogo_id: Mapped[int | None] = mapped_column(
        ForeignKey("equipamento_catalogo.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class CodigoItemLegado(Base):
    """Código que aparece nos dados mas não consta da RENEM vigente (ou ainda não consta).

    `origem`: `dados` (visto nos itens do SICONV) ou `usuario` (informado pela equipe, por
    exemplo o 012005, Sistema Cirúrgico Robótico, ausente da lista de março de 2026).
    """

    __tablename__ = "codigo_item_legado"
    __table_args__ = (
        UniqueConstraint("codigo_item", name="uq_codigo_item_legado_codigo"),
        CheckConstraint("codigo_item ~ '^[0-9]{6}$'", name="ck_codigo_item_legado_codigo"),
        CheckConstraint("origem IN ('dados', 'usuario')", name="ck_codigo_item_legado_origem"),
        Index("idx_codigo_item_legado_catalogo", "catalogo_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    codigo_item: Mapped[str] = mapped_column(String(6), nullable=False)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    catalogo_id: Mapped[int] = mapped_column(
        ForeignKey("equipamento_catalogo.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    origem: Mapped[str] = mapped_column(String, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class DecisaoClassificacaoItem(Base):
    """Decisão de classificação de um item do plano de aplicação (append-only).

    A linha vigente é a que tem `substituida_por_id IS NULL`. Corrigir uma decisão cria outra
    linha e aponta a antiga para ela; nunca há UPDATE do conteúdo nem DELETE. `status=pendente`
    é a fila de revisão: o motor não tinha certeza ou a equipe pediu verificação.
    """

    __tablename__ = "decisao_classificacao_item"
    __table_args__ = (
        CheckConstraint(
            "tipo_lancamento IN ('aquisicao','rendimento_aplicacao','acessorio_insumo','multiplo','nao_equipamento')",
            name="ck_decisao_class_item_tipo",
        ),
        CheckConstraint("codigo_item IS NULL OR codigo_item ~ '^[0-9]{6}$'", name="ck_decisao_class_item_codigo"),
        CheckConstraint("origem IN ('motor','revisao_equipe','tecnico')", name="ck_decisao_class_item_origem"),
        CheckConstraint("status IN ('aplicada','pendente')", name="ck_decisao_class_item_status"),
        Index("idx_decisao_class_item_convenio", "convenio_numero"),
        Index(
            "uq_decisao_class_item_vigente",
            "convenio_numero",
            "chave_item",
            unique=True,
            postgresql_where=text("substituida_por_id IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    convenio_numero: Mapped[str] = mapped_column(String, nullable=False)
    # ID_ITEM_PAD do SICONV; para carga manual (sem ID), hash do texto normalizado do item.
    chave_item: Mapped[str] = mapped_column(String, nullable=False)
    tipo_lancamento: Mapped[str] = mapped_column(String, nullable=False)
    codigo_item: Mapped[str | None] = mapped_column(String(6))
    conta_unidade: Mapped[bool | None] = mapped_column(Boolean)
    origem: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False, server_default="aplicada")
    observacao: Mapped[str | None] = mapped_column(Text)
    substituida_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("decisao_classificacao_item.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ItemPlano(Base):
    """Item planejado do instrumento (projeção da fonte), base do controle por unidade.

    A recaptura nunca toca nas unidades: item removido na fonte vira `ativo=false`.
    """

    __tablename__ = "item_plano"
    __table_args__ = (
        UniqueConstraint("origem", "id_origem", name="uq_item_plano_origem"),
        CheckConstraint("origem IN ('siconv','transferegov','manual')", name="ck_item_plano_origem"),
        CheckConstraint("codigo_item IS NULL OR codigo_item ~ '^[0-9]{6}$'", name="ck_item_plano_codigo"),
        CheckConstraint(
            "codigo_fonte IS NULL OR codigo_fonte IN "
            "('descricao','nome_renem','regra_da_equipe','definido_pela_equipe')",
            name="ck_item_plano_codigo_fonte",
        ),
        CheckConstraint("quantidade_planejada IS NULL OR quantidade_planejada >= 1", name="ck_item_plano_quantidade"),
        CheckConstraint(
            "tipo_lancamento IN ('aquisicao','rendimento_aplicacao','acessorio_insumo','multiplo','nao_equipamento')",
            name="ck_item_plano_tipo_lancamento",
        ),
        CheckConstraint(
            "situacao_classificacao IN ('aplicada','pendente')", name="ck_item_plano_situacao_classificacao"
        ),
        Index("idx_item_plano_principal", "item_principal_id"),
        Index(
            "idx_item_plano_pendente",
            "id",
            postgresql_where=text("situacao_classificacao = 'pendente'"),
        ),
        Index("idx_item_plano_instrumento", "instrumento_id"),
        Index("idx_item_plano_convenio", "convenio_id"),
        Index("idx_item_plano_catalogo", "catalogo_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    convenio_id: Mapped[int] = mapped_column(
        ForeignKey("convenio.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    instrumento_id: Mapped[int | None] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    origem: Mapped[str] = mapped_column(String, nullable=False)
    id_origem: Mapped[str] = mapped_column(String, nullable=False)
    codigo_item: Mapped[str | None] = mapped_column(String(6))
    codigo_fonte: Mapped[str | None] = mapped_column(String)
    descricao: Mapped[str] = mapped_column(Text, nullable=False)
    catalogo_id: Mapped[int | None] = mapped_column(
        ForeignKey("equipamento_catalogo.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    controla_unidade: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    quantidade_planejada: Mapped[int | None] = mapped_column(Integer)
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    # Rendimento da aplicação não soma unidade e aponta para o item principal do mesmo convênio.
    tipo_lancamento: Mapped[str] = mapped_column(String, nullable=False, server_default="aquisicao")
    situacao_classificacao: Mapped[str] = mapped_column(String, nullable=False, server_default="aplicada")
    motivo_classificacao: Mapped[str | None] = mapped_column(Text)
    valor_total: Mapped[float | None] = mapped_column(Numeric(16, 2))
    item_principal_id: Mapped[int | None] = mapped_column(
        ForeignKey("item_plano.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    removido_na_fonte_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    hash_conteudo: Mapped[str | None] = mapped_column(String)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class EntregaEquipamento(Base):
    """Ato de entrega ligado ao evento `cronograma_entrega` (append-only, como `EventoMarco`)."""

    __tablename__ = "entrega_equipamento"
    __table_args__ = (
        UniqueConstraint("chave_idempotencia", name="uq_entrega_equipamento_idempotencia"),
        Index("idx_entrega_equipamento_instrumento", "instrumento_id"),
        Index("idx_entrega_equipamento_evento", "evento_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    evento_id: Mapped[int | None] = mapped_column(
        ForeignKey("evento_marco.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    data_ocorrencia: Mapped[date] = mapped_column(Date, nullable=False)
    observacao: Mapped[str | None] = mapped_column(Text)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    chave_idempotencia: Mapped[str] = mapped_column(String, nullable=False)
    substituido_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("entrega_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class RepasseInstrumento(Base):
    """Confirmação de repasse do instrumento, integral ou parcial (append-only).

    `origem=fonte` vem do desembolso do SICONV; `origem=manual` é confirmação do técnico
    (PERSUS, FAF e TED não têm fonte de desembolso). Ativo = sem substituição nem exclusão.
    """

    __tablename__ = "repasse_instrumento"
    __table_args__ = (
        CheckConstraint("tipo IN ('integral','parcial')", name="ck_repasse_instrumento_tipo"),
        CheckConstraint("origem IN ('fonte','manual')", name="ck_repasse_instrumento_origem"),
        CheckConstraint("origem <> 'manual' OR autor_id IS NOT NULL", name="ck_repasse_instrumento_manual_autor"),
        Index("idx_repasse_instrumento_instrumento", "instrumento_id"),
        Index(
            "uq_repasse_instrumento_fonte_ativo",
            "instrumento_id",
            unique=True,
            postgresql_where=text("origem = 'fonte' AND deletado_em IS NULL AND substituido_por_id IS NULL"),
        ),
        Index(
            "uq_repasse_instrumento_manual_ativo",
            "instrumento_id",
            unique=True,
            postgresql_where=text("origem = 'manual' AND deletado_em IS NULL AND substituido_por_id IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    tipo: Mapped[str] = mapped_column(String, nullable=False)
    origem: Mapped[str] = mapped_column(String, nullable=False)
    justificativa: Mapped[str | None] = mapped_column(Text)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    substituido_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("repasse_instrumento.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class CancelamentoUnidadePlanejada(Base):
    """Cancelamento de uma unidade planejada de item ainda não entregue (append-only).

    Cada linha ativa tira uma unidade da quantidade a entregar do item; desfazer é soft delete com motivo.
    """

    __tablename__ = "cancelamento_unidade_planejada"
    __table_args__ = (
        CheckConstraint("length(btrim(motivo)) > 0", name="ck_cancelamento_unidade_motivo"),
        Index("idx_cancelamento_unidade_item", "item_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    item_id: Mapped[int] = mapped_column(
        ForeignKey("item_plano.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    motivo: Mapped[str] = mapped_column(Text, nullable=False)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ConclusaoInstrumento(Base):
    """Conclusão do acompanhamento confirmada pela equipe (append-only, uma ativa por instrumento).

    `resultado` é calculado pelo Service a partir das entregas e gravado no ato (integral, parcial ou
    sem_entregas). Reabrir é soft delete com motivo, e uma nova conclusão pode ser registrada depois.
    As datas de inauguração e de previsão são opcionais em todos os casos.
    """

    __tablename__ = "conclusao_instrumento"
    __table_args__ = (
        CheckConstraint(
            "resultado IN ('integral', 'parcial', 'sem_entregas')", name="ck_conclusao_instrumento_resultado"
        ),
        CheckConstraint(
            "resultado = 'integral' OR length(btrim(coalesce(justificativa, ''))) > 0",
            name="ck_conclusao_instrumento_justificativa",
        ),
        Index(
            "uq_conclusao_instrumento_ativa",
            "instrumento_id",
            unique=True,
            postgresql_where=text("deletado_em IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    resultado: Mapped[str] = mapped_column(String, nullable=False)
    data_conclusao: Mapped[date] = mapped_column(Date, nullable=False)
    justificativa: Mapped[str | None] = mapped_column(Text)
    data_inauguracao: Mapped[date | None] = mapped_column(Date)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


TIPOS_DOCUMENTO = ("nota_fiscal", "ordem_servico", "trp", "trd", "cnen_scra", "cnen_licenca")


class DocumentoInstrumento(Base):
    """Documento do instrumento (NF, OS, TRP, TRD, SCRA e licença de operação da ANSN), append-only.

    Independente da fase: registrar um documento nunca muda a fase. Pode haver vários do mesmo tipo.
    "Editar" cria linha nova e aponta a antiga por `substituido_por_id`; "excluir" é soft delete com motivo.
    Ativo = `substituido_por_id IS NULL AND deletado_em IS NULL`. `origem_evento_id` marca o evento de marco
    antigo do qual o documento foi migrado (idempotência do script de migração).
    """

    __tablename__ = "documento_instrumento"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('nota_fiscal', 'ordem_servico', 'trp', 'trd', 'cnen_scra', 'cnen_licenca')",
            name="ck_documento_instrumento_tipo",
        ),
        Index("idx_documento_instrumento_instrumento", "instrumento_id", "tipo"),
        Index(
            "uq_documento_instrumento_origem_evento",
            "origem_evento_id",
            unique=True,
            postgresql_where=text("origem_evento_id IS NOT NULL AND deletado_em IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    tipo: Mapped[str] = mapped_column(String, nullable=False)
    numero: Mapped[str | None] = mapped_column(String)
    data_documento: Mapped[date] = mapped_column(Date, nullable=False)
    # Só nos documentos da ANSN: vocabulário externo (Em análise, Em diligência, Deferido, Indeferido).
    status: Mapped[str | None] = mapped_column(String)
    # Só na licença de operação.
    data_validade: Mapped[date | None] = mapped_column(Date)
    observacao: Mapped[str | None] = mapped_column(String)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    origem_evento_id: Mapped[int | None] = mapped_column(
        ForeignKey("evento_marco.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    substituido_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("documento_instrumento.id", ondelete="SET NULL", onupdate="RESTRICT")
    )
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(String)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class InstalacaoAnsn(Base):
    """Instalação radiativa da base aberta da ANSN/CNEN (matrícula). Fonte oficial da validade da licença de operação.

    A fonte não traz CNPJ, CNES, ato nem equipamento: o vínculo com o estabelecimento é decisão da equipe
    (`VinculoLicencaEstabelecimento`). Suspensa não informa validade. `consultado_em` é a data da última carga em que a
    matrícula apareceu; matrícula que some da carga seguinte não é dada como vencida (não há base pública de vencidas).
    """

    __tablename__ = "instalacao_ansn"
    __table_args__ = (
        CheckConstraint("status IN ('valida', 'suspensa')", name="ck_instalacao_ansn_status"),
        Index("idx_instalacao_ansn_area", "area_atuacao"),
    )

    matricula: Mapped[str] = mapped_column(String, primary_key=True)
    designacao: Mapped[str] = mapped_column(String, nullable=False)
    cidade: Mapped[str | None] = mapped_column(String)
    uf: Mapped[str | None] = mapped_column(String(2))
    area_atuacao: Mapped[str | None] = mapped_column(String)
    setor_atuacao: Mapped[str | None] = mapped_column(String)
    status: Mapped[str] = mapped_column(String, nullable=False)
    validade: Mapped[date | None] = mapped_column(Date)
    consultado_em: Mapped[date] = mapped_column(Date, nullable=False)
    primeira_consulta_em: Mapped[date] = mapped_column(Date, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class VinculoLicencaEstabelecimento(Base):
    """Vínculo entre um estabelecimento (CNES) e uma matrícula da ANSN (append-only, soft delete com motivo).

    `matricula` é texto sem FK de propósito: a matrícula informada pela equipe pode não constar na carga (licença vencida).
    Ativo = `deletado_em IS NULL`; único por (cnes, matrícula) entre os ativos.
    """

    __tablename__ = "vinculo_licenca_estabelecimento"
    __table_args__ = (
        Index("idx_vinculo_licenca_cnes", "cnes"),
        Index(
            "uq_vinculo_licenca_ativo",
            "cnes",
            "matricula",
            unique=True,
            postgresql_where=text("deletado_em IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    cnes: Mapped[str] = mapped_column(
        ForeignKey("cnes_estabelecimento.cnes", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    matricula: Mapped[str] = mapped_column(String, nullable=False)
    origem: Mapped[str] = mapped_column(String, nullable=False, server_default=text("'carga'"))
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="SET NULL", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(String)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PrevisaoEntregaItem(Base):
    """Previsão de entrega de um item do plano (append-only, uma ativa por item).

    Alterar cria nova linha e aponta a antiga por `substituido_por_id`; remover é soft delete com motivo.
    Ativa = `substituido_por_id IS NULL AND deletado_em IS NULL`.
    """

    __tablename__ = "previsao_entrega_item"
    __table_args__ = (
        Index("idx_previsao_entrega_item", "item_id"),
        Index(
            "uq_previsao_entrega_item_ativa",
            "item_id",
            unique=True,
            postgresql_where=text("substituido_por_id IS NULL AND deletado_em IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    item_id: Mapped[int] = mapped_column(
        ForeignKey("item_plano.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    data_prevista: Mapped[date] = mapped_column(Date, nullable=False)
    autor_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    substituido_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("previsao_entrega_item.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    deletado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletado_por_id: Mapped[int | None] = mapped_column(ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT"))
    motivo_exclusao: Mapped[str | None] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UnidadeEquipamento(Base):
    """Unidade física entregue: marca, modelo, número de série e vida útil. Nasce na entrega."""

    __tablename__ = "unidade_equipamento"
    __table_args__ = (
        UniqueConstraint("item_id", "ordem", name="uq_unidade_equipamento_ordem"),
        CheckConstraint("vida_util_anos IS NULL OR vida_util_anos >= 0", name="ck_unidade_equipamento_vida_util"),
        Index(
            "uq_unidade_equipamento_serie",
            "item_id",
            "numero_serie",
            unique=True,
            postgresql_where=text("numero_serie IS NOT NULL"),
        ),
        Index("idx_unidade_equipamento_entrega", "entrega_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    entrega_id: Mapped[int] = mapped_column(
        ForeignKey("entrega_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    item_id: Mapped[int] = mapped_column(
        ForeignKey("item_plano.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    ordem: Mapped[int] = mapped_column(Integer, nullable=False)
    marca: Mapped[str | None] = mapped_column(String)
    modelo: Mapped[str | None] = mapped_column(String)
    numero_serie: Mapped[str | None] = mapped_column(String)
    vida_util_anos: Mapped[int | None] = mapped_column(Integer)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class EntregaLegadaRevisao(Base):
    """Entrega antiga sem vínculo inequívoco a um item: espera revisão da equipe."""

    __tablename__ = "entrega_legada_revisao"
    __table_args__ = (
        UniqueConstraint("evento_id", name="uq_entrega_legada_revisao_evento"),
        CheckConstraint(
            "motivo IN ('varios_itens','sem_item_controlado','varias_entregas','quantidade_desconhecida')",
            name="ck_entrega_legada_revisao_motivo",
        ),
        CheckConstraint("situacao IN ('pendente','resolvida')", name="ck_entrega_legada_revisao_situacao"),
        Index("idx_entrega_legada_revisao_instrumento", "instrumento_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    instrumento_id: Mapped[int] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    evento_id: Mapped[int] = mapped_column(
        ForeignKey("evento_marco.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    motivo: Mapped[str] = mapped_column(String, nullable=False)
    situacao: Mapped[str] = mapped_column(String, nullable=False, server_default="pendente")
    resolvida_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolvida_por_id: Mapped[int | None] = mapped_column(
        ForeignKey("user.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    entrega_id: Mapped[int | None] = mapped_column(
        ForeignKey("entrega_equipamento.id", ondelete="RESTRICT", onupdate="RESTRICT")
    )
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class EquipamentoMarcador(Base):
    """Evidência de equipamento ligada a exatamente uma entidade de origem.

    Substitui decisões operacionais tomadas por arrays/JSONB e preserva a
    distinção entre aquisição, modernização, equipamento existente e menção.
    """

    __tablename__ = "equipamento_marcador"
    __table_args__ = (
        CheckConstraint(
            "((convenio_id IS NOT NULL)::int + (proposta_candidata_id IS NOT NULL)::int + "
            "(instrumento_equipamento_id IS NOT NULL)::int) = 1",
            name="ck_equipamento_marcador_uma_origem",
        ),
        CheckConstraint(
            "tipo_evidencia IN ('item_orcamentario', 'meta', 'objeto', 'planilha', 'programa', 'legado')",
            name="ck_equipamento_marcador_tipo_evidencia",
        ),
        CheckConstraint(
            "relacao IN ('aquisicao', 'modernizacao', 'existente', 'mencao')",
            name="ck_equipamento_marcador_relacao",
        ),
        CheckConstraint("confianca >= 0 AND confianca <= 100", name="ck_equipamento_marcador_confianca"),
        Index("idx_equipamento_marcador_catalogo", "equipamento_catalogo_id"),
        Index("idx_equipamento_marcador_convenio", "convenio_id"),
        Index("idx_equipamento_marcador_proposta", "proposta_candidata_id"),
        Index("idx_equipamento_marcador_instrumento", "instrumento_equipamento_id"),
        Index(
            "uq_equipamento_marcador_convenio",
            "convenio_id",
            "equipamento_catalogo_id",
            "chave_evidencia",
            unique=True,
            postgresql_where=text("convenio_id IS NOT NULL"),
        ),
        Index(
            "uq_equipamento_marcador_proposta",
            "proposta_candidata_id",
            "equipamento_catalogo_id",
            "chave_evidencia",
            unique=True,
            postgresql_where=text("proposta_candidata_id IS NOT NULL"),
        ),
        Index(
            "uq_equipamento_marcador_instrumento",
            "instrumento_equipamento_id",
            "equipamento_catalogo_id",
            "chave_evidencia",
            unique=True,
            postgresql_where=text("instrumento_equipamento_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    equipamento_catalogo_id: Mapped[int] = mapped_column(
        ForeignKey("equipamento_catalogo.id", ondelete="RESTRICT", onupdate="RESTRICT"), nullable=False
    )
    convenio_id: Mapped[int | None] = mapped_column(ForeignKey("convenio.id", ondelete="CASCADE", onupdate="RESTRICT"))
    proposta_candidata_id: Mapped[int | None] = mapped_column(
        ForeignKey("proposta_candidata.id", ondelete="CASCADE", onupdate="RESTRICT")
    )
    instrumento_equipamento_id: Mapped[int | None] = mapped_column(
        ForeignKey("instrumento_equipamento.id", ondelete="CASCADE", onupdate="RESTRICT")
    )
    descricao_original: Mapped[str] = mapped_column(String, nullable=False)
    tipo_evidencia: Mapped[str] = mapped_column(String, nullable=False)
    relacao: Mapped[str] = mapped_column(String, nullable=False)
    confianca: Mapped[int] = mapped_column(Integer, nullable=False)
    chave_evidencia: Mapped[str] = mapped_column(String, nullable=False)
    origem_dado: Mapped[str | None] = mapped_column(String)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class Notificacao(Base):
    """Notificações de origem externa, ação interna e inclusão no monitoramento.

    tipo=atualizacao_api nasce do job de verificacao/descoberta achando
    mudanca real (diff campo a campo, nunca so presenca/ausencia) num
    instrumento ja monitorado; tipo=edicao_manual nasce do PATCH de
    instrumento (app/services/monitoramento_eventos.py) -- SEMPRE junto de
    um app/audit.py::log_action pro mesmo evento, mas sao 2 inserts fisicos
    independentes (nao ha leitura/materializacao de audit_log aqui, a linha
    em `notificacao` e gravada direto); tipo=alerta_vigencia nasce de
    scripts/job_alerta_vigencia.py (fim de vigencia do convenio a 3 meses).
    `entidade_id` e polimorfico por `tipo` (mesmo padrao de
    AuditLog.entity_name/entity_id), sem FK fisica de proposito --
    tipo=proposta_candidata aponta pra proposta_candidata.id (proposta nova
    OU atualizada, ver scripts/job_descoberta_transferegov.py),
    atualizacao_api/edicao_manual apontam pra instrumento_equipamento.id,
    alerta_vigencia aponta pra convenio.id; inclusao_monitoramento aponta
    pra instrumento_equipamento.id e é destinada somente a gestor/admin.

    Quem VE cada notificacao e resolvido em
    app/repositories/notificacoes.py::resolver_destinatarios (materializado
    em NotificacaoDestinatario no momento do insert, nao em tempo de
    leitura) -- ver docs/planos/planmode-notificacoes-escopo-2026-09-25.md.

    `lida` (coluna abaixo) esta DEPRECATED desde o mesmo Plan Mode -- estado
    de leitura agora vive por usuario em NotificacaoDestinatario.lida, nao
    mais compartilhado por toda a equipe. Nenhum codigo novo le/escreve
    nesta coluna; mantida so pra nao quebrar migration em voo, remocao fica
    pra uma migration futura separada depois de confirmar ausencia de
    consumidor."""

    __tablename__ = "notificacao"
    __table_args__ = (
        Index("idx_notificacao_lida_created", "lida", "created_at"),
        Index(
            "uq_notificacao_chave_dedup",
            "chave_dedup",
            unique=True,
            postgresql_where=text("chave_dedup IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    tipo: Mapped[NotificacaoTipo] = mapped_column(
        PgEnum(NotificacaoTipo, name="notificacao_tipo", native_enum=True),
        nullable=False,
    )
    titulo: Mapped[str] = mapped_column(String, nullable=False)
    corpo: Mapped[str | None] = mapped_column(String)
    entidade_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    # RBAC ainda a definir (pedido do usuario: "isso sera mostrado apenas
    # pra niveis de usuario acima de tecnico") -- candidato natural e
    # UserRole (admin/colaborador/leitor) quando a hierarquia fechar, mas
    # nao e 1:1 ainda por isso fica string livre, nao FK/enum, pra nao
    # travar em cima de uma decisao pendente.
    nivel_minimo: Mapped[str | None] = mapped_column(String)
    # Evita aviso repetido do mesmo prazo (tipo:referência:data:janela); nulo nas demais notificações.
    chave_dedup: Mapped[str | None] = mapped_column(String)
    # DEPRECATED -- ver docstring da classe. Nao ler/escrever em codigo novo.
    lida: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class NotificacaoDestinatario(Base):
    """Quem VE e quem MARCOU como lida cada Notificacao -- 1 linha por
    (notificacao, usuario). Substitui Notificacao.lida (deprecated, ver
    docstring acima) como fonte de "lida", agora por usuario em vez de
    compartilhado pela equipe toda. Materializado no INSERT da notificacao
    (app/repositories/notificacoes.py::resolver_destinatarios), nao
    calculado em tempo de leitura -- ver
    docs/planos/planmode-notificacoes-escopo-2026-09-25.md pra regra
    completa de quem entra em cada tipo (titular/suplente via
    InstrumentoResponsavel + gestor/admin sempre; broadcast pra colaborador
    quando nao ha instrumento monitorado; leitor nunca entra)."""

    __tablename__ = "notificacao_destinatario"
    __table_args__ = (
        UniqueConstraint("notificacao_id", "usuario_id", name="uq_notificacao_destinatario_usuario"),
        Index("idx_notificacao_destinatario_usuario_lida", "usuario_id", "lida", "created_at"),
        Index("idx_notificacao_destinatario_usuario_arquivo", "usuario_id", "arquivada", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    notificacao_id: Mapped[int] = mapped_column(
        ForeignKey("notificacao.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("user.id", ondelete="CASCADE", onupdate="RESTRICT"), nullable=False
    )
    lida: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    lida_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    arquivada: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProducaoRelease(Base):
    """Release da API privada de produção mensal já carregada no banco. No máximo um é vigente."""

    __tablename__ = "producao_release"
    __table_args__ = (Index("uq_producao_release_vigente", "vigente", unique=True, postgresql_where=text("vigente")),)

    versao: Mapped[str] = mapped_column(String, primary_key=True)
    vigente: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    carregado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ProducaoSerie(Base):
    """Série mensal de procedimentos de um CNES numa família, por release (`frequencia` somada por competência).

    `mensal` vai de `cobertura_inicio` a `cobertura_fim`, um valor por mês; mês sem registro dentro
    da cobertura vale zero. Carregada por `scripts/sincronizar_producao.py`.
    """

    __tablename__ = "producao_serie"
    __table_args__ = (Index("ix_producao_serie_familia_cnes", "familia", "cnes"),)

    versao: Mapped[str] = mapped_column(
        ForeignKey("producao_release.versao", ondelete="CASCADE", onupdate="RESTRICT"), primary_key=True
    )
    familia: Mapped[str] = mapped_column(String, primary_key=True)
    cnes: Mapped[str] = mapped_column(String(7), primary_key=True)
    cobertura_inicio: Mapped[str] = mapped_column(String(6), nullable=False)
    cobertura_fim: Mapped[str] = mapped_column(String(6), nullable=False)
    mensal: Mapped[list[int]] = mapped_column(ARRAY(Integer), nullable=False)
