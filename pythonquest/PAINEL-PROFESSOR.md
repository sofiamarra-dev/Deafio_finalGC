# Painel do professor e atividades extras: documento de desenho

Status em 03/12/2026: **desenho fechado, nada implementado.**
Este arquivo é a fonte da verdade do novo painel do professor e das atividades extras. O `CLAUDE.md` aponta para cá.

---

## 0. Como usar este documento (para o Claude Code)

**Tudo aqui está decidido pela pessoa**, exceto o que tiver um destes selos:

- **[TÉCNICO]**: detalhe de implementação (nome de tabela, campo, rota, organização do código). **Você decide**,
  seguindo o estilo do código atual e as regras deste documento. Não precisa perguntar.
- **[ABERTO]**: ainda sem decisão. Não escolha sozinho; pergunte antes de implementar a parte que depende dele.

Regras para trabalhar:

1. Antes de começar, traga o que houver de novo: `git fetch origin`, `git checkout testepainelprofessor`,
   `git merge origin/claude/project-thread-nzmv3s`. Depois rode `bash pythonquest/rodar/mac.sh --so-preparar`
   (ou o `.bat` no Windows).
2. Siga **1:1 o estilo do projeto**: mesmos padrões de arquivos, nomes em português, componentes e CSS que já existem.
   Antes de criar algo, procure se já existe parecido (seção 2) e reaproveite.
3. Valem as regras do `CLAUDE.md`: o servidor decide tudo (nota, XP, prazo, permissões); nenhuma tela mostra número
   inventado; nenhum botão sem função; textos simples em português; cada funcionalidade com testes em `backend/testes/`.
4. Implemente **por fases** (seção 15). Cada fase termina com os testes dela passando e algo usável.
5. Os nomes de tabelas e campos citados são exemplos **[TÉCNICO]**; as **regras** não são.
6. Se encontrar algo no código que contradiz este documento, pare e pergunte. Quando uma decisão mudar, atualize este
   arquivo e o histórico (seção 18).

---

## 1. Resumo em poucas linhas

- O professor monta **atividades** (conjuntos de questões e materiais) numa **biblioteca** dele, sem turma.
- Para usar numa turma, ele **publica** a atividade: escolhe a turma, quando abre, prazo, tentativas e recompensas.
  A publicação é uma **cópia**, então cada turma tem a sua.
- O aluno responde **questão por questão** com "Verificar", como na trilha, e no fim vê um **resumo**.
- As atividades extras dão **XP da turma** (conta só no ranking da turma) e **conquistas do professor**.
  **Nunca** dão bytes, XP da trilha, nível ou itens da loja.
- O painel do professor vira um painel com **abas** e um **seletor de turma**.
- Uma IA pode gerar questões a partir de um PDF; tudo entra como **rascunho** para o professor revisar.

---

## 2. O que o código já tem (lido em 03/12/2026, branch `claude/project-thread-nzmv3s`)

| Assunto | Como está hoje | O que fazer |
|---|---|---|
| Ranking da turma | `servicos/ranking.py`: soma `Envio.xp_ganho` (XP da trilha) dos colegas das turmas do aluno | Somar o XP da turma a isso (seção 9.6). Ranking geral e da semana não mudam |
| Conta do XP da trilha | `servicos/jogador.py` `calcular_xp`: +50% de primeira, -10% por erro, -15% por dica, mínimo 40%, +50 por sala | As extras usam a mesma conta (seção 9.1) |
| Fluxo do exercício | `paginas/exercicio.js`: "Verificar", tenta de novo na hora, explicação a partir do 2º erro, tela "Mandou bem!" | A tela da questão extra reaproveita esse fluxo e esses componentes |
| Correção | `correcao/corretor.py` `corrigir(...)` serve trilha e extras; entende `multipla_escolha`, `conceito`, `completar`, `montar`, `achar_erro`, `programa` (modos stdin, funcao, variavel) | É o motor das extras. Todos os tipos ficam disponíveis passando os campos certos |
| Telas por tipo | `frontend/js/exercicios/`: `multipla-escolha.js`, `montar.js`, `completar.js`, `editor.js`, `licao.js` | Reaproveitar para o aluno; o editor do professor ganha uma parte por tipo |
| Formato do conteúdo | `backend/conteudo/LEIA-ME.md` (YAML da trilha) | Os campos de cada tipo nas extras seguem os mesmos nomes |
| Extras de hoje | `modelos/extras.py`: cada linha é uma questão solta presa a uma turma; só 3 tipos; sem XP; PDF guardado no banco | **Substituir** pelo modelo novo. Os dados atuais **podem ser descartados** (nada em produção) |
| Leitura de PDF | `servicos/extras.py`: `texto_do_pdf` (pypdf) e `questoes_do_texto` (acha "1) ... a) ... Resposta: b") | Reaproveitar na importação sem IA e para mandar texto à IA |
| Conquistas do sistema | `ranking.conquistas`: 7 conquistas calculadas ("Primeiro passo"...), no perfil; dão 15 bytes cada e liberam títulos | **Não mexer.** As do professor são separadas (seção 11) |
| Turmas | `Matricula` aceita várias turmas por aluno; `POST /api/turma` entra sem sair; `DELETE /api/turma/{id}` deixa o aluno sair | Mudar para as regras da seção 4 |
| Gráficos | `componentes/graficos.js`: barras em HTML e CSS (`graficoAtividade`, `barrasPorcentagem`), usadas em "Minha evolução" e no painel atual | Gráfico novo entra nesse arquivo, no mesmo estilo. Sem biblioteca |
| Painel atual | `paginas/professor.js` com `layoutPublico`, rota `#professor/turma/ID`; dados de `servicos/painel.py` | Vira o painel com abas (seção 12) |
| IA | `ia/provedores.py`: `responder(instrucoes, pedido) -> str`; nenhuma IA ligada; config no `.env` | Novo uso "gerar atividade" com a mesma interface (seção 14) |
| Relógio de teste | `testes/relogio.py` | Usar nos testes de agendamento e prazo |

