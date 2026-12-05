"""Turma simulada: 20 alunos falsos com algumas semanas de estudo, para desenvolver o n8n e a análise das métricas
enquanto não há alunos de verdade.

    python -m app.turma_simulada              cria a turma (se já existir, avisa e não mexe)
    python -m app.turma_simulada --refazer    apaga a turma simulada e os alunos dela e cria de novo
    python -m app.turma_simulada --alunos 30 --semanas 6 --semente 7

A turma fica com o professor de teste (professor@teste.com, senha teste1234), com o nome "Turma simulada"
e o código SIMULA. Os alunos entram com simulado01@teste.com, simulado02@teste.com..., todos com a senha teste1234.
Só roda em desenvolvimento (AMBIENTE=desenvolvimento): nunca em produção.

Como funciona: cada aluno ganha um perfil (constante, regular, irregular, com dificuldade ou que desistiu) e,
dia a dia, segue a trilha do jeito que o site deixa: abre o próximo exercício, às vezes pede dica, erra ou acerta.
Nada é chutado à mão: o próximo exercício, o XP, a sala concluída, a criatura e a batalha saem das mesmas regras
do servidor. Só o acerto ou erro de cada envio é sorteado (o código enviado é um texto de exemplo, e não passa
pelo corretor). Com a mesma semente, sai sempre a mesma turma."""
import argparse
import random
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import obter_configuracao
from app.modelos import (Abertura, Batalha, CasoTeste, DicaVista, Envio, Exercicio, Matricula, Modulo,
                         ProgressoExercicio, ProgressoModulo, Turma, Usuario)
from app.modelos.tempo import agora
from app.servicos import senhas
from app.servicos.batalha import VIDA_CRIATURA, treinador_da_sala
from app.servicos.criatura import fixar_se_eclodiu
from app.servicos.jogador import calcular_xp
from app.servicos.ranking import CORES
from app.servicos.progressao import proxima_batalha, proximo_exercicio, registrar_conclusao_do_modulo

NOME_TURMA = "Turma simulada"
CODIGO_TURMA = "SIMULA"
EMAIL_ALUNO = "simulado{:02d}@teste.com"
EMAIL_PROFESSOR = "professor@teste.com"
SENHA = "teste1234"
FUSO_H = 3  # Brasília = UTC-3: hora local + 3 = hora no banco (o banco guarda tudo em UTC)
RESPOSTA = "# resposta simulada (turma_simulada.py)"

NOMES = ["Ana Souza", "Bruno Lima", "Carla Dias", "Diego Rocha", "Eduarda Nunes", "Felipe Alves", "Gabriela Melo",
         "Henrique Costa", "Isabela Pinto", "João Pedro Reis", "Karina Lopes", "Lucas Martins", "Mariana Freitas",
         "Nicolas Barros", "Olívia Ramos", "Pedro Henrique Cruz", "Rafaela Gomes", "Samuel Teixeira", "Tainá Moreira",
         "Vitor Cardoso", "Yasmin Batista", "Arthur Campos", "Beatriz Vieira", "Caio Monteiro", "Daniela Farias",
         "Enzo Ribeiro", "Fernanda Correia", "Gustavo Moura", "Helena Duarte", "Igor Santana"]


@dataclass
class Perfil:
    """O jeito de estudar. Os números são chances (0 a 1) ou faixas, e cada aluno ainda varia um pouco em volta deles."""
    nome: str
    dias_por_semana: float     # média de dias com estudo
    exercicios_por_dia: tuple  # quantos exercícios tenta num dia de estudo (mínimo, máximo)
    habilidade: float          # chance de acertar um exercício fácil de primeira
    pede_dica: float           # chance de abrir uma dica depois de errar
    desiste_apos_dias: int | None = None  # some da plataforma depois de tantos dias
    so_fim_de_semana: bool = False


