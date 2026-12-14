'use strict';
/* Banco do jogo das 3 pistas. Cada item: categoria, resposta, outras respostas aceitas e 3 dicas
   (da mais difícil para a mais fácil). A dica NÃO pode conter a resposta.
   Para criar mais, é só acrescentar linhas. */
const PISTAS_CATEGORIAS = { animais: 'Animais', comidas: 'Comidas', objetos: 'Objetos', lugares: 'Lugares', profissoes: 'Profissões', natureza: 'Natureza', brasil: 'Brasil' };

// Frase dita no início da rodada: "A palavra secreta é ..."
const PISTAS_FRASES = { animais: 'um animal', comidas: 'uma comida', objetos: 'um objeto', lugares: 'um lugar', profissoes: 'uma profissão', natureza: 'algo da natureza', brasil: 'algo do Brasil' };

const PISTAS_BANCO = [
  // animais
  { cat: 'animais', resposta: 'elefante', dicas: ['Sou um dos maiores animais do mundo.', 'Tenho orelhas enormes e presas brancas.', 'Uso minha tromba para beber água e pegar comida.'] },
  { cat: 'animais', resposta: 'girafa', dicas: ['Vivo na savana da África.', 'Sou o animal mais alto do mundo.', 'Tenho o pescoço muito comprido e manchas na pele.'] },
  { cat: 'animais', resposta: 'pinguim', dicas: ['Sou uma ave, mas não consigo voar.', 'Vivo em lugares muito frios e nado muito bem.', 'Tenho penas pretas e brancas e ando balançando.'] },
  { cat: 'animais', resposta: 'abelha', dicas: ['Sou pequena, tenho asas e listras amarelas e pretas.', 'Moro numa colmeia com milhares de amigas.', 'Visito flores e faço mel.'] },
  { cat: 'animais', resposta: 'tartaruga', dicas: ['Sou muito lenta.', 'Posso viver mais de cem anos.', 'Carrego uma casca dura nas costas.'] },
  { cat: 'animais', resposta: 'morcego', dicas: ['Sou um mamífero.', 'Durmo de cabeça para baixo.', 'Saio à noite e sou o único mamífero que voa de verdade.'] },
  { cat: 'animais', resposta: 'camelo', aceitas: ['dromedário'], dicas: ['Vivo no deserto.', 'Aguento muitos dias sem beber água.', 'Tenho corcovas nas costas.'] },
  { cat: 'animais', resposta: 'golfinho', dicas: ['Moro no mar, mas não sou peixe.', 'Sou inteligente e dou saltos fora da água.', 'Converso com cliques e assobios.'] },
  { cat: 'animais', resposta: 'coruja', dicas: ['Sou uma ave.', 'Caço à noite e giro a cabeça quase toda para trás.', 'Tenho olhos enormes e faço "uh, uh".'] },
  { cat: 'animais', resposta: 'canguru', dicas: ['Vivo na Austrália.', 'Dou grandes saltos com as patas de trás.', 'Carrego meu filhote numa bolsa na barriga.'] },
  { cat: 'animais', resposta: 'cobra', dicas: ['Não tenho pernas.', 'Troco de pele de tempos em tempos.', 'Rastejo e algumas de mim fazem "ssss".'] },
  { cat: 'animais', resposta: 'borboleta', dicas: ['Antes de ser como sou, eu era uma lagarta.', 'Fiquei dentro de um casulo até me transformar.', 'Tenho asas coloridas e voo de flor em flor.'] },
  { cat: 'animais', resposta: 'zebra', dicas: ['Vivo na África.', 'Pareço um cavalo.', 'Meu corpo tem listras pretas e brancas.'] },
  { cat: 'animais', resposta: 'tubarão', dicas: ['Vivo no mar.', 'Tenho várias fileiras de dentes afiados.', 'Tenho uma barbatana grande nas costas que aparece na superfície.'] },
  { cat: 'animais', resposta: 'jacaré', dicas: ['Vivo em rios e lagoas.', 'Tenho a boca cheia de dentes e a pele áspera.', 'Fico parado na água, só com os olhos de fora.'] },
  // comidas
  { cat: 'comidas', resposta: 'banana', dicas: ['Sou uma fruta.', 'Tenho casca amarela quando estou madura.', 'Os macacos adoram me comer.'] },
  { cat: 'comidas', resposta: 'melancia', dicas: ['Sou grande e redonda.', 'Por fora sou verde.', 'Por dentro sou vermelha, doce e cheia de sementes pretas.'] },
  { cat: 'comidas', resposta: 'pizza', dicas: ['Sou redonda e saio quentinha do forno.', 'Sou cortada em fatias triangulares.', 'Tenho massa, molho de tomate e queijo.'] },
  { cat: 'comidas', resposta: 'sorvete', dicas: ['Sou doce e gelado.', 'Derreto se ficar no sol.', 'Posso ser servido na casquinha ou no copinho.'] },
  { cat: 'comidas', resposta: 'pão', dicas: ['Sou feito de farinha e vou ao forno.', 'Muita gente me come no café da manhã.', 'Posso ser francês ou de forma.'] },
  { cat: 'comidas', resposta: 'ovo', dicas: ['Sou oval e tenho uma casca.', 'Posso ser frito, cozido ou mexido.', 'As galinhas me botam.'] },
  { cat: 'comidas', resposta: 'chocolate', dicas: ['Sou doce e venho de uma semente chamada cacau.', 'Derreto na mão.', 'Posso ser barra ou bombom, e na Páscoa apareço muito.'] },
  { cat: 'comidas', resposta: 'queijo', dicas: ['Sou feito de leite.', 'Posso ser amarelo ou branco, e alguns de nós têm buracos.', 'Fico derretido na pizza e no misto-quente.'] },
  { cat: 'comidas', resposta: 'cenoura', dicas: ['Sou um legume.', 'Cresço debaixo da terra.', 'Sou alaranjada e os coelhos adoram me comer.'] },
  { cat: 'comidas', resposta: 'limão', dicas: ['Sou uma fruta pequena.', 'Sou muito azedo.', 'Sou verde ou amarelo e faço limonada.'] },
  { cat: 'comidas', resposta: 'uva', dicas: ['Cresço em cachos.', 'Posso ser verde ou roxa.', 'Sou pequena e redonda e, quando seco, viro passa.'] },
  // objetos
  { cat: 'objetos', resposta: 'guarda-chuva', aceitas: ['sombrinha'], dicas: ['Uso em dia de mau tempo.', 'Tenho hastes e um tecido que abre e fecha.', 'Protejo você da chuva.'] },
  { cat: 'objetos', resposta: 'relógio', dicas: ['Tenho números e ponteiros.', 'Posso ficar na parede ou no pulso.', 'Mostro as horas.'] },
  { cat: 'objetos', resposta: 'tesoura', dicas: ['Tenho duas lâminas.', 'Preciso de dois dedos para me usar.', 'Corto papel.'] },
  { cat: 'objetos', resposta: 'óculos', dicas: ['Fico no rosto.', 'Tenho duas lentes e me apoio no nariz e nas orelhas.', 'Ajudo quem enxerga mal.'] },
  { cat: 'objetos', resposta: 'geladeira', aceitas: ['refrigerador'], dicas: ['Fico na cozinha.', 'Mantenho os alimentos gelados.', 'Tenho um freezer e uma porta grande.'] },
  { cat: 'objetos', resposta: 'bicicleta', aceitas: ['bike'], dicas: ['Tenho duas rodas.', 'Preciso de pedais para andar.', 'Tenho guidão e selim.'] },
  { cat: 'objetos', resposta: 'escova de dentes', aceitas: ['escova'], dicas: ['Fico no banheiro.', 'Tenho cerdas macias.', 'Uso com pasta para limpar os dentes.'] },
  { cat: 'objetos', resposta: 'lápis', dicas: ['Sou comprido e fino.', 'Escrevo e posso ser apagado com borracha.', 'Quando fico sem ponta, preciso de apontador.'] },
  { cat: 'objetos', resposta: 'espelho', dicas: ['Mostro quem está na minha frente.', 'Sou liso e brilhante.', 'Você se olha em mim para pentear o cabelo.'] },
  { cat: 'objetos', resposta: 'chave', dicas: ['Sou pequena e de metal.', 'Tenho dentes.', 'Abro portas e cadeados.'] },
  { cat: 'objetos', resposta: 'celular', aceitas: ['telefone', 'smartphone'], dicas: ['Caibo no bolso.', 'Tenho tela, câmera e aplicativos.', 'Uso para ligar para as pessoas.'] },
  { cat: 'objetos', resposta: 'vassoura', dicas: ['Fico num cantinho da casa.', 'Tenho um cabo comprido e cerdas.', 'Uso para varrer o chão.'] },
  // lugares
  { cat: 'lugares', resposta: 'escola', dicas: ['Você vai lá quase todo dia.', 'Tem salas, quadro e recreio.', 'Tem professores e colegas.'] },
  { cat: 'lugares', resposta: 'praia', dicas: ['Tem areia.', 'Tem ondas e muito sol.', 'Você vai de chinelo, com protetor solar e guarda-sol.'] },
  { cat: 'lugares', resposta: 'biblioteca', dicas: ['Lá o silêncio é muito importante.', 'Tem estantes de cima a baixo.', 'Você pode pegar livros emprestados.'] },
  { cat: 'lugares', resposta: 'hospital', dicas: ['Tem médicos e enfermeiros.', 'As ambulâncias levam gente até lá.', 'Cuida de quem está doente.'] },
  { cat: 'lugares', resposta: 'aeroporto', dicas: ['Tem muitas malas.', 'Você mostra a passagem antes de entrar.', 'Os aviões decolam e pousam lá.'] },
  { cat: 'lugares', resposta: 'circo', dicas: ['Tem uma lona colorida.', 'Tem palhaços e malabaristas.', 'Tem trapezistas e mágicos.'] },
  { cat: 'lugares', resposta: 'zoológico', aceitas: ['zoo'], dicas: ['Tem muitas famílias passeando.', 'Tem jaulas e recintos.', 'Você vê leões, girafas e macacos de perto.'] },
  { cat: 'lugares', resposta: 'farmácia', dicas: ['Tem prateleiras com caixinhas.', 'Tem um balcão com atendente.', 'Você compra remédios lá.'] },
  { cat: 'lugares', resposta: 'fazenda', aceitas: ['sítio'], dicas: ['Fica no campo.', 'Tem plantações e currais.', 'Moram lá vacas, galinhas e cavalos.'] },
  // profissões
  { cat: 'profissoes', resposta: 'bombeiro', aceitas: ['bombeira'], dicas: ['Uso capacete e roupa especial.', 'Trabalho num carro vermelho com sirene.', 'Apago incêndios e salvo pessoas.'] },
  { cat: 'profissoes', resposta: 'médico', aceitas: ['médica', 'doutor', 'doutora'], dicas: ['Uso jaleco branco.', 'Tenho um estetoscópio.', 'Examino pacientes e cuido da saúde.'] },
  { cat: 'profissoes', resposta: 'professor', aceitas: ['professora'], dicas: ['Trabalho numa escola.', 'Uso giz ou caneta de quadro.', 'Ensino as crianças.'] },
  { cat: 'profissoes', resposta: 'padeiro', aceitas: ['padeira'], dicas: ['Acordo muito cedo.', 'Trabalho com farinha e forno.', 'Faço o pãozinho quentinho.'] },
  { cat: 'profissoes', resposta: 'piloto', aceitas: ['piloto de avião'], dicas: ['Trabalho com botões e painel.', 'Uso uniforme e boné.', 'Conduzo aviões.'] },
  { cat: 'profissoes', resposta: 'cozinheiro', aceitas: ['cozinheira', 'chef'], dicas: ['Uso avental e touca.', 'Trabalho com panelas e fogão.', 'Preparo as refeições.'] },
  { cat: 'profissoes', resposta: 'dentista', dicas: ['Meu consultório tem uma cadeira que reclina.', 'Uso um espelhinho e uma luz forte.', 'Cuido dos seus dentes.'] },
  { cat: 'profissoes', resposta: 'carteiro', aceitas: ['carteira'], dicas: ['Ando com uma bolsa grande.', 'Passo de casa em casa.', 'Entrego cartas e encomendas.'] },
  { cat: 'profissoes', resposta: 'astronauta', dicas: ['Visto uma roupa especial e branca.', 'Viajo num foguete.', 'Vou ao espaço.'] },
  { cat: 'profissoes', resposta: 'veterinário', aceitas: ['veterinária', 'vet'], dicas: ['Cuido de seres vivos que não falam.', 'Trabalho com cachorros, gatos e cavalos.', 'Sou o médico dos animais.'] },
  // natureza
  { cat: 'natureza', resposta: 'arco-íris', dicas: ['Apareço no céu.', 'Surjo quando há sol e chuva ao mesmo tempo.', 'Tenho sete cores.'] },
  { cat: 'natureza', resposta: 'vulcão', dicas: ['Sou uma montanha.', 'Tenho uma cratera no topo.', 'Solto lava e fumaça quando entro em erupção.'] },
  { cat: 'natureza', resposta: 'lua', dicas: ['Estou no céu.', 'Mudo de forma: cheia, nova, crescente...', 'Giro ao redor da Terra e brilho à noite.'] },
  { cat: 'natureza', resposta: 'sol', dicas: ['Sou muito, muito quente.', 'Sou uma estrela.', 'Apareço de dia e dou luz e calor à Terra.'] },
  { cat: 'natureza', resposta: 'coração', dicas: ['Fico no peito.', 'Bato o dia todo sem parar.', 'Bombeio o sangue pelo corpo.'] },
  { cat: 'natureza', resposta: 'cachoeira', aceitas: ['queda d\'água'], dicas: ['Vivo na natureza.', 'Sou feita de água.', 'A água cai de um lugar bem alto.'] },
  { cat: 'natureza', resposta: 'neve', dicas: ['Sou branca e fria.', 'Caio do céu em países frios.', 'Com a minha ajuda dá para fazer bonecos.'] },
  { cat: 'natureza', resposta: 'floresta', aceitas: ['mata', 'selva'], dicas: ['Tenho muitas árvores.', 'Moram em mim onças, macacos e pássaros.', 'A Amazônia é a maior do Brasil.'] },
  // Brasil
  { cat: 'brasil', resposta: 'brasília', dicas: ['Sou uma cidade brasileira.', 'Fui inaugurada em 1960.', 'Sou a capital do Brasil.'] },
  { cat: 'brasil', resposta: 'rio amazonas', aceitas: ['amazonas'], dicas: ['Sou muito comprido e largo.', 'Corro pelo Brasil e por outros países.', 'Sou o maior rio do mundo em volume de água.'] },
  { cat: 'brasil', resposta: 'cristo redentor', aceitas: ['cristo'], dicas: ['Fico no alto de um morro.', 'Tenho os braços abertos.', 'Sou uma estátua famosa do Rio de Janeiro.'] },
  { cat: 'brasil', resposta: 'futebol', dicas: ['Tem dois times.', 'Tem uma bola e um campo com gols.', 'É o esporte mais popular do Brasil.'] },
  { cat: 'brasil', resposta: 'carnaval', dicas: ['Acontece uma vez por ano.', 'Tem fantasias, desfiles e muita música.', 'As escolas de samba desfilam.'] },
  { cat: 'brasil', resposta: 'saci', aceitas: ['saci-pererê', 'saci pererê'], dicas: ['Sou do folclore brasileiro.', 'Tenho uma perna só.', 'Uso um gorro vermelho e apareço em redemoinhos.'] },
];
globalThis.PISTAS_BANCO = PISTAS_BANCO;
globalThis.PISTAS_CATEGORIAS = PISTAS_CATEGORIAS;
globalThis.PISTAS_FRASES = PISTAS_FRASES;
