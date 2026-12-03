"""Tabelas do banco. Cada módulo importado aqui fica visível para o Alembic."""
from app.db import Base  # noqa: F401
from app.modelos.pessoas import Matricula, RecuperacaoSenha, Sessao, Turma, Usuario  # noqa: F401
from app.modelos.conteudo import Alternativa, CasoTeste, Exercicio, Modulo  # noqa: F401
from app.modelos.loja import Compra  # noqa: F401
from app.modelos.batalha import Batalha  # noqa: F401
from app.modelos.duelo import Duelo, RespostaDuelo  # noqa: F401
from app.modelos.atividades import Atividade, GeracaoIA  # noqa: F401
from app.modelos.progresso import (  # noqa: F401
    Abertura, DicaVista, Envio, ProgressoExercicio, ProgressoModulo, ResultadoTeste,
)
from app.modelos.publicacoes import (  # noqa: F401
    DicaExtraVista, ItemPublicacao, Publicacao, SituacaoNaPublicacao, TentativaExtra, Verificacao, XpDaTurma,
)
from app.modelos.conquistas_professor import ConquistaDada, ConquistaNaTurma, ConquistaProfessor  # noqa: F401
