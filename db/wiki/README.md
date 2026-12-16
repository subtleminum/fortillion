# Bulk answer lists

Each `.txt` is one name per line. A prompt opts in with `+wiki: name` in
`db/prompts/NNN.txt`; `name^x` keeps names starting with x, `name~word` keeps
names containing that whole word (see `scripts/build_prompts.py`).

- Fortnite wiki category dumps: skin, ch1skin, emote, weapon, item, heal, throw,
  chest, mode, event, boss, character, vehicle, animal, fish, ch1loc, ch2loc, shotgun.
- From a saved copy of fortnite-api.com's cosmetics list (Chapters 1-4):
  pickaxe, glider, backbling, lobbymusic, skin_marvel/dc/starwars/icon/
  gaminglegends/crew (outfits in that series) and skin_cXsY (outfits introduced
  in Chapter X Season Y).
- `_skip.txt`: names never imported (wiki category pages).
