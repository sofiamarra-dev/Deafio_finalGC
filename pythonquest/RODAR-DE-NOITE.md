# Deixar o Claude Code rodando de noite

## 1. Antes de ir dormir (5 minutos)

1. **Computador ligado e sem dormir.** Windows: Configurações → Sistema → Energia → "Suspender" = Nunca (só esta noite).
   Deixe na tomada.
2. **Branch descartável**, criado a partir do `testepainelprofessor` (no terminal, na pasta `Deafio_finalGC`):

   ```
   git fetch origin
   git checkout testepainelprofessor
   git pull
   git merge origin/claude/project-thread-nzmv3s
   git checkout -b noite/painel-fases
   ```

   Se der tudo errado, é só voltar para o `testepainelprofessor` e apagar esse branch. Nada se perde.
3. **Coloque o `PAINEL-PROFESSOR.md`** em `pythonquest/` e a linha nova no `CLAUDE.md`. Faça um commit disso
   antes de começar (`git add . && git commit -m "Desenho do painel do professor"`).
4. **Permissões** (para ele não travar esperando você aprovar nada): crie o arquivo
   `.claude/settings.local.json` na raiz do repositório com:

   ```json
   {
     "permissions": {
       "defaultMode": "auto",
       "denyInsteadOfPrompting": true,
       "deny": [
         "Bash(git push *)",
         "Bash(git reset --hard *)",
         "Bash(git checkout testepainelprofessor *)",
         "Bash(git checkout main *)",
         "Bash(git branch -D *)",
         "Bash(git rebase *)",
         "Bash(rm -rf *)"
       ]
     }
   }
   ```

   - `auto`: ele trabalha sem pedir aprovação, e um verificador automático barra ações perigosas.
     Se o modo auto não aparecer para a tua conta, use `"acceptEdits"`: aí ele edita arquivos sozinho, e comandos não
     liberados são negados (por causa do `denyInsteadOfPrompting`), em vez de ficar esperando você.
   - `denyInsteadOfPrompting`: qualquer coisa que pediria aprovação é negada na hora, então ele nunca fica parado.
   - `deny`: ele não consegue mandar nada para o GitHub, apagar histórico nem sair do branch da noite.
   - **Não use** `--dangerously-skip-permissions` no teu computador: a própria documentação diz para usar só em
     container ou máquina virtual.
   - O `settings.local.json` não vai para o Git.
5. Abra o Claude Code na pasta `Deafio_finalGC` e cole o prompt da seção 2.

## 2. Prompt para colar

```
Vou dormir e você vai trabalhar sozinho a noite toda. Ninguém vai responder perguntas.

1. Leia o CLAUDE.md e o pythonquest/PAINEL-PROFESSOR.md inteiros antes de tudo.
2. Confirme com `git branch --show-current` que você está no branch noite/painel-fases. Se não estiver, pare.
   Nunca mude de branch, nunca faça push, nunca reescreva o histórico.
3. Implemente as fases da seção 15, na ordem, a partir da fase 1. Esta noite a regra "mostre o resultado à pessoa
   antes de seguir" vira: registre o resultado no arquivo NOITE.md e siga para a próxima fase.
4. Ao terminar cada fase:
   - rode TODOS os testes do backend (não só os novos) e garanta que passam;
   - rode `bash pythonquest/rodar/mac.sh --so-preparar` ou o equivalente no Windows, se criou migração;
   - faça UM commit com a mensagem "Fase N: <resumo>";
   - escreva no NOITE.md: o que foi feito, decisões [TÉCNICO] que você tomou, o que ficou faltando e como eu testo
     no navegador.
5. Se um teste não passar depois de 3 tentativas de correção, NÃO force: desfaça só o que é daquela fase
   (`git checkout -- .` e `git clean -fd` dentro de pythonquest/, sem tocar em commits), anote no NOITE.md o
   problema e o que tentou, e pare. Não comece uma fase que depende de outra quebrada.
6. Em qualquer dúvida de regra de negócio: não invente. Escolha a opção mais simples que não contradiga o documento,
   marque no NOITE.md como "DÚVIDA PARA A PESSOA" e siga. Se a dúvida muda uma regra importante, pare a fase.
7. Fase 8: implemente, mas anote que o visual das conquistas precisa da minha aprovação.
   Fase 9: só com o provedor falso. Não ligue nenhuma IA de verdade nem coloque chave nenhuma.
8. Não apague nem altere testes existentes para fazê-los passar. Se um teste antigo quebrar porque a regra mudou
   (por exemplo, "sair da turma"), mude o teste e explique no NOITE.md por quê.
9. Nunca escreva no .env nem em arquivos fora da pasta do repositório.
10. Ao parar (terminou tudo ou travou), deixe no topo do NOITE.md um resumo de 5 linhas: até que fase chegou,
    se os testes passam e o que eu devo olhar primeiro.
```

## 3. De manhã

1. Leia o resumo no topo do `NOITE.md`.
2. `git log --oneline` para ver um commit por fase.
3. Rode os testes e o site: `bash pythonquest/rodar/mac.sh` (ou `windows.bat`) e teste no navegador o que o
   `NOITE.md` mandou.
4. Fase ruim? Volte para o commit anterior a ela: `git reset --hard <commit-da-fase-anterior>`
   (só no branch da noite).
5. Gostou? Junte no branch de trabalho: `git checkout testepainelprofessor` e `git merge noite/painel-fases`.
6. Responda as "DÚVIDAS PARA A PESSOA" e, se quiser, peça para ele continuar de onde parou.

## 4. O que esperar

- 9 fases é muito para uma noite. É normal acordar com 3 a 5 fases prontas. Com um commit por fase, nada se perde.
- Ele pode parar antes se o limite de uso da conta acabar. Os commits feitos ficam.
- O repositório está dentro do OneDrive. Se aparecer erro de "arquivo em uso" no `.git` ou no banco, pause a
  sincronização do OneDrive antes de começar.
