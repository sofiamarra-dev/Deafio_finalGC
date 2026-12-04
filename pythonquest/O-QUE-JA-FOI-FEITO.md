# PythonQuest: o que já foi feito

O PythonQuest é uma plataforma gamificada para aprender Python. O aluno segue uma trilha de salas,
resolve exercícios corrigidos com segurança no servidor e, conforme estuda, choca um ovo, cria uma
criatura, sobe no ranking e enfrenta batalhas. O professor acompanha a turma por um painel com dados reais.

Este documento resume tudo o que já está pronto e funcionando.

---

## 1. Visão geral

| | |
|---|---|
| **Público** | Alunos iniciantes em Python e seus professores |
| **Trilha** | 6 módulos (salas); os módulos 1 e 2 já têm conteúdo completo |
| **Exercícios prontos** | 32 (16 por módulo), em 6 tipos diferentes |
| **Testes automáticos** | 236 testes no backend (pytest) e testes do frontend (Node) |
| **Backend** | Python, FastAPI, SQLAlchemy, Alembic, SQLite (PostgreSQL em produção) |
| **Frontend** | HTML, CSS e JavaScript puro, sem build; Python no navegador com Skulpt |
| **Correção** | Código do aluno roda em contêiner Docker descartável e isolado |

---

## 2. Para o aluno

### Conta e acesso
- Cadastro e login, com código de turma opcional no cadastro.
- Senha guardada com hash (scrypt), sessão em cookie seguro e limite de tentativas de login.
- Perfil público com apelido e cor do ovo. O e-mail nunca aparece para outros alunos.

### Trilha em salas
- 6 módulos em sequência: Fundamentos, Condicionais, Repetição, Estruturas de dados, Funções e
  Orientação a objetos. Os módulos 3 a 6 aparecem como "Conteúdo em produção".
- Trilha 2D com cenários em pixel art, portas entre as salas (com tochas, correntes e a luz da próxima
  sala) e o ovo do aluno andando de exercício em exercício.
- Regras de desbloqueio conferidas no servidor:
  - os exercícios fáceis abrem em ordem; depois os intermediários; por fim os avançados (opcionais);
  - a sala termina com todos os fáceis e intermediários mais o desafio final (a batalha);
  - cada sala nova só abre quando a anterior é concluída.
- Botão "Guia" com o resumo de cada módulo e tour de boas-vindas na primeira visita.

### Exercícios
Seis tipos de exercício:

| Tipo | O que o aluno faz |
|---|---|
| Lição de conceitos | Lê cartões curtos com exemplos e responde um quiz |
| Múltipla escolha | Escolhe a alternativa certa |
| Completar código | Preenche a lacuna de um programa |
| Encontrar o erro | Corrige um programa que não funciona |
| Montar o programa | Encaixa as peças de código na ordem certa |
| Escrever programa | Escreve o programa inteiro no editor |

- **Dicas uma por vez**: o aluno abre só a dica de que precisa.
- **Executar**: roda o código no próprio navegador, com os exemplos, sem valer nota.
- **Verificar**: correção oficial no servidor, contra casos de teste visíveis e escondidos.
- **Feedback claro**: mostra o que passou e o que falhou; a partir do 2º erro, aparece a explicação.
- **Erros traduzidos**: as mensagens do Python viram frases para iniciantes, por exemplo
  "Faltou os dois-pontos (:) no fim da linha" ou "Você juntou texto com número".
- **Cartões de conceitos** antes de cada exercício de programar, com a opção "Pular".
- **Revisar meus erros**: lista dos exercícios errados, para refazer em sequência.

### Jogo
- **XP com regras contra "farm"**: o aluno só ganha XP na primeira vez que acerta. Acertar de primeira dá
  +50%; cada erro tira 10% e cada dica tira 15%, com mínimo de 40%. Concluir uma sala dá +50 XP.
- **Níveis e sequência de dias** (fuso de Brasília).
- **Conquistas** calculadas a partir do que o aluno fez, por exemplo: Primeiro passo, Mira certeira
  (5 acertos de primeira), Por conta própria (5 sem dica), Não desisto, Ritmo (3 dias seguidos) e Porta aberta.
