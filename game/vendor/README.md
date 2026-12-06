# game/vendor

`factories.mjs` is not in this repo. It is a small set of module factories (the race engine,
track data, observation builder, control decoder and the built-in AI) extracted from the
public JavaScript bundle of https://vracing.vercel.app. That code belongs to the game's
authors, so it isn't redistributed here.

To run training or the simulator, produce it yourself from the live site's bundle:

1. Open the game, start a race, and save the `/_next/static/immutable/chunks/*.js` files the
   page loads.
2. Collect the factories for modules `920444` (observation), `109028` (control decoder),
   `906219` (tracks), `158735` (engine), `286617` (AI) and `57096` (neutral controls), plus
   the modules they import, into `export default [[[ids...], factory], ...]`.
3. Save it as `game/vendor/factories.mjs`. `game/client.mjs` loads it with a tiny Turbopack-style
   registry.

`game/rival.mjs` downloads the rival's chunks and `bot.wasm` into `game/vendor/site/` at runtime,
with GET requests only.
