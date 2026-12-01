"""Envio de e-mail pelo servidor SMTP configurado no .env (SMTP_HOST, SMTP_USUARIO...)."""
import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config import obter_configuracao

log = logging.getLogger("uvicorn.error")


class EmailNaoConfigurado(RuntimeError):
    pass


def email_configurado() -> bool:
    return bool(obter_configuracao().smtp_host)


def enviar_email(para: str, assunto: str, texto: str, html: str | None = None) -> None:
    config = obter_configuracao()
    if not config.smtp_host:
        raise EmailNaoConfigurado("SMTP_HOST não está configurado no .env.")
    mensagem = EmailMessage()
    mensagem["From"] = f"PythonQuest <{config.smtp_remetente or config.smtp_usuario}>"
    mensagem["To"] = para
    mensagem["Subject"] = assunto
    mensagem.set_content(texto)
    if html:
        mensagem.add_alternative(html, subtype="html")
    contexto = ssl.create_default_context()
    if config.smtp_porta == 465:
        servidor = smtplib.SMTP_SSL(config.smtp_host, config.smtp_porta, context=contexto, timeout=20)
    else:
        servidor = smtplib.SMTP(config.smtp_host, config.smtp_porta, timeout=20)
    with servidor:
        if config.smtp_porta != 465:
            servidor.starttls(context=contexto)
        if config.smtp_usuario:
            servidor.login(config.smtp_usuario, config.smtp_senha)
        servidor.send_message(mensagem)
