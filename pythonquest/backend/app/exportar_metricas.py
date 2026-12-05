"""Exporta os dados de estudo em arquivos CSV, sem identificar ninguém, para a análise das métricas da turma.

    python -m app.exportar_metricas                          todas as turmas, na pasta exportacao-metricas/
    python -m app.exportar_metricas --turma 3 --saida C:/pasta

O que sai: o que cada aluno fez (envios, acertos, erros, tempo, dicas, salas, batalhas), com o aluno trocado por um
código (A01, A02...). O sorteio dos códigos muda a cada exportação: o código não volta ao aluno.
O que NÃO sai: nome, apelido, e-mail, senha, o código que o aluno escreveu e a saída do programa dele.
Pode haver menores de idade entre os alunos (LGPD): entregue para a análise só esta exportação, nunca o banco.

Os horários saem no horário de Brasília. O significado de cada coluna está em DICIONARIO.md, junto dos arquivos."""
import argparse
import csv
import random
from collections import defaultdict
from datetime import datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import PASTA_BACKEND
from app.modelos import (Abertura, Batalha, DicaVista, Envio, Exercicio, Matricula, Modulo, ProgressoExercicio,
                         ProgressoModulo, Turma, Usuario)
from app.servicos.jogador import FUSO, nivel_de

PASTA_PADRAO = PASTA_BACKEND / "exportacao-metricas"


def _hora(momento: datetime | None) -> str:
    return (momento + FUSO).strftime("%Y-%m-%d %H:%M:%S") if momento else ""


def _dia(momento: datetime | None) -> str:
    return (momento + FUSO).strftime("%Y-%m-%d") if momento else ""


def _gravar(pasta: Path, nome: str, colunas: list[str], linhas: list[list]) -> int:
    with open(pasta / nome, "w", newline="", encoding="utf-8") as arquivo:
        escritor = csv.writer(arquivo)
        escritor.writerow(colunas)
        escritor.writerows(linhas)
    return len(linhas)


