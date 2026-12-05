# Plano de publicação do PythonQuest

Decidido em 04/12/2026. Este documento guarda **o que foi decidido e por quê** e **o que falta fazer**, na ordem.
Nada daqui foi implementado ainda (o status de cada item está nas tabelas).

## 1. Cenário

- Cerca de **20 pessoas**, que **não** usam ao mesmo tempo.
- **Pode haver menores de idade** entre os alunos: os cuidados com dados (LGPD, art. 14) são obrigatórios.
- O **n8n é uma exigência** do trabalho.
- Sem gastar com domínio.

## 2. Arquitetura escolhida

O servidor roda num **PC de casa** que fica ligado o dia todo (Ryzen 7 5800X3D, 40 GB de RAM, RX 6600 com 8 GB).

```
Aluno (navegador, não instala nada)
   │  https://pythonquest.<tailnet>.ts.net
   ▼
Tailscale Funnel (HTTPS, endereço fixo, sem abrir porta no roteador)
   ▼
PC de casa
  WSL2 (Ubuntu), com o projeto FORA do OneDrive
   ├─ app PythonQuest (FastAPI, 1 processo, SQLite)
   │    ├─ corretor: um contêiner Docker por envio (sem rede, sem segredos)
   │    ├─ n8n (painel só acessível no próprio PC) ─► SMTP ─► e-mail dos professores
   │    ├─ IA local no Windows (LM Studio ou Ollama com Vulkan, na RX 6600) ─► dicas para o aluno
   │    └─ LLM externa ─► gerar questões a partir do PDF do professor
   └─ tudo sobe sozinho quando o PC liga (Docker com restart, Tailscale como serviço)
```

### Por que cada escolha

| Escolha | Motivo | Alternativas descartadas |
|---|---|---|
| **PC de casa** | Já existe, aguenta folgado e tem GPU para a IA local | VPS paga; PC da faculdade |
| **Tailscale Funnel** | Público, grátis, endereço fixo, HTTPS, não expõe o IP de casa, funciona com CGNAT | Cloudflare quick tunnel (o endereço muda a cada reinício: fica de **plano B**); ngrok grátis (mostra uma página de aviso); DuckDNS (precisa abrir porta) |
| **WSL2 + Docker Engine** | O código do aluno fica longe dos arquivos pessoais do Windows; dispensa o Docker Desktop | Rodar direto no Windows |
| **Corretor no Docker** | Executar código de estranhos só é seguro isolado. O guarda do `CORRETOR=local` é um *audit hook* e, como diz a PEP 578, **não é sandbox** | Corretor local em produção |
| **Corrigir código no servidor (manter)** | Corrigir no navegador deixa qualquer aluno mandar "passei" para a API | Corrigir no navegador; só tipos sem execução; serviço externo (código de menores indo para terceiros) |
| **IA local para as dicas** | A dica olha o código do aluno (dado de menor): assim nada sai de casa | API externa para as dicas |
| **LLM externa para os PDFs** | O material é do professor (sem dado de aluno) e precisa de um modelo mais forte que os 7–8B que cabem em 8 GB | Gerar no PC (fraco demais para essa tarefa) |
| **SQLite, 1 processo** | Sobra para 20 pessoas. Os limites de tentativa e a trava da Arena ficam na memória e só valem com 1 processo | PostgreSQL, vários workers |

### Observações

- **RX 6600 é AMD**: o ROCm não suporta oficialmente essa placa, e no WSL2 a GPU AMD praticamente não serve para IA.
  Por isso a IA local roda **no Windows**, com **Vulkan** (LM Studio, ou Ollama com Vulkan), e o app no WSL chama
  pelo endereço do Windows. Modelos de 7–8B (ex.: Qwen 2.5 Coder 7B) cabem nos 8 GB. **Confirmar na prática.**
- **Funnel é público**: qualquer um com o link abre, e o endereço `*.ts.net` aparece nos registros públicos de
  certificados (robôs acham). A segurança vem do login e da etapa 1, nunca de "o link é segredo".
