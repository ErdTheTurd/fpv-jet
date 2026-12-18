# FPV Jet

An original low-poly, first-person jet combat game that runs in the browser. Full 3D is the default look. Retro is the flat, dithered one. No textures and no build step.

You design a pilot, then fly a kite-shaped fighter over a coast range. Take off from the strip or start in the air, and fight bandits in waves with cannon, lock-on missiles, and flares. A crash ends the run and shows the score.

## Run locally

The game is ES modules, so it has to be served over HTTP. Opening `index.html` as a file will not work.

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080

A mouse and keyboard are the intended controls. Click the view once so the browser captures the mouse.

## Flow

Title screen, then:

- **FLY** rolls you onto the coast-range runway. Hold W, and pull up once the board says so.
- **AIR START** puts you in the air, already pointed at the fight.
- **PILOT** opens the seat builder.

The seat is saved in `localStorage` (`fpvjet.pilot.v1`). Wing stripes use the patch color. The nose and the helmet glass use the visor color. Skin and suit color the hands. The callsign is on the HUD and on the respawn card.

Esc holds the sortie and lists the controls. M mutes the engine. V swaps the picture between Full 3D and Retro, and the title and hold screens have the same switch. The choice is saved in `localStorage` (`fpvjet.look.v1`).

A difficulty slider on the title screen and the hold screen is saved in `localStorage` (`fpvjet.diff.v1`). It runs from Easy to Ace. Easier settings slow bandit locks, missiles, gunnery, and turns. Ace is a real dogfight. The first takeoff and a fresh spawn get a short quiet period before bandits can lock or fire. Bandits take passes and then extend, so a hard turn, the brake, or boost can shake one off your tail. Q locks the jet closest to the center of your sights. T still cycles targets, and a middle click still designates.

`/` opens a command line. `/god-mode` then Enter toggles god mode: no damage, and cannon ammo, missiles, flares, and boost do not run out. `/autodrive` then Enter toggles an autopilot that flies the jet and shoots. Esc closes the line without running a command. `?god=1` and `?autodrive=1` start with those on. The two can be used together. Both cheats stay off in a multiplayer room.

## Rooms

Create or join a four-letter room from the title plate. A link with `?room=CODE` joins that room. Solo play is unchanged if you never enter one. In a room the fight is free-for-all on the same coast, with a kill and death board. A short respawn follows a loss. With one or two pilots, a few bandits still fly; with three or more it is pilots only.

## Controls

| Input | Action |
| --- | --- |
| Mouse (pointer lock) | Pitch and roll |
| W / S, or the wheel | Throttle |
| A / D | Yaw |
| Arrow keys | Pitch and roll |
| Shift | Boost |
| C | Brake |
| G | Landing gear |
| Q | Lock the jet in your sights |
| T or middle click | Designate target |
| N | Heat / radar missile |
| X | Flares (heat missiles) |
| Z | Chaff (radar missiles) |
| Space or left click | Cannon |
| F or right click | Missile, after a lock |
| R | Reload |
| Esc | Hold |
| M | Mute |
| V | Full 3D / Retro |
| / then god-mode, Enter | God mode (solo) |
| / then autodrive, Enter | Autopilot (solo) |
| Create / Join | Multiplayer room |

Attitude holds when you stop moving the mouse. A bank turns the jet. Level the wings to fly straight.

## Art

Airframe, coast, and instrument colors live in `js/palette.js`. Both pictures are built in `js/style.js`: Full 3D smooths the facets and lights them, Retro keeps the facets and snaps the frame to a short palette. No textures.

The type is **Big Shoulders Display** by Patric King, shipped under the SIL Open Font License. See `fonts/LICENSE`.

Rendering uses a pinned copy of Three.js **r170** (`vendor/three/`), MIT. See `vendor/three/LICENSE`.

## GitHub Pages later

Pages is **not** turned on. Nothing in this repo publishes the site. When the owner wants it public, no build is required:

1. Open the repository **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Branch `main`, folder **`/ (root)`**, then Save.

Paths are relative, so a project site such as `https://<user>.github.io/fpv-jet/` works as well as a root site. `.nojekyll` is included so Jekyll does not swallow the asset folders.

There is no bundler and no GitHub Actions workflow. Do not add a Pages workflow unless a build step is introduced later.

## What v1 does

- Title, seat builder with a rotating low-poly figure, then flight
- Runway takeoff and air start
- Cannon with a lead pipper, lock-on missiles, flares, and flak pylons
- Bandits dogfight in waves. They approach, shoot a pass, and extend. Clear a wave, breathe, then a harder one
- Damage, a death screen with the score, restart, and a saved best
- HUD: speed, altitude, radar altitude, vertical speed, throttle, boost, heading, gun, missiles, flares, health, lock, radar

## Look previews

Open `preview/retro.html` or `preview/full3d.html` with `?shot=dogfight|wide|pilot`. These are stills of the same two looks the game uses, not a separate copy of the flight model.

Capture all preview PNGs plus in-game frames:

```bash
node preview/capture.mjs
```

## Known gaps

- The flight model is arcade. Fuel drains with throttle and boost. An empty tank is a glide, not a kill. `N` swaps heat and radar missiles. Flares spoof heat. Chaff spoofs radar. There are no flaps and no per-part damage.
- A gentle touchdown on a runway with the gear down is a landing. Stop on the pavement and the jet is repaired, refueled, and rearmed. A hard hit, gear up, or a touchdown off the pavement is still a crash. Bandits can shoot you on the ground.
- The coast is a wrapping **19,200 m × 19,200 m** torus. Leave one side and you come back on the other. Eight strips are spread along it. The ground you see is a patch that follows the jet, so the draw stays small.
- Sound is procedural WebAudio only.
- The tower and the river bridge stop you. Most other scenery does not.
- The mouse aims only after a click. The keyboard flies either way.
- No campaign. Rooms are free-for-all on this same coast.
