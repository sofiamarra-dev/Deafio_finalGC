"""Retenção de dados (LGPD): o que é dos alunos numa turma encerrada não fica guardado para sempre.

Depois de MESES_RETENCAO meses do encerramento, apagamos o que liga cada aluno àquela turma:
- a matrícula (o aluno some da lista da turma no painel do professor);
- as respostas das atividades da turma (verificações, tentativas, situação, dicas abertas) e o XP da turma.

Fica:
- a turma e as publicações (são do professor, que pode reaproveitar as atividades);
- a conta do aluno, a trilha e a criatura (são dele e continuam valendo; ele apaga quando quiser, pelo perfil);
- as conquistas que o professor deu (o aluno ganhou e mostra no perfil).

Roda quando o servidor liga e pode rodar pelo terminal (ou por uma automação diária no n8n):
    python -m app.servicos.retencao"""
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modelos import (DicaExtraVista, ItemPublicacao, Matricula, Publicacao, SituacaoNaPublicacao, TentativaExtra,
                         Turma, Verificacao, XpDaTurma)
from app.modelos.tempo import agora

MESES_RETENCAO = 6
DIAS_RETENCAO = 183  # ~6 meses


def dados_apagados(turma: Turma, hoje: datetime | None = None) -> bool:
    """A turma já passou do prazo: os dados dos alunos dela foram (ou serão, na próxima limpeza) apagados."""
    return turma.encerrada_em is not None and turma.encerrada_em <= (hoje or agora()) - timedelta(days=DIAS_RETENCAO)


def limpar_turmas_antigas(sessao: Session, hoje: datetime | None = None) -> list[int]:
    """Apaga os dados dos alunos das turmas encerradas há mais de 6 meses. Devolve os ids das turmas limpas.
    Pode rodar quantas vezes quiser: numa turma já limpa não há mais nada para apagar."""
    limite = (hoje or agora()) - timedelta(days=DIAS_RETENCAO)
    turmas = list(sessao.scalars(select(Turma.id).where(Turma.encerrada_em.is_not(None), Turma.encerrada_em <= limite)))
    if not turmas:
        return []
    publicacoes = select(Publicacao.id).where(Publicacao.turma_id.in_(turmas))
    itens = select(ItemPublicacao.id).where(ItemPublicacao.publicacao_id.in_(publicacoes))
    sessao.execute(delete(Verificacao).where(Verificacao.publicacao_id.in_(publicacoes)))
    sessao.execute(delete(TentativaExtra).where(TentativaExtra.publicacao_id.in_(publicacoes)))
    sessao.execute(delete(SituacaoNaPublicacao).where(SituacaoNaPublicacao.publicacao_id.in_(publicacoes)))
    sessao.execute(delete(DicaExtraVista).where(DicaExtraVista.item_id.in_(itens)))
    sessao.execute(delete(XpDaTurma).where(XpDaTurma.turma_id.in_(turmas)))
    sessao.execute(delete(Matricula).where(Matricula.turma_id.in_(turmas)))
    sessao.commit()
    return turmas


def main() -> None:
    from app.db import FabricaSessao
    with FabricaSessao() as sessao:
        limpas = limpar_turmas_antigas(sessao)
    print(f"Turmas com os dados dos alunos apagados agora: {len(limpas)}" + (f" (ids {limpas})" if limpas else ""))


if __name__ == "__main__":
    main()