- Renomear a máquina no Tailscale (ex.: `pythonquest`) **antes** de ligar o Funnel, para o nome do PC não ir no link.
- O Funnel só usa as portas 443, 8443 e 10000; ele repassa para a 8000 do app.
- **LLM externa**: decidir entre plano pago sem treino com os dados (ex.: Claude Haiku, centavos por PDF) e plano
  grátis (que costuma usar o conteúdo para treinar). **Em aberto.**

## 3. Pendências, na ordem

### Etapa 1: antes de ir para a internet

| # | Pendência | Por quê | Status |
|---|---|---|---|
| 1.1 | Commit do reforço do guarda do corretor (`executor.py`) | Já estava pronto e testado | Feito (04/12/2026) |
| 1.2 | Limites por IP lendo o IP real | Atrás do Funnel todos chegam como `127.0.0.1`: um aluno errando a senha bloquearia o site inteiro. E numa sala de aula todos dividem o mesmo IP (o limite de 20 cadastros por hora trava a 21ª conta). Feito: o app lê o `X-Forwarded-For` só quando o pedido vem do próprio PC (`PROXIES_CONFIAVEIS`, padrão `127.0.0.1,::1`), e os limites por IP ficaram folgados para sala de aula (100 falhas/15 min, 60 cadastros/h); o limite por e-mail continua protegendo cada conta. **Conferir na etapa 2** que o Funnel manda o cabeçalho | Feito (04/12/2026) |
| 1.3 | Banco e projeto fora do OneDrive em produção | O OneDrive sincroniza dados de alunos para a nuvem e pode corromper o SQLite no meio de uma gravação | Feito (04/12/2026): projeto clonado em `~/Deafio_finalGC` dentro do Ubuntu (WSL2) |
| 1.4 | Aviso de dados no cadastro | O aluno (e o responsável, se for menor) precisa saber o que é coletado e quem vê. Feito: página `#privacidade` (aberta a todos, em linguagem simples) e duas caixas no cadastro, "Li e concordo" e "Se eu tiver menos de 18 anos, alguém responsável por mim sabe e concorda" (sem perguntar a idade, para não parecer porta de site adulto). O servidor recusa o cadastro sem elas e guarda quando e qual versão foi aceita (`usuarios.aviso_aceito_em` e `aviso_versao`) | Feito (04/12/2026) |
| 1.5 | "Apagar minha conta" | Direito garantido pela LGPD. Feito: no perfil, o aluno confirma com a senha e tudo dele é apagado em cascata (`POST /api/contas/apagar`). Professor não apaga por aqui (as turmas dele têm alunos) | Feito (04/12/2026) |
| 1.6 | Retenção: 6 meses depois de encerrada, a turma perde os dados dos alunos | Minimizar o que fica guardado. Feito (`servicos/retencao.py`): apaga matrículas, respostas e XP da turma; ficam a conta e a trilha do aluno, as conquistas dadas e as publicações do professor. Roda quando o servidor liga e por `python -m app.servicos.retencao` | Feito (04/12/2026) |
| 1.7 | Imagem de conquista visível só para quem é da turma | Hoje qualquer aluno abre a imagem de conquista de qualquer professor (`servicos/conquistas_professor.py`). Agora o aluno só vê se a conquista está ativa na turma dele, se ele ganhou ou se alguém a pôs em destaque no perfil | Feito (04/12/2026) |
| 1.8 | Rodar os testes com `CORRETOR=docker` | O corretor com Docker nunca foi testado na auditoria | Feito (04/12/2026): 255 passando no WSL com Docker (~17 min). Achou 2 problemas, corrigidos: `opentelemetry-api` fixado em 1.45.3 e a linha do erro do aluno no Python 3.12 |
| 1.9 | `URL_SITE` com o endereço do Funnel e `AMBIENTE=producao` | O link de recuperação de senha e o cookie `Secure` dependem disso | Feito (04/12/2026) |

### Etapa 2: hospedagem

Feito em 04/12/2026:

- WSL2 com Ubuntu 26.04, Docker do Ubuntu (`docker.io`, sem Docker Desktop) e a imagem `python:3.12-alpine`.
- Projeto clonado em `~/Deafio_finalGC` dentro do Ubuntu, com `.env` de produção (`AMBIENTE=producao`,
  `CORRETOR=docker`, `URL_SITE=https://pythonquest.tailb08857.ts.net`, código de professor próprio).
