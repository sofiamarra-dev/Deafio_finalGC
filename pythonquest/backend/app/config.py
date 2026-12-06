"""Configurações lidas do arquivo .env (ou de variáveis de ambiente)."""
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PASTA_BACKEND = Path(__file__).resolve().parent.parent
PASTA_FRONTEND = PASTA_BACKEND.parent / "frontend"


class Configuracao(BaseSettings):
    model_config = SettingsConfigDict(env_file=PASTA_BACKEND / ".env", extra="ignore")

    ambiente: Literal["desenvolvimento", "producao"] = "desenvolvimento"
    url_banco: str = f"sqlite:///{PASTA_BACKEND / 'pythonquest.db'}"
    pasta_frontend: Path = PASTA_FRONTEND

    # Login
    dias_sessao: int = 14
    # Código que o professor digita no cadastro para criar uma conta de professor.
    # Vazio = cadastro de professor desligado (só pelo comando app.criar_professor).
    codigo_professor: str = ""

    # Recuperação de senha. O link do e-mail aponta para URL_SITE e vale MINUTOS_RECUPERACAO minutos.
    url_site: str = "http://127.0.0.1:8000"
    minutos_recuperacao: int = 30
    # E-mail de onde saem os links. Sem SMTP_HOST, em desenvolvimento o link aparece no terminal do servidor.
    smtp_host: str = ""
    smtp_porta: int = 587          # 587 = STARTTLS; 465 = SSL direto
    smtp_usuario: str = ""
    smtp_senha: str = ""
    smtp_remetente: str = ""       # vazio = usa o SMTP_USUARIO

    # Proxies em que o servidor confia para dizer o IP real do visitante (cabeçalho X-Forwarded-For), separados por
    # vírgula. O Tailscale Funnel entrega os pedidos a partir do próprio PC (127.0.0.1). Nunca use "*": aí qualquer
    # visitante inventaria o próprio IP e escaparia dos limites de tentativas.
    proxies_confiaveis: str = "127.0.0.1,::1"

    # Corretor: "docker" (seguro, padrão) ou "local" (só desenvolvimento e testes; recusado em produção)
    corretor: Literal["docker", "local"] = "docker"
    sandbox_imagem: str = "python:3.12-alpine"
    sandbox_tempo_caso_s: float = 2.0
    sandbox_tempo_total_s: float = 20.0
    envios_por_minuto: int = 10

    # Dicas por IA (app/ia/). "nenhuma" = desligado: o site usa as dicas fixas dos exercícios.
    ia_provedor: str = "nenhuma"
    ia_modelo: str = ""            # vazio = o padrão da IA escolhida
    ia_chave: str = ""             # chave de acesso, se a IA pedir (nunca vai para o Git: fica no .env)
    ia_url: str = ""               # endereço, para IA que roda num servidor próprio (ex.: Ollama)
    ia_tempo_limite_s: float = 8.0  # passou disso, cai na dica fixa
    # Cada uso da IA liga separado (PAINEL-PROFESSOR.md, seção 14). As dicas seguem como sempre (ligadas quando há IA).
    ia_dicas: bool = True
    ia_gerar_atividades: bool = False  # gerar questões a partir de um PDF (aba Atividades → Importar)
    # Uma IA para cada uso (PUBLICACAO.md, etapa 4). Vazio = usa o IA_* geral de cima.
    # Dicas olham o código do aluno (pode ser menor de idade): use uma IA LOCAL (LM Studio / Ollama).
    # Atividades usam só o PDF do professor: pode ser uma IA externa, mais forte.
    ia_provedor_dicas: str = ""
    ia_modelo_dicas: str = ""
    ia_chave_dicas: str = ""
    ia_url_dicas: str = ""
    ia_tempo_limite_s_dicas: float = 0  # 0 = usa IA_TEMPO_LIMITE_S
    ia_dicas_por_minuto: int = 6        # por aluno; cada pedido à IA pesa no PC
    ia_provedor_atividades: str = ""
    ia_modelo_atividades: str = ""
    ia_chave_atividades: str = ""
    ia_url_atividades: str = ""
    ia_tempo_limite_s_atividades: float = 120  # gerar questões de um PDF demora bem mais que uma dica

    # Automações de fora do site (n8n): token das rotas /api/integracao. Vazio = rotas desligadas.
    integracao_token: str = ""

    @field_validator("url_banco")
    @classmethod
    def sqlite_relativo_ao_backend(cls, url: str) -> str:
        """sqlite:///./pythonquest.db aponta sempre para a pasta backend, de onde quer que o servidor seja ligado.
        Assim o alembic e o uvicorn usam o mesmo arquivo."""
        prefixo = "sqlite:///"
        if url.startswith(prefixo) and not url.startswith(prefixo + "/"):
            caminho = Path(url[len(prefixo):])
            if not caminho.is_absolute():
                return prefixo + str((PASTA_BACKEND / caminho).resolve())
        return url


@lru_cache
def obter_configuracao() -> Configuracao:
    return Configuracao()
