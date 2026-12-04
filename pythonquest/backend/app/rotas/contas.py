"""Cadastro, login, logout, "quem sou eu" e recuperação de senha."""
import hmac
import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import contas_teste
from app.config import obter_configuracao
from app.db import obter_sessao
from app.esquemas.contas import Cadastro, EsqueciSenha, Login, NovaSenha, UsuarioPublico
from app.modelos import Turma, Usuario
from app.modelos.tempo import agora
from app.servicos import recuperacao, senhas
from app.servicos.turmas import RegraDeTurma, matricular, turma_do_aluno
from app.servicos.autenticacao import (COOKIE, LimiteDeTentativas, abrir_sessao, cadastros_por_ip, exigir_aluno, falhas_login,
                                      falhas_por_ip, fechar_sessao, ip_do_visitante, trava_do_aluno,
                                      usuario_atual)

log = logging.getLogger("uvicorn.error")
rotas = APIRouter(prefix="/api/contas", tags=["contas"])
# Aumente quando o texto da página #privacidade mudar de um jeito que importe (as contas guardam a versão aceita).
VERSAO_AVISO = 1
# no máximo 3 links por e-mail e 30 por IP a cada 15 minutos (evita encher a caixa de alguém)
pedidos_por_email = LimiteDeTentativas(maximo=3, janela_s=15 * 60)
pedidos_por_ip = LimiteDeTentativas(maximo=30, janela_s=15 * 60)  # por IP (a sala de aula toda divide um)


def publico(sessao: Session, usuario: Usuario) -> UsuarioPublico:
    turma = turma_do_aluno(sessao, usuario.id) if usuario.papel == "aluno" else None
    turmas = [turma.nome] if turma else []
    return UsuarioPublico(id=usuario.id, nome=usuario.nome, email=usuario.email, papel=usuario.papel,
                          avatar=usuario.avatar,
                          pintura=usuario.avatar if usuario.escolheu_cor else None, turmas=list(turmas))


def _conferir_codigo_professor(dados: Cadastro, request: Request) -> None:
    """Professor só se cadastra com o código definido em CODIGO_PROFESSOR (conferido aqui, no servidor)."""
    esperado = obter_configuracao().codigo_professor
    chave = f"professor|{ip_do_visitante(request)}"
    if not esperado:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "O cadastro de professores está desligado neste servidor.")
    if falhas_login.bloqueado(chave):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitas tentativas. Espere alguns minutos e tente de novo.")
    if not hmac.compare_digest((dados.codigo_professor or "").strip().encode(), esperado.encode()):
        falhas_login.registrar(chave)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Código de professor inválido. Confira com quem administra o PythonQuest.")


