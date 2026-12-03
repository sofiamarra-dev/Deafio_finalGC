"""O aluno responde uma publicação: "Verificar" questão por questão (PAINEL-PROFESSOR.md, seção 8).
Cada "Verificar" é corrigido pelo registro de tipos (que usa o corretor da trilha) e gravado com a versão da questão:
uma mudança de gabarito depois vale só para as próximas respostas."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.correcao.corretor import Resultado
from app.modelos import DicaExtraVista, ItemPublicacao, Publicacao, Usuario, Verificacao
from app.modelos.tempo import agora
from app.servicos.tipos_questao import tipo_de


class VerificarRecusado(ValueError):
    def __init__(self, mensagem: str, status: int = 409):
        super().__init__(mensagem)
        self.status = status


def item_da_publicacao(sessao: Session, pub: Publicacao, item_id: int) -> ItemPublicacao | None:
    item = sessao.get(ItemPublicacao, item_id)
    return item if item is not None and item.publicacao_id == pub.id and not item.escondido else None


def dicas_vistas(sessao: Session, item: ItemPublicacao, aluno_id: int) -> int:
    return sessao.scalar(select(func.count()).select_from(DicaExtraVista).where(
        DicaExtraVista.item_id == item.id, DicaExtraVista.aluno_id == aluno_id)) or 0


def resultado_para_aluno(resultado: Resultado) -> dict:
    """O que volta depois de corrigir, sem gabarito: os casos escondidos só dizem se passaram."""
    return {"correto": resultado.correto, "passados": resultado.passados, "total": resultado.total,
            "tipo_erro": resultado.tipo_erro, "mensagem": resultado.mensagem, "aviso": resultado.aviso,
            "casos": [c.__dict__ for c in resultado.casos]}


def corrigir_e_gravar(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario, resposta: str,
                      tentativa_id: int | None = None) -> tuple[Verificacao, Resultado]:
    tipo = tipo_de(item.dados)
    if not tipo.eh_questao:
        raise VerificarRecusado("Material não tem resposta: é só para ler.", status=422)
    resultado = tipo.corrigir(item.dados, resposta)  # RespostaInvalida e CorretorIndisponivel sobem para a rota
    verificacao = Verificacao(publicacao_id=pub.id, item_id=item.id, aluno_id=aluno.id, tentativa_id=tentativa_id,
                              versao=item.versao, resposta=resposta, correto=resultado.correto,
                              tipo_erro=resultado.tipo_erro, dicas_vistas=dicas_vistas(sessao, item, aluno.id),
                              criado_em=agora())  # a hora do servidor decide "no prazo" (seção 9.3)
    sessao.add(verificacao)
    sessao.flush()
    return verificacao, resultado