# 20 alunos: 5 constantes, 6 regulares, 3 irregulares, 3 com dificuldade e 3 que desistiram
PERFIS = {
    "constante": Perfil("constante", 5.0, (1, 3), 0.80, 0.15),
    "regular": Perfil("regular", 3.0, (1, 3), 0.65, 0.30),
    "irregular": Perfil("irregular", 1.8, (2, 4), 0.60, 0.25, so_fim_de_semana=True),
    "com_dificuldade": Perfil("com_dificuldade", 3.0, (1, 2), 0.40, 0.60),
    "desistiu": Perfil("desistiu", 3.0, (1, 2), 0.50, 0.35, desiste_apos_dias=9),
}
DISTRIBUICAO = ["constante"] * 5 + ["regular"] * 6 + ["irregular"] * 3 + ["com_dificuldade"] * 3 + ["desistiu"] * 3

# Quanto a dificuldade do exercício tira da chance de acertar
PESO_DIFICULDADE = {"facil": 0.0, "intermediario": 0.15, "avancado": 0.30}
# Erros mais comuns por tipo de exercício e por sala (a sala muda o peso: laço infinito na repetição, KeyError nos dicionários...)
ERROS_CODIGO = {"saida_errada": 45, "SyntaxError": 16, "NameError": 10, "IndentationError": 8, "TypeError": 8,
                "ValueError": 4, "IndexError": 3, "EOFError": 2, "tempo_esgotado": 1}
ERROS_DA_SALA = {
    "repeticao": {"tempo_esgotado": 9, "IndexError": 4},
    "estruturas": {"IndexError": 10, "KeyError": 9, "TypeError": 4},
    "funcoes": {"TypeError": 8, "NameError": 6, "RecursionError": 2},
    "orientacao": {"AttributeError": 12, "TypeError": 6},
    "condicionais": {"SyntaxError": 6, "IndentationError": 6},
}
TIPOS_DE_ESCOLHA = ("multipla_escolha", "conceito")


def _erros_da_sala(modulo_id: str) -> dict:
    pesos = dict(ERROS_CODIGO)
    for pedaco, extra in ERROS_DA_SALA.items():
        if pedaco in modulo_id:
            for erro, peso in extra.items():
                pesos[erro] = pesos.get(erro, 0) + peso
    return pesos


