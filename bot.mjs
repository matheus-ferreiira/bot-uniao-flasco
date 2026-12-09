// Bots do União Flasco
// Jair: boas-vindas, cargo Torcida automático, AFK com registro, /mito, /convocacao, /culpado
// Lula (opcional, se LULA_TOKEN existir): /companheiro, /debate e comentários
import { env } from './env.mjs';
import { Client, GatewayIntentBits, Events, ChannelType, PermissionFlagsBits, MessageFlags } from 'discord.js';
import { JAIR, LULA, DEBATES, pick, fill } from './frases.mjs';
import { criarClube, COMANDOS_CLUBE } from './clube.mjs';

process.on('unhandledRejection', err => console.error('erro não tratado:', err));

const GUILD = env.GUILD_ID;
const IDS = {
  boasVindas: '1580351853408030878',
  jogador: '1580351780057784441',
  torcida: '1580351781127331870',
};
const AFK = {
  canalVoz: '💤 AFK',
  canalLog: '💤・ausentes',
  cargo: '💤 Ausente',
  timeout: 1800, // 30 minutos sem atividade na call
};

const CONVOCACAO = {
  canal: '1580351858982125568',
  fuso: 'America/Sao_Paulo',
  topicoBase: 'Marque presença nos jogos. Use /convocacao ou /convocacao-diaria.',
  // a configuração fica guardada no tópico do canal, assim sobrevive a reinícios
  regex: /⏰ Diária: partida (\d{2}:\d{2}), aviso (\d+) min antes/,
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

function agoraSP() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: CONVOCACAO.fuso, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, minutos: Number(p.hour) * 60 + Number(p.minute) };
}
const hhmmParaMin = s => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

function textoConvocacao(horario) {
  return {
    content: `📅 **CONVOCAÇÃO OFICIAL** <@&${IDS.jogador}>\nPartida: **${horario}**. Quem vem, quem não vem? Furão vai pro banco, talkey?\n✅ vou  •  ❌ não vou  •  🕐 atraso`,
    allowedMentions: { roles: [IDS.jogador] },
  };
}
async function reagir(msg) {
  for (const e of ['✅', '❌', '🕐']) await msg.react(e);
}

// confere a cada 30s se chegou a hora da convocação diária
let ultimaConvocacao = null; // data (AAAA-MM-DD) da última postada
function agendarConvocacaoDiaria(client) {
  setInterval(async () => {
    try {
      const canal = await client.channels.fetch(CONVOCACAO.canal).catch(() => null);
      const m = canal?.topic?.match(CONVOCACAO.regex);
      if (!m) return;
      const [, partida, aviso] = m;
      const alvo = (hhmmParaMin(partida) - Number(aviso) + 1440) % 1440;
      const { data, minutos } = agoraSP();
      if (minutos !== alvo || ultimaConvocacao === data) return;
      ultimaConvocacao = data;
      const msg = await canal.send(textoConvocacao(`hoje às ${partida}`));
      await reagir(msg);
      console.log(`convocação diária postada (${data} ${partida})`);
    } catch (err) {
      console.error('erro na convocação diária:', err);
    }
  }, 30_000);
}

const podeConfigurar = member =>
  member.permissions.has(PermissionFlagsBits.ManageGuild)
  || member.roles.cache.some(r => /Presidente|Capitão/.test(r.name));
const noPing = { allowedMentions: { parse: [] } };

let jair = null;
let lula = null; // Client do Lula, quando estiver online
let infra = null; // { afk, cargo, log }

