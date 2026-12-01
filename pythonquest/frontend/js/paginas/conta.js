/* Entrar, criar conta e recuperar a senha. As regras (senha, e-mail repetido, código de turma) são conferidas no servidor;
   aqui só mostramos a mensagem que ele devolve. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { criarOvo } from '../componentes/ovo.js';
import { layoutPublico } from '../componentes/layout.js';

function campo(rotulo, atributos, ajuda) {
  return el('label', { className: 'campo' }, rotulo, el('input', atributos), ajuda ? el('small', {}, ajuda) : null);
}

function irParaInicioDaConta(usuario) {
  sessao.definir(usuario);
  irPara(usuario.papel === 'professor' ? 'professor' : 'trilha');
}

function formulario({ titulo, subtitulo, campos, botao, rodape, enviar, antes = null, aoConcluir = irParaInicioDaConta }) {
  const erro = el('p', { className: 'aviso erro', role: 'alert', hidden: true });
  const botaoEnviar = el('button', { className: 'botao largo', type: 'submit' }, botao);
  const form = el('form', { className: 'form-conta', noValidate: false }, campos, erro, botaoEnviar);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    erro.hidden = true;
    botaoEnviar.disabled = true;
    try {
      aoConcluir(await enviar(Object.fromEntries(new FormData(form))), form);
    } catch (falha) {
      erro.textContent = falha.message;
      erro.hidden = false;
      form.classList.remove('tremer'); void form.offsetWidth; form.classList.add('tremer');
    } finally {
      botaoEnviar.disabled = false;
    }
  });
  return layoutPublico(el('section', { className: 'conta' },
    el('div', { className: 'conta-ovo', 'aria-hidden': 'true' }, criarOvo(0)),
    el('div', { className: 'cartao conta-cartao' },
      el('h1', {}, titulo), el('p', { className: 'conta-sub' }, subtitulo), antes, form, el('p', { className: 'conta-rodape' }, rodape))));
}

export function paginaEntrar() {
  return formulario({
    titulo: 'Entrar', subtitulo: 'Continue sua jornada de onde parou.', botao: 'Entrar',
    campos: [
      campo('E-mail', { name: 'email', type: 'email', autocomplete: 'email', required: true }),
      campo('Senha', { name: 'senha', type: 'password', autocomplete: 'current-password', required: true }),
      el('a', { className: 'link-esqueci', href: '#esqueci-senha' }, 'Esqueci minha senha')
    ],
    rodape: ['Ainda não tem conta? ', el('a', { href: '#cadastro' }, 'Criar conta')],
    enviar: dados => api.entrar(dados.email, dados.senha)
  });
}

export function paginaCadastro() {
  /* "Sou aluno" / "Sou professor": muda os campos. Quem decide se a conta vira professor é o servidor,
     conferindo o código de professor. */
  let papel = 'aluno';
  const campoTurma = campo('Código da turma (opcional)', { name: 'codigo_turma', maxLength: 12, autocapitalize: 'characters' },
    'Se o seu professor passou um código, coloque aqui.');
  const campoProfessor = campo('Código de professor', { name: 'codigo_professor', type: 'password', maxLength: 128, autocomplete: 'off' },
    'Fornecido por quem administra o PythonQuest na sua escola.');
  campoProfessor.hidden = true;

  const opcoes = ['aluno', 'professor'].map(valor => el('button', {
    type: 'button', className: 'opcao-papel', role: 'radio', 'aria-checked': String(valor === papel),
    onclick: () => escolher(valor)
  }, valor === 'aluno' ? 'Sou aluno' : 'Sou professor'));
  function escolher(valor) {
    papel = valor;
    opcoes.forEach((o, i) => o.setAttribute('aria-checked', String(['aluno', 'professor'][i] === valor)));
    campoTurma.hidden = valor !== 'aluno';
    campoProfessor.hidden = valor !== 'professor';
    campoProfessor.querySelector('input').required = valor === 'professor';
  }

  return formulario({
    titulo: 'Criar conta', subtitulo: 'Seu ovo está esperando.', botao: 'Criar conta',
    antes: el('div', { className: 'seletor-papel', role: 'radiogroup', 'aria-label': 'Tipo de conta' }, opcoes),
    campos: [
      campo('Nome', { name: 'nome', autocomplete: 'name', required: true, minLength: 2, maxLength: 60 }),
      campo('E-mail', { name: 'email', type: 'email', autocomplete: 'email', required: true }),
      campo('Senha', { name: 'senha', type: 'password', autocomplete: 'new-password', required: true, minLength: 8 },
        'Pelo menos 8 caracteres.'),
      campoTurma, campoProfessor
    ],
    rodape: ['Já tem conta? ', el('a', { href: '#entrar' }, 'Entrar')],
    enviar: dados => api.cadastrar(papel === 'professor'
      ? { nome: dados.nome, email: dados.email, senha: dados.senha, papel, codigo_professor: dados.codigo_professor }
      : { nome: dados.nome, email: dados.email, senha: dados.senha, papel, codigo_turma: dados.codigo_turma || null })
  });
}

/* Esqueci minha senha: o servidor manda um link por e-mail. A resposta é a mesma exista ou não a conta. */
export function paginaEsqueciSenha() {
  return formulario({
    titulo: 'Esqueci minha senha', subtitulo: 'Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.',
    botao: 'Mandar o link',
    campos: [campo('E-mail', { name: 'email', type: 'email', autocomplete: 'email', required: true })],
    rodape: ['Lembrou? ', el('a', { href: '#entrar' }, 'Entrar')],
    enviar: dados => api.esqueciSenha(dados.email),
    aoConcluir: (resposta, form) => form.replaceWith(el('div', { className: 'link-enviado', role: 'status' },
      el('p', { className: 'aviso' }, resposta.mensagem),
      el('p', { className: 'texto-2' }, 'O link vale 30 minutos e funciona uma vez só. Não chegou? Espere um pouco e peça de novo.')))
  });
}

/* Senha nova: o link do e-mail traz o código (#nova-senha/<código>). O servidor confere se ele ainda vale. */
export async function paginaNovaSenha(codigo = '') {
  let nome;
  try { ({ nome } = await api.conferirLinkSenha(codigo)); }
  catch (erro) {
    return layoutPublico(el('section', { className: 'conta' },
      el('div', { className: 'conta-ovo', 'aria-hidden': 'true' }, criarOvo(0)),
      el('div', { className: 'cartao conta-cartao' },
        el('h1', {}, 'Link inválido'),
        el('p', { className: 'aviso erro' }, codigo ? erro.message : 'Abra o link que chegou no seu e-mail.'),
        el('a', { className: 'botao largo', href: '#esqueci-senha' }, 'Pedir um link novo'))));
  }
  const senha = campo('Senha nova', { name: 'senha', type: 'password', autocomplete: 'new-password', required: true, minLength: 8 },
    'Pelo menos 8 caracteres.');
  const repetir = campo('Repita a senha nova', { name: 'repetir', type: 'password', autocomplete: 'new-password', required: true, minLength: 8 });
  return formulario({
    titulo: 'Criar senha nova', subtitulo: `Oi, ${nome}! Escolha a sua senha nova.`, botao: 'Salvar e entrar',
    campos: [senha, repetir],
    rodape: ['Lembrou da senha? ', el('a', { href: '#entrar' }, 'Entrar')],
    enviar: dados => {
      if (dados.senha !== dados.repetir) return Promise.reject(new Error('As duas senhas estão diferentes.'));
      return api.novaSenha(codigo, dados.senha);
    }
  });
}
