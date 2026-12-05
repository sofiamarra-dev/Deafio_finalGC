"""Conquistas do professor (seção 11): biblioteca, ativas por turma, imagem, dar automática e manual, perfil do aluno.

Regras que o servidor garante:
- não dão bytes, não liberam título e não contam no "x de 7" (nada aqui toca as conquistas do sistema);
- uma conquista é única por aluno (chave única no banco);
- arquivada não pode ser dada nem ligada a publicação; quem ganhou continua com ela;
- só conquista ativa na turma pode ser dada (automática ou manual) ou ligada a uma publicação da turma;
- imagem: PNG, JPG, GIF ou WebP de até 256 KB, conferida pelo conteúdo do arquivo (nunca SVG)."""
import base64
import binascii
import secrets

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modelos import (ConquistaDada, ConquistaNaTurma, ConquistaProfessor, ItemPublicacao, Publicacao, Turma, Usuario,
                         Verificacao)
from app.modelos.tempo import agora
from app.servicos import publicacoes, publicacoes_apagar, tentativas
from app.servicos.tipos_questao import tipo_de

TAMANHO_MAXIMO_IMAGEM = 256 * 1024
MAXIMO_DESTAQUE = 3
EXTENSAO = {"image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp"}


class ConquistaRecusada(ValueError):
    def __init__(self, mensagem: str, status: int = 422):
        super().__init__(mensagem)
        self.status = status


# ---------- Imagem ----------