---

## 3. Nomes usados neste documento

| Nome | O que é |
|---|---|
| **Biblioteca** | Onde ficam as atividades e as conquistas de um professor. Não pertence a turma nenhuma |
| **Atividade** | Conteúdo da biblioteca: título e uma lista de **itens** |
| **Item** | Uma **questão** (de um dos tipos) ou um **material** de leitura |
| **Publicação** | Uma atividade aplicada numa turma: cópia do conteúdo + datas, prazo e regras daquela turma |
| **Verificar** | O aluno confere uma questão; o servidor corrige só aquela |
| **Tentativa** | Uma passada do aluno pela publicação, da primeira questão até o resumo |
| **XP da trilha** | O XP de hoje (`Envio.xp_ganho`): ranking geral, nível, bytes |
| **XP da turma** | XP das atividades extras: **só** no ranking da turma |
| **Conquista do sistema** | As 7 que já existem, calculadas sozinhas |
| **Conquista do professor** | Criada pelo professor, dada por atividade ou na mão |

No código e na interface, sempre diferenciar **XP da trilha** e **XP da turma**. Nunca guardar os dois na mesma coluna.

---

## 4. Turmas

- No MVP, **um aluno está em uma turma só**.
- **Só o professor tira um aluno da turma** (botão "Tirar da turma" na aba Alunos, com confirmação).
  O aluno não sai sozinho: a rota `DELETE /api/turma/{id}` e o botão de sair deixam de existir para o aluno.
- Se o aluno, já numa turma, tentar entrar em outra com um código, o servidor recusa e a tela mostra:
  "Você já está na turma X. Para entrar em outra, peça ao professor para te tirar dela."
- **Encerrar turma** (fim do semestre): a turma vira encerrada, os alunos ficam livres para entrar em outra, não dá
  mais para publicar nela, e o que foi gravado (XP da turma, conquistas, respostas) continua no banco.
- Aluno tirado da turma: o que ele ganhou continua gravado, mas não aparece mais no ranking daquela turma.
- As tabelas novas guardam `turma_id` mesmo assim, para não precisar refazer se um dia o aluno puder ter várias turmas.
- **[TÉCNICO]** Se o banco local tiver alunos em mais de uma turma, a migração pode manter só a matrícula mais recente.

---

## 5. Biblioteca e atividades

### 5.1 Biblioteca

- Tudo o que o professor cria (atividades e conquistas) fica **na biblioteca dele**, não numa turma.
- Ele monta a atividade sem turma e escolhe a turma **só na hora de publicar**. A mesma atividade pode ser publicada
  na turma A, depois na turma B, no semestre seguinte.
- Estados da atividade na biblioteca: **rascunho** (pode estar incompleta) e **pronta** (passa no validador).
- O professor só vê e publica atividades da **própria** biblioteca.

### 5.2 Itens e tipos

- Uma atividade tem uma lista ordenada de itens. Cada item é um **material** ou uma **questão**.
- Tipos de questão: `multipla_escolha` (marcar), `montar` (ordenar blocos), `completar` (encaixar na lacuna),
  `achar_erro` e `programa` (escrever código). Os campos de cada tipo seguem o YAML da trilha (`conteudo/LEIA-ME.md`).
- Material: texto para ler (e o PDF original, se veio de um). **Não dá XP** e não conta para o bônus.
- A correção usa o `corrigir` que já existe. Nada de motor paralelo.
- **[TÉCNICO]** Organizar os tipos num registro (validar, corrigir, versão sem gabarito para o aluno, e se uma mudança
  altera a correção), em vez de `if/else` espalhado. Antes, leia como a trilha valida, corrige e mostra cada tipo, e
  aproveite ao máximo. No frontend, reaproveitar os arquivos de `js/exercicios/`.

### 5.3 Formato JSON (importação)

- Um formato só, usado pela importação de JSON, pela IA e pelo editor, passando **pelo mesmo validador**.
- O JSON traz só conteúdo: título e itens. **Datas, prazo e recompensas não vão no JSON** (são escolhidos ao publicar),
  para o mesmo arquivo servir para várias turmas. O XP de cada questão pode vir no JSON (opcional).
- O formato tem um número de versão (`"formato": 1`) para poder mudar no futuro sem quebrar arquivos antigos.
- Erros de validação em português que o professor entende ("Questão 3: marque exatamente uma alternativa correta.").
- **[TÉCNICO]** Nomes exatos dos campos, seguindo o YAML da trilha. Exemplo só para ilustrar:

```json
{
  "formato": 1,
  "titulo": "Revisão de listas",
  "itens": [
    { "tipo": "material", "titulo": "Resumo", "texto": "..." },
    { "tipo": "multipla_escolha", "titulo": "...", "enunciado": "...",
      "alternativas": [ { "texto": "...", "correta": true, "explicacao": "..." }, { "texto": "..." } ] },
    { "tipo": "programa", "titulo": "...", "enunciado": "...", "modo_teste": "stdin",
      "casos": [ { "entrada": "4", "saida": "8", "visivel": true }, { "entrada": "10", "saida": "20" } ] }
  ]
}
```

### 5.4 Criar e importar