class Simulacao:
    def __init__(self, sessao: Session, sorteio: random.Random, inicio: datetime, fim: datetime):
        self.s, self.r, self.inicio, self.fim = sessao, sorteio, inicio, fim
        self.casos = dict(sessao.execute(select(CasoTeste.exercicio_id, func.count()).group_by(CasoTeste.exercicio_id)).all())

    # ---------- um aluno, do primeiro ao último dia ----------
    def aluno(self, aluno: Usuario, perfil: Perfil) -> None:
        r = self.r
        habilidade = min(0.95, max(0.15, r.gauss(perfil.habilidade, 0.07)))
        dias_semana = max(0.7, r.gauss(perfil.dias_por_semana, 0.5))
        hora_preferida = r.choice([10, 14, 15, 19, 20, 21])  # manhã, tarde ou noite (hora local)
        sala_dificil = r.choice(list(self.s.scalars(select(Modulo.id))))  # todo aluno tem uma sala em que trava mais
        comeca = self.inicio + timedelta(days=r.choice([0, 0, 0, 1, 2, 3]))
        dia, ultimo = comeca, None
        while dia.date() <= self.fim.date():
            dias_desde_inicio = (dia - comeca).days
            if perfil.desiste_apos_dias is not None and dias_desde_inicio > perfil.desiste_apos_dias + r.randint(-3, 3):
                break
            fim_de_semana = dia.weekday() >= 5
            chance = dias_semana / 7
            if perfil.so_fim_de_semana:
                chance = 0.75 if fim_de_semana else 0.12
            if r.random() < chance:
                hora = dia.replace(hour=0, minute=0, second=0) + timedelta(
                    hours=hora_preferida + FUSO_H + r.uniform(-1.5, 1.5))
                ultimo = self.dia_de_estudo(aluno, perfil, habilidade, sala_dificil, hora) or ultimo
            dia += timedelta(days=1)
        aluno.ultimo_acesso_em = ultimo or comeca
        aluno.criado_em = comeca - timedelta(minutes=r.randint(5, 60))
        aluno.aviso_aceito_em = aluno.criado_em
        matricula = self.s.scalar(select(Matricula).where(Matricula.aluno_id == aluno.id))
        if matricula:
            matricula.entrou_em = aluno.criado_em + timedelta(minutes=2)

    def dia_de_estudo(self, aluno, perfil, habilidade, sala_dificil, momento: datetime) -> datetime | None:
        """Uma sessão de estudo: alguns exercícios em sequência. Devolve a hora em que terminou."""
        if momento > self.fim:
            return None
        quantos = self.r.randint(*perfil.exercicios_por_dia)
        feito = None
        for _ in range(quantos):
            sala = proxima_batalha(self.s, aluno.id)
            if sala:
                momento = self.batalha(aluno, sala, habilidade, momento)
            else:
                exercicio_id = proximo_exercicio(self.s, aluno.id)
                if exercicio_id is None:
                    break  # terminou a trilha
                momento = self.exercicio(aluno, self.s.get(Exercicio, exercicio_id), perfil, habilidade,
                                         sala_dificil, momento)
            if momento is None:
                break
            feito = momento
            momento += timedelta(minutes=self.r.uniform(0.5, 4))
            if momento > self.fim:
                break
        return feito

    # ---------- um exercício: abrir, errar algumas vezes (talvez com dica) e acertar ou largar ----------
    def exercicio(self, aluno, ex: Exercicio, perfil, habilidade, sala_dificil, momento) -> datetime | None:
        r, s = self.r, self.s
        abertura = Abertura(aluno_id=aluno.id, exercicio_id=ex.id, aberto_em=momento)
        s.add(abertura)
        s.flush()
        chance = habilidade - PESO_DIFICULDADE.get(ex.dificuldade, 0.1) - (0.15 if ex.modulo_id == sala_dificil else 0)
        escolha = ex.tipo in TIPOS_DE_ESCOLHA
        if escolha:
            chance += 0.1  # escolher uma alternativa é mais fácil que escrever código
        progresso = s.scalar(select(ProgressoExercicio).where(
            ProgressoExercicio.aluno_id == aluno.id, ProgressoExercicio.exercicio_id == ex.id))
        if progresso is None:
            progresso = ProgressoExercicio(aluno_id=aluno.id, exercicio_id=ex.id, tentativas=0)
            s.add(progresso)
        dicas = s.scalar(select(func.count()).select_from(DicaVista).where(
            DicaVista.aluno_id == aluno.id, DicaVista.exercicio_id == ex.id)) or 0
        pesos_erro = _erros_da_sala(ex.modulo_id)
        total_casos = 1 if escolha else max(1, self.casos.get(ex.id, 3))
        # minutos até o primeiro envio: mais tempo nos difíceis e em quem tem mais dificuldade
        base = {"facil": 2.5, "intermediario": 5, "avancado": 9}.get(ex.dificuldade, 4) * (1.6 - habilidade)
        momento += timedelta(minutes=r.lognormvariate(0, 0.45) * base * (0.4 if escolha else 1))
        for _tentativa in range(12):
            if momento > self.fim:
                s.flush()
                return None
            acertou = r.random() < chance
            if acertou:
                tipo_erro, passados = None, total_casos
            elif escolha:
                tipo_erro, passados = "alternativa_errada", 0
            else:
                tipo_erro = r.choices(list(pesos_erro), weights=list(pesos_erro.values()))[0]
                passados = r.randint(0, total_casos - 1) if tipo_erro == "saida_errada" else 0
            duracao = min(int((momento - abertura.aberto_em) / timedelta(milliseconds=1)), 30 * 60 * 1000)
            envio = Envio(aluno_id=aluno.id, exercicio_id=ex.id, abertura_id=abertura.id, resposta=RESPOSTA,
                          correto=acertou, testes_passados=passados, testes_total=total_casos, tipo_erro=tipo_erro,
                          duracao_ms=duracao, dicas_vistas=dicas, criado_em=momento)
            s.add(envio)
            progresso.tentativas += 1
            if acertou:
                self._concluir(aluno, ex, progresso, envio, dicas, momento)
                return momento
            # errou: às vezes pede dica, quase sempre tenta de novo, às vezes larga e volta outro dia
            if dicas < len(ex.dicas or []) and r.random() < perfil.pede_dica:
                momento += timedelta(seconds=r.randint(20, 90))
                s.add(DicaVista(aluno_id=aluno.id, exercicio_id=ex.id, indice=dicas, vista_em=momento))
                dicas += 1
                chance += 0.12
            chance += 0.08  # cada erro ensina um pouco
            if progresso.tentativas >= 3 and r.random() < 0.18:
                s.flush()
                return momento  # largou por hoje (o exercício continua sendo o próximo da trilha)
            momento += timedelta(minutes=r.lognormvariate(0, 0.6) * (1.2 if escolha else 2.5))
        s.flush()
        return momento

    def _concluir(self, aluno, ex, progresso, envio, dicas, momento) -> None:
        """O mesmo que a rota de envio faz no primeiro acerto, com a hora simulada."""
        s = self.s
        if progresso.concluido_em is not None:
            return
        progresso.concluido_em = momento
        progresso.tentativas_ate_acertar = progresso.tentativas
        s.flush()
        sala_concluida = registrar_conclusao_do_modulo(s, aluno.id, ex.modulo_id)
        s.flush()
        self._acertar_hora_da_sala(aluno.id, ex.modulo_id, momento)
        fixar_se_eclodiu(s, aluno)
        envio.xp_ganho = calcular_xp(ex.xp_base, progresso.tentativas, dicas, sala_concluida).total
        s.flush()

    def _acertar_hora_da_sala(self, aluno_id, modulo_id, momento) -> None:
        sala = self.s.scalar(select(ProgressoModulo).where(ProgressoModulo.aluno_id == aluno_id,
                                                           ProgressoModulo.modulo_id == modulo_id))
        if sala is not None and sala.concluido_em > momento:
            sala.concluido_em = momento

    # ---------- batalha contra o treinador (o desafio final da sala) ----------
    def batalha(self, aluno, modulo_id, habilidade, momento) -> datetime | None:
        r, s = self.r, self.s
        modulo = s.get(Modulo, modulo_id)
        treinador = treinador_da_sala(modulo)
        final = s.scalar(select(Exercicio).where(Exercicio.modulo_id == modulo_id, Exercicio.eh_desafio_final.is_(True)))
        for _ in range(4):
            momento += timedelta(minutes=r.uniform(3, 7))
            if momento > self.fim:
                return None
            venceu = r.random() < habilidade - 0.05 * (modulo.ordem - 1) + 0.1
            s.add(Batalha(aluno_id=aluno.id, modulo_id=modulo_id, perguntas=[], indice=0,
                          vida_aluno=r.randint(10, VIDA_CRIATURA) if venceu else 0, vida_maxima_aluno=VIDA_CRIATURA,
                          vida_treinador=0 if venceu else r.randint(10, treinador["vida"]),
                          vida_maxima_treinador=treinador["vida"], erros=r.randint(0, 2 if venceu else 5),
                          estado="vencida" if venceu else "perdida", pergunta_desde=momento, criado_em=momento))
            s.flush()
            if venceu:
                if final is not None:
                    tentativas = s.scalar(select(func.count()).select_from(Batalha).where(
                        Batalha.aluno_id == aluno.id, Batalha.modulo_id == modulo_id)) or 1
                    progresso = s.scalar(select(ProgressoExercicio).where(
                        ProgressoExercicio.aluno_id == aluno.id, ProgressoExercicio.exercicio_id == final.id))
                    if progresso is None:
                        progresso = ProgressoExercicio(aluno_id=aluno.id, exercicio_id=final.id, tentativas=0)
                        s.add(progresso)
                    progresso.tentativas = tentativas
                    envio = Envio(aluno_id=aluno.id, exercicio_id=final.id, resposta="(batalha vencida contra o treinador)",
                                  correto=True, testes_passados=0, testes_total=0, dicas_vistas=0, criado_em=momento)
                    s.add(envio)
                    self._concluir(aluno, final, progresso, envio, 0, momento)
                return momento
        return momento  # perdeu todas hoje: tenta de novo outro dia


