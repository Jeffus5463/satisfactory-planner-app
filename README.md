# Machine planner

Open `index.html` in a browser. Keep `icons.webp` and `machines.webp` next to it.
Your projects are saved in that browser on this computer.

Drag the board to move, scroll to zoom, and drag a box to place it yourself.

Clock speed: the slider under each group runs from 1% to 250%, as in the game, and catches on every 50%, where the next power shard starts.
Click the percentage to go back to 100%, or "Max" to go to 250%. "What to build" counts the power shards.
For miners, typing 30, 60, 120, 240 or 480 sets the output at 100%. Any other number is read as a clock speed.

Power: once a project has a generator or a power goal, it shows the power made, used and left.
The power used includes miners and extractors on normal nodes. Nitrogen wells are not counted.
A power goal is what is left after the factory's own use. Geysers count with their average output.

To change the app, edit the files in `src`, then run `node build.mjs` to rebuild `index.html`.

- `src/planner.js`: the maths, and how goals turn into whole machines
- `src/layout.js`: where the boxes go and how the lines run
- `src/app.js`: what is on each box, and the buttons
- `src/board.js`: moving, zooming and dragging
- `src/projects.js`: projects and saving
- `src/data.js`: parts and recipes from game version 1.0, and the generators
- `get-icons.mjs`, `get-machines.mjs` and `shrink-icons.py`: download the pictures again and rebuild `icons.webp` and `machines.webp`

Part icons and machine pictures are Satisfactory game art by Coffee Stain Studios.