- Três jeitos de criar: **do zero** no editor, **importar JSON** e **importar PDF**.
- Tudo o que é importado entra como **rascunho** na biblioteca.
- PDF **sem IA**: continua o leitor atual (o texto vira material e as questões no formato "1) ... a) ... Resposta: b"
  viram questões de múltipla escolha), tudo como itens de **uma** atividade em rascunho.
- PDF **com IA**: seção 14.

### 5.5 Editor

- O professor edita tudo: enunciado, alternativas, blocos, casos de teste, dicas, explicação, ordem dos itens; cria,
  apaga e reordena itens.
- O rascunho pode ser salvo **incompleto**; o editor mostra o que falta. Para publicar, precisa passar no validador.
- **Valor de XP**: o editor tem um **valor padrão** para todas as questões e uma **caixinha de valor** em cada questão.
  Questão sem valor próprio usa o padrão; se o padrão mudar, essas questões acompanham; as que têm valor próprio ficam
  como estão. A caixinha mostra o padrão em cinza quando a questão usa o padrão.
- O editor mostra o total ao vivo, mas quem calcula o total que vale é o servidor.

---

## 6. Publicação

### 6.1 Publicar é copiar

- Ao publicar, o servidor **copia** o conteúdo da atividade para dentro da publicação.
- Editar a atividade na biblioteca **não muda** publicações existentes; vale para as próximas.
- Editar uma publicação muda **só aquela turma**. Ao salvar, o editor pergunta: "Aplicar esta correção também na
  biblioteca?".
- Uma publicação antiga **nunca é recalculada** por causa de mudança em outra turma ou na biblioteca.
- A mesma atividade não pode ter duas publicações **ativas** na mesma turma ao mesmo tempo.
- Não dá para publicar em turma encerrada.

### 6.2 Datas e status

- Campos: `estado` (`publicada` ou `arquivada`), `abre_em` (vazio = abre na hora) e `fecha_em` (prazo, opcional).
- Datas guardadas em **UTC**. O professor digita e vê no horário de Brasília (`America/Sao_Paulo`).
- O status mostrado é **calculado** comparando as datas com o relógio do servidor. **Sem cron.**

| estado | datas | Aluno vê? | Rótulo no painel |
|---|---|---|---|
| publicada | `abre_em` no futuro | não | Agendada para 05/12 às 14:00 |
| publicada | já abriu; sem prazo ou prazo no futuro | sim | No ar |
| publicada | `fecha_em` no passado | sim (seção 9.3) | Encerrada |
| arquivada | qualquer | não | Arquivada |

- Depois que a publicação abriu, `abre_em` não muda mais. O prazo (`fecha_em`) pode ser estendido a qualquer momento.

### 6.3 Ações do professor numa publicação

| Ação | Quando pode | O que faz |
|---|---|---|
| Publicar agora / Agendar | atividade pronta | cria a publicação na turma escolhida |
| Editar | sempre | seção 6.4 |
| Cancelar publicação | só se nenhum aluno respondeu | apaga a publicação; a atividade continua na biblioteca |
| Arquivar | sempre | esconde dos alunos; XP e conquistas ganhos continuam valendo |
| Excluir de vez | sempre, na área de perigo | seção 6.5 |
| Liberar nova tentativa para quem já respondeu | depois de mudar a correção de uma questão | dá 1 tentativa extra a cada aluno que já respondeu (mesmo mecanismo do "destrancar", seção 8.6) |
| Trancar / destrancar um aluno | sempre | seção 8.6 |

### 6.4 Editar uma publicação que já tem respostas

- Mudanças que **não mudam a correção** (título, enunciado, texto do material, dicas, explicação, prazo): valem na hora.
- Mudanças que **mudam a correção** (gabarito, alternativas, casos de teste, blocos, tipo):
  - o editor avisa quantos alunos já responderam aquela questão;
  - a questão ganha uma **versão** nova; cada "Verificar" guarda a versão em que foi corrigido;
  - o gabarito novo vale **só para as próximas respostas**; respostas antigas mantêm a nota (sem recorrigir);
  - quem foi marcado certo pelo gabarito errado **mantém o XP**;
  - o editor oferece "Liberar nova tentativa para quem já respondeu".
- Apagar uma questão que já tem respostas = **esconder** (o histórico não quebra).
- **Valores de XP travam**: o XP de uma questão não muda depois que alguém recebeu XP por ela; o bônus não muda depois
  que alguém recebeu o bônus.
- Adicionar uma questão depois que alguém já ganhou o bônus: quem ganhou continua com ele; quem não ganhou precisa de
  uma tentativa com todas certas, incluindo a nova.

### 6.5 Excluir de vez

Para atividade criada por engano ou de teste. Apaga a publicação, todas as respostas, o XP da turma pago por ela e as
conquistas dadas automaticamente por ela. É a **única exceção** à regra "recompensa nunca é retirada", então:

- fica numa **área de perigo**, separada dos outros botões;
- antes, a tela mostra o que vai sumir com números reais ("12 alunos perdem 340 XP da turma; 3 perdem a conquista X");
- o professor confirma **digitando o nome da atividade**;
- não tem como desfazer.

---

## 7. O que o aluno vê

### 7.1 Lista de atividades

- Na aba de extras do aluno: só as publicações **da turma dele** que estão **no ar ou encerradas**.
- Selo **"nova"** quando a publicação abriu e o aluno ainda não a abriu. Some quando ele abre. Sem notificação.
- **Toda** rota de aluno filtra publicada e `abre_em <= agora`. Pedir pelo id uma publicação escondida (rascunho,
  agendada, arquivada, de outra turma) ou um id que não existe dá **404**, com a mesma tela nos dois casos.

