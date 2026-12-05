/* Ponto de partida do frontend: descobre quem está logado, registra as rotas e desenha a página. */
import { iniciarRoteador, registrarRota } from './roteador.js';
import { sessao } from './estado.js';
import { paginaInicio } from './paginas/inicio.js';
import { paginaEntrar, paginaCadastro, paginaEsqueciSenha, paginaNovaSenha } from './paginas/conta.js';
import { paginaTrilha } from './paginas/trilha.js';
import { paginaExercicio } from './paginas/exercicio.js';
import { paginaProfessor } from './paginas/professor.js';
import { paginaRanking } from './paginas/ranking.js';
import { paginaPerfil } from './paginas/perfil.js';
import { paginaEvolucao } from './paginas/evolucao.js';
import { paginaRevisao } from './paginas/revisao.js';
import { paginaLoja } from './paginas/loja.js';
import { paginaBatalha } from './paginas/batalha.js';
import { paginaArena } from './paginas/arena.js';
import { paginaExtras } from './paginas/extras.js';
import { ligarSensacoes } from './componentes/sentir.js';
import { paginaPrivacidade } from './paginas/privacidade.js';
import { observarCliques } from './componentes/carregamento.js';

registrarRota('inicio', paginaInicio, { padrao: true, acesso: 'visitante' });
registrarRota('entrar', paginaEntrar, { acesso: 'visitante' });
registrarRota('cadastro', paginaCadastro, { acesso: 'visitante' });
registrarRota('privacidade', paginaPrivacidade); // aberta para todos: o responsável lê sem ter conta
registrarRota('esqueci-senha', paginaEsqueciSenha, { acesso: 'visitante' });
registrarRota('nova-senha', paginaNovaSenha); // o link do e-mail funciona mesmo com alguém logado
registrarRota('trilha', paginaTrilha, { acesso: 'aluno' });
registrarRota('exercicio', paginaExercicio, { acesso: 'aluno' });
registrarRota('ranking', paginaRanking, { acesso: 'aluno' });
registrarRota('perfil', paginaPerfil, { acesso: 'aluno' });
registrarRota('evolucao', paginaEvolucao, { acesso: 'aluno' });
registrarRota('revisao', paginaRevisao, { acesso: 'aluno' });
registrarRota('loja', paginaLoja, { acesso: 'aluno' });
registrarRota('batalha', paginaBatalha, { acesso: 'aluno' });
registrarRota('arena', paginaArena, { acesso: 'aluno' });
registrarRota('extras', paginaExtras, { acesso: 'aluno' });
registrarRota('professor', paginaProfessor, { acesso: 'professor' });

ligarSensacoes();
observarCliques(); // o botão clicado gira enquanto o servidor responde
await sessao.carregar();
iniciarRoteador();