- **Ranking** geral, da semana e da turma.
- **Sons 8-bit**, com botão para ligar e desligar.

### O ovo e a criatura
- O ovo racha a cada exercício da primeira sala e choca quando ela é concluída.
- A criatura que nasce depende do **jeito de estudar, comparado com a turma**. São 5 notas de 0 a 100, todas
  medidas mesmo num dia só de uso. Nasce a criatura da nota em que o aluno **mais passa da média da turma**
  (e não a da nota mais alta): assim, mesmo com a turma toda testando no mesmo dia, as criaturas saem variadas.
  Com poucos colegas para comparar, a média usa valores de referência. A criatura aparece "em formação" depois
  de 3 exercícios, pode mudar até o ovo chocar (fim da primeira sala) e depois não muda mais.
  O perfil mostra uma **coleção** das 5 criaturas: só a do aluno aparece; as outras ficam como sombra e "???".
  De propósito, o site não diz que jeito de estudar dá cada criatura: o aluno descobre estudando.

| Criatura | Jeito de estudar (nota) | Tipo | Grito no golpe relâmpago |
|---|---|---|---|
| Splashy | acerta de primeira | Água | Assert Certeiro |
| Whilinho | acerta depois de errar 2 ou mais vezes | Fogo | While True |
| Pytinho | quantidade de exercícios feitos | Planta | import antigravity |
| Lambdinha | acerta sem abrir dica | Sombra | Função Anônima |
| Yieldo | abre dica e chega lá | Elétrico | Yield Diário |

- **Na batalha, todas as criaturas são iguais**: mesma vida e mesmo dano, qualquer que seja a espécie, o tipo
  ou a forma. Habilidade, tipo e evolução são só visuais, para quem está começando em Python não lutar em
  desvantagem contra quem já joga há mais tempo. O que decide a luta é a digitação.

- Cada criatura tem 3 formas, com nomes do Python (por exemplo, Pytinho → Pythorn → Pythondra).
- Quando o aluno escolhe uma cor do ovo no perfil, a criatura passa a ser pintada nessa cor, com um brilho em volta.
  Quem nunca escolheu fica com as cores originais do desenho.
- A arte é do pacote **MyPixelWorld #01**, de Scarloxy, que permite uso comercial. As criaturas têm animação
  de parado e de ataque.

### Lojinha
- O aluno ganha **bytes** (metade do XP + 15 por conquista + a primeira vitória contra cada treinador).
- A loja tem quatro abas:
  - **Criatura**: elixires que evoluem a criatura (forma 2 e forma final). Só muda o visual, não a força.
  - **Sequência**: escudo (comprado antes, guarda até 2) e **conserto de sequência** (comprado no dia seguinte,
    devolve a sequência que quebrou ontem; só vale para um dia pulado).
  - **Batalhas**: **cenário dos duelos** (deserto, neve, masmorra, oficina, caverna; o padrão é o campo),
    **efeito do golpe** (estrelas, fogo, raio, binário) e **comemoração de vitória** (uma frase num balão
    em cima da criatura que venceu, que o rival também vê).
  - **Perfil**: **títulos** embaixo do nome no ranking e no perfil (alguns pedem uma conquista) e **molduras**
    (pixel, neon, dourada).
- Os itens de visual são comprados uma vez; o aluno escolhe qual usar em cada categoria (botões Usar e Tirar).
- Alguns itens só liberam em níveis mais altos.
- A loja **não vende XP, dica nem resposta**, então o ranking continua medindo estudo.

### Batalha contra o treinador
- É o desafio final de cada sala, numa **corrida de digitação**: depois de 3, 2, 1, Já!, aparece uma linha de
  código tirada das soluções da própria sala.
- O treinador também "digita" (uma barra mostra o tempo dele, mais curto nas salas avançadas). Terminou a linha
  igualzinho antes dele: a criatura do aluno ataca. Errou ou foi mais devagar: o treinador ataca. Colar não vale.
- Todas as criaturas batem igual. O único bônus é o golpe relâmpago: terminou em até 60% do tempo do treinador,
  +50% de dano, e a criatura grita o nome da habilidade dela (só visual).