### 7.2 Tela de "não encontrada" (easter egg)

Em vez de um erro seco, o frontend mostra **uma frase sorteada** desta lista:

1. "O que você está fazendo aqui, espertinho?"
2. "Tentando espiar a atividade antes da hora? Boa tentativa!"
3. "Essa porta ainda está trancada. Volte pela trilha!"
4. "Sua criatura farejou, farejou... e não achou nada por aqui."
5. "Erro 404: atividade não encontrada (ou muito bem escondida)."

### 7.3 Descritivo "Como funciona o XP desta atividade"

- Fica no topo da atividade. É **montado pelo servidor a partir da configuração real** da publicação, nunca escrito à
  mão. Só aparecem as linhas que se aplicam, e ele muda sozinho se o professor mudar a configuração. Exemplo:

> **Como funciona o XP desta atividade**
> - Cada questão vale o XP indicado nela. Total: 550 XP.
> - Acertando de primeira, a questão vale 50% a mais. Cada erro antes de acertar tira 10%.
> - Acertando todas numa mesma tentativa, você ganha mais 55 XP de bônus.
> - Prazo: 10/12 às 23:59. Depois do prazo, cada acerto vale 40% do XP.
> - Você tem 3 tentativas. Em cada uma, refaz só o que errou. Cada acerto só conta uma vez.
> - Completando no prazo, você ganha a conquista "Mestre das listas".
> - Esse XP conta só no ranking da sua turma.

---

## 8. Tentativas e correção

### 8.1 Como o aluno responde

- **Questão por questão**, como na trilha (estilo Duolingo): responde, clica em **"Verificar"**, o servidor corrige
  só aquela questão e a tela mostra o resultado na hora. Depois ele vai para a próxima.
- Questões `programa` são corrigidas no "Verificar" delas, com "corrigindo..." enquanto os testes rodam.
- No fim da tentativa aparece o **resumo**: quantas acertou, XP de cada questão, bônus (se ganhou) e se ainda pode tentar.
- A tentativa em andamento fica **salva no servidor** a cada "Verificar": se fechar a página, continua de onde parou.
- O que o aluno digitou e ainda não verificou fica guardado no navegador, só para não perder ao recarregar.
  O que vale é sempre o que o servidor corrigiu.

### 8.2 Opções de tentativa (escolhidas pelo professor ao publicar)

1. **Número de tentativas da publicação**: 1, 2, 3... ou sem limite. Uma tentativa nova só começa depois que o aluno
   chegou ao resumo da anterior. Na tentativa nova, ele refaz **só as questões que errou**; as certas continuam certas
   e aparecem marcadas.
2. **Tentar de novo a questão na hora** (sim/não):
   - **não**: um "Verificar" por questão em cada tentativa. Errou, segue para a próxima e corrige na tentativa seguinte;
   - **sim**: pode verificar de novo na hora, até o **limite de "Verificar" por questão** que o professor define
     (por exemplo 3, ou sem limite).

Exemplos de combinação (só exemplos; **não** existem atalhos prontos na tela):

| Objetivo | Tentativas | Tentar na hora |
|---|---|---|
| Prova (uma chance) | 1 | não |
| Lista para praticar | sem limite | sim |
| Desafio | 3 | não |

### 8.3 O que aparece depois de cada "Verificar"

- **Acertou**: mensagem de acerto, o XP da turma ganho e a explicação da questão.
- **Errou e ainda pode tentar**: só que errou, **sem a resposta certa** (senão a próxima tentativa vira cópia).
- A **resposta certa** e a explicação das que errou aparecem quando ele não pode mais tentar: depois do prazo (se não
  aceita atrasadas), sem tentativas sobrando, trancado ou depois de "Ver gabarito".

### 8.4 Botão "Ver gabarito"

Mostra as respostas certas na hora, mas **tranca a publicação para aquele aluno**. Antes, a tela confirma:
"Se você ver o gabarito, não vai poder enviar esta atividade de novo. O XP que você já ganhou continua seu."
Depois disso ele não ganha mais XP nem bônus nela.

### 8.5 Proteção contra chute

O risco foi registrado pela pessoa (o aluno chuta alternativas até acertar) e ela acha que os benefícios das novas
tentativas são maiores. As proteções são:

- os limites de tentativas (8.2);
- o XP menor a cada erro antes do acerto (9.1);
- o painel mostra **quantos "Verificar" cada aluno fez** em cada questão, para o professor trancar quem abusar.

### 8.6 Trancar e destrancar por aluno

- **Trancar**: o aluno não envia mais tentativas nem "Verificar" (por exemplo, suspeita de cola).
- **Destrancar**: dá ao aluno **uma** tentativa extra, mesmo com o número de tentativas esgotado ou depois de "Ver
  gabarito" (nesse caso a tela avisa o professor antes).
- Fica na aba Alunos e na lista de respostas da publicação.
- **[TÉCNICO]** Uma linha por aluno e publicação, com algo como `trancada`, `tentativas_extras` e `viu_gabarito`.

---

## 9. XP da turma

### 9.1 Conta do XP de uma questão

Igual à trilha (`calcular_xp`). O fator começa em 100% e:

- **+50%** se acertou no **1º "Verificar"** (bônus de primeira);
- **-10%** por "Verificar" errado antes do acerto (padrão; o professor pode mudar ao publicar; 0% desliga). Contam todos
  os "Verificar" daquela questão, na hora ou em tentativas anteriores;
- **-15%** por dica aberta, **só se** o professor marcar "dicas tiram XP";
- **nunca abaixo de 40%**.

