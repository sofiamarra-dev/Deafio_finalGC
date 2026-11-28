"""Duelos ao vivo na Arena, entre colegas da mesma turma.

Como funciona:
- Na Arena, cada aluno vê os colegas de turma que estão online (abriram a Arena nos últimos ONLINE_SEGUNDOS).
- Um desafia, o outro aceita ou recusa. O convite vence em CONVITE_SEGUNDOS.
- Cada rodada é a MESMA pergunta para os dois, tirada de exercícios que os dois já fizeram.
  Quem acerta ataca; quem acerta primeiro dá golpe crítico (+50%). Vantagem de tipo vale +25%.
- A rodada fecha quando os dois respondem ou quando o tempo (SEGUNDOS_RODADA) acaba.
- Acaba quando a vida de alguém zera, ou depois de MAXIMO_RODADAS (vence quem tiver mais vida).

Tudo é decidido aqui no servidor. O navegador só consulta o estado a cada segundo e manda a resposta.
Quem está online fica guardado na memória do servidor: reiniciar o servidor só faz todo mundo "entrar" de novo."""
import random
from datetime import datetime, timedelta

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modelos import Alternativa, Duelo, Exercicio, Matricula, RespostaDuelo, Usuario
from app.modelos.tempo import agora
from app.servicos.batalha import VANTAGEM, conferir, ficha_da_criatura, montar_pergunta
from app.servicos.progressao import exercicios_concluidos
from app.servicos.ranking import nome_exibido

SEGUNDOS_RODADA = 20
PAUSA_SEGUNDOS = 3          # entre uma rodada e outra, para a tela mostrar os golpes
CONVITE_SEGUNDOS = 60
ONLINE_SEGUNDOS = 25
MAXIMO_RODADAS = 15
TIPOS_DE_PERGUNTA = ("multipla_escolha", "conceito", "completar")
ATIVOS = ("convite", "andamento")

_presenca: dict[int, datetime] = {}


class DueloRecusado(ValueError):
    pass


def marcar_presenca(aluno_id: int) -> None:
    _presenca[aluno_id] = agora()


def esta_online(aluno_id: int) -> bool:
    visto = _presenca.get(aluno_id)
    return bool(visto) and agora() - visto <= timedelta(seconds=ONLINE_SEGUNDOS)


def _ms(delta: timedelta) -> int:
    return int(delta / timedelta(milliseconds=1))


def colegas(sessao: Session, aluno: Usuario) -> list[Usuario]:
    turmas = select(Matricula.turma_id).where(Matricula.aluno_id == aluno.id)
    ids = select(Matricula.aluno_id).where(Matricula.turma_id.in_(turmas))
    return list(sessao.scalars(select(Usuario).where(Usuario.id.in_(ids), Usuario.id != aluno.id,
                                                      Usuario.papel == "aluno").order_by(Usuario.nome)))


def _expirar_convites(sessao: Session) -> None:
    limite = agora() - timedelta(seconds=CONVITE_SEGUNDOS)
    sessao.execute(update(Duelo).where(Duelo.estado == "convite", Duelo.criado_em < limite).values(estado="cancelado"))


def duelos_ativos(sessao: Session, aluno_id: int) -> list[Duelo]:
    return list(sessao.scalars(select(Duelo).where(
        Duelo.estado.in_(ATIVOS), or_(Duelo.desafiante_id == aluno_id, Duelo.desafiado_id == aluno_id))))


def _em_andamento(sessao: Session, aluno_id: int) -> Duelo | None:
    return next((d for d in duelos_ativos(sessao, aluno_id) if d.estado == "andamento"), None)


def desafiar(sessao: Session, aluno: Usuario, alvo_id: int) -> Duelo:
    _expirar_convites(sessao)
    if not aluno.criatura:
        raise DueloRecusado("Sua criatura ainda não nasceu. Termine os Fácil e Intermediário da Sala 1.")
    alvo = next((c for c in colegas(sessao, aluno) if c.id == alvo_id), None)
    if alvo is None:
        raise DueloRecusado("Você só pode desafiar colegas da sua turma.")
    if not alvo.criatura:
        raise DueloRecusado(f"A criatura de {nome_exibido(alvo)} ainda não nasceu.")
    if not esta_online(alvo.id):
        raise DueloRecusado(f"{nome_exibido(alvo)} não está na Arena agora.")
    if duelos_ativos(sessao, aluno.id):
        raise DueloRecusado("Você já tem um desafio ou duelo aberto.")
    if _em_andamento(sessao, alvo.id):
        raise DueloRecusado(f"{nome_exibido(alvo)} está no meio de um duelo.")
    duelo = Duelo(desafiante_id=aluno.id, desafiado_id=alvo.id, estado="convite", criado_em=agora())
    sessao.add(duelo)
    sessao.flush()
    return duelo


