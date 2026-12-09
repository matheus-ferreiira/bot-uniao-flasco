// Monta a estrutura do servidor União Flasco (rodar uma vez: node setup.mjs)
// Não mexe no canal de voz "Geral" que já existe.
import { env } from './env.mjs';

const TOKEN = env.DISCORD_TOKEN;
const GUILD = env.GUILD_ID;
const API = 'https://discord.com/api/v10';

async function api(method, path, body) {
  for (;;) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bot ${TOKEN}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      const { retry_after } = await res.json();
      await new Promise(r => setTimeout(r, (retry_after ?? 1) * 1000 + 100));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }
}

// permissões
const P = {
  VIEW: 1n << 10n,
  SEND: 1n << 11n,
  THREADS: (1n << 35n) | (1n << 36n) | (1n << 38n),
};
const readOnly = (P.SEND | P.THREADS).toString();

// ---------- cargos ----------
const roles = await api('GET', `/guilds/${GUILD}/roles`);
const roleByName = n => roles.find(r => r.name === n);
async function ensureRole(name, color) {
  const found = roleByName(name);
  if (found) return found;
  const r = await api('POST', `/guilds/${GUILD}/roles`, { name, color, hoist: true, mentionable: true });
  roles.push(r);
  console.log('cargo criado:', name);
  return r;
}
// criados de cima pra baixo: cada cargo novo entra logo acima do @everyone
const presidente = await ensureRole('👑 Presidente', 0xC8102E);
const capitao = await ensureRole('©️ Capitão', 0xE0B33A);
const jogador = await ensureRole('⚽ Jogador', 0xF2F2F2);
const torcida = await ensureRole('📣 Torcida', 0x7A7A7A);
try {
  await api('PATCH', `/guilds/${GUILD}/roles`, [
    { id: torcida.id, position: 1 },
    { id: jogador.id, position: 2 },
    { id: capitao.id, position: 3 },
    { id: presidente.id, position: 4 },
  ]);
} catch {
  console.log('aviso: não deu pra ordenar os cargos (arraste o cargo "flasco" pro topo e rode de novo)');
}

// ---------- canais ----------
const channels = await api('GET', `/guilds/${GUILD}/channels`);
const TEXT_CAT = '1580348301520146635';
const VOICE_CAT = '1580348301520146636';
const GERAL_TXT = '1580348301520146637';
const GERAL_VOZ = '1580348301520146638';

async function ensureChannel(name, type, extra = {}) {
  const found = channels.find(c => c.name === name && c.type === type);
  if (found) return found;
  const c = await api('POST', `/guilds/${GUILD}/channels`, { name, type, ...extra });
  channels.push(c);
  console.log('canal criado:', name);
  return c;
}
const everyoneRO = [{ id: GUILD, type: 0, deny: readOnly }];
const staffCanSend = [
  { id: GUILD, type: 0, deny: readOnly },
  { id: presidente.id, type: 0, allow: P.SEND.toString() },
  { id: capitao.id, type: 0, allow: P.SEND.toString() },
];

// categorias (as duas que já existem só ganham nome novo)
const catCentral = await ensureChannel('🏛️ CENTRAL DO CLUBE', 4);
await api('PATCH', `/channels/${TEXT_CAT}`, { name: '💬 RESENHA' });
const catFC = await ensureChannel('⚽ EA FC 27 | CLUBES PRO', 4);
await api('PATCH', `/channels/${VOICE_CAT}`, { name: '🔊 VESTIÁRIO' });

// central
const regras = await ensureChannel('📜・regras', 0, {
  parent_id: catCentral.id, permission_overwrites: everyoneRO,
  topic: 'Leia antes de entrar em campo, talkey?',
});
const avisos = await ensureChannel('📢・avisos', 0, {
  parent_id: catCentral.id, permission_overwrites: staffCanSend,
  topic: 'Comunicados oficiais da diretoria.',
});
const boasVindas = await ensureChannel('👋・boas-vindas', 0, {
  parent_id: catCentral.id, permission_overwrites: everyoneRO,
  topic: 'O presidente recebe cada reforço pessoalmente.',
});

// resenha
await api('PATCH', `/channels/${GERAL_TXT}`, { name: '💬・geral', topic: 'Resenha liberada.' });
const memes = await ensureChannel('😂・memes', 0, { parent_id: TEXT_CAT, topic: 'Frango do goleiro vira meme aqui.' });
const comandos = await ensureChannel('🤖・comandos', 0, {
  parent_id: TEXT_CAT, topic: '/mito, /convocacao, /culpado e comandos do bot de música.',
});