Se o acerto veio depois do prazo, multiplica pela porcentagem de atraso (9.3). Arredonda **para baixo**, só no fim.

| Situação (questão de 100 XP, atraso de 40%) | XP |
|---|---|
| Acertou de primeira | 150 |
| Acertou no 2º "Verificar" | 90 |
| Acertou no 3º "Verificar" | 80 |
| Acertou no 2º, com 1 dica e "dicas tiram XP" marcado | 75 |
| Acertou no 9º "Verificar" | 40 (mínimo) |
| Acertou no 2º, depois do prazo | 36 |

- O XP de cada questão é pago **uma vez só**, no **primeiro acerto**. Responder de novo nunca paga de novo.
- **[TÉCNICO]** Reaproveitar a conta de `calcular_xp` (ou extrair a parte comum) para as duas regras não ficarem
  diferentes sem querer. A função **só calcula**; quem chama decide onde gravar: trilha em `Envio.xp_ganho`, extras no
  extrato do XP da turma (9.5). Os testes garantem que um nunca vaza para o outro.

### 9.2 Bônus por completar todas

- Valor: **porcentagem da soma dos valores base** das questões (sem o bônus de primeira). Padrão **10%**, o professor
  muda ao publicar (0% = sem bônus).
- Pago no fim de uma tentativa em que **todas as questões estão certas**. As acertadas em tentativas anteriores contam
  como certas.
- Com "tentar de novo na hora" **ligado**: só se o aluno acertou todas no **1º "Verificar"** de cada uma naquela tentativa.
- Não sofre a redução por erro nem por dica. Só o atraso vale para ele (pela hora do último acerto da tentativa).
- Material não conta.

Exemplo: 4 questões, padrão 100 e uma com 250.

| | XP |
|---|---|
| Soma base | 100 + 100 + 100 + 250 = 550 |
| Bônus (10% de 550) | 55 |
| Total base | 605 |
| Máximo (todas de primeira) | 550 × 150% + 55 = 880 |

| Tentativa | O que aconteceu | XP |
|---|---|---|
| 1 | acerta as 3 de 100 de primeira, erra a de 250 | 3 × 150 = 450, sem bônus |
| 2 | acerta a de 250 (2º "Verificar" dela) | 250 × 90% = 225, + 55 de bônus |

Total: 730.

### 9.3 Prazo e atraso

- "No prazo" é decidido pela **hora do servidor** em cada "Verificar", nunca pela hora do navegador.
- **Aceita entregas depois do prazo?** Se não, o servidor recusa "Verificar" depois do prazo (o aluno ainda vê a
  atividade e, aí sim, o gabarito).
- Se aceita: **recompensa depois do prazo** em **porcentagem** (0% a 100%; sem valor fixo). 0% = "pode fazer
  atrasado, só para treinar".
- Se o professor estender o prazo, o que ainda não foi pago passa a estar no prazo. O que já foi pago não muda.

Exemplo, com a atividade de 9.2 e 40% depois do prazo: na tentativa 1, no prazo, acerta as 3 de 100 de primeira (450)
e erra a de 250. Na tentativa 2, depois do prazo, acerta a de 250: 250 × 90% × 40% = 90. Completou depois do prazo,
então o bônus vale 40% de 55 = 22. **Total: 562.**

### 9.4 Limites

- Em constantes, para pegar erro de digitação: até **1000 XP por questão**; bônus e atraso de **0% a 100%**.
- **Recompensa já dada nunca é retirada** (a única exceção é "Excluir de vez", 6.5).

### 9.5 Extrato do XP da turma

- Cada pagamento vira uma linha num **extrato** separado: aluno, turma, publicação, questão (vazia no bônus), XP,
  motivo e data.
- O banco impede pagar a mesma questão duas vezes ao mesmo aluno na mesma publicação, e o bônus também.
- O aluno vê "de onde veio meu XP da turma" (por exemplo "+250, questão 4 de Listas"; "+55, bônus de Listas").
  O professor também vê, na aba Alunos.
- XP e conquistas de publicação **arquivada** continuam valendo.
- **[TÉCNICO]** Nome da tabela e dos campos.

### 9.6 Ranking da turma

- **Ranking da turma = XP da trilha + XP da turma**, com as duas colunas e o total na tela.
- O ranking geral, o da semana, o nível e os bytes **não leem** o extrato do XP da turma.

---

## 10. Painel de configuração ao publicar

Depois de terminar o conteúdo, o professor vai para esta tela. Tudo é escolhido **por publicação**.

| Controle | Exemplo | Observação |
|---|---|---|
| Turma | 3º ano B | Só turmas do professor, não encerradas |
| Abre em | agora ou 05/12 14:00 | Agendamento (6.2) |
| Total da atividade | 605 XP (até 880) | Só mostra. Os valores de cada questão vêm do editor |
| Bônus por completar | 10% | 9.2 |
| Prazo | 10/12 23:59 | Opcional. Sem prazo, os controles de atraso ficam escondidos |
| Aceita depois do prazo? | sim / não | 9.3 |
| Recompensa depois do prazo | 40% | Só aparece se aceita |
| Número de tentativas | 1, 2, 3... ou sem limite | 8.2 |
| Tentar de novo na hora? | sim / não, com limite por questão | 8.2 |
| Redução por erro | 10% (0% desliga) | 9.1 |
| Dicas tiram XP? | caixinha | 9.1 |
| Conquista da atividade | "Mestre das listas" | Opcional; só as ativas na turma (11) |
| Conquista só para quem completar no prazo? | caixinha | Aparece se tiver prazo e conquista |

