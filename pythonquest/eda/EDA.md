### Qualidade dos dados
- Dados coletados de apenas uma turma
- Sem duplicatas
- **XP**: o xp de cada aluno bate exatamente com a soma de `xp_ganho` dos envios.
- **Exercícios concluídos**: exercicios_concluidos bate com as linhas de progresso.csv para todos os alunos.
- **Nulos esperados**:
    - `criatura` está vazia para os 3 alunos que abandonaram (A02, A09, A16).
- **Desafios finais**: não têm registro em `aberturas.csv`, e o envio sai da batalha.
- **Divergência pequena**: em 5 pares aluno/exercício de desafio final, `progresso.tentativas` é maior que o número de envios registrados. 
    - Provavelmente as derrotas em batalha não geram linha em envios. (Precisa de revisão)
--- 
### 1. Visão geral
| Métrica | Valor |
|---|---|
| Taxa de acerto geral | 63,8% |
| Envios com 1 tentativa / 2 / 3 ou mais | 464 / 172 / 91 |
| Duração mediana (acertos / erros) | 251 s / 211 s |
| Envios com dica vista | 15,3% (111 de 727) |
| Batalhas vencidas | 27 de 36 (75%) |
| XP médio por aluno | 504 |
---
### 2. Perfis de alunos
- **Concluíram tudo (10 alunos):** A05, A07, A10, A11, A13, A14, A15, A17, A19 e A20. Todos têm as 2 salas completas e acertam 65% a 84% dos envios usando poucas dicas.
- **Travados em condicionais (7 alunos):** A01, A03, A04, A06, A08, A12 e A18. Fecharam fundamentos e estacionaram com 15 a 22 exercícios. Quatro deles ainda acessaram nos últimos dias (A04, A08 e A12 em 05/12, A06 em 04/12).
  - Os exercícios pendentes são quase sempre os intermediários e avançados, e eles seguem fazendo os fáceis. O gargalo parece ser a transição de dificuldade.
  - A06 é o caso mais crítico: 26% de acerto, 42 dicas e 7,7 h de plataforma. A01 e A12 também usam muitas dicas (24 e 15).
- **Abandono precoce (3 alunos):** A02, A09 e A16 saíram em 14 a 15/11, com 4 a 6 exercícios e nenhuma sala concluída. Nenhum deles chegou a uma batalha.

**Criaturas** 
- `independente` tem o maior XP médio (780)
- `persistente` o menor entre os que têm criatura (453)


**Correlações entre alunos**
- Dias ativos e exercícios concluídos: 0,89.
- Taxa de acerto e dicas: -0,73.
- Envios e acerto: apenas 0,11. 
  - Quem envia mais não necessariamente acerta mais.
---
## 3. Exercícios e dificuldade
 
| Dificuldade | Envios | Acerto | Mediana de duração | Dicas por envio |
|---|---|---|---|---|
| Fácil | 415 | 68% | 126 s | 0,16 |
| Intermediário | 250 | 54% | 381 s | 0,25 |
| Avançado | 62 | 74%* | 530 s | 0,08 |
 
**Os mais difíceis (menor taxa de acerto):**
 
1. `fundamentos-i5` "Nome grudado": 36% de acerto, mediana de 477 s e 31 dicas. É o exercício mais problemático. Um aluno (A06) precisou de 15 tentativas.
2. `condicionais-i4` "Positivo, negativo ou zero": 45%.
3. `fundamentos-i1` "Calculadora de soma": 49%, com 10 dicas.
4. `condicionais-a1` "Ano bissexto": 50%, mediana de 533 s.
5. `fundamentos-i3` "Área do retângulo": 52%.
 
**Por tipo** 
- Achar_erro tem o menor acerto (52%) e as mais dicas (0,41 por envio). 
- Programa e completar ficam em 62%. 
- Conceito, múltipla escolha e montar ficam em 69% a 71%.
 
**Por sala** 
- Condicionais tem acerto maior (71%) que fundamentos (60%), mas isso mistura perfis. Quem chegou a condicionais já superou fundamentos.
 
## 4. Erros
 
- Os erros mais comuns são `saida_errada` (31%) e `alternativa_errada` (24%), que são erros de lógica ou de conceito.
-  Entre os erros de código, o `SyntaxError` lidera com 17,5% de todos os erros. Depois vêm `TypeError` (8%), `NameError` (6,5%), `IndentationError` (5,7%) e `ValueError` (3,8%). `EOFError` e `IndexError` são raros.
 
Em programa, `IndentationError` aparece mais (11 casos), o que combina com a dificuldade com blocos if/else. `SyntaxError` é o erro de código mais comum em todos os tipos.
 
## 5. Dicas e XP
 
- **Mais dicas, menos acerto:** com 0 dicas o acerto é de 62%, com 1 dica é de 71% e com 2 dicas cai para 41%. Pedir a segunda dica costuma indicar que o aluno está realmente travado (6,7 tentativas em média).
- **Penalização de XP:** cada dica reduz o XP ganho. Em exercício fácil, a média é 13,6 com 0 dicas, 7,1 com 1 e 4,8 com 2. A tentativa também pesa: XP fácil de 15 na 1ª tentativa, 8,7 na 2ª e 6,3 na 3ª.
- **Concentração:** 3 alunos (A01, A06 e A12) concentram 40 das 81 aberturas de dica, ou 49% do total.
 
## 7. Evolução temporal
 
| Semana | Envios | Alunos ativos | Acerto |
|---|---|---|---|
| 02–08/11 | 56 | 11 | 68% |
| 09–15/11 | 208 | 19 | 65% |
| 16–22/11 | 175 | 16 | 70% |
| 23–29/11 | 183 | 17 | 60% |
| 30/11–06/12 | 105 | 12 | 56% |
 
- A atividade atinge o pico na 2ª semana (19 alunos) e vai caindo.
- O acerto cai nas duas últimas semanas, quando os alunos entram em condicionais e começam a enfrentar exercícios intermediários e avançados.
- **Horários:** há dois picos, de manhã (9h a 10h) e à noite (19h a 21h).
- **Dias da semana:** sábado (144 envios) e domingo (126) são os dias mais movimentados, e quinta e sexta os mais fracos (72 a 75).
- Entre abrir e concluir um exercício, a mediana é de 3,5 min. A média é distorcida por reaberturas dias depois (máximo de ~8 dias).
 
## 8. Pontos de atenção
 
1. Os 7 alunos travados em condicionais, principalmente A06, A01 e A12, que também são os maiores usuários de dica.
2. O exercício `fundamentos-i5` (taxa de acerto de 36%) merece revisão de enunciado ou de dicas.
3. A queda de acerto e de atividade nas últimas semanas pode indicar que a transição para intermediário/avançado é abrupta.
4. Os 3 abandonos aconteceram na primeira semana. Vale um alerta de inatividade em torno de 5 a 7 dias.
 
## Limitações
 
20 alunos em uma única turma, então as correlações são só indicativas. Os desafios finais têm medições diferentes dos demais exercícios (sem duração, sem abertura), por isso conviria analisá-los separadamente.