# Machine planner

Open `index.html` in a browser. Keep `icons.webp` and `machines.webp` next to it.
Your projects are saved in that browser on this computer.

Drag the board to move, scroll to zoom, and drag a box to place it yourself.

To change the app, edit the files in `src`, then run `node build.mjs` to rebuild `index.html`.

- `src/planner.js`: the maths, and how goals turn into whole machines
- `src/layout.js`: where the boxes go and how the lines run
- `src/app.js`: what is on each box, and the buttons
- `src/board.js`: moving, zooming and dragging
- `src/projects.js`: projects and saving
- `src/data.js`: parts and recipes from game version 1.0
- `get-icons.mjs`, `get-machines.mjs` and `shrink-icons.py`: download the pictures again and rebuild `icons.webp` and `machines.webp`

Part icons and machine pictures are Satisfactory game art by Coffee Stain Studios.