// ---------- estrutura do AFK (criada se não existir) ----------
async function ensureInfra(guild) {
  await guild.channels.fetch();
  await guild.roles.fetch();
  const byName = (name, type) => guild.channels.cache.find(c => c.name === name && c.type === type);

  const catVoz = byName('🔊 VESTIÁRIO', ChannelType.GuildCategory);
  const catCentral = byName('🏛️ CENTRAL DO CLUBE', ChannelType.GuildCategory);

  const afk = byName(AFK.canalVoz, ChannelType.GuildVoice)
    ?? await guild.channels.create({ name: AFK.canalVoz, type: ChannelType.GuildVoice, parent: catVoz?.id });
  if (guild.afkChannelId !== afk.id || guild.afkTimeout !== AFK.timeout) {
    await guild.edit({ afkChannel: afk.id, afkTimeout: AFK.timeout });
  }

  let cargo = guild.roles.cache.find(r => r.name === AFK.cargo);
  if (!cargo) {
    cargo = await guild.roles.create({ name: AFK.cargo, colors: { primaryColor: 0x4A5568 }, hoist: true });
    // logo abaixo dos bots, pra aparecer separado na lista de membros
    const topo = guild.members.me.roles.highest.position;
    await cargo.setPosition(Math.max(1, topo - 2)).catch(err => console.error('não deu pra subir o cargo Ausente:', err.message));
  }

  const log = byName(AFK.canalLog, ChannelType.GuildText)
    ?? await guild.channels.create({
      name: AFK.canalLog,
      type: ChannelType.GuildText,
      parent: catCentral?.id,
      topic: 'Registro de quem dormiu na call e foi pro AFK.',
      permissionOverwrites: [{
        id: guild.roles.everyone.id,
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.SendMessagesInThreads,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.CreatePrivateThreads,
        ],
      }],
    });

  // acerta o cargo de quem já está (ou não está mais) no AFK
  await guild.members.fetch();
  for (const m of cargo.members.values()) {
    if (m.voice.channelId !== afk.id) await m.roles.remove(cargo).catch(() => {});
  }
  for (const m of afk.members.values()) {
    if (!m.user.bot && !m.roles.cache.has(cargo.id)) await m.roles.add(cargo).catch(() => {});
  }

  return { afk, cargo, log };
}

// Lula precisa poder escrever nos canais só-leitura
async function liberarLula(guild, lulaId) {
  for (const id of [IDS.boasVindas, infra?.log.id].filter(Boolean)) {
    const ch = await guild.channels.fetch(id).catch(() => null);
    if (ch) await ch.permissionOverwrites.edit(lulaId, { SendMessages: true, ViewChannel: true }).catch(() => {});
  }
}

// Lula comenta logo depois do Jair, se estiver online
async function lulaComenta(channelId, texto, chance = 0.5) {
  if (!lula?.isReady() || Math.random() > chance) return;
  await sleep(2500);
  const ch = await lula.channels.fetch(channelId).catch(() => null);
  if (ch) await ch.send({ content: texto, ...noPing }).catch(err => console.error('Lula não conseguiu falar:', err.message));
}

const clube = criarClube({ nomeClube: env.CLUB_NAME, lulaComenta, podeConfigurar });

