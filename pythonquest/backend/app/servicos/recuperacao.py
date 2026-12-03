"""Recuperação de senha por e-mail.

1. O aluno pede em "Esqueci minha senha". Se o e-mail tem conta, criamos um código aleatório, guardamos só o hash
   e mandamos o link (URL_SITE/#nova-senha/<código>) por e-mail.
2. O link vale MINUTOS_RECUPERACAO minutos e uma vez só. Pedir de novo invalida os links anteriores.
3. Ao criar a senha nova, todas as sessões abertas daquela conta são encerradas (se alguém tinha entrado
   com a senha antiga, sai).

A resposta ao pedido é sempre a mesma, exista ou não a conta: assim ninguém descobre quais e-mails estão cadastrados."""
import hashlib
import html as html_seguro
import logging
import secrets
from datetime import timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.config import obter_configuracao
from app.modelos import RecuperacaoSenha, Sessao, Usuario
from app.modelos.tempo import agora
from app.servicos import senhas
from app.servicos.email import EmailNaoConfigurado, enviar_email

log = logging.getLogger("uvicorn.error")

MENSAGEM_PEDIDO = ("Se existir uma conta com esse e-mail, mandamos um link para criar uma senha nova. "
                   "Confira a caixa de entrada e o spam.")


class LinkInvalido(ValueError):
    pass


def _hash(codigo: str) -> str:
    return hashlib.sha256(codigo.encode()).hexdigest()


def criar_pedido(sessao: Session, email: str) -> tuple[Usuario, str] | None:
    """Cria o código de recuperação. Devolve (usuário, link) ou None quando não há conta com esse e-mail."""
    usuario = sessao.scalar(select(Usuario).where(Usuario.email == email.strip().lower()))
    if usuario is None:
        return None
    config = obter_configuracao()
    # um pedido novo derruba os anteriores que ainda não foram usados
    sessao.execute(update(RecuperacaoSenha).where(RecuperacaoSenha.usuario_id == usuario.id,
                                                  RecuperacaoSenha.usada_em.is_(None)).values(usada_em=agora()))
    codigo = secrets.token_urlsafe(32)
    sessao.add(RecuperacaoSenha(token_hash=_hash(codigo), usuario_id=usuario.id,
                                expira_em=agora() + timedelta(minutes=config.minutos_recuperacao)))
    sessao.commit()
    return usuario, f"{config.url_site.rstrip('/')}/#nova-senha/{codigo}"


def mandar_link(nome: str, email: str, link: str) -> None:
    """Manda o e-mail. Roda depois da resposta (BackgroundTasks), para o pedido não demorar nem revelar nada."""
    config = obter_configuracao()
    minutos = config.minutos_recuperacao
    primeiro_nome = nome.split()[0]
    texto = (f"Oi, {primeiro_nome}!\n\nAlguém (talvez você) pediu para trocar a senha da sua conta no PythonQuest.\n"
             f"Para criar uma senha nova, abra este link (vale {minutos} minutos e funciona uma vez só):\n\n{link}\n\n"
             "Se não foi você, é só ignorar este e-mail: sua senha continua a mesma.\n")
    html = (f"<p>Oi, {html_seguro.escape(primeiro_nome)}!</p><p>Alguém (talvez você) pediu para trocar a senha da sua conta no PythonQuest.</p>"
            f'<p><a href="{html_seguro.escape(link)}" style="background:#00b312;color:#fff;padding:10px 18px;border-radius:8px;'
            f'text-decoration:none;font-weight:bold">Criar senha nova</a></p>'
            f"<p>O link vale {minutos} minutos e funciona uma vez só.</p>"
            "<p>Se não foi você, é só ignorar este e-mail: sua senha continua a mesma.</p>")
    try:
        enviar_email(email, "PythonQuest: criar uma senha nova", texto, html)
    except EmailNaoConfigurado:
        if config.ambiente == "producao":
            log.error("Recuperação de senha pedida, mas o e-mail não está configurado (SMTP_HOST no .env).")
        else:
            log.warning("\n\n  >>> E-mail não configurado (SMTP_HOST no .env). Link de recuperação para %s:\n  >>> %s\n",
                        email, link)
    except Exception:  # noqa: BLE001 - qualquer falha do servidor de e-mail vai para o terminal
        log.exception("Não consegui enviar o e-mail de recuperação de senha para %s.", email)


def pedido_valido(sessao: Session, codigo: str) -> RecuperacaoSenha:
    pedido = sessao.get(RecuperacaoSenha, _hash(codigo))
    if pedido is None or pedido.usada_em is not None:
        raise LinkInvalido("Esse link não vale mais. Peça um novo em \"Esqueci minha senha\".")
    if pedido.expira_em < agora():
        raise LinkInvalido("Esse link expirou. Peça um novo em \"Esqueci minha senha\".")
    return pedido


def redefinir(sessao: Session, codigo: str, nova_senha: str) -> Usuario:
    pedido = pedido_valido(sessao, codigo)
    usuario = sessao.get(Usuario, pedido.usuario_id)
    usuario.senha_hash = senhas.gerar_hash(nova_senha)
    pedido.usada_em = agora()
    sessao.execute(delete(Sessao).where(Sessao.usuario_id == usuario.id))  # sai de todos os lugares
    sessao.flush()
    return usuario
