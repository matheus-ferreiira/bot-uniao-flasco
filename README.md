# Bot União Flasco

Bots do Discord do time de EA FC 27.

**Jair** (`DISCORD_TOKEN`)
- Boas-vindas no personagem e cargo 📣 Torcida automático
- AFK: quem fica 30 min parado na call vai pro `💤 AFK`, ganha o cargo `💤 Ausente` e o vai-e-volta fica registrado em `💤・ausentes`
- `/mito`, `/convocacao`, `/culpado`
- `/convocacao-diaria partida:21:00 aviso:1 hora antes` liga a convocação automática (Presidente/Capitão). `partida:desligar` desliga. A configuração fica no tópico do canal 📅・convocação.

**Clubes Pro** (dados da API não oficial da EA, plataforma PS5/Xbox Series/PC)
- A cada 10 min o bot confere se o clube jogou e posta o resultado em `🏆・resultados` (placar, gols, assistências, notas e melhor em campo)
- `/campanha` e `/artilharia`
- O clube é achado sozinho pelo nome exato (`CLUB_NAME`, padrão "União  Flasco" com dois espaços) depois da primeira partida. `/clube` mostra os clubes parecidos e `/clube id:123` liga um na mão. O ID fica no tópico do canal de resultados.

**Lula** (`LULA_TOKEN`, opcional)
- `/companheiro`, `/debate` e comentários nas boas-vindas e no AFK

## Rodar
- `npm start` liga os bots
- `npm run setup` recria a estrutura base do servidor (só cria o que estiver faltando)

Variáveis: `DISCORD_TOKEN` (obrigatória), `LULA_TOKEN`, `GUILD_ID` e `CLUB_NAME` (opcionais). No PC ficam no `.env`; no Railway, em Variables.
