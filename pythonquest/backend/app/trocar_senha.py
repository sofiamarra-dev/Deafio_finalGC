"""Troca a senha de qualquer conta pelo terminal (para quando ninguém lembra a senha e não há e-mail configurado).

    python -m app.trocar_senha aluna@escola.br

Sem e-mail, lista as contas que existem neste banco:

    python -m app.trocar_senha

A senha nova é pedida no terminal (não aparece na tela). As sessões abertas da conta são encerradas."""
import getpass
import sys

from sqlalchemy import delete, select

from app.db import FabricaSessao
from app.modelos import Sessao, Usuario
from app.servicos import senhas


def main() -> None:
    with FabricaSessao() as sessao:
        if len(sys.argv) < 2:
            contas = sessao.execute(select(Usuario.email, Usuario.papel, Usuario.nome).order_by(Usuario.id)).all()
            if not contas:
                print("Nenhuma conta neste banco ainda. Crie uma pelo site (Criar conta).")
            for email, papel, nome in contas:
                print(f"    {email:35} {papel:10} {nome}")
            print("\nPara trocar a senha: python -m app.trocar_senha <e-mail>")
            return
        email = sys.argv[1].strip().lower()
        usuario = sessao.scalar(select(Usuario).where(Usuario.email == email))
        if usuario is None:
            raise SystemExit(f"Não existe conta com o e-mail {email} neste banco. Rode sem e-mail para ver a lista.")
        senha = getpass.getpass(f"Senha nova para {usuario.nome} (mínimo 8 caracteres): ")
        if len(senha) < 8:
            raise SystemExit("A senha precisa ter pelo menos 8 caracteres.")
        if getpass.getpass("Repita a senha nova: ") != senha:
            raise SystemExit("As duas senhas estão diferentes. Nada mudou.")
        usuario.senha_hash = senhas.gerar_hash(senha)
        sessao.execute(delete(Sessao).where(Sessao.usuario_id == usuario.id))
        sessao.commit()
        print(f"Senha de {email} trocada. Já pode entrar no site com ela.")


if __name__ == "__main__":
    main()
