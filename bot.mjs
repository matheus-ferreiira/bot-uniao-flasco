// Bot do União Flasco: boas-vindas no personagem + /mito, /convocacao, /culpado
import { env } from './env.mjs';
import { Client, GatewayIntentBits, Events } from 'discord.js';


const IDS = {
  boasVindas: '1580351853408030878',
  jogador: '1580351780057784441',
  torcida: '1580351781127331870',
};

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const BOAS_VINDAS = [
  'Atenção, elenco! {u} acabou de chegar no União Flasco. Bem-vindo ao time, talkey? 🇧🇷',
  'Olha quem apareceu: {u}! Assina logo a convocação aí, tá ok? Aqui reserva também joga.',
  '{u} entrou no vestiário. Missão dada é missão cumprida: hoje é vitória, talkey?',
  'Chegou reforço! {u}, aqui ninguém toca a bola pro lado sem motivo, tá ok?',
  '{u}, seja bem-vindo. Flamengo e Vasco no mesmo time, coisa que nem eu imaginava. Talkey?',
  'Contratação confirmada pela diretoria: {u}! Exame médico aprovado, já pode entrar em campo.',
  'Pô, {u} chegou! Vai ser titular ou vai esquentar o banco? Mostra serviço, tá ok?',
  '{u}, aqui é marcação forte, zero cavadinha e muita resenha. Bem-vindo, talkey?',
];

const DESPEDIDAS = [
  '{u} pediu pra sair. Tá ok, a porta da rua é serventia da casa.',
  '{u} deixou o União Flasco. Vai jogar no time adversário, talkey?',
  '{u} foi negociado sem a diretoria saber. Vamos apurar, tá ok?',
];

const MITO = [
  'Passa a bola, pô! Ninguém aqui é o Messi, talkey?',
  'Perdeu o pênalti? A culpa é da imprensa, tá ok?',
  'Esse lag aí não é meu, é do servidor da EA. Talkey?',
  'Zagueiro que sobe pro ataque e não volta vai ter que se explicar pra diretoria.',
  'Missão dada é missão cumprida: três pontos hoje, tá ok?',
  'Quem tomar gol de bicicleta paga o próximo FC, talkey?',
  'Tática é simples: toca, passa e chuta. Se não der, chuta de longe mesmo.',
  'Goleiro que sai jogando com o pé sem saber é risco à soberania do gol.',
  'Eu não sou técnico, mas se fosse, esse cruzamento aí não tinha saído, tá ok?',
  'Rage quit é deserção. Deserção, talkey?',
  'Imprensa vai dizer que perdemos. Eu digo que o adversário teve sorte.',
  'Volante que só dá carrinho tá fazendo o trabalho dele. Deixa o homem trabalhar.',
];

const CULPADO = [
  'A investigação foi concluída. O culpado pela derrota é {u}. Caso encerrado, talkey?',
  'Depois de muita análise do VAR, a culpa é de {u}. Não adianta chorar, tá ok?',
  '{u}, você deixou o atacante sozinho. O povo sabe, eu sei, todo mundo sabe.',
  'O culpado é {u}. E não aceito recurso, talkey?',
];

const intentsBase = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates];

function makeClient(withMembers) {
  const client = new Client({
    intents: withMembers ? [...intentsBase, GatewayIntentBits.GuildMembers] : intentsBase,
  });

  client.once(Events.ClientReady, c => {
    console.log(`online como ${c.user.tag} (boas-vindas ${withMembers ? 'ligadas' : 'DESLIGADAS: ative "Server Members Intent" no portal'})`);
  });

  client.on(Events.GuildMemberAdd, async member => {
    if (!member.user.bot) {
      await member.roles.add(IDS.torcida).catch(err => console.error('erro ao dar cargo Torcida:', err.message));
    }
    const ch = await member.guild.channels.fetch(IDS.boasVindas).catch(() => null);
    if (ch) ch.send(pick(BOAS_VINDAS).replaceAll('{u}', `${member}`));
  });

  client.on(Events.GuildMemberRemove, async member => {
    const ch = await member.guild.channels.fetch(IDS.boasVindas).catch(() => null);
    if (ch) ch.send({ content: pick(DESPEDIDAS).replaceAll('{u}', `**${member.displayName}**`), allowedMentions: { parse: [] } });
  });

  client.on(Events.InteractionCreate, async i => {
    if (!i.isChatInputCommand()) return;
    try {
      if (i.commandName === 'mito') {
        await i.reply(pick(MITO));
      } else if (i.commandName === 'convocacao') {
        const horario = i.options.getString('horario') ?? 'hoje';
        await i.reply({
          content: `📅 **CONVOCAÇÃO OFICIAL** <@&${IDS.jogador}>\nPartida: **${horario}**. Quem vem, quem não vem? Furão vai pro banco, talkey?\n✅ vou  •  ❌ não vou  •  🕐 atraso`,
          allowedMentions: { roles: [IDS.jogador] },
        });
        const msg = await i.fetchReply();
        for (const e of ['✅', '❌', '🕐']) await msg.react(e);
      } else if (i.commandName === 'culpado') {
        const voice = i.member?.voice?.channel;
        const pool = voice
          ? [...voice.members.values()]
          : [...i.guild.voiceStates.cache.values()].map(v => v.member).filter(Boolean);
        const humans = pool.filter(m => !m.user.bot);
        if (!humans.length) {
          await i.reply('Não tem ninguém na call pra culpar. Então a culpa é do juiz, tá ok?');
        } else {
          await i.reply(pick(CULPADO).replaceAll('{u}', `${pick(humans)}`));
        }
      }
    } catch (err) {
      console.error(err);
    }
  });

  return client;
}

async function start() {
  try {
    await makeClient(true).login(env.DISCORD_TOKEN);
  } catch (err) {
    if (String(err?.message).toLowerCase().includes('disallowed intents')) {
      await makeClient(false).login(env.DISCORD_TOKEN);
    } else {
      throw err;
    }
  }
}
start();