- Cada controle tem um botão **"?"** com uma explicação curta e um exemplo em números. Exemplo: "Redução por erro: 10%.
  Uma questão de 100 XP vale 150 se o aluno acertar de primeira, 90 na 2ª vez e 80 na 3ª."
- Ao lado, uma **prévia "Como o aluno vai ver"**: o descritivo de 7.3 montado com as opções escolhidas, atualizado a
  cada mudança.
- **Sem atalhos prontos** ("Prova", "Lista") por enquanto: a pessoa não quer nada engessado.

---

## 11. Conquistas do professor

### 11.1 Separadas das conquistas do sistema

- As 7 conquistas do sistema continuam como estão (bytes, títulos, contagem "x de 7").
- As do professor: **não dão bytes**, **não custam nada**, **não liberam títulos** nem nada da loja, e não entram na
  contagem "x de 7".
- No perfil, ficam numa parte própria (por exemplo "Conquistas da turma"). O aluno escolhe **até 3** para mostrar.
- A conta de bytes e os títulos continuam lendo **só** as conquistas do sistema.

### 11.2 Biblioteca de conquistas

- Ficam na biblioteca do professor e valem para todas as turmas dele. Em cada turma, ele **escolhe quais estão ativas**.
- Ao criar uma turma, opção "usar as mesmas conquistas da turma X".
- Cada conquista tem **nome**, **imagem** e **descrição**. O professor cadastra, edita e exclui.
- Editar muda nome, imagem e descrição para todos que já têm.
- Excluir uma conquista que alguém ganhou = **arquivar**: não pode mais ser dada nem ligada a atividade, some da lista
  (com filtro "ver arquivadas" para restaurar), e **quem ganhou continua com ela**. Se ninguém ganhou, apaga de verdade.
- Desativar uma conquista numa turma não tira de quem ganhou; se ela estiver ligada a uma publicação daquela turma,
  o servidor avisa antes.
- Uma conquista é única por aluno: ganhar de novo não duplica.

### 11.3 Como é dada

- **Automática**: ao completar todas as questões da publicação em que ela está ligada. Se "só no prazo" estiver
  marcado, quem completa depois do prazo ganha o XP reduzido, mas não a conquista.
- **Manual**: o professor escolhe um aluno da turma e dá (por exemplo "ajudou os colegas"). Só conquistas ativas
  na turma.

### 11.4 Imagem

- Só PNG, JPG, GIF e WebP, até 256 KB. **Nunca SVG** (pode carregar código).
- O servidor confere o tipo pelo conteúdo do arquivo, não pela extensão, e salva com nome gerado por ele.
- Mostrar em tamanho fixo (por exemplo 64×64) com `image-rendering: pixelated`. Sem imagem, ícone padrão.
- O visual precisa ser **testado e aprovado pela pessoa** depois de implementado (ver se combina com a pixel art).

---

## 12. Telas do professor (abas)

- Painel com **abas laterais** e um **seletor de turma no topo**, comum a todas as abas. A turma e a aba ficam na URL,
  no padrão do roteador por `#hash` (por exemplo `#professor/turma/3/graficos`). Recarregar mantém as duas.
- Sem turma criada, as abas que dependem de turma mostram "Crie uma turma primeiro" com link para a aba Turmas.
- **Uma aba só aparece quando a funcionalidade dela estiver pronta** (vale durante as fases).
- **[TÉCNICO]** Um arquivo por aba (por exemplo `js/paginas/professor/graficos.js`), no padrão de um arquivo por página.

| Aba | O que tem |
|---|---|
| Turmas | Lista, criar turma, código de convite com "Copiar", encerrar turma |
| Visão da turma | Nº de alunos, ranking da turma, publicações no ar e agendadas, alertas que já existem em `painel.py`, conquistas ativas na turma (ligar e desligar) |
| Atividades | Duas listas: a **biblioteca** (rascunhos e prontas) e as **publicações da turma** com status e filtro. Botões: criar do zero, importar JSON, importar PDF |
| Edição | Editor do conteúdo (5.5) → configuração ao publicar (10) → acompanhar a publicação (respostas, editar, arquivar, trancar, liberar tentativa, excluir de vez) |
| Conquistas | Biblioteca de conquistas: criar, editar, arquivar, ver arquivadas |
| Gráficos | Seção 13 |
| Alunos | Lista da turma; por aluno: histórico (13), extrato do XP da turma, nº de "Verificar" por questão, trancar e destrancar, dar conquista, tirar da turma |

---

## 13. Gráficos e painel por aluno

- Os gráficos seguem o jeito de "Minha evolução": barras em HTML e CSS de `componentes/graficos.js`. Gráfico novo entra
  nesse arquivo, no mesmo estilo. **Sem biblioteca de gráficos.**
- Gráficos da turma: atividade por dia, taxa de acerto por assunto, erros mais comuns, progresso na trilha.
- Por aluno: tentativas, acertos e erros por questão, tipo de erro, dicas abertas, tempo até acertar, progresso na
  trilha e nas extras, extrato do XP da turma. Base: `evolucao_do_aluno` e `revisao_do_aluno` em `servicos/painel.py`
  e as tabelas `envios`, `resultados_teste`, `dicas_vistas`, `progresso_exercicio`.
- Sem dados, a tela diz que ainda não há dados.
- O professor só vê alunos das **próprias** turmas.

---

## 14. Geração de questões por IA (PDF → rascunho)

"IA" aqui é **só** gerar questões a partir de um PDF. Não tem a ver com a correção nem com as dicas.