// ---------- Jair ----------
function makeJair(withMembers) {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildVoiceStates,
      ...(withMembers ? [GatewayIntentBits.GuildMembers] : []),
    ],
  });

  client.once(Events.ClientReady, async c => {
    console.log(`online como ${c.user.tag} (boas-vindas ${withMembers ? 'ligadas' : 'DESLIGADAS: ative "Server Members Intent" no portal'})`);
    try {
      const guild = await c.guilds.fetch(GUILD);
      if (withMembers) {
        infra = await ensureInfra(guild);
        console.log(`AFK pronto: canal ${infra.afk.name}, cargo ${infra.cargo.name}, registro em ${infra.log.name}`);
      }
      await guild.commands.set([
        { name: 'mito', description: 'O presidente solta uma frase' },
        {
          name: 'convocacao', description: 'Convoca o elenco para uma partida',
          options: [{ type: 3, name: 'horario', description: 'Ex.: hoje 21h', required: false }],
        },
        { name: 'culpado', description: 'Sorteia o culpado pela derrota entre quem está na call' },
        {
          name: 'convocacao-diaria', description: 'Liga, muda ou desliga a convocação automática de todo dia',
          options: [
            { type: 3, name: 'partida', description: 'Horário da partida (ex.: 21:00) ou "desligar"', required: true },
            {
              type: 4, name: 'aviso', description: 'Quanto tempo antes avisar (padrão: 1 hora)', required: false,
              choices: [
                { name: 'na hora', value: 0 }, { name: '30 min antes', value: 30 },
                { name: '1 hora antes', value: 60 }, { name: '2 horas antes', value: 120 },
                { name: '3 horas antes', value: 180 },
              ],
            },
          ],
        },
        ...COMANDOS_CLUBE,
      ]);
      agendarConvocacaoDiaria(c);
      clube.iniciar(guild).catch(err => console.error('clube: erro ao iniciar:', err));
      if (lula?.isReady()) await liberarLula(guild, lula.user.id);
    } catch (err) {
      console.error('erro ao preparar o servidor:', err);
    }
  });

  client.on(Events.GuildMemberAdd, async member => {
    try {
      if (!member.user.bot) await member.roles.add(IDS.torcida).catch(err => console.error('erro ao dar cargo Torcida:', err.message));
      const ch = await member.guild.channels.fetch(IDS.boasVindas).catch(() => null);
      if (!ch) return;
      await ch.send(fill(pick(JAIR.boasVindas), `${member}`));
      if (!member.user.bot) await lulaComenta(ch.id, fill(pick(LULA.boasVindas), `${member}`));
    } catch (err) {
      console.error(err);
    }
  });

  client.on(Events.GuildMemberRemove, async member => {
    try {
      const ch = await member.guild.channels.fetch(IDS.boasVindas).catch(() => null);
      if (ch) await ch.send({ content: fill(pick(JAIR.despedidas), `**${member.displayName}**`), ...noPing });
    } catch (err) {
      console.error(err);
    }
  });

  client.on(Events.VoiceStateUpdate, async (antes, depois) => {
    if (!infra) return;
    const member = depois.member;
    if (!member || member.user.bot) return;
    const afkId = infra.afk.id;
    const entrou = depois.channelId === afkId && antes.channelId !== afkId;
    const saiu = antes.channelId === afkId && depois.channelId !== afkId;
    if (!entrou && !saiu) return;

    try {
      const agora = `<t:${Math.floor(Date.now() / 1000)}:t>`;
      if (entrou) {
        await member.roles.add(infra.cargo).catch(err => console.error('erro ao dar cargo Ausente:', err.message));
        const de = antes.channel ? ` (estava em **${antes.channel.name}**)` : '';
        await infra.log.send({
          content: `${fill(pick(JAIR.foiPraAfk), `${member}`)}\n-# 💤 foi para o AFK às ${agora}${de}`,
          ...noPing,
        });
        await lulaComenta(infra.log.id, pick(LULA.afk), 0.4);
      } else {
        await member.roles.remove(infra.cargo).catch(err => console.error('erro ao tirar cargo Ausente:', err.message));
        const para = depois.channel ? ` para **${depois.channel.name}**` : ' (saiu da call)';
        await infra.log.send({
          content: `${fill(pick(JAIR.voltouDoAfk), `${member}`)}\n-# ☀️ saiu do AFK às ${agora}${para}`,
          ...noPing,
        });
      }
    } catch (err) {
      console.error(err);
    }
  });

  client.on(Events.InteractionCreate, async i => {
    if (!i.isChatInputCommand()) return;
    try {
      if (clube.nomes.has(i.commandName)) {
        await clube.responder(i);
      } else if (i.commandName === 'mito') {
        await i.reply(pick(JAIR.mito));
      } else if (i.commandName === 'convocacao') {
        const horario = i.options.getString('horario') ?? 'hoje';
        await i.reply(textoConvocacao(horario));
        await reagir(await i.fetchReply());
      } else if (i.commandName === 'convocacao-diaria') {
        if (!podeConfigurar(i.member)) {
          await i.reply({ content: 'Só Presidente ou Capitão mexem na convocação, talkey?', flags: MessageFlags.Ephemeral });
          return;
        }
        const canal = await i.client.channels.fetch(CONVOCACAO.canal);
        const valor = i.options.getString('partida').trim().toLowerCase();
        if (['desligar', 'off', 'parar'].includes(valor)) {
          await canal.setTopic(CONVOCACAO.topicoBase);
          await i.reply('⏹️ Convocação diária desligada, tá ok?');
          return;
        }
        const m = valor.match(/^(\d{1,2})(?::|h)?(\d{2})?h?$/);
        const hora = m ? Number(m[1]) : NaN;
        const min = m?.[2] ? Number(m[2]) : 0;
        if (!(hora >= 0 && hora < 24 && min >= 0 && min < 60)) {
          await i.reply({ content: 'Horário inválido. Use algo como `21:00`, `21h` ou `21h30`.', flags: MessageFlags.Ephemeral });
          return;
        }
        const partida = `${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
        const aviso = i.options.getInteger('aviso') ?? 60;
        await canal.setTopic(`${CONVOCACAO.topicoBase} ⏰ Diária: partida ${partida}, aviso ${aviso} min antes`);
        const alvo = (hhmmParaMin(partida) - aviso + 1440) % 1440;
        const postaAs = `${String(Math.floor(alvo / 60)).padStart(2, '0')}:${String(alvo % 60).padStart(2, '0')}`;
        await i.reply(`✅ Convocação diária ligada: partida às **${partida}**, aviso todo dia às **${postaAs}** (horário de Brasília) no <#${CONVOCACAO.canal}>. Missão dada é missão cumprida!`);
      } else if (i.commandName === 'culpado') {
        const voice = i.member?.voice?.channel;
        const pool = voice
          ? [...voice.members.values()]
          : [...i.guild.voiceStates.cache.values()].map(v => v.member).filter(Boolean);
        const humans = pool.filter(m => !m.user.bot);
        await i.reply(humans.length
          ? fill(pick(JAIR.culpado), `${pick(humans)}`)
          : 'Não tem ninguém na call pra culpar. Então a culpa é do juiz, tá ok?');
      }
    } catch (err) {
      console.error(err);
    }
  });

  return client;
}

