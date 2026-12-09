# Bot União Flasco

Bots do Discord do time de EA FC 27.

**Jair** (`DISCORD_TOKEN`)
- Boas-vindas no personagem e cargo 📣 Torcida automático
- AFK: quem fica 30 min parado na call vai pro `💤 AFK`, ganha o cargo `💤 Ausente` e o vai-e-volta fica registrado em `💤・ausentes`
- `/mito`, `/convocacao`, `/culpado`
- `/convocacao-diaria partida:21:00 aviso:1 hora antes` liga a convocação automática (Presidente/Capitão). `partida:desligar` desliga. A configuração fica no tópico do canal 📅・convocação.

**Lula** (`LULA_TOKEN`, opcional)
- `/companheiro`, `/debate` e comentários nas boas-vindas e no AFK

## Rodar
- `npm start` liga os bots
- `npm run setup` recria a estrutura base do servidor (só cria o que estiver faltando)

Variáveis: `DISCORD_TOKEN` (obrigatória), `LULA_TOKEN` e `GUILD_ID` (opcionais). No PC ficam no `.env`; no Railway, em Variables.