- O servidor extrai o texto do PDF com o `pypdf` (como hoje) e manda à IA pela interface que já existe
  (`responder(instrucoes, pedido) -> str`), junto com o formato JSON de 5.3. A resposta passa pelo **mesmo validador**.
- O resultado entra **sempre como rascunho** na biblioteca. Se vier inválido, o professor vê o que veio e os erros,
  e corrige no editor.
- Sem IA ligada, continua o leitor de PDF atual (5.4).
- A IA é ligada **separadamente** para cada uso (por exemplo `IA_GERAR_ATIVIDADES` e `IA_DICAS` no `.env`), para a
  pessoa ligar a geração sem ligar as dicas, que ela ainda quer testar. A chave fica no `.env`, nunca no Git.
- Limites decididos pelo servidor, em constantes: PDF de até **5 páginas** e até **5 gerações por dia por professor**.
  Passou do limite, a tela explica o motivo.
- Um provedor **falso** para os testes (devolve um JSON fixo). Os testes nunca chamam uma IA de verdade.
- **[ABERTO]** Qual provedor e modelo. Candidato: Gemini. A pessoa vai testar; antes, conferir os limites do plano
  gratuito e se ele usa os arquivos enviados para treinar modelos. **Não trava as fases 1 a 8.**

---

## 15. Fases de implementação

Uma fase por vez. Cada fase termina com os testes dela (seção 16) passando e algo usável. Mostre o resultado à pessoa
antes de seguir para a próxima.

| Fase | O que entra | Pronto quando |
|---|---|---|
| 1. Abas e seletor | Painel com abas Turmas e Visão da turma, seletor de turma na URL; só reorganiza o que já existe | Tudo da página antiga está nas abas e funciona igual |
| 2. Regras de turma | Uma turma por aluno, aviso ao tentar outra, "Tirar da turma", encerrar turma, remover "sair" do aluno | Testes de 16.2 passando |
| 3. Gráficos e alunos | Abas Gráficos e Alunos (só leitura, dados que já existem) | Professor vê a turma e cada aluno com dados reais |
| 4. Biblioteca e editor | Modelo novo (atividade + itens), todos os tipos, validador, formato JSON, importar JSON e PDF sem IA, editor com valor de XP; descartar as extras antigas | Professor cria, importa, edita e salva rascunhos de todos os tipos |
| 5. Publicação | Publicar (cópia), agendar, status calculado, editar com versões, cancelar, arquivar, excluir de vez; aluno vê a lista, selo "nova", tela 404 com frases | Professor publica e agenda; aluno só vê o que pode |
| 6. Tentativas | "Verificar" por questão, resumo, opções de tentativa, gabarito, trancar e destrancar, liberar tentativa, tentativa salva | Aluno faz a atividade inteira com todas as opções |
| 7. XP da turma | Conta do XP, bônus, prazo e atraso, extrato, ranking da turma, tela de configuração com "?" e prévia, descritivo do aluno | Os exemplos numéricos deste documento batem nos testes |
| 8. Conquistas | Biblioteca de conquistas, ativas por turma, imagem, automática e manual, parte própria no perfil | Testes de 16.8 passando; visual aprovado pela pessoa |
| 9. IA | Geração por PDF com provedor falso; provedor real quando a pessoa escolher | Testes de 16.9 passando |

---

## 16. Testes que não podem faltar

Numerados pela fase em que entram (16.2 = fase 2, e assim por diante).

### 16.2 Turmas
- Aluno numa turma não consegue entrar em outra; recebe o aviso.
- Aluno não consegue sair sozinho; o professor tira e o aluno fica livre para entrar em outra.
- Turma encerrada: alunos livres; não aceita publicação nova.
- Professor não acessa turma, aluno, atividade, publicação nem conquista de outro professor.

### 16.4 Biblioteca e editor
- Rascunho incompleto é salvo; publicar uma atividade inválida é recusado com mensagens legíveis.
- JSON inválido é recusado com mensagens legíveis; JSON válido de todos os tipos vira rascunho.
- Questão sem valor próprio usa o padrão; mudar o padrão muda só essas questões.

### 16.5 Publicação
- Aluno não vê rascunho, publicação agendada ainda não aberta, arquivada nem de outra turma, nem na lista nem pelo id.
- A tela de "não encontrada" é igual para publicação escondida e para id que não existe.
- A publicação agendada aparece sozinha quando `abre_em` passa (relógio simulado).
- `abre_em` não muda depois que abriu; `fecha_em` pode ser estendido.
- Editar a biblioteca não muda publicações; editar uma publicação não muda as outras turmas.
- Duas publicações ativas da mesma atividade na mesma turma são recusadas.
- Trocar o gabarito sobe a versão; respostas antigas mantêm a nota; a próxima resposta usa o gabarito novo.
- Cancelar publicação só sem respostas.
- "Excluir de vez" apaga respostas, XP da turma e conquistas automáticas daquela publicação.

### 16.6 Tentativas
- Com "tentar na hora = não", o segundo "Verificar" da mesma questão na mesma tentativa é recusado.
- Com "tentar na hora = sim", o limite de "Verificar" por questão é respeitado.
- Tentativa nova só começa depois do resumo da anterior e traz só as questões erradas.
- Acabaram as tentativas: nova tentativa recusada, a não ser com tentativa extra liberada.
- Enquanto o aluno pode tentar de novo, a resposta não traz o gabarito.
- Depois de "Ver gabarito", "Verificar" é recusado e não paga XP.
- Aluno trancado não verifica; destrancado ganha exatamente uma tentativa extra.
- Tentativa em andamento continua de onde parou.