# ---------- montar a turma ----------

def apagar(sessao: Session) -> int:
    """Apaga a turma simulada e os alunos simulados. Tudo deles (envios, progresso, batalhas...) sai junto pelo
    "apagar em cascata" do banco, o mesmo de quando um aluno apaga a própria conta."""
    turma = sessao.scalar(select(Turma).where(Turma.codigo_convite == CODIGO_TURMA))
    ids = list(sessao.scalars(select(Usuario.id).where(Usuario.email.like("simulado%@teste.com"),
                                                        Usuario.papel == "aluno")))
    if ids:
        sessao.execute(delete(Usuario).where(Usuario.id.in_(ids)))
    if turma is not None:
        sessao.execute(delete(Matricula).where(Matricula.turma_id == turma.id))
        sessao.delete(turma)
    sessao.flush()
    return len(ids)


def criar(sessao: Session, alunos: int = 20, semanas: int = 4, semente: int = 42, fim: datetime | None = None) -> Turma:
    """Cria a turma simulada. Os envios vão de `semanas` atrás até `fim` (agora, se não vier)."""
    from app.contas_teste import preparar
    preparar(sessao)  # garante o professor de teste
    professor = sessao.scalar(select(Usuario).where(Usuario.email == EMAIL_PROFESSOR))
    if sessao.scalar(select(Turma).where(Turma.codigo_convite == CODIGO_TURMA)) is not None:
        raise SystemExit("A turma simulada já existe. Use --refazer para apagar e criar de novo.")
    sorteio = random.Random(semente)
    random.seed(semente)  # o sorteio da criatura (servicos/criatura.py) usa o random do Python
    fim = fim or agora()
    inicio = (fim - timedelta(weeks=semanas)).replace(hour=0, minute=0, second=0, microsecond=0)
    turma = Turma(nome=NOME_TURMA, codigo_convite=CODIGO_TURMA, professor_id=professor.id,
                  criada_em=inicio - timedelta(days=1))
    sessao.add(turma)
    sessao.flush()
    hash_senha = senhas.gerar_hash(SENHA)
    perfis = [DISTRIBUICAO[i % len(DISTRIBUICAO)] for i in range(alunos)]
    sorteio.shuffle(perfis)
    simulacao = Simulacao(sessao, sorteio, inicio, fim)
    from app.rotas.contas import VERSAO_AVISO
    for numero in range(1, alunos + 1):
        nome = NOMES[(numero - 1) % len(NOMES)]
        aluno = Usuario(nome=nome, email=EMAIL_ALUNO.format(numero), senha_hash=hash_senha, papel="aluno",
                        apelido=nome.split()[0] if sorteio.random() < 0.5 else None,
                        avatar=sorteio.choice(CORES), aviso_versao=VERSAO_AVISO)
        sessao.add(aluno)
        sessao.flush()
        sessao.add(Matricula(aluno_id=aluno.id, turma_id=turma.id))
        sessao.flush()
        simulacao.aluno(aluno, PERFIS[perfis[numero - 1]])
    sessao.flush()
    return turma