- Vencer conclui a sala, dá XP e abre a porta para a próxima. A primeira vitória ainda dá bytes.
- Arenas com cenário pintado. O bicho do aluno aparece de frente, virado para o inimigo e animado.

### Arena: duelos entre colegas
- Duelos ao vivo entre alunos da mesma turma que estão online.
- Um desafia e o outro aceita ou recusa.
- É uma corrida de digitação: depois de uma contagem (3, 2, 1, Já!), os dois recebem a mesma linha de código Python,
  tirada das soluções de exercícios que ambos já fizeram. Só quem digita a linha igualzinho **primeiro** ataca,
  e a rodada fecha na hora.
- Quanto mais rápido, mais dano: de ×1,5 logo no começo até ×0,75 no fim do tempo. Muito rápido vira golpe relâmpago.
  Colar não funciona. São até 15 rodadas de 20 s cada.
- **Abandono**: quem fecha a página e some por 3 rodadas seguidas perde o duelo, e o outro vê "seu colega saiu".
  Se os dois somem, o duelo termina sozinho e vence quem tinha mais vida. Assim nenhum duelo fica "em andamento"
  para sempre e ninguém fica marcado como ocupado.
- Sair da tela no meio do duelo (ir para a loja, a trilha etc.) para tudo o que a tela do duelo fazia:
  consultas ao servidor, contagem, golpes e sons. A Arena não puxa mais o aluno de volta.

### Minha evolução
- Onde o aluno pode melhorar, os erros mais comuns dele e a atividade dos últimos 14 dias.
- Só mostra números reais: sem dados, a tela avisa que ainda não há dados.

---

## 3. Para o professor

- Cria a conta pelo site com o **código de professor** (definido no servidor) ou pelo terminal.
- Cria turmas e recebe um código de convite para cada uma.
- **Painel da turma**: erros mais comuns, assuntos com mais dificuldade, atividade e alunos sem estudar
  há 7 dias ou mais.
- **Ovo coletivo da turma**, que evolui com o estudo de todos.
- **Atividades extras**: no painel, o professor importa um **PDF** ou um **JSON** para uma das turmas dele. Só os
  alunos daquela turma veem, na aba "Extras".
  - O PDF vira um material para leitura (o aluno também abre o PDF original). Questões de múltipla escolha no
    formato "1) pergunta / a) ... / Resposta: b" viram questões corrigidas automaticamente.
  - O JSON aceita material, múltipla escolha e programa (código corrigido pelos casos de teste). O painel
    mostra um exemplo pronto.
  - As extras não mudam a trilha. O professor vê quantos alunos fizeram cada uma e pode apagar.

---

## 4. Segurança e qualidade

- **Correção isolada**: cada envio roda num contêiner Docker descartável, sem internet, sem gravar em
  disco e com limite de memória, de processos e de tempo.
- **O servidor decide tudo o que vale** (nota, XP, desbloqueio, permissões). O navegador só mostra.
- A correção compara o **comportamento** do programa nos casos de teste, e não o texto do código.
  Assim, qualquer solução certa é aceita.
- **Registro completo**: cada envio, resultado por caso de teste, dica aberta, tempo até acertar e conclusão
  de sala ficam no banco. É daí que saem as métricas do aluno e do professor.
- Página de saúde (`/api/saude`), que avisa quando o banco não está atualizado ou os exercícios não foram importados.
- Migrações de banco versionadas com Alembic (18 migrações).
- **Banco**: as chaves estrangeiras do SQLite ficam ligadas (antes o "apagar em cascata" não valia), com modo WAL
  e espera em vez de erro quando duas gravações chegam juntas. Índices para as consultas que mais se repetem.
- **Contas**: senha com hash, cookie `HttpOnly` e `SameSite`, sessões vencidas apagadas, limite de tentativas de login
  por e-mail **e** por computador, limite de contas novas por computador, e o login demora o mesmo tempo
  com e sem conta (não dá para descobrir e-mails pelo tempo de resposta).
