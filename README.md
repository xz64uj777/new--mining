# Living Mine

A browser-based 3D open-pit mining game, built with Babylon.js. You run a small quarry: dig topsoil, iron ore and gold-bearing gravel with an excavator, haul it to the hopper with trucks, and spend the cash on more machines, claims and processing plants.

Play online: <https://xz64uj777.github.io/new--mining/>

The quarry starts with gently uneven topsoil. Digging reveals darker soil, then rock, iron or gold-bearing gravel below 0.4 m. Loose piles show the material deposited there. Excavation shapes the pit.

The hired excavator checks access as mining deepens. It drives to each strip and grades a small patch only when the bucket teeth reach the ground. It opens a blocked west approach in stages and checks the east exit separately for automatic hauling. On expansion claims the crew surveys the assigned entrance every two simulated seconds. A driveable approach needs no construction. Options lets you request a check earlier. Grading uses cut material, stockpiled spoil and the borrow bank.

Build 84 retains saved excavation depths, cargo, equipment and claims from the terraced map. Unworked bench elevations are replaced with natural ground. Existing graded roads keep their previous elevation. Saves predating the terraced map still use the original map migration.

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

Hired operators can drive machines for you. A short **Production check** in the main panel names what is slowing income down, such as a full hopper, an idle excavator or no free truck, and its button opens the matching purchase. The panel has a **Hide / Show** button so it does not block the view. A small **Quarry map** in the top right shows claim names, owned and locked claims, the hopper, machines and the next goal. Its compass shows north and the camera view. A soft gold beacon in the world and a distance line under **Next goal** point to the next target. Use **Speed** in the footer to cycle game speed between 1×, 2× and 4×. Use **Sound** in the footer to turn low-volume engine, scrape, reverse beep and sale chime effects on or off. They start off. After a reload, the first tap or key turns sound back on. A manual bucket dump close to the hauler bed still lands in the truck. Open **Equipment** to buy machines, upgrades, claims and plants. Open **Crews** to assign claims and check production. Open **Options** to change control sensitivity, recover stuck vehicles, prepare a pit access ramp, save, or reset the quarry.

Build 90 adds more work across the quarry. **Site contracts** in the main panel give repeatable orders for topsoil, iron, gold gravel or a mix. Each order pays a reward that grows every full cycle. Use **Choose order** in the site contract card to pick any of the four orders before you finish the current one. A finished order must be claimed first. Turn on **Focus extra crews** to make active extra crews move to owned claims that supply the current order. Open **Crews** to hire up to two extra excavation crews, assign each crew to an owned claim, pause it or swap its claim. Worked-out claims with 8 t or less of native material left can be restored for $1,800. The dozer operator grades the site for 24 seconds, then the claim is safe ground and closed to mining. Each completed restoration pays a $4,500 reclamation grant. Haul road wear slows trucks after each delivery, and rain adds wear faster. The dozer operator repairs the road at 45% wear or on request. Operators earn XP from real work, gain a level every 100 XP, and unlock one specialisation at level 2: Fast cycle or Sharp eye for the excavator, Safe hauler or Roadwise for the driver, Finish grading or Road crew for the dozer, and Quick bucket or Stockpile eye for the loader. Open **Reports** in the footer for the current 3-minute shift and the last 12 completed shift reports. A five-step first-job coach in the work order panel follows real progress; use **Hide tips** or **Restart tips** in **Guide**. **Options → Controls** has Large text, High contrast and Reduce motion switches. The header shows site time from 08:00, the current weather and the next weather change, such as “Rain in 0:40”. The weather cycle is clear, overcast, rain and fog. Rain and fog slow hauling, and night is darker. The Haul road card in Crews also shows the next weather change.

Progress is saved in the browser's local storage. It stays on that device and browser. Open **Options → Career** to export the save as text, download it as a file, load a save file, or paste saved text from another browser. When you return after at least one minute away, hired active crews report what they produced, add part of the value to cash and stock the rest at the receiving hopper. Offline production is 12 tonnes per hired hauler per hour for up to 2 hours, or 96 tonnes with four active haulers. If you reset or import a quarry, old tabs cannot overwrite the new career. A first-day guide opens on a new quarry. Open **Guide** at any time to read the steps and the goal list.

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