@rotas.post("/cadastro", status_code=status.HTTP_201_CREATED)
def cadastrar(dados: Cadastro, request: Request, resposta: Response,
              sessao: Session = Depends(obter_sessao)) -> UsuarioPublico:
    """Cria uma conta de aluno, ou de professor quando vem o código de professor correto."""
    ip = ip_do_visitante(request)
    if cadastros_por_ip.bloqueado(ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitas contas criadas deste computador. Espere um pouco.")
    if not dados.aceite_dados:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            "Para criar a conta, leia como cuidamos dos seus dados e marque que concorda.")
    if dados.papel == "aluno" and not dados.responsavel_ciente:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            "Marque a caixa do responsável. Se você tem menos de 18 anos, mostre o PythonQuest para "
                            "quem cuida de você antes de criar a conta.")
    if dados.papel == "professor":
        _conferir_codigo_professor(dados, request)
    if sessao.scalar(select(Usuario).where(Usuario.email == dados.email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com esse e-mail.")
    turma = None
    if dados.codigo_turma and dados.papel == "aluno":
        turma = sessao.scalar(select(Turma).where(Turma.codigo_convite == dados.codigo_turma))
        if turma is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Código de turma não encontrado. Confira com o professor.")
        if turma.encerrada_em is not None:
            raise HTTPException(status.HTTP_409_CONFLICT, "Essa turma foi encerrada. Peça ao professor o código da turma nova.")
    usuario = Usuario(nome=dados.nome, email=dados.email, senha_hash=senhas.gerar_hash(dados.senha), papel=dados.papel,
                      aviso_aceito_em=agora(), aviso_versao=VERSAO_AVISO)
    sessao.add(usuario)
    try:
        sessao.flush()
    except IntegrityError as erro:  # dois cadastros com o mesmo e-mail ao mesmo tempo: o banco recusa o segundo
        sessao.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com esse e-mail.") from erro
    cadastros_por_ip.registrar(ip)
    if turma:
        matricular(sessao, usuario.id, turma)
    abrir_sessao(sessao, usuario, resposta)
    return publico(sessao, usuario)


@rotas.post("/entrar")
def entrar(dados: Login, request: Request, resposta: Response, sessao: Session = Depends(obter_sessao)) -> UsuarioPublico:
    email = dados.email.strip().lower()
    ip = ip_do_visitante(request)
    chave = f"{ip}|{email}"
    if falhas_login.bloqueado(chave) or falhas_por_ip.bloqueado(ip):
        mensagem = "Muitas tentativas. Espere alguns minutos e tente de novo."
        if obter_configuracao().ambiente == "desenvolvimento":
            mensagem = "Muitas senhas erradas: este e-mail ficou bloqueado por 15 minutos. Para liberar já, reinicie o servidor."
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, mensagem)
    usuario = sessao.scalar(select(Usuario).where(Usuario.email == email))
    certo = senhas.conferir(dados.senha, usuario.senha_hash) if usuario else senhas.conferir_sem_conta(dados.senha)
    if not certo:
        falhas_login.registrar(chave)
        falhas_por_ip.registrar(ip)
        motivo = "não existe conta com esse e-mail" if usuario is None else "senha errada"
        log.info("Login recusado (%s): %s", motivo, email)
        if obter_configuracao().ambiente == "desenvolvimento":
            # Em desenvolvimento dizemos o motivo, para facilitar os testes. Em produção a mensagem é a mesma
            # nos dois casos, para ninguém descobrir pelo site quais e-mails têm conta.
            if usuario is None:
                raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Não existe conta com esse e-mail neste servidor. "
                                    "Cada computador tem o seu banco: crie a conta aqui ou use uma conta de teste.")
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Senha errada. Use \"Esqueci minha senha\" (o link aparece "
                                "no terminal do servidor) ou: python -m app.trocar_senha " + email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos.")
    falhas_login.zerar(chave)
    abrir_sessao(sessao, usuario, resposta)
    return publico(sessao, usuario)


@rotas.get("/teste")
def contas_de_teste(sessao: Session = Depends(obter_sessao)) -> list[dict]:
    """Contas de teste (python -m app.contas_teste) para a tela de Entrar mostrar os botões. Só em desenvolvimento:
    em produção a lista é sempre vazia."""
    return contas_teste.contas_disponiveis(sessao)


@rotas.post("/sair", status_code=status.HTTP_204_NO_CONTENT)
def sair(request: Request, resposta: Response, sessao: Session = Depends(obter_sessao)) -> None:
    fechar_sessao(sessao, request, resposta)


@rotas.get("/eu")
def eu(usuario: Usuario = Depends(usuario_atual), sessao: Session = Depends(obter_sessao)) -> UsuarioPublico:
    return publico(sessao, usuario)


class ApagarConta(BaseModel):
    senha: str = Field(max_length=128)


