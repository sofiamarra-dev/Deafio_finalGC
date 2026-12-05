/* "Como cuidamos dos seus dados": o aviso que o cadastro pede para ler (LGPD). Texto curto e simples, para alunos e
   responsáveis. Se mudar algo importante aqui, aumente VERSAO_AVISO em backend/app/rotas/contas.py. */
import { el } from '../util.js';
import { layoutPublico } from '../componentes/layout.js';

function bloco(titulo, ...itens) {
  return el('section', { className: 'privacidade-bloco' }, el('h2', {}, titulo), el('ul', {}, itens.map(i => el('li', {}, i))));
}

export function paginaPrivacidade() {
  return layoutPublico(el('section', { className: 'conta' }, el('article', { className: 'cartao conta-cartao privacidade' },
    el('h1', {}, 'Como cuidamos dos seus dados'),
    el('p', { className: 'conta-sub' }, 'O PythonQuest é um lugar para aprender Python jogando. ',
      'Para isso funcionar, a gente guarda algumas informações. Aqui está tudo, sem letra miúda.'),
    bloco('O que guardamos',
      'Seu nome, seu e-mail e sua senha (guardada embaralhada: nem a gente consegue ler).',
      'O que você faz nos exercícios: respostas, códigos enviados, dicas abertas e quanto tempo levou.',
      'Seu progresso, sua criatura, suas compras na lojinha e seus duelos na Arena.'),
    bloco('Para que serve',
      'Mostrar seu progresso e montar o ranking.',
      'Ajudar seu professor a ver onde a turma tem mais dificuldade.'),
    bloco('Quem vê',
      'Você vê tudo o que é seu.',
      'O professor da sua turma vê seu progresso e onde você errou, para poder ajudar.',
      'Os colegas veem só seu apelido, nível, criatura e as conquistas que você escolher mostrar.',
      'Seu e-mail nunca aparece para ninguém.'),
    bloco('O que não fazemos',
      'Não vendemos nem passamos seus dados para outras empresas.',
      'Não mostramos propaganda.',
      'Só usamos seu e-mail para mandar o link de troca de senha, quando você pedir.'),
    bloco('Por quanto tempo',
      'Quando o professor encerra a turma, os dados daquela turma ficam guardados por 6 meses e depois são apagados.',
      'Você pode apagar sua conta e tudo o que é seu quando quiser, no seu Perfil.'),
    bloco('Tem menos de 18 anos?',
      'Mostre esta página para alguém responsável por você (mãe, pai ou quem cuida de você) antes de criar a conta.',
      'Qualquer dúvida, fale com seu professor.'),
    el('a', { className: 'botao largo', href: '#cadastro' }, 'Voltar para criar a conta'))));
}
