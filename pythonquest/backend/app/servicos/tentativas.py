"""O aluno dentro de uma publicação: a tela, o "Verificar" de cada questão e as dicas.
(Fase 5: versão simples, sem tentativas. As regras de tentativa, gabarito e trancar entram na fase 6.)"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import DicaExtraVista, ItemPublicacao, Publicacao, Usuario, Verificacao
from app.servicos import publicacoes
from app.servicos.respostas_extras import VerificarRecusado, corrigir_e_gravar, dicas_vistas, resultado_para_aluno
from app.servicos.tipos_questao import tipo_de


def _certas(sessao: Session, pub: Publicacao, aluno_id: int) -> set[int]:
    return set(sessao.scalars(select(Verificacao.item_id).where(Verificacao.publicacao_id == pub.id,
                                                                Verificacao.aluno_id == aluno_id, Verificacao.correto)))


def tela_do_aluno(sessao: Session, pub: Publicacao, aluno: Usuario) -> dict:
    certas = _certas(sessao, pub, aluno.id)
    itens = []
    for item in publicacoes.itens(sessao, pub):
        dados = publicacoes.item_para_aluno(sessao, pub, item, aluno.id)
        if tipo_de(item.dados).eh_questao:
            dados["certa"] = item.id in certas
        itens.append(dados)
    return {"id": pub.id, "titulo": pub.titulo, "status": publicacoes.status(pub), "rotulo_status": publicacoes.rotulo_status(pub),
            "fecha_em": publicacoes.iso(pub.fecha_em), "tem_pdf": pub.arquivo is not None, "itens": itens}


def verificar(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario, resposta: str) -> dict:
    verificacao, resultado = corrigir_e_gravar(sessao, pub, item, aluno, resposta)
    r = resultado_para_aluno(resultado)
    if resultado.correto:
        r["explicacao"] = item.dados.get("explicacao", "")
    return r


def abrir_dica(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario) -> dict:
    dicas = item.dados.get("dicas") or []
    vistas = dicas_vistas(sessao, item, aluno.id)
    if vistas >= len(dicas):
        raise VerificarRecusado("Você já viu todas as dicas desta questão.")
    sessao.add(DicaExtraVista(item_id=item.id, aluno_id=aluno.id, indice=vistas))
    sessao.flush()
    return {"indice": vistas, "texto": dicas[vistas], "restantes": len(dicas) - vistas - 1}