@rotas.post("/apagar", status_code=status.HTTP_204_NO_CONTENT)
def apagar_conta(dados: ApagarConta, request: Request, resposta: Response, aluno: Usuario = Depends(exigir_aluno),
                 sessao: Session = Depends(obter_sessao)) -> None:
    """O aluno apaga a própria conta (direito garantido pela LGPD). Confirma com a senha. Apaga TUDO dele de uma vez,
    pelo "apagar em cascata" do banco: envios, progresso, criatura, compras, duelos, respostas das atividades,
    conquistas e sessões. Não tem volta. Professor não apaga por aqui: as turmas dele têm alunos."""
    chave = f"{ip_do_visitante(request)}|{aluno.email}"
    if falhas_login.bloqueado(chave):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitas tentativas. Espere alguns minutos e tente de novo.")
    if not senhas.conferir(dados.senha, aluno.senha_hash):
        falhas_login.registrar(chave)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Senha errada. A conta não foi apagada.")
    with trava_do_aluno(aluno.id):
        sessao.execute(delete(Usuario).where(Usuario.id == aluno.id))
        sessao.commit()
    log.info("Conta de aluno %s apagada a pedido do próprio aluno.", aluno.id)
    resposta.delete_cookie(COOKIE, path="/")


class EntrarNaTurma(BaseModel):
    codigo_turma: str = Field(min_length=1, max_length=12)


@rotas.post("/turma")
def entrar_na_turma(dados: EntrarNaTurma, request: Request, aluno: Usuario = Depends(exigir_aluno),
                    sessao: Session = Depends(obter_sessao)) -> UsuarioPublico:
    """Quem criou a conta sem o código da turma entra depois (a Arena e o ovo da turma dependem disso).
    Um aluno fica em uma turma só: quem já está numa turma ativa precisa que o professor o tire dela antes."""
    chave = f"turma|{aluno.id}"
    if falhas_login.bloqueado(chave):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitas tentativas. Espere alguns minutos e tente de novo.")
    turma = sessao.scalar(select(Turma).where(Turma.codigo_convite == dados.codigo_turma.strip().upper()))
    if turma is None:
        falhas_login.registrar(chave)
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Código de turma não encontrado. Confira com o professor.")
    try:
        matricular(sessao, aluno.id, turma)
    except RegraDeTurma as erro:
        raise HTTPException(status.HTTP_409_CONFLICT, str(erro)) from erro
    sessao.commit()
    return publico(sessao, aluno)


@rotas.post("/esqueci-senha", status_code=status.HTTP_202_ACCEPTED)
def esqueci_senha(dados: EsqueciSenha, request: Request, tarefas: BackgroundTasks,
                  sessao: Session = Depends(obter_sessao)) -> dict:
    """Manda o link de recuperação. A resposta é igual exista ou não a conta."""
    ip = ip_do_visitante(request)
    if pedidos_por_ip.bloqueado(ip) or pedidos_por_email.bloqueado(dados.email):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitos pedidos. Espere alguns minutos e tente de novo.")
    pedidos_por_ip.registrar(ip)
    pedidos_por_email.registrar(dados.email)
    criado = recuperacao.criar_pedido(sessao, dados.email)
    if criado:
        usuario, link = criado
        tarefas.add_task(recuperacao.mandar_link, usuario.nome, usuario.email, link)
    return {"mensagem": recuperacao.MENSAGEM_PEDIDO}


@rotas.get("/nova-senha/{codigo}")
def conferir_link(codigo: str, sessao: Session = Depends(obter_sessao)) -> dict:
    """A tela de senha nova confere o link antes de mostrar o formulário."""
    try:
        pedido = recuperacao.pedido_valido(sessao, codigo)
    except recuperacao.LinkInvalido as erro:
        raise HTTPException(status.HTTP_410_GONE, str(erro)) from erro
    return {"nome": sessao.get(Usuario, pedido.usuario_id).nome.split()[0]}


@rotas.post("/nova-senha")
def criar_senha_nova(dados: NovaSenha, resposta: Response, sessao: Session = Depends(obter_sessao)) -> UsuarioPublico:
    """Troca a senha, encerra as outras sessões da conta e já entra com a senha nova."""
    try:
        usuario = recuperacao.redefinir(sessao, dados.codigo, dados.senha)
    except recuperacao.LinkInvalido as erro:
        raise HTTPException(status.HTTP_410_GONE, str(erro)) from erro
    abrir_sessao(sessao, usuario, resposta)
    return publico(sessao, usuario)