def exportar(sessao: Session, pasta: Path, turma_id: int | None = None, sorteio: random.Random | None = None) -> dict:
    """Grava os CSVs e o DICIONARIO.md na pasta. Devolve quantas linhas saíram em cada arquivo."""
    pasta.mkdir(parents=True, exist_ok=True)
    sorteio = sorteio or random.SystemRandom()

    consulta = select(Usuario.id).where(Usuario.papel == "aluno")
    if turma_id is not None:
        consulta = consulta.join(Matricula, Matricula.aluno_id == Usuario.id).where(Matricula.turma_id == turma_id)
    ids = list(sessao.scalars(consulta.order_by(Usuario.id)))
    embaralhados = ids[:]
    sorteio.shuffle(embaralhados)
    largura = max(2, len(str(len(ids))))
    codigo = {aluno_id: f"A{n:0{largura}d}" for n, aluno_id in enumerate(embaralhados, start=1)}

    turmas = {t.id: t for t in sessao.scalars(select(Turma))}
    codigo_turma = {tid: f"T{n:02d}" for n, tid in enumerate(sorted(turmas), start=1)}
    turma_de = dict(sessao.execute(select(Matricula.aluno_id, Matricula.turma_id).where(Matricula.aluno_id.in_(ids))).all()) if ids else {}
    entrou = dict(sessao.execute(select(Matricula.aluno_id, Matricula.entrou_em).where(Matricula.aluno_id.in_(ids))).all()) if ids else {}
    modulos = {m.id: m for m in sessao.scalars(select(Modulo))}
    exercicios = {e.id: e for e in sessao.scalars(select(Exercicio))}

    def de_alunos(modelo, ordem):
        if not ids:
            return []
        return sessao.scalars(select(modelo).where(modelo.aluno_id.in_(ids)).order_by(ordem)).all()

    envios = de_alunos(Envio, Envio.criado_em)
    progresso = de_alunos(ProgressoExercicio, ProgressoExercicio.id)
    salas = de_alunos(ProgressoModulo, ProgressoModulo.concluido_em)
    dicas = de_alunos(DicaVista, DicaVista.vista_em)
    aberturas = de_alunos(Abertura, Abertura.aberto_em)
    batalhas = de_alunos(Batalha, Batalha.criado_em)

    xp = defaultdict(int)
    for e in envios:
        xp[e.aluno_id] += e.xp_ganho
    feitos = defaultdict(int)
    for p in progresso:
        feitos[p.aluno_id] += p.concluido_em is not None
    n_salas = defaultdict(int)
    for s in salas:
        n_salas[s.aluno_id] += 1
    usuarios = {u.id: u for u in sessao.scalars(select(Usuario).where(Usuario.id.in_(ids)))} if ids else {}

    contagem = {}
    contagem["alunos.csv"] = _gravar(pasta, "alunos.csv",
        ["aluno", "turma", "entrou_em", "ultimo_acesso", "xp", "nivel", "exercicios_concluidos", "salas_concluidas", "criatura"],
        sorted([[codigo[a], codigo_turma.get(turma_de.get(a), ""), _dia(entrou.get(a) or usuarios[a].criado_em),
                 _dia(usuarios[a].ultimo_acesso_em), xp[a], nivel_de(xp[a]), feitos[a], n_salas[a], usuarios[a].criatura or ""]
                for a in ids]))
    contagem["exercicios.csv"] = _gravar(pasta, "exercicios.csv",
        ["exercicio", "sala", "sala_ordem", "ordem", "titulo", "tipo", "dificuldade", "xp_base", "desafio_final", "assuntos"],
        [[e.id, e.modulo_id, modulos[e.modulo_id].ordem if e.modulo_id in modulos else "", e.ordem, e.titulo, e.tipo,
          e.dificuldade, e.xp_base, int(e.eh_desafio_final), ";".join(e.assuntos or [])]
         for e in sorted(exercicios.values(), key=lambda e: (modulos[e.modulo_id].ordem if e.modulo_id in modulos else 0, e.ordem))])

    tentativa = defaultdict(int)
    linhas = []
    for n, e in enumerate(envios, start=1):
        tentativa[(e.aluno_id, e.exercicio_id)] += 1
        ex = exercicios.get(e.exercicio_id)
        linhas.append([n, codigo[e.aluno_id], e.exercicio_id, ex.modulo_id if ex else "", _hora(e.criado_em),
                       tentativa[(e.aluno_id, e.exercicio_id)], int(e.correto), e.testes_passados, e.testes_total,
                       e.tipo_erro or "", round(e.duracao_ms / 1000) if e.duracao_ms is not None else "", e.dicas_vistas,
                       e.xp_ganho])
    contagem["envios.csv"] = _gravar(pasta, "envios.csv",
        ["envio", "aluno", "exercicio", "sala", "momento", "tentativa", "correto", "testes_passados", "testes_total",
         "tipo_erro", "duracao_s", "dicas_vistas", "xp_ganho"], linhas)
    contagem["progresso.csv"] = _gravar(pasta, "progresso.csv",
        ["aluno", "exercicio", "tentativas", "tentativas_ate_acertar", "concluido_em"],
        sorted([[codigo[p.aluno_id], p.exercicio_id, p.tentativas, p.tentativas_ate_acertar or "", _hora(p.concluido_em)]
                for p in progresso]))
    contagem["salas.csv"] = _gravar(pasta, "salas.csv", ["aluno", "sala", "concluida_em"],
        [[codigo[s.aluno_id], s.modulo_id, _hora(s.concluido_em)] for s in salas])
    contagem["dicas.csv"] = _gravar(pasta, "dicas.csv", ["aluno", "exercicio", "dica", "momento"],
        [[codigo[d.aluno_id], d.exercicio_id, d.indice + 1, _hora(d.vista_em)] for d in dicas])
    contagem["aberturas.csv"] = _gravar(pasta, "aberturas.csv", ["aluno", "exercicio", "momento"],
        [[codigo[a.aluno_id], a.exercicio_id, _hora(a.aberto_em)] for a in aberturas])
    contagem["batalhas.csv"] = _gravar(pasta, "batalhas.csv", ["aluno", "sala", "resultado", "erros", "momento"],
        [[codigo[b.aluno_id], b.modulo_id, b.estado, b.erros, _hora(b.criado_em)] for b in batalhas])
    (pasta / "DICIONARIO.md").write_text(DICIONARIO, encoding="utf-8")
    return contagem


