// Integração com o Clubes Pro: resultados automáticos, /campanha, /artilharia e /clube.
// O ID do clube na EA fica guardado no tópico do canal 🏆・resultados.
import { ChannelType, MessageFlags } from 'discord.js';
import * as ea from './proclubs.mjs';
import { JAIR, LULA, pick } from './frases.mjs';

const NOME_CANAL = '🏆・resultados';
const TOPICO_BASE = 'Placar, print e nota de cada um. As partidas do EA FC aparecem aqui sozinhas.';
const REGEX_ID = /🆔 Clube EA: (\d+)/;
const INTERVALO = 10 * 60_000; // consulta a EA a cada 10 minutos
const noPing = { allowedMentions: { parse: [] } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

export const COMANDOS_CLUBE = [
  { name: 'campanha', description: 'Campanha do União Flasco no Clubes Pro (dados da EA)' },
  { name: 'artilharia', description: 'Ranking de gols, assistências e notas do elenco (dados da EA)' },
  {
    name: 'clube', description: 'Mostra ou troca o clube da EA ligado ao servidor',
    options: [{ type: 3, name: 'id', description: 'ID do clube na EA (ou "desligar")', required: false }],
  },
];

export function criarClube({ nomeClube, lulaComenta, podeConfigurar }) {
  let canal = null;
  const postadas = new Set();
  let ocupado = false;

  const clubeId = () => canal?.topic?.match(REGEX_ID)?.[1] ?? null;
  const salvarId = id => canal.setTopic(id ? `${TOPICO_BASE} 🆔 Clube EA: ${id}` : TOPICO_BASE);

  async function iniciar(guild) {
    await guild.channels.fetch();
    canal = guild.channels.cache.find(c => c.name === NOME_CANAL && c.type === ChannelType.GuildText) ?? null;
    if (!canal) {
      console.log(`clube: canal ${NOME_CANAL} não encontrado, resultados automáticos desligados`);
      return;
    }
    // lembra o que já foi postado, pra não repetir depois de reiniciar
    const msgs = await canal.messages.fetch({ limit: 100 }).catch(() => null);
    for (const m of msgs?.values() ?? []) {
      if (m.author.id !== guild.client.user.id) continue;
      const x = m.content.match(/🆔 partida (\d+)/);
      if (x) postadas.add(x[1]);
    }
    console.log(`clube: ${clubeId() ? `ligado ao ID ${clubeId()}` : `procurando "${nomeClube}" na EA`} (${postadas.size} partidas já postadas)`);
    await verificar();
    setInterval(verificar, INTERVALO);
  }

  async function verificar() {
    if (ocupado || !canal) return;
    ocupado = true;
    try {
      let id = clubeId();
      if (!id) {
        // só liga sozinho se o nome for exatamente igual (existem vários "União Flasco" na EA)
        const exato = (await ea.buscarClubes(nomeClube)).find(c => c.nome === nomeClube);
        if (!exato) return;
        id = exato.clubId;
        await salvarId(id);
        await canal.send({ content: `🔗 Achei o **${exato.nome}** na EA (ID ${id}). Daqui pra frente os resultados aparecem aqui sozinhos, talkey?`, ...noPing });
      }
      const novas = (await ea.partidas(id)).filter(g => !postadas.has(String(g.matchId))).slice(-5);
      for (const g of novas) await postarPartida(g, id);
    } catch (err) {
      console.error('clube: erro ao consultar a EA:', err.message);
    } finally {
      ocupado = false;
    }
  }

  async function postarPartida(g, id) {
    const r = ea.resumoPartida(g, id);
    if (!r) return;
    postadas.add(r.matchId);

    const cab = { vitoria: '✅ VITÓRIA', empate: '➖ EMPATE', derrota: '❌ DERROTA' }[r.resultado];
    const nomes = (lista, f) => (lista.length ? lista.map(f).join(', ') : '—');
    const goleadores = r.jogadores.filter(p => p.gols > 0).sort((a, b) => b.gols - a.gols);
    const garcons = r.jogadores.filter(p => p.assist > 0).sort((a, b) => b.assist - a.assist);
    const mom = r.jogadores.find(p => p.mom);
    const notas = [...r.jogadores].sort((a, b) => b.nota - a.nota).map(p => `${p.nome} ${p.nota.toFixed(1)}`).join(' • ');
    const fala = r.resultado === 'derrota' && r.golsAdv - r.golsNos >= 4 ? pick(JAIR.goleada) : pick(JAIR[r.resultado]);

    const linhas = [
      `## ${cab} • ${r.tipo}`,
      `**${r.nosso} ${r.golsNos} x ${r.golsAdv} ${r.adversario}**`,
      `⚽ Gols: ${nomes(goleadores, p => (p.gols > 1 ? `${p.nome} (${p.gols})` : p.nome))}`,
      `🅰️ Assistências: ${nomes(garcons, p => (p.assist > 1 ? `${p.nome} (${p.assist})` : p.nome))}`,
      mom ? `⭐ Melhor em campo: ${mom.nome}` : null,
      notas ? `📊 Notas: ${notas}` : null,
      `> ${fala}`,
      `-# 🆔 partida ${r.matchId} • <t:${r.timestamp}:f>`,
    ].filter(Boolean);

    await canal.send({ content: linhas.join('\n'), ...noPing });
    await lulaComenta(canal.id, pick(LULA[r.resultado]), 0.6);
    await sleep(1000);
  }

  const semClube = 'Ainda não achei o clube na EA. Ele só aparece depois da primeira partida, ou dá pra ligar na mão com `/clube id:`.';
  const eaFora = 'A EA não respondeu agora (a API deles não é oficial e às vezes cai). Tenta de novo daqui a pouco, tá ok?';

  async function responder(i) {
    if (i.commandName === 'campanha') {
      await i.deferReply();
      const id = clubeId();
      if (!id) return i.editReply(semClube);
      const [c, info, lista] = await Promise.all([ea.campanha(id), ea.infoClube(id), ea.partidas(id)]);
      if (!c) return i.editReply(eaFora);
      const J = Number(c.gamesPlayed), V = Number(c.wins), E = Number(c.ties), D = Number(c.losses);
      const GP = Number(c.goals), GC = Number(c.goalsAgainst);
      const aprov = J ? Math.round(((3 * V + E) / (3 * J)) * 100) : 0;
      const ultimas = lista.slice(-5).map(g => ea.resumoPartida(g, id)).filter(Boolean)
        .map(r => ({ vitoria: '✅', empate: '➖', derrota: '❌' }[r.resultado])).join(' ');
      const comentario = !J ? 'Nem estreamos ainda, talkey?'
        : aprov >= 60 ? 'Campanha de campeão, tá ok?'
        : aprov >= 35 ? 'Dá pra melhorar. Menos firula e mais marcação, talkey?'
        : 'Campanha preocupante. Vou convocar uma reunião de emergência, tá ok?';
      return i.editReply([
        `## 📊 Campanha: ${info?.name ?? 'União Flasco'}`,
        `**${J}** jogos • **${V}** V • **${E}** E • **${D}** D • aproveitamento **${aprov}%**`,
        `⚽ ${GP} gols marcados • 🥅 ${GC} sofridos • saldo **${GP - GC >= 0 ? '+' : ''}${GP - GC}**`,
        ultimas ? `Últimas: ${ultimas}` : null,
        c.bestDivision ? `🏅 Melhor divisão: ${c.bestDivision}` : null,
        `> ${comentario}`,
      ].filter(Boolean).join('\n'));
    }

    if (i.commandName === 'artilharia') {
      await i.deferReply();
      const id = clubeId();
      if (!id) return i.editReply(semClube);
      const lista = (await ea.membros(id)).filter(m => Number(m.gamesPlayed) > 0);
      if (!lista.length) return i.editReply('Ninguém entrou em campo ainda. Bora jogar, talkey?');
      lista.sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.ratingAve - a.ratingAve);
      const medalha = n => ['🥇', '🥈', '🥉'][n] ?? `**${n + 1}.**`;
      const linhas = lista.slice(0, 10).map((m, n) =>
        `${medalha(n)} **${m.name}**: ${m.goals} ⚽ • ${m.assists} 🅰️ • ${m.gamesPlayed} jogos • nota ${Number(m.ratingAve).toFixed(1)}${Number(m.manOfTheMatch) ? ` • ${m.manOfTheMatch} ⭐` : ''}`);
      return i.editReply({ content: ['## ⚽ Artilharia do União Flasco', ...linhas, `> O artilheiro é ${lista[0].name}. O resto, treina mais, tá ok?`].join('\n'), ...noPing });
    }

    if (i.commandName === 'clube') {
      if (!canal) return i.reply({ content: `Canal ${NOME_CANAL} não encontrado.`, flags: MessageFlags.Ephemeral });
      const novo = i.options.getString('id')?.trim().toLowerCase();

      if (novo) {
        if (!podeConfigurar(i.member)) {
          return i.reply({ content: 'Só Presidente ou Capitão trocam o clube, talkey?', flags: MessageFlags.Ephemeral });
        }
        await i.deferReply();
        if (novo === 'desligar') {
          await salvarId(null);
          return i.editReply(`Clube desligado. Vou voltar a procurar "${nomeClube}" sozinho.`);
        }
        if (!/^\d+$/.test(novo)) return i.editReply('O ID é só número, tipo `125135`.');
        const info = await ea.infoClube(novo);
        if (!info) return i.editReply('Não achei esse ID na EA (ou a EA está fora do ar).');
        await salvarId(novo);
        await i.editReply({ content: `🔗 Ligado ao clube **${info.name}** (ID ${novo}). Vou postar as últimas partidas no <#${canal.id}>.`, ...noPing });
        verificar();
        return;
      }

      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const atual = clubeId();
      const achados = (await ea.buscarClubes(nomeClube)).slice(0, 5);
      const detalhes = [];
      for (const c of achados) {
        const elenco = (await ea.membros(c.clubId)).map(m => m.name).slice(0, 4).join(', ');
        detalhes.push(`• **${c.nome}**: ID \`${c.clubId}\`, ${c.jogos} ${c.jogos === 1 ? 'jogo' : 'jogos'}${elenco ? `, elenco: ${elenco}` : ''}`);
      }
      return i.editReply([
        atual ? `Clube ligado agora: ID \`${atual}\`` : `Nenhum clube ligado. Procurando "${nomeClube}" a cada 10 min.`,
        '',
        achados.length ? 'Clubes parecidos na EA (só aparecem os que já jogaram):' : 'Nenhum clube com esse nome na EA ainda.',
        ...detalhes,
        '',
        '-# Para ligar outro: `/clube id:123456` (Presidente ou Capitão).',
      ].join('\n'));
    }
  }

  return { iniciar, responder, nomes: new Set(COMANDOS_CLUBE.map(c => c.name)) };
}
