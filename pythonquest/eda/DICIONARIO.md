# Dicionário dos dados exportados do PythonQuest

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