def _sortear_perguntas(sessao: Session, a: int, b: int) -> list[str]:
    feitos = exercicios_concluidos(sessao, a) & exercicios_concluidos(sessao, b)
    ids = list(sessao.scalars(select(Exercicio.id).where(Exercicio.id.in_(feitos), Exercicio.tipo.in_(TIPOS_DE_PERGUNTA))))
    if not ids:
        raise DueloRecusado("Vocês dois ainda não têm exercícios feitos em comum para o duelo.")
    random.shuffle(ids)
    return ids


def responder_convite(sessao: Session, aluno: Usuario, duelo: Duelo, aceitar: bool) -> None:
    _expirar_convites(sessao)
    sessao.refresh(duelo)
    if duelo.desafiado_id != aluno.id or duelo.estado != "convite":
        raise DueloRecusado("Este convite não está mais valendo.")
    if not aceitar:
        duelo.estado = "recusado"
        return
    if _em_andamento(sessao, aluno.id):
        raise DueloRecusado("Termine o seu duelo atual primeiro.")
    desafiante = sessao.get(Usuario, duelo.desafiante_id)
    ficha_a, ficha_b = ficha_da_criatura(sessao, desafiante), ficha_da_criatura(sessao, aluno)
    duelo.perguntas = _sortear_perguntas(sessao, desafiante.id, aluno.id)
    duelo.vida_desafiante = duelo.vida_maxima_desafiante = ficha_a["vida"]
    duelo.vida_desafiado = duelo.vida_maxima_desafiado = ficha_b["vida"]
    duelo.estado = "andamento"
    duelo.rodada = 0
    duelo.rodada_desde = agora() + timedelta(seconds=PAUSA_SEGUNDOS)  # contagem regressiva antes da 1ª pergunta
    # outros convites abertos dos dois deixam de valer
    for outro in duelos_ativos(sessao, aluno.id) + duelos_ativos(sessao, desafiante.id):
        if outro.id != duelo.id and outro.estado == "convite":
            outro.estado = "cancelado"


def cancelar(sessao: Session, aluno: Usuario, duelo: Duelo) -> None:
    if duelo.desafiante_id != aluno.id or duelo.estado != "convite":
        raise DueloRecusado("Este convite não está mais valendo.")
    duelo.estado = "cancelado"


def desistir(sessao: Session, aluno: Usuario, duelo: Duelo) -> None:
    avancar(sessao, duelo)
    if duelo.estado != "andamento":
        raise DueloRecusado("Este duelo já terminou.")
    duelo.estado = "terminado"
    duelo.vencedor_id = duelo.desafiado_id if aluno.id == duelo.desafiante_id else duelo.desafiante_id
    duelo.ultimo_resultado = {**(duelo.ultimo_resultado or {}), "desistiu": aluno.id}


def _exercicio(sessao: Session, duelo: Duelo) -> Exercicio:
    return sessao.get(Exercicio, duelo.perguntas[duelo.rodada % len(duelo.perguntas)])


def _resposta_certa(sessao: Session, ex: Exercicio) -> tuple[str, str]:
    if ex.tipo == "completar":
        return ex.solucao.strip(), ex.explicacao
    certa = sessao.scalar(select(Alternativa).where(Alternativa.exercicio_id == ex.id, Alternativa.correta.is_(True)))
    return (certa.texto, certa.explicacao or ex.explicacao) if certa else ("", ex.explicacao)