- **Ligar é manual** (decisão do dono do PC): abrir o Ubuntu e rodar
  `cd ~/Deafio_finalGC && bash pythonquest/rodar/servidor.sh` (Ctrl+C desliga). O script guarda uma cópia do banco
  em `backend/backups/` antes de atualizar. Porta **8100**, separada da 8000 do desenvolvimento no Windows, para o
  Funnel nunca entregar o servidor de desenvolvimento (que corrige sem Docker).
- Tailscale no Windows (máquina `pythonquest`), HTTPS ligado e Funnel (`tailscale funnel --bg 8100`, fica ligado
  mesmo depois de reiniciar; desligar com `tailscale funnel reset`). Com o servidor desligado, o link dá erro 502.
- Conferido pelo link público: certificado válido (Let's Encrypt), cookie `Secure`, cadastro com aceite, apagar conta,
  e o IP real do visitante chega no servidor (um `X-Forwarded-For` inventado é ignorado).
- Robôs da internet começam a varrer o endereço minutos depois de ligar (procuram `/wp-admin`, `/.env`, `/backup.zip`):
  é normal, todos recebem 404.

Falta:

- Testar de um celular no 4G (fora da rede de casa).
- BitLocker no disco C: e backup criptografado (o backup diário entra na etapa 3, pelo n8n).
- E-mail de recuperação de senha (SMTP no `.env`): sem ele, em produção o aluno que esquece a senha fica sem entrar.
- O Python do Windows recusa o certificado do link (lista de certificados raiz antiga): só afeta scripts no Windows,
  não os navegadores. Testes por script: rodar no Ubuntu.

### Etapa 3: n8n (só para professores e para o administrador, nunca para alunos)

O n8n roda num contêiner no mesmo PC, com o painel **sem acesso público**. Ele lê de uma **rota nova do app,
protegida por token**, que entrega **só dados agregados** (nome e números; sem código e sem e-mail de aluno).

Feito em 05/12/2026 (lado do app): rotas `/api/integracao` (turmas, resumo da turma e prazos) com `INTEGRACAO_TOKEN`
no `.env`, turma simulada para testar (`python -m app.turma_simulada`) e exportação em CSV para a análise das métricas
(`python -m app.exportar_metricas`). Como usar: [INTEGRACAO-E-METRICAS.md](INTEGRACAO-E-METRICAS.md). Falta montar os
fluxos no n8n.

1. **Resumo semanal da turma** para o professor: alunos parados há 7 dias ou mais, erros mais comuns, quem concluiu cada sala.
2. **Aviso de prazo** para o professor: atividade que fecha em 48 h e quantos alunos ainda não fizeram.
3. **Monitor do servidor**: consulta `/api/saude` a cada 5 minutos e avisa o administrador se cair.
4. **Backup diário** do banco (cópia criptografada) e aviso se falhar. Na mesma rotina, rodar a retenção
   (`python -m app.servicos.retencao`), já que o servidor pode ficar semanas sem reiniciar.

### Etapa 4: IA

- Um provedor por uso: `IA_PROVEDOR_DICAS` (local) e `IA_PROVEDOR_ATIVIDADES` (externa), no lugar do `IA_PROVEDOR` único.
- Provedor local compatível com o LM Studio ou Ollama, rodando no Windows.
- Provedor externo para os PDFs (depois de decidir qual).
- Ligar as dicas por IA no site (`rotas/exercicios.py` e `paginas/exercicio.js`, veja `backend/app/ia/LEIA-ME.md`).
- Aviso na tela de importação sobre direitos autorais do material enviado.

## 4. Plano B

Se o PC de casa deixar de servir, existe um meio-termo que roda em hospedagem grátis sem Docker: o "Executar" continua
no navegador; os tipos que não executam código valem XP e nota normalmente (corrigidos no servidor); o "escrever
programa" é corrigido no navegador, mas só como treino (sem XP, nota ou ranking). É um rebaixamento pedagógico,
então só entra se o plano principal falhar.