def tipo_da_imagem(conteudo: bytes) -> str | None:
    """O tipo pelo conteúdo (os primeiros bytes), não pela extensão."""
    if conteudo.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if conteudo.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if conteudo[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if len(conteudo) >= 12 and conteudo[:4] == b"RIFF" and conteudo[8:12] == b"WEBP":
        return "image/webp"
    return None


def ler_imagem(base64_texto: str) -> tuple[bytes, str]:
    try:
        conteudo = base64.b64decode(base64_texto or "", validate=True)
    except (binascii.Error, ValueError) as erro:
        raise ConquistaRecusada("Não consegui ler a imagem.") from erro
    if not conteudo:
        raise ConquistaRecusada("A imagem está vazia.")
    if len(conteudo) > TAMANHO_MAXIMO_IMAGEM:
        raise ConquistaRecusada("A imagem passou de 256 KB. Use uma menor.")
    tipo = tipo_da_imagem(conteudo)
    if tipo is None:
        raise ConquistaRecusada("Use uma imagem PNG, JPG, GIF ou WebP. SVG e outros formatos não são aceitos.")
    return conteudo, tipo


def _aplicar_imagem(c: ConquistaProfessor, base64_texto: str | None, tirar: bool = False) -> None:
    if tirar:
        c.imagem = c.imagem_tipo = c.imagem_nome = None
    elif base64_texto:
        conteudo, tipo = ler_imagem(base64_texto)
        c.imagem, c.imagem_tipo = conteudo, tipo
        c.imagem_nome = f"conquista-{secrets.token_hex(6)}.{EXTENSAO[tipo]}"


# ---------- Biblioteca ----------

def _limpar_textos(nome: str, descricao: str) -> tuple[str, str]:
    nome, descricao = (nome or "").strip(), (descricao or "").strip()
    if not nome:
        raise ConquistaRecusada("Dê um nome para a conquista.")
    if len(nome) > 60:
        raise ConquistaRecusada("O nome pode ter até 60 letras.")
    if len(descricao) > 200:
        raise ConquistaRecusada("A descrição pode ter até 200 letras.")
    return nome, descricao


def do_professor(sessao: Session, professor: Usuario, conquista_id: int) -> ConquistaProfessor | None:
    c = sessao.get(ConquistaProfessor, conquista_id)
    return c if c is not None and c.professor_id == professor.id else None


def criar(sessao: Session, professor: Usuario, nome: str, descricao: str, imagem: str | None) -> ConquistaProfessor:
    nome, descricao = _limpar_textos(nome, descricao)
    c = ConquistaProfessor(professor_id=professor.id, nome=nome, descricao=descricao)
    _aplicar_imagem(c, imagem)
    sessao.add(c)
    sessao.flush()
    return c


def editar(sessao: Session, c: ConquistaProfessor, nome: str, descricao: str, imagem: str | None, tirar_imagem: bool) -> None:
    """Muda para todos que já têm (eles apontam para a mesma conquista)."""
    c.nome, c.descricao = _limpar_textos(nome, descricao)
    _aplicar_imagem(c, imagem, tirar_imagem)
    sessao.flush()


def quantos_ganharam(sessao: Session, c: ConquistaProfessor) -> int:
    return sessao.scalar(select(func.count()).select_from(ConquistaDada).where(ConquistaDada.conquista_id == c.id)) or 0


def excluir(sessao: Session, c: ConquistaProfessor) -> str:
    """Se alguém ganhou, arquiva (quem ganhou continua com ela); se ninguém ganhou, apaga de verdade."""
    if quantos_ganharam(sessao, c):
        c.arquivada_em = agora()
        sessao.flush()
        return "arquivada"
    sessao.query(ConquistaNaTurma).filter(ConquistaNaTurma.conquista_id == c.id).delete()
    for pub in sessao.scalars(select(Publicacao).where(Publicacao.professor_id == c.professor_id)):
        if pub.regras.get("conquista_id") == c.id:
            pub.regras = {**pub.regras, "conquista_id": None, "conquista_so_no_prazo": False}
    sessao.delete(c)
    sessao.flush()
    return "apagada"


def restaurar(sessao: Session, c: ConquistaProfessor) -> None:
    c.arquivada_em = None
    sessao.flush()


def ativas_na_turma(sessao: Session, turma_id: int) -> set[int]:
    return set(sessao.scalars(select(ConquistaNaTurma.conquista_id).where(ConquistaNaTurma.turma_id == turma_id)))


def _publicacoes_que_ligam(sessao: Session, c: ConquistaProfessor, turma_id: int) -> list[Publicacao]:
    return [p for p in sessao.scalars(select(Publicacao).where(Publicacao.turma_id == turma_id, Publicacao.estado == "publicada"))
            if p.regras.get("conquista_id") == c.id]


def ligar_na_turma(sessao: Session, c: ConquistaProfessor, turma: Turma) -> None:
    if c.arquivada_em is not None:
        raise ConquistaRecusada("Esta conquista está arquivada. Restaure antes de ativar.")
    if c.id not in ativas_na_turma(sessao, turma.id):
        sessao.add(ConquistaNaTurma(conquista_id=c.id, turma_id=turma.id))
        sessao.flush()


def desligar_na_turma(sessao: Session, c: ConquistaProfessor, turma: Turma, confirmar: bool = False) -> None:
    """Não tira de quem ganhou. Se alguma publicação da turma dá esta conquista, o servidor avisa antes."""
    ligadas = _publicacoes_que_ligam(sessao, c, turma.id)
    if ligadas and not confirmar:
        nomes = ", ".join(f'"{p.titulo}"' for p in ligadas)
        raise ConquistaRecusada(f"A atividade {nomes} dá esta conquista. Se desativar, ela para de ser dada lá. "
                                "Confirme para desativar mesmo assim.", status=409)
    sessao.query(ConquistaNaTurma).filter(ConquistaNaTurma.conquista_id == c.id, ConquistaNaTurma.turma_id == turma.id).delete()
    sessao.flush()


def copiar_ativas(sessao: Session, de_turma: Turma, para_turma: Turma) -> None:
    """ "Usar as mesmas conquistas da turma X" ao criar uma turma."""
    for conquista_id in ativas_na_turma(sessao, de_turma.id):
        c = sessao.get(ConquistaProfessor, conquista_id)
        if c is not None and c.arquivada_em is None:
            sessao.add(ConquistaNaTurma(conquista_id=conquista_id, turma_id=para_turma.id))
    sessao.flush()


def conferir_ligacao(sessao: Session, professor_id: int, turma_id: int, regras: dict) -> None:
    """Uma publicação só liga conquista do professor, não arquivada e ativa na turma."""
    conquista_id = regras.get("conquista_id")
    if conquista_id is None:
        return
    c = sessao.get(ConquistaProfessor, conquista_id) if isinstance(conquista_id, int) and not isinstance(conquista_id, bool) else None
    if c is None or c.professor_id != professor_id:
        raise ConquistaRecusada("Conquista não encontrada.")
    if c.arquivada_em is not None:
        raise ConquistaRecusada("Esta conquista está arquivada: não dá para ligar a uma atividade.")
    if c.id not in ativas_na_turma(sessao, turma_id):
        raise ConquistaRecusada("Esta conquista não está ativa nesta turma. Ative na Visão da turma primeiro.")


# ---------- Dar ----------

def _dar(sessao: Session, c: ConquistaProfessor, aluno_id: int, turma_id: int, publicacao_id: int | None) -> bool:
    if sessao.scalar(select(ConquistaDada.id).where(ConquistaDada.conquista_id == c.id, ConquistaDada.aluno_id == aluno_id)):
        return False  # ganhar de novo não duplica
    try:
        with sessao.begin_nested():
            sessao.add(ConquistaDada(conquista_id=c.id, aluno_id=aluno_id, turma_id=turma_id, publicacao_id=publicacao_id,
                                     dada_em=agora()))
            sessao.flush()
    except IntegrityError:
        return False
    return True


def dar_manual(sessao: Session, c: ConquistaProfessor, turma: Turma, aluno_id: int) -> bool:
    from app.servicos.turmas import alunos_da_turma
    if aluno_id not in alunos_da_turma(sessao, turma.id):
        raise ConquistaRecusada("Esse aluno não está nesta turma.", status=404)
    if c.arquivada_em is not None:
        raise ConquistaRecusada("Esta conquista está arquivada: não pode ser dada.")
    if c.id not in ativas_na_turma(sessao, turma.id):
        raise ConquistaRecusada("Esta conquista não está ativa nesta turma.")
    if not _dar(sessao, c, aluno_id, turma.id, None):
        raise ConquistaRecusada("Este aluno já tem esta conquista.", status=409)
    return True


def dar_automatica(sessao: Session, pub: Publicacao, item: ItemPublicacao, aluno: Usuario, verificacao: Verificacao) -> dict:
    """Gancho de tentativas.AO_ACERTAR: ao completar todas as questões da publicação."""
    conquista_id = pub.regras.get("conquista_id")
    if not conquista_id:
        return {}
    c = sessao.get(ConquistaProfessor, conquista_id)
    if c is None or c.arquivada_em is not None or c.id not in ativas_na_turma(sessao, pub.turma_id):
        return {}
    situacao = publicacoes._situacao(sessao, pub, aluno.id)
    if situacao is not None and situacao.viu_gabarito:
        return {}
    questoes = [i for i in publicacoes.itens(sessao, pub) if tipo_de(i.dados).eh_questao]
    certas = set(sessao.scalars(select(Verificacao.item_id).where(Verificacao.publicacao_id == pub.id,
                                                                  Verificacao.aluno_id == aluno.id, Verificacao.correto)))
    if not questoes or not all(q.id in certas for q in questoes):
        return {}
    if pub.regras.get("conquista_so_no_prazo") and pub.fecha_em is not None and verificacao.criado_em > pub.fecha_em:
        return {"conquista_perdida": f"Você completou depois do prazo: a conquista \"{c.nome}\" era só para quem completasse no prazo."}
    if _dar(sessao, c, aluno.id, pub.turma_id, pub.id):
        return {"conquista": {"id": c.id, "nome": c.nome, "descricao": c.descricao, "tem_imagem": c.imagem is not None}}
    return {}


tentativas.AO_ACERTAR.append(dar_automatica)


# ---------- Leitura ----------

def resumo(sessao: Session, c: ConquistaProfessor, turma_id: int | None = None) -> dict:
    dados = {"id": c.id, "nome": c.nome, "descricao": c.descricao, "tem_imagem": c.imagem is not None,
             "versao_imagem": c.imagem_nome, "arquivada": c.arquivada_em is not None,
             "ganharam": quantos_ganharam(sessao, c)}
    if turma_id is not None:
        dados["ativa"] = c.id in ativas_na_turma(sessao, turma_id)
    return dados


def biblioteca(sessao: Session, professor: Usuario, arquivadas: bool = False, turma_id: int | None = None) -> list[dict]:
    consulta = select(ConquistaProfessor).where(ConquistaProfessor.professor_id == professor.id)
    consulta = consulta.where(ConquistaProfessor.arquivada_em.is_not(None) if arquivadas else ConquistaProfessor.arquivada_em.is_(None))
    return [resumo(sessao, c, turma_id) for c in sessao.scalars(consulta.order_by(ConquistaProfessor.nome))]


def do_aluno(sessao: Session, aluno_id: int, so_destaque: bool = False) -> list[dict]:
    consulta = (select(ConquistaDada, ConquistaProfessor).join(ConquistaProfessor, ConquistaProfessor.id == ConquistaDada.conquista_id)
                .where(ConquistaDada.aluno_id == aluno_id))
    if so_destaque:
        consulta = consulta.where(ConquistaDada.em_destaque.is_(True))
    return [{"id": c.id, "nome": c.nome, "descricao": c.descricao, "tem_imagem": c.imagem is not None,
             "versao_imagem": c.imagem_nome, "em_destaque": d.em_destaque, "dada_em": publicacoes.iso(d.dada_em)}
            for d, c in sessao.execute(consulta.order_by(ConquistaDada.dada_em))]


def escolher_destaque(sessao: Session, aluno_id: int, ids: list[int]) -> None:
    ids = list(dict.fromkeys(ids))
    if len(ids) > MAXIMO_DESTAQUE:
        raise ConquistaRecusada(f"Escolha até {MAXIMO_DESTAQUE} conquistas para mostrar.")
    minhas = {d.conquista_id: d for d in sessao.scalars(select(ConquistaDada).where(ConquistaDada.aluno_id == aluno_id))}
    if any(i not in minhas for i in ids):
        raise ConquistaRecusada("Você só pode mostrar conquistas que ganhou.")
    for conquista_id, d in minhas.items():
        d.em_destaque = conquista_id in ids
    sessao.flush()


def pode_ver_imagem(sessao: Session, usuario: Usuario, c: ConquistaProfessor) -> bool:
    """Quem pode ver a imagem: o professor dono; o aluno quando a conquista está ativa na turma dele (aparece nas
    atividades) ou quando ele ganhou; e qualquer aluno quando alguém a escolheu para mostrar no perfil
    (o perfil é visto por colegas e pelo ranking). Conquista de outra turma, que ninguém mostra, fica escondida."""
    if c.professor_id == usuario.id:
        return True
    if usuario.papel != "aluno":
        return False
    from app.servicos.turmas import turma_do_aluno
    turma = turma_do_aluno(sessao, usuario.id)
    if turma is not None and sessao.scalar(select(ConquistaNaTurma.id).where(
            ConquistaNaTurma.conquista_id == c.id, ConquistaNaTurma.turma_id == turma.id)):
        return True
    return sessao.scalar(select(ConquistaDada.id).where(
        ConquistaDada.conquista_id == c.id,
        (ConquistaDada.aluno_id == usuario.id) | ConquistaDada.em_destaque.is_(True)).limit(1)) is not None


def da_turma_para_alunos(sessao: Session, turma_id: int) -> list[dict]:
    """Para a aba Alunos: quem tem o quê nesta turma."""
    linhas = sessao.execute(select(ConquistaDada.aluno_id, ConquistaProfessor.nome).join(
        ConquistaProfessor, ConquistaProfessor.id == ConquistaDada.conquista_id).where(ConquistaDada.turma_id == turma_id)).all()
    return [{"aluno_id": a, "nome": n} for a, n in linhas]


# ---------- Excluir de vez (seção 6.5): some a conquista dada automaticamente pela publicação ----------

def _apagar(sessao: Session, pub: Publicacao) -> None:
    sessao.query(ConquistaDada).filter(ConquistaDada.publicacao_id == pub.id).delete()


def _previa(sessao: Session, pub: Publicacao) -> dict:
    linhas = sessao.execute(select(ConquistaProfessor.nome, func.count()).join(
        ConquistaDada, ConquistaDada.conquista_id == ConquistaProfessor.id).where(ConquistaDada.publicacao_id == pub.id)
        .group_by(ConquistaProfessor.nome)).all()
    avisos = [f"{n} {'aluno perde' if n == 1 else 'alunos perdem'} a conquista \"{nome}\"." for nome, n in linhas]
    return {"conquistas_que_somem": sum(n for _, n in linhas), "avisos": avisos}


publicacoes_apagar.ANTES.append(_apagar)
publicacoes_apagar.PREVIA.append(_previa)


def nome_ligada(sessao: Session, regras: dict, professor_id: int | None = None) -> str | None:
    """O nome da conquista ligada à publicação, para o descritivo do aluno (na prévia, só do próprio professor)."""
    c = sessao.get(ConquistaProfessor, regras["conquista_id"]) if isinstance(regras.get("conquista_id"), int) else None
    if c is None or c.arquivada_em is not None or (professor_id is not None and c.professor_id != professor_id):
        return None
    return c.nome