def _fechar_rodada(sessao: Session, duelo: Duelo) -> bool:
    """Fecha a rodada atual uma vez só, mesmo que os dois navegadores peçam ao mesmo tempo."""
    rodada = duelo.rodada
    trocou = sessao.execute(update(Duelo).where(Duelo.id == duelo.id, Duelo.rodada == rodada, Duelo.estado == "andamento")
                            .values(rodada=rodada + 1)).rowcount
    sessao.refresh(duelo)
    if not trocou:
        return False
    ex = sessao.get(Exercicio, duelo.perguntas[rodada % len(duelo.perguntas)])
    respostas = {r.aluno_id: r for r in sessao.scalars(select(RespostaDuelo).where(
        RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada == rodada))}
    certas = [r for r in respostas.values() if r.correta]
    primeiro = min(certas, key=lambda r: (r.ms, r.id)).aluno_id if certas else None
    a, b = sessao.get(Usuario, duelo.desafiante_id), sessao.get(Usuario, duelo.desafiado_id)
    fichas = {a.id: ficha_da_criatura(sessao, a), b.id: ficha_da_criatura(sessao, b)}
    jogadores = {}
    danos = {a.id: 0, b.id: 0}
    for eu, rival in ((a, b), (b, a)):
        r = respostas.get(eu.id)
        dano, critico = 0, False
        if r and r.correta:
            fator = 1.25 if VANTAGEM.get(fichas[eu.id]["tipo"]) == fichas[rival.id]["tipo"] else 1.0
            critico = eu.id == primeiro
            fator *= 1.5 if critico else 1.0
            dano = round(fichas[eu.id]["dano"] * fator)
            danos[rival.id] += dano
        jogadores[str(eu.id)] = {"respondeu": r is not None, "correta": bool(r and r.correta),
                                 "ms": r.ms if r else None, "dano": dano, "critico": critico}
    duelo.vida_desafiante = max(0, duelo.vida_desafiante - danos[a.id])
    duelo.vida_desafiado = max(0, duelo.vida_desafiado - danos[b.id])
    certa, explicacao = _resposta_certa(sessao, ex)
    duelo.ultimo_resultado = {"rodada": rodada, "titulo": ex.titulo, "certa": certa, "explicacao": explicacao,
                              "jogadores": jogadores}
    fim_da_rodada = min(agora(), duelo.rodada_desde + timedelta(seconds=SEGUNDOS_RODADA))
    duelo.rodada_desde = fim_da_rodada + timedelta(seconds=PAUSA_SEGUNDOS)
    if duelo.vida_desafiante == 0 or duelo.vida_desafiado == 0 or duelo.rodada >= MAXIMO_RODADAS:
        duelo.estado = "terminado"
        if duelo.vida_desafiante != duelo.vida_desafiado:
            duelo.vencedor_id = a.id if duelo.vida_desafiante > duelo.vida_desafiado else b.id
    sessao.flush()
    return True


def avancar(sessao: Session, duelo: Duelo) -> None:
    """Fecha as rodadas que já deviam ter fechado (os dois responderam ou o tempo acabou)."""
    while duelo.estado == "andamento":
        respondidas = len(list(sessao.scalars(select(RespostaDuelo.id).where(
            RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada == duelo.rodada))))
        acabou_tempo = agora() >= duelo.rodada_desde + timedelta(seconds=SEGUNDOS_RODADA)
        if respondidas < 2 and not acabou_tempo:
            return
        if not _fechar_rodada(sessao, duelo):
            return


def responder(sessao: Session, aluno: Usuario, duelo: Duelo, rodada: int, resposta: str) -> None:
    avancar(sessao, duelo)
    if duelo.estado != "andamento":
        raise DueloRecusado("Este duelo já terminou.")
    if rodada != duelo.rodada:
        raise DueloRecusado("O tempo desta pergunta acabou.")
    if agora() < duelo.rodada_desde:
        raise DueloRecusado("A pergunta ainda não começou.")
    correta, _ = conferir(sessao, _exercicio(sessao, duelo), resposta)
    try:
        with sessao.begin_nested():
            sessao.add(RespostaDuelo(duelo_id=duelo.id, rodada=rodada, aluno_id=aluno.id, correta=correta, criado_em=agora(),
                                     ms=_ms(agora() - duelo.rodada_desde)))
    except IntegrityError as erro:
        raise DueloRecusado("Você já respondeu esta pergunta.") from erro
    avancar(sessao, duelo)


def _lado(duelo: Duelo, aluno_id: int) -> tuple[int, int, int, int, int]:
    """(id do rival, minha vida, minha vida máxima, vida do rival, vida máxima do rival)"""
    if aluno_id == duelo.desafiante_id:
        return (duelo.desafiado_id, duelo.vida_desafiante, duelo.vida_maxima_desafiante,
                duelo.vida_desafiado, duelo.vida_maxima_desafiado)
    return (duelo.desafiante_id, duelo.vida_desafiado, duelo.vida_maxima_desafiado,
            duelo.vida_desafiante, duelo.vida_maxima_desafiante)


