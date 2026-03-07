# Pengo 1-Bit

A faithful recreation of the classic **Pengo** arcade game rendered in a 1-bit style (light gray background, off-black foreground). Single HTML file, no dependencies.

## Controls

| Key | Action |
|-----|--------|
| Arrow Keys | Move Pengo one cell at a time |
| Space / Enter | Push or crush an adjacent ice block; shake the wall if facing the boundary |

## How to Play

- Navigate the grid and eliminate all **Sno-Bees** (enemies) to clear a round.
- **Push blocks**: If there is open space behind a block, pressing the action button slides it in that direction. The block travels until it hits another block or a wall, crushing any Sno-Bee in its path (**400 pts**).
- **Crush blocks**: If a block cannot slide (something is directly behind it), the action button destroys it instead (**30 pts** for ice, **100 pts** for egg blocks).
- **Diamond blocks** (3 per round): Cannot be pushed or crushed. Align all 3 in a contiguous horizontal or vertical line for a **10 000 pt bonus** and all active Sno-Bees are stunned.
- **Wall shake**: Face an outer wall and press the action button to shake it. Any Sno-Bee touching that wall is stunned. Walk into a stunned Sno-Bee to eliminate it (**100 pts**).
- **Sno-Bee eggs**: Some ice blocks contain hidden eggs (they flash briefly at round start). When a Sno-Bee dies, a new one hatches from an egg block until no eggs remain.
- A **60-second timer** counts down each round. Remaining time is awarded as a bonus (**100 pts per second**) when the round is cleared.
- You start with **3 lives**. Lose a life if a Sno-Bee reaches you or time runs out.

## Scoring

| Event | Points |
|-------|--------|
| Crush ice block | 30 |
| Crush egg block | 100 |
| Kill Sno-Bee (block slide) | 400 |
| Kill stunned Sno-Bee (walk over) | 100 |
| Diamond line bonus | 10 000 |
| Time bonus (per second left) | 100 |

## Deviations from the Arcade

- Visuals are 1-bit (two-tone) rather than the original color palette.
- Sno-Bee AI is simplified: they chase Pengo with some randomness and occasionally break blocks, but lack the full pattern-based behaviour of the arcade.
- No intermission animations or attract mode.
- Diamond blocks do not move; in the arcade, blocks adjacent to the wall could sometimes be pushed to rearrange diamonds. Here, diamonds are fully static.
- The round timer resets on death rather than continuing from where it was.

## Running

Open `index.html` in any modern browser. No build step required.