DICIONARIO = """# Dicionário dos dados exportados do PythonQuest

Gerado por `python -m app.exportar_metricas`. Cada aluno aparece só como um código (`A01`, `A02`...), sorteado a cada
exportação: o mesmo aluno pode ter outro código na próxima. Não há nome, e-mail nem o código que o aluno escreveu.
Horários no horário de Brasília (`AAAA-MM-DD HH:MM:SS`). Campo vazio = não se aplica ou não registrado.

## alunos.csv: um aluno por linha
| coluna | o que é |
|---|---|
| aluno | código do aluno |
| turma | código da turma (`T01`...); vazio se o aluno não está em turma |
| entrou_em | dia em que entrou na turma (ou criou a conta) |
| ultimo_acesso | último dia em que entrou no site |
| xp | XP total da trilha (só o primeiro acerto de cada exercício dá XP) |
| nivel | nível pelo XP |
| exercicios_concluidos | exercícios acertados pelo menos uma vez |
| salas_concluidas | salas (módulos) concluídas |
| criatura | espécie da criatura, se o ovo já chocou |

## exercicios.csv: o catálogo
| coluna | o que é |
|---|---|
| exercicio | id do exercício |
| sala, sala_ordem | sala (módulo) e a posição dela na trilha |
| ordem | posição do exercício na sala |
| titulo | título |
| tipo | programa, completar, montar, achar_erro, multipla_escolha ou conceito |
| dificuldade | facil, intermediario ou avancado (os avançados são opcionais) |
| xp_base | XP do exercício antes de bônus e descontos |
| desafio_final | 1 = é a batalha contra o treinador no fim da sala |
| assuntos | assuntos do exercício, separados por `;` |

## envios.csv: cada resposta enviada (a tabela principal)
| coluna | o que é |
|---|---|
| envio | número do envio, em ordem de tempo |
| aluno, exercicio, sala | quem, em qual exercício e em qual sala |
| momento | quando enviou |
| tentativa | 1 = primeira tentativa do aluno nesse exercício, 2 = segunda... |
| correto | 1 = acertou, 0 = errou |
| testes_passados, testes_total | casos de teste que passaram, de quantos (0 e 0 na vitória da batalha) |
| tipo_erro | o erro, quando errou: saida_errada, SyntaxError, NameError, alternativa_errada, tempo_esgotado... |
| duracao_s | segundos entre abrir o exercício e enviar (no máximo 1800) |
| dicas_vistas | dicas que o aluno já tinha aberto nesse exercício quando enviou |
| xp_ganho | XP que o envio deu (só no primeiro acerto; 0 nos outros) |

## progresso.csv: um aluno x exercício por linha
| coluna | o que é |
|---|---|
| tentativas | quantas vezes enviou |
| tentativas_ate_acertar | em qual tentativa acertou pela primeira vez (vazio = ainda não acertou) |
| concluido_em | quando acertou pela primeira vez |

## salas.csv, dicas.csv, aberturas.csv, batalhas.csv
- **salas.csv**: quando cada aluno concluiu cada sala.
- **dicas.csv**: cada dica aberta (`dica` = 1ª, 2ª... dica do exercício).
- **aberturas.csv**: cada vez que o aluno abriu um exercício (dá para ver quem abre e não envia).
- **batalhas.csv**: cada batalha contra o treinador: `resultado` = vencida, perdida, andamento ou cancelada; `erros` = linhas digitadas erradas.

## Cuidados
- Pode haver menores de idade entre os alunos: não tente descobrir quem é quem, e não junte com outras fontes.
- Os dados da "Turma simulada" (alunos simulado01 a simulado20, criados por `python -m app.turma_simulada`) são
  inventados: servem para preparar a análise, não para tirar conclusões sobre alunos de verdade.
"""


def main() -> None:
    parser = argparse.ArgumentParser(description="Exporta os dados de estudo em CSV, sem identificar os alunos.")
    parser.add_argument("--turma", type=int, help="id da turma (padrão: todas)")
    parser.add_argument("--saida", type=Path, default=PASTA_PADRAO, help=f"pasta de saída (padrão: {PASTA_PADRAO})")
    args = parser.parse_args()
    from app.db import FabricaSessao
    with FabricaSessao() as sessao:
        contagem = exportar(sessao, args.saida, args.turma)
    for nome, linhas in contagem.items():
        print(f"    {nome}: {linhas} linhas")
    print(f"    Arquivos em {args.saida.resolve()} (o significado das colunas está em DICIONARIO.md)")


if __name__ == "__main__":
    main()
