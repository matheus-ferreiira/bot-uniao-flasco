// Cliente da API (não oficial) de Clubes Pro da EA.
// Pode parar de funcionar sem aviso: tudo aqui falha "em silêncio" e devolve null/[].

const BASE = 'https://proclubs.ea.com/api/fc';
const PLATFORM = 'common-gen5'; // PS5, Xbox Series e PC (crossplay)
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'application/json',
  Referer: 'https://www.ea.com/',
  Origin: 'https://www.ea.com',
};

export const TIPOS = { leagueMatch: 'Liga', playoffMatch: 'Playoff', friendlyMatch: 'Amistoso' };

async function eaGet(path) {
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const sep = path.includes('?') ? '&' : '?';
      const res = await fetch(`${BASE}${path}${sep}platform=${PLATFORM}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return await res.json();
      if (res.status === 400 || res.status === 404) return null;
    } catch {
      // timeout ou rede: tenta de novo
    }
    await new Promise(r => setTimeout(r, 2000 * tentativa));
  }
  return null;
}

/** Clubes com esse nome (só aparecem os que já jogaram pelo menos uma partida). */
export async function buscarClubes(nome) {
  const variantes = [...new Set([nome, nome.replace(/\s+/g, ' ')])];
  const vistos = new Map();
  for (const v of variantes) {
    const lista = await eaGet(`/allTimeLeaderboard/search?clubName=${encodeURIComponent(v)}`);
    for (const c of Array.isArray(lista) ? lista : []) {
      vistos.set(String(c.clubId), { clubId: String(c.clubId), nome: c.clubInfo?.name ?? v, jogos: Number(c.gamesPlayed ?? 0) });
    }
  }
  return [...vistos.values()];
}

export async function infoClube(id) {
  const info = await eaGet(`/clubs/info?clubIds=${id}`);
  return info?.[id] ?? null;
}

export async function campanha(id) {
  const stats = await eaGet(`/clubs/overallStats?clubIds=${id}`);
  return Array.isArray(stats) ? stats[0] ?? null : null;
}

export async function membros(id) {
  const data = await eaGet(`/members/stats?clubId=${id}`);
  return data?.members ?? [];
}

/** Últimas partidas de todos os tipos, da mais antiga para a mais nova. */
export async function partidas(id) {
  const todas = [];
  for (const tipo of Object.keys(TIPOS)) {
    const lista = await eaGet(`/clubs/matches?clubIds=${id}&matchType=${tipo}&maxResultCount=10`);
    for (const g of Array.isArray(lista) ? lista : []) todas.push({ ...g, tipo });
  }
  return todas.sort((a, b) => a.timestamp - b.timestamp);
}

/** Resume uma partida do ponto de vista do nosso clube. */
export function resumoPartida(g, id) {
  const nos = g.clubs?.[id];
  const advId = Object.keys(g.clubs ?? {}).find(k => k !== String(id));
  const adv = g.clubs?.[advId];
  if (!nos || !adv) return null;
  const golsNos = Number(nos.goals);
  const golsAdv = Number(adv.goals);
  const jogadores = Object.values(g.players?.[id] ?? {}).map(p => ({
    nome: p.playername,
    gols: Number(p.goals ?? 0),
    assist: Number(p.assists ?? 0),
    nota: Number(p.rating ?? 0),
    mom: p.mom === '1',
  }));
  return {
    matchId: String(g.matchId),
    timestamp: Number(g.timestamp),
    tipo: TIPOS[g.tipo] ?? g.tipo,
    nosso: nos.details?.name ?? 'União Flasco',
    adversario: adv.details?.name ?? 'Adversário',
    golsNos,
    golsAdv,
    resultado: golsNos > golsAdv ? 'vitoria' : golsNos < golsAdv ? 'derrota' : 'empate',
    jogadores,
  };
}