// ---------- Lula ----------
function makeLula() {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, async c => {
    console.log(`online como ${c.user.tag} (Lula)`);
    try {
      const guild = await c.guilds.fetch(GUILD);
      await guild.commands.set([
        { name: 'companheiro', description: 'O Lula solta uma frase' },
        { name: 'debate', description: 'Jair e Lula debatem um tema do time' },
      ]);
      if (jair?.isReady()) {
        const jairGuild = await jair.guilds.fetch(GUILD);
        await liberarLula(jairGuild, c.user.id);
      }
    } catch (err) {
      console.error('erro ao preparar o Lula (ele já está no servidor?):', err.message);
    }
  });

  client.on(Events.InteractionCreate, async i => {
    if (!i.isChatInputCommand()) return;
    try {
      if (i.commandName === 'companheiro') {
        await i.reply(pick(LULA.companheiro));
      } else if (i.commandName === 'debate') {
        const d = pick(DEBATES);
        await i.reply(`🎙️ **DEBATE OFICIAL DO UNIÃO FLASCO**\nTema: **${d.tema}**`);
        const canalLula = i.channel ?? await client.channels.fetch(i.channelId);
        const canalJair = jair?.isReady() ? await jair.channels.fetch(i.channelId).catch(() => null) : null;
        for (const [quem, fala] of d.falas) {
          await sleep(3000);
          if (quem === 'J' && canalJair) await canalJair.send(fala);
          else if (quem === 'L') await canalLula.send(fala);
        }
        await sleep(2000);
        await canalLula.send('-# Fim do debate. Quem ganhou? Reage aí: 🇧🇷 Jair • ⭐ Lula');
      }
    } catch (err) {
      console.error(err);
    }
  });

  return client;
}

// ---------- start ----------
async function start() {
  try {
    jair = makeJair(true);
    await jair.login(env.DISCORD_TOKEN);
  } catch (err) {
    if (!String(err?.message).toLowerCase().includes('disallowed intents')) throw err;
    jair = makeJair(false);
    await jair.login(env.DISCORD_TOKEN);
  }

  if (env.LULA_TOKEN) {
    try {
      lula = makeLula();
      await lula.login(env.LULA_TOKEN);
    } catch (err) {
      console.error('Lula não conseguiu entrar (confira LULA_TOKEN):', err.message);
      lula = null;
    }
  } else {
    console.log('LULA_TOKEN não definido: Lula fica de fora.');
  }
}
start();
