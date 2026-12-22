# Living Mine

A browser-based 3D open-pit mining game, built with Babylon.js. You run a small quarry: dig topsoil, iron ore and gold-bearing gravel with an excavator, haul it to the hopper with trucks, and spend the cash on more machines, claims and processing plants.

Play online: <https://xz64uj777.github.io/new--mining/>

The first map is a terraced open pit. A chamfered octagonal quarry steps down through three 0.9 m benches to a warm floor, with no prebuilt ramps. Five stepped ground parcels mark the claims: dark topsoil north, red iron south, grey hard-rock reserves east and a pale gold gravel wash farther east. Strong colour contrast, shaded bench faces, pale ramp lanes and light parcel outlines make the layout easy to read from above.

The hired excavator checks access as mining deepens. It grades a blocked west approach in stages and checks the east exit separately for automatic hauling. On expansion claims the crew surveys the assigned entrance every two simulated seconds. A driveable approach needs no construction. Options lets you request a check earlier. Grading uses cut material, stockpiled spoil and the borrow bank.

Old saves move to the new map with their cash, fleet, upgrades, cargo, claims and progress. Careers from the terraced map keep excavation depths and previously constructed ramps. Earlier map layouts require a terrain reset.

## Run locally

There is no build step. The game is plain HTML, CSS and JavaScript. Serve the folder with any static file server:

```sh
python3 -m http.server 8000
# or
npx serve .
```

Then open <http://localhost:8000/>.

An internet connection is needed for Babylon.js. The version is pinned (see [Third-party code](#third-party-code)).

## Controls

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Drive / steer |
| `Q` / `E` | Swing arm left / right (excavator) |
| `R` / `F` | Raise / lower boom, blade or loader lift |
| `Z` / `X` | Retract / extend arm |
| `J` / `K` | Curl / dump bucket, or lower / raise ripper |
| `U` / `I` | Raise / lower truck bed |
| `1` / `2` | Switch between excavator and hauler |
| `3` | Watch all machines |
| `C` | Cycle camera mode |
| Mouse drag / scroll | Orbit / zoom the camera |

On touch screens, use the on-screen joysticks, track levers and buttons.

Hired operators can drive machines for you. A short **Production check** in the main panel names what is slowing income down, such as a full hopper, an idle excavator or no free truck, and its button opens the matching purchase. The panel has a **Hide / Show** button so it does not block the view. Use **Speed** in the footer to cycle game speed between 1×, 2× and 4×. A manual bucket dump close to the hauler bed still lands in the truck. Open **Equipment** to buy machines, upgrades, claims and plants. Open **Crews** to assign claims and check production. Open **Options** to change control sensitivity, recover stuck vehicles, prepare a pit access ramp, save, or reset the quarry.

Progress is saved in the browser's local storage. It stays on that device and browser. Open **Options → Career** to export the save as text, or to load a saved copy from another browser. A first-day guide opens on a new quarry. Open **Guide** at any time to read the steps and the goal list.

## Tests

```sh
node test.cjs
```

Requires Node.js 18 or newer. There are no npm packages to install. The test file loads `landscape.js`, `terrain.js` and `game.js`, then checks material balance, digging, grading, ramps, haul routes, claims, loading, saving, goals, save backup and the menus.

CI runs the same command on every push and pull request. See [`.github/workflows/test.yml`](.github/workflows/test.yml).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure and styles |
| `game.js` | Main game: controls, machines, crews, goals and rendering |
| `landscape.js` | Terrain survey: elevation, haul roads and surface colours |
| `terrain.js` | Material grid: dig, rip, grade, stockpile, hopper and selling |
| `classic.html` | Standalone 2D canvas game, "Starshaft" |
| `test.cjs` | Automated tests (Node.js) |

## Third-party code

- [Babylon.js](https://www.babylonjs.com/) version **9.40.0**, loaded from `https://cdn.babylonjs.com/v9.40.0/babylon.js`. Apache License 2.0. The version is pinned in the URL so a new Babylon release cannot break the game without warning. To upgrade, change the version in that URL in `index.html` and run the tests.