### 16.7 XP da turma
- Valores da tabela de 9.1: 150, 90, 80, 75, 40 e 36.
- Questão de 250 no 2º "Verificar", depois do prazo com 40%: 90.
- Exemplo de 9.2 dá 730; exemplo de 9.3 dá 562.
- Bônus: 10% de 550 = 55; só sai com todas certas numa tentativa; com "tentar na hora" ligado, só com todas no 1º "Verificar".
- Certas espalhadas sem nenhuma tentativa com todas certas: sem bônus.
- O mesmo acerto e o mesmo bônus nunca são pagos duas vezes (inclusive com dois pedidos ao mesmo tempo).
- Com "dicas tiram XP" desmarcado, dica não muda o XP.
- Não aceita atrasadas: "Verificar" depois do prazo é recusado. Aceita com 0%: paga 0.
- "No prazo" usa a hora do servidor; acertar no prazo e reenviar depois não muda nada.
- Valores travam depois do primeiro pagamento; valores fora dos limites são recusados.
- XP da turma não muda `Envio.xp_ganho`, ranking geral, ranking da semana, nível nem bytes.
- Ranking da turma soma XP da trilha + XP da turma.
- XP de publicação arquivada continua no ranking da turma.
- O descritivo do aluno muda quando a configuração muda.

### 16.8 Conquistas
- Conquista do professor não muda bytes, não libera título e não entra no "x de 7".
- Arquivar não tira de quem ganhou; arquivada não pode ser dada nem ligada.
- Publicação só liga conquista ativa na turma; manual só para aluno da turma e conquista ativa nela.
- Desativar na turma não tira de quem ganhou.
- "Só no prazo" marcado: quem completa atrasado ganha XP reduzido e não ganha a conquista.
- A mesma conquista não é dada duas vezes ao mesmo aluno.
- Imagem SVG, grande demais ou com extensão falsa é recusada.

### 16.9 IA
- Os testes usam o provedor falso.
- PDF com mais de 5 páginas e a 6ª geração do dia são recusados.
- Resposta inválida da IA não quebra: o professor vê o que veio e os erros.

---

## 17. Fora do MVP (não implementar agora)

- Histórico de edições de uma atividade (quem mudou o quê).
- Recorrigir respostas antigas com o gabarito novo.
- Aluno em mais de uma turma; turmas antigas no perfil do aluno.
- Atalhos prontos de configuração ("Prova", "Lista de prática", "Desafio").
- Dicas por IA ligadas (a estrutura existe, a pessoa vai testar antes).

---

## 18. Histórico das decisões

Resumo do debate de 02 e 03/12/2026. As regras valendo são as das seções acima; aqui fica o porquê das mudanças.

| Data | Decisão |
|---|---|
| 02/12 | Atividades podem ser editadas e agendadas, não só criadas e apagadas. |
| 02/12 | Recompensas das atividades contam só no ranking da turma (XP da turma). Ranking da turma = XP da trilha + XP da turma. |
| 02/12 | XP por questão (padrão + caixinha por questão) e bônus por completar todas (padrão 10%). |
| 02/12 | Prazo com opção de aceitar atrasadas e recompensa em porcentagem. (Valor fixo foi descartado.) |
| 02/12 | Extras não mexem na economia: sem bytes. Dão XP da turma e conquistas. |
| 02/12 | Conquistas do professor com nome, imagem e descrição, numa biblioteca dele, ativas por turma; dadas automática e manualmente; excluir = arquivar se alguém ganhou. |
| 02/12 | Status calculado pelas datas, sem cron. 404 igual para escondida e inexistente, com frases de easter egg. |
| 02/12 | Publicação pode ser editada sempre; gabarito novo vale só para as próximas respostas; "liberar nova tentativa"; "Excluir de vez" com confirmação. |
| 02/12 | Atividades ficam na biblioteca do professor; publicar copia para a turma; publicações antigas nunca são recalculadas. |
| 02/12 | Extras reaproveitam o motor e os tipos da trilha. |
| 02/12 | IA: estrutura independente de provedor, provedor falso nos testes, PDF até 5 páginas, 5 gerações por dia. |
| 02/12 | Uma turma por aluno no MVP. |
| 02/12 | ~~Enviar a atividade inteira de uma vez~~ → trocado em 03/12 por "Verificar" questão por questão. |
| 03/12 | Correção questão por questão, como a trilha, com resumo no fim da tentativa. |
| 03/12 | Opções: número de tentativas e "tentar na hora" (com limite por questão). Tentativa nova refaz só o que errou. Tentativa salva no servidor. |
| 03/12 | Depois de errar, sem gabarito enquanto pode tentar; botão "Ver gabarito" que tranca; trancar e destrancar por aluno. |
| 03/12 | ~~Redução de 20% por erro, sem bônus de primeira~~ → trocado pela conta da trilha: +50% de primeira, -10% por erro, mínimo 40%. |
| 03/12 | Caixinha "dicas tiram XP" (-15% por dica). |
| 03/12 | Botão "?" em cada opção e prévia "Como o aluno vai ver"; sem atalhos prontos. Descritivo do aluno montado pelo servidor. |
| 03/12 | Gráficos no mesmo jeito de "Minha evolução" (HTML e CSS). |
| 03/12 | Conquistas do professor separadas das do sistema: sem bytes, sem títulos; até 3 no perfil. |
| 03/12 | Só o professor tira aluno da turma; encerrar turma libera os alunos. |
| 03/12 | IA pela interface existente, com texto do PDF; ligada separadamente para gerar atividades e para dicas. |
| 03/12 | Extras atuais do banco podem ser descartadas. Detalhes técnicos ficam com o Claude Code ([TÉCNICO]). |