- **Servidor**: cabeçalhos de segurança em toda resposta (CSP, `nosniff`, `X-Frame-Options`), pedidos acima de 16 MB
  recusados antes de serem lidos e documentação da API desligada em produção.
- **Corretor sem Docker** (`CORRETOR=local`): o código do aluno roda com um guarda que impede ler arquivos do servidor,
  gravar, abrir rede, criar processos e ver as variáveis de ambiente. O processo e os filhos dele são encerrados
  no fim. O Docker continua sendo o modo mais seguro e é o indicado para produção.
- **Arena**: as ações que mudam um duelo passam uma de cada vez. Dois cliques ou duas respostas ao mesmo tempo
  nunca contam duas vezes.
- **Telas**: cada página tem um ciclo de vida (`frontend/js/ciclo.js`). Ao sair dela, as consultas em andamento são
  canceladas e os temporizadores e eventos param. Se uma página falha ao abrir, a tela explica o que houve e oferece
  "Tentar de novo", em vez de ficar em branco.
- Os exercícios ficam em arquivos YAML, um por módulo, validados na importação. Isso facilita escrever conteúdo novo.
- **236 testes automáticos** cobrindo contas, segurança, permissões, trilha, corretor (inclusive tentativas de
  escapar do guarda), jogador (XP), criatura, loja, ranking e perfil, painel, batalha, duelo (abandono e cliques ao
  mesmo tempo) e saúde do sistema.

### Regras de projeto seguidas
- Nenhuma tela mostra número inventado.
- Nenhum botão sem função: cada página só ganha botões quando a funcionalidade existe.

---

## 5. Linha do tempo do desenvolvimento

1. **Base do projeto**: estrutura do backend e do frontend, banco e configuração.
2. **Contas, trilha 2D e exercícios com dicas**; professor cria conta e turmas pelo site.
3. **Avisos claros** quando o banco não está preparado.
4. **Trilha em salas**, com o ovo andando e passando pela porta.
5. **Novo tipo de exercício**: "montar o programa" com peças.
6. **Página inicial** com cena 2D, "como funciona" e mapa das salas.
7. **XP, níveis e sequência de dias**, com regras contra farm.
8. **Ranking e perfil** (apelido, cor do ovo, conquistas).
9. **Criatura** que nasce da sequência de dias de estudo e **ovo coletivo** da turma.
10. **Minha evolução** e **painel da turma**.
11. **Lojinha**: bytes, elixires de evolução, escudo e conserto de sequência, cenários, golpes, comemorações, títulos e molduras.
12. **Corretor mais justo**: o texto do `input('...')` não conta na saída, e os erros ganharam explicação.
13. **Lições de conceitos** com quiz e mais questões fáceis e intermediárias.
14. **Portas em pixel art** e **cartões de conceitos** antes dos exercícios.
15. **Batalha contra o treinador** como desafio final, e **Arena** com duelos ao vivo.
16. **Cenários pintados** em pixel art nas salas e nas batalhas.
17. **Sons 8-bit**, **tour de boas-vindas** e **Revisar meus erros**.
18. **Criaturas** com a arte do MyPixelWorld #01, centradas nas plataformas e viradas para o inimigo.
19. Remoção da versão antiga (CodeQuest), que foi substituída pelo PythonQuest.
20. **Auditoria de segurança, banco e Arena** (03/12/2026): veja a seção 4.
21. **Visual de jogo para computador**: HUD no topo (nível, XP, sequência, bytes, navegação e som),
    trilha em tela cheia com caminho em onda e céu e montanhas em cada sala, Mapa do mundo e painel da próxima missão
    flutuando sobre o cenário,
    perfil como ficha de personagem, portão pintado na Arena, pódio num palco pintado no ranking, loja como barraca
    e a mesma moldura em pixel em todos os painéis (`frontend/css/jogo.css`).

---

## 6. Próximos passos

- Escrever os exercícios dos módulos 3 a 6 (Repetição, Estruturas de dados, Funções e Orientação a objetos).
- Publicar o servidor na internet, para que os alunos acessem sem instalar nada.
- Usar PostgreSQL no ambiente de produção.
