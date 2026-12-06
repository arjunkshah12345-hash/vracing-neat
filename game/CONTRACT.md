# VRC NEAT bridge v1

Import `createRace(options)` from `game/env.mjs` in Node or a browser. Use a fresh race and reset network memory per episode. Options include `track` (public circuit ID), `laps` and `maxTicks`. The returned object exposes `observe()`, `step(outputs)`, `state` and `track`. Each step advances one 60 Hz decision tick and returns `{observation, reward, done, info}`. Stop on done.

The policy consumes 48 real-valued features in the public client's observation order and emits four signed finite numbers ordered throttle, brake, steer, boost. Use tanh outputs. The game's decoder maps pedals and boost from [-1,1] to [0,1] and clips steer to [-1,1]. Coast is [-1,-1,0,-1]. Supply the same policy module to the cloud recorder and trainer. Browser recording uses the same pinned client simulation and authoritative state, without a connection to the public site.

