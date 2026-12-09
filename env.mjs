// Lê as variáveis do arquivo .env (no PC) ou do ambiente (no Railway).
import fs from 'node:fs';

const file = new URL('./.env', import.meta.url);
const fromFile = fs.existsSync(file)
  ? Object.fromEntries(
      fs.readFileSync(file, 'utf8')
        .split(/\r?\n/).filter(l => l.includes('='))
        .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
    )
  : {};

export const env = { ...fromFile, ...process.env };

if (!env.DISCORD_TOKEN) {
  console.error('Falta a variável DISCORD_TOKEN (.env no PC ou Variables no Railway).');
  process.exit(1);
}
env.GUILD_ID ??= '1580348299305549966';
env.CLUB_NAME ??= 'União  Flasco'; // nome do clube no Clubes Pro (com dois espaços)