// FC 27
const convocacao = await ensureChannel('📅・convocação', 0, {
  parent_id: catFC.id, topic: 'Marque presença nos jogos da semana. Use /convocacao.',
});
const escalacao = await ensureChannel('📋・escalação-e-táticas', 0, {
  parent_id: catFC.id, topic: 'Formação, posições, builds dos jogadores e instruções táticas.',
});
const resultados = await ensureChannel('🏆・resultados', 0, {
  parent_id: catFC.id, topic: 'Placar, print da partida e nota de cada um.',
});
const lances = await ensureChannel('🎬・gols-e-lances', 0, {
  parent_id: catFC.id, topic: 'Clipes dos golaços (e dos frangos).',
});
const ut = await ensureChannel('🃏・ultimate-team', 0, {
  parent_id: catFC.id, topic: 'Packs, SBCs, mercado e times do Ultimate Team.',
});

// voz (o "Geral" que já existe fica intocado)
const partida1 = await ensureChannel('🏟️ Partida 1', 2, { parent_id: VOICE_CAT });
const partida2 = await ensureChannel('🏟️ Partida 2', 2, { parent_id: VOICE_CAT });
const musica = await ensureChannel('🎵 Música', 2, { parent_id: VOICE_CAT });

// ordem
await api('PATCH', `/guilds/${GUILD}/channels`, [
  { id: catCentral.id, position: 0 },
  { id: TEXT_CAT, position: 1 },
  { id: catFC.id, position: 2 },
  { id: VOICE_CAT, position: 3 },
  { id: regras.id, position: 0 }, { id: avisos.id, position: 1 }, { id: boasVindas.id, position: 2 },
  { id: GERAL_TXT, position: 0 }, { id: memes.id, position: 1 }, { id: comandos.id, position: 2 },
  { id: convocacao.id, position: 0 }, { id: escalacao.id, position: 1 }, { id: resultados.id, position: 2 },
  { id: lances.id, position: 3 }, { id: ut.id, position: 4 },
  { id: partida1.id, position: 1 }, { id: partida2.id, position: 2 }, { id: musica.id, position: 3 },
]);

// mensagens de entrada do Discord vão pro boas-vindas, mas silenciadas: quem recebe é o bot
await api('PATCH', `/guilds/${GUILD}`, { system_channel_id: boasVindas.id, system_channel_flags: 1 | 2 | 4 | 8 });

// ---------- conteúdo inicial ----------
async function postOnce(channel, content) {
  const msgs = await api('GET', `/channels/${channel.id}/messages?limit=10`);
  if (msgs.length) return;
  await api('POST', `/channels/${channel.id}/messages`, { content, allowed_mentions: { parse: [] } });
  console.log('mensagem postada em', channel.name);
}

await postOnce(regras, [
  '# 📜 Regras do União Flasco',
  'Atenção, elenco. Aqui é disciplina, talkey?',
  '',
  '**1.** Respeito com todo mundo. Zoar pode, humilhar não.',
  '**2.** Marcou presença na **📅 convocação**, aparece no horário. Furão vai pro banco.',
  '**3.** Passa a bola. Ninguém aqui é o Messi, tá ok?',
  '**4.** Tomou gol de bicicleta? Assume e segue o jogo. Rage quit é cartão vermelho.',
  '**5.** Volte pra marcar. Lateral que sobe e não volta responde pra diretoria.',
  '**6.** Golaço e frango vão pro **🎬 gols-e-lances**. Os dois serão lembrados para sempre.',
  '**7.** Música no **🎵 Música**, não no vestiário de quem está jogando.',
  '',
  'Missão dada é missão cumprida. Agora vai pro campo! ⚽',
].join('\n'));

await postOnce(avisos, [
  '# 📢 Bem-vindos ao União Flasco!',
  'Flamengo e Vasco no mesmo time. Coisa que nem eu imaginava, talkey?',
  '',
  '📅 Partidas: marquem presença em **convocação** (ou usem `/convocacao`).',
  '📋 Formação e builds: **escalação-e-táticas**.',
  '🏆 Depois do jogo: print em **resultados**.',
  '',
  '🤖 Comandos do presidente em **🤖 comandos**: `/mito`, `/convocacao`, `/culpado`.',
].join('\n'));

// ---------- comandos de barra ----------
const app = await api('GET', '/applications/@me');
await api('PUT', `/applications/${app.id}/guilds/${GUILD}/commands`, [
  { name: 'mito', description: 'O presidente solta uma frase', type: 1 },
  {
    name: 'convocacao', description: 'Convoca o elenco para uma partida', type: 1,
    options: [{ type: 3, name: 'horario', description: 'Ex.: hoje 21h', required: false }],
  },
  { name: 'culpado', description: 'Sorteia o culpado pela derrota entre quem está na call', type: 1 },
]);
console.log('comandos registrados');

console.log('\nIDs:', JSON.stringify({
  boasVindas: boasVindas.id, convocacao: convocacao.id, comandos: comandos.id,
  jogador: jogador.id, torcida: torcida.id,
}));