def main() -> None:
    if obter_configuracao().ambiente != "desenvolvimento":
        raise SystemExit("A turma simulada só existe em desenvolvimento (AMBIENTE=desenvolvimento no .env).")
    parser = argparse.ArgumentParser(description="Cria uma turma com alunos simulados.")
    parser.add_argument("--alunos", type=int, default=20)
    parser.add_argument("--semanas", type=int, default=4)
    parser.add_argument("--semente", type=int, default=42, help="a mesma semente gera sempre a mesma turma")
    parser.add_argument("--refazer", action="store_true", help="apaga a turma simulada e cria de novo")
    args = parser.parse_args()
    from app.db import FabricaSessao
    with FabricaSessao() as sessao:
        if args.refazer:
            print(f"    apagados: {apagar(sessao)} alunos simulados")
        turma = criar(sessao, args.alunos, args.semanas, args.semente)
        sessao.commit()
        envios = sessao.scalar(select(func.count()).select_from(Envio).join(Matricula, Matricula.aluno_id == Envio.aluno_id)
                               .where(Matricula.turma_id == turma.id))
        print(f"    {NOME_TURMA} (código {CODIGO_TURMA}): {args.alunos} alunos, {envios} envios em {args.semanas} semanas.")
        print(f"    Entre como {EMAIL_PROFESSOR} para ver o painel, ou como simulado01@teste.com (senha {SENHA}).")


if __name__ == "__main__":
    main()
