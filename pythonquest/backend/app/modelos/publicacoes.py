"""Publicações: uma atividade da biblioteca aplicada numa turma (PAINEL-PROFESSOR.md, seções 6 a 8).

Publicar é COPIAR: os itens da atividade são copiados para `itens_publicacao`. Editar a biblioteca não muda a publicação,
e editar a publicação muda só aquela turma. Cada questão tem uma `versao`, que sobe quando muda a correção; cada
"Verificar" guarda a versão em que foi corrigido (respostas antigas nunca são recorrigidas).
Datas em UTC. O status (agendada, no ar, encerrada, arquivada) é calculado comparando as datas com o relógio do servidor."""
from datetime import datetime

from sqlalchemy import JSON, ForeignKey, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.modelos.tempo import agora


class Publicacao(Base):
    __tablename__ = "publicacoes"

    id: Mapped[int] = mapped_column(primary_key=True)
    atividade_id: Mapped[int | None] = mapped_column(ForeignKey("atividades.id", ondelete="SET NULL"), index=True)
    turma_id: Mapped[int] = mapped_column(ForeignKey("turmas.id", ondelete="CASCADE"), index=True)
    professor_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    titulo: Mapped[str] = mapped_column(String(100))
    xp_padrao: Mapped[int] = mapped_column(default=100)
    estado: Mapped[str] = mapped_column(String(12), default="publicada")  # publicada | arquivada
    abre_em: Mapped[datetime]                                            # já com "agora" quando abre na hora
    fecha_em: Mapped[datetime | None]                                    # prazo (opcional)
    regras: Mapped[dict] = mapped_column(JSON, default=dict)             # tentativas, bônus, atraso... (servicos/publicacoes.py)
    arquivo_nome: Mapped[str | None] = mapped_column(String(120))        # cópia do PDF original, se a atividade veio de um
    arquivo: Mapped[bytes | None] = mapped_column(LargeBinary)
    criada_em: Mapped[datetime] = mapped_column(default=agora)


class ItemPublicacao(Base):
    __tablename__ = "itens_publicacao"
    __table_args__ = (UniqueConstraint("publicacao_id", "chave"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    publicacao_id: Mapped[int] = mapped_column(ForeignKey("publicacoes.id", ondelete="CASCADE"), index=True)
    chave: Mapped[str] = mapped_column(String(20))       # o id do item no documento da atividade
    ordem: Mapped[int]
    dados: Mapped[dict] = mapped_column(JSON)            # o item, no formato da biblioteca
    versao: Mapped[int] = mapped_column(default=1)       # sobe quando muda a correção
    escondido: Mapped[bool] = mapped_column(default=False)  # apagado depois de ter respostas: some, mas o histórico fica


class SituacaoNaPublicacao(Base):
    """Uma linha por aluno e publicação: quando viu pela primeira vez (selo "nova"), trancada, tentativas extras
    liberadas pelo professor e se viu o gabarito."""
    __tablename__ = "situacoes_publicacao"
    __table_args__ = (UniqueConstraint("publicacao_id", "aluno_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    publicacao_id: Mapped[int] = mapped_column(ForeignKey("publicacoes.id", ondelete="CASCADE"), index=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    vista_em: Mapped[datetime | None]
    trancada: Mapped[bool] = mapped_column(default=False)
    tentativas_extras: Mapped[int] = mapped_column(default=0)
    viu_gabarito: Mapped[bool] = mapped_column(default=False)


class TentativaExtra(Base):
    """Uma passada do aluno pela publicação, da primeira questão até o resumo (terminada_em)."""
    __tablename__ = "tentativas_extra"
    __table_args__ = (UniqueConstraint("publicacao_id", "aluno_id", "numero"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    publicacao_id: Mapped[int] = mapped_column(ForeignKey("publicacoes.id", ondelete="CASCADE"), index=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    numero: Mapped[int]
    iniciada_em: Mapped[datetime] = mapped_column(default=agora)
    terminada_em: Mapped[datetime | None]


class Verificacao(Base):
    """Cada "Verificar" de uma questão. Nunca é editado nem recorrigido."""
    __tablename__ = "verificacoes"

    id: Mapped[int] = mapped_column(primary_key=True)
    publicacao_id: Mapped[int] = mapped_column(ForeignKey("publicacoes.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("itens_publicacao.id", ondelete="CASCADE"), index=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    tentativa_id: Mapped[int | None] = mapped_column(ForeignKey("tentativas_extra.id", ondelete="CASCADE"), index=True)
    versao: Mapped[int]
    resposta: Mapped[str] = mapped_column(Text, default="")
    correto: Mapped[bool]
    tipo_erro: Mapped[str | None] = mapped_column(String(40))
    dicas_vistas: Mapped[int] = mapped_column(default=0)
    criado_em: Mapped[datetime] = mapped_column(default=agora)


class DicaExtraVista(Base):
    __tablename__ = "dicas_extra_vistas"
    __table_args__ = (UniqueConstraint("item_id", "aluno_id", "indice"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("itens_publicacao.id", ondelete="CASCADE"), index=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    indice: Mapped[int]
    vista_em: Mapped[datetime] = mapped_column(default=agora)


class XpDaTurma(Base):
    """Extrato do XP da turma (seção 9.5): uma linha por pagamento. Separado de `envios.xp_ganho` de propósito:
    o ranking geral, o da semana, o nível e os bytes nunca leem esta tabela.
    `chave` é "q<id do item>" para uma questão ou "bonus": o banco impede pagar a mesma coisa duas vezes."""
    __tablename__ = "extrato_xp_turma"
    __table_args__ = (UniqueConstraint("publicacao_id", "aluno_id", "chave", name="uq_xp_turma_uma_vez"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    aluno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"), index=True)
    turma_id: Mapped[int] = mapped_column(ForeignKey("turmas.id", ondelete="CASCADE"), index=True)
    publicacao_id: Mapped[int] = mapped_column(ForeignKey("publicacoes.id", ondelete="CASCADE"), index=True)
    item_id: Mapped[int | None] = mapped_column(ForeignKey("itens_publicacao.id", ondelete="SET NULL"))  # vazio no bônus
    chave: Mapped[str] = mapped_column(String(20))
    xp: Mapped[int]
    motivo: Mapped[str] = mapped_column(String(200))
    criado_em: Mapped[datetime] = mapped_column(default=agora)