def estado_do_duelo(sessao: Session, aluno: Usuario, duelo: Duelo) -> dict:
    rival_id, vida, vida_max, vida_rival, vida_max_rival = _lado(duelo, aluno.id)
    rival = sessao.get(Usuario, rival_id)
    respostas = set(sessao.scalars(select(RespostaDuelo.aluno_id).where(
        RespostaDuelo.duelo_id == duelo.id, RespostaDuelo.rodada == duelo.rodada)))
    agora_ = agora()
    comecou = duelo.estado == "andamento" and agora_ >= duelo.rodada_desde
    resultado = None
    if duelo.ultimo_resultado and "jogadores" in duelo.ultimo_resultado:
        r = duelo.ultimo_resultado
        resultado = {"rodada": r["rodada"], "titulo": r["titulo"], "certa": r["certa"], "explicacao": r["explicacao"],
                     "eu": r["jogadores"][str(aluno.id)], "rival": r["jogadores"][str(rival_id)]}
    vencedor = None
    if duelo.estado == "terminado":
        vencedor = "empate" if duelo.vencedor_id is None else "eu" if duelo.vencedor_id == aluno.id else "rival"
    desistiu = (duelo.ultimo_resultado or {}).get("desistiu")
    return {
        "id": duelo.id, "estado": duelo.estado, "rodada": duelo.rodada, "maximo_rodadas": MAXIMO_RODADAS,
        "segundos_rodada": SEGUNDOS_RODADA,
        "eu": {"nome": nome_exibido(aluno), "criatura": ficha_da_criatura(sessao, aluno) if aluno.criatura else None,
               "vida": vida, "vida_maxima": vida_max},
        "rival": {"nome": nome_exibido(rival), "criatura": ficha_da_criatura(sessao, rival) if rival.criatura else None,
                  "vida": vida_rival, "vida_maxima": vida_max_rival, "online": esta_online(rival.id)},
        "pergunta": montar_pergunta(sessao, _exercicio(sessao, duelo), f"duelo-{duelo.id}-{duelo.rodada}") if comecou else None,
        "comeca_em_ms": max(0, _ms(duelo.rodada_desde - agora_)) if duelo.estado == "andamento" else 0,
        "restante_ms": max(0, _ms(duelo.rodada_desde + timedelta(seconds=SEGUNDOS_RODADA) - agora_)) if comecou else 0,
        "ja_respondi": aluno.id in respostas, "rival_respondeu": rival_id in respostas,
        "ultimo_resultado": resultado, "vencedor": vencedor,
        "desistencia": None if not desistiu else "eu" if desistiu == aluno.id else "rival",
    }


def placar(sessao: Session, aluno_id: int) -> dict:
    terminados = list(sessao.scalars(select(Duelo).where(Duelo.estado == "terminado", or_(
        Duelo.desafiante_id == aluno_id, Duelo.desafiado_id == aluno_id))))
    vitorias = sum(d.vencedor_id == aluno_id for d in terminados)
    empates = sum(d.vencedor_id is None for d in terminados)
    return {"vitorias": vitorias, "empates": empates, "derrotas": len(terminados) - vitorias - empates}


def arena(sessao: Session, aluno: Usuario) -> dict:
    marcar_presenca(aluno.id)
    _expirar_convites(sessao)
    turma = colegas(sessao, aluno)
    ocupados = {i for d in sessao.scalars(select(Duelo).where(Duelo.estado == "andamento"))
                for i in (d.desafiante_id, d.desafiado_id)}
    ativos = duelos_ativos(sessao, aluno.id)
    andamento = next((d for d in ativos if d.estado == "andamento"), None)
    enviado = next((d for d in ativos if d.estado == "convite" and d.desafiante_id == aluno.id), None)
    recebidos = [d for d in ativos if d.estado == "convite" and d.desafiado_id == aluno.id]

    def expira_ms(d: Duelo) -> int:
        return max(0, _ms(d.criado_em + timedelta(seconds=CONVITE_SEGUNDOS) - agora()))

    def ficha(u: Usuario) -> dict | None:
        if not u.criatura:
            return None
        f = ficha_da_criatura(sessao, u)
        return {"especie": f["especie"], "forma": f["forma"], "nome": f["nome"], "tipo": f["tipo"]}

    nomes = {u.id: nome_exibido(u) for u in turma}
    return {
        "criatura": ficha(aluno), "tem_turma": bool(turma) or bool(sessao.scalar(
            select(Matricula.id).where(Matricula.aluno_id == aluno.id).limit(1))),
        "colegas": sorted(({"id": u.id, "nome": nomes[u.id], "online": esta_online(u.id), "criatura": ficha(u),
                            "ocupado": u.id in ocupados} for u in turma), key=lambda c: (not c["online"], c["nome"])),
        "convites": [{"id": d.id, "de": nomes.get(d.desafiante_id, "Colega"), "expira_em_ms": expira_ms(d)} for d in recebidos],
        "enviado": {"id": enviado.id, "para": nomes.get(enviado.desafiado_id, "Colega"), "expira_em_ms": expira_ms(enviado)}
        if enviado else None,
        "duelo_em_andamento": andamento.id if andamento else None,
        "placar": placar(sessao, aluno.id),
        "segundos_rodada": SEGUNDOS_RODADA,
    }


def duelo_do_aluno(sessao: Session, aluno: Usuario, duelo_id: int) -> Duelo | None:
    duelo = sessao.get(Duelo, duelo_id)
    if duelo is None or aluno.id not in (duelo.desafiante_id, duelo.desafiado_id):
        return None
    return duelo
