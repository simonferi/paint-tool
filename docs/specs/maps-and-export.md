# Specification: Palette Maps and Export

## Map types

### Combined numbered map

- Assign every pixel in the image to one of a limited number of palette groups.
- Show palette areas as discrete regions.
- Give each palette color present in the image a number; position markers to avoid overlap where possible.

### Per-color maps

- Create a separate image for each palette color.
- Use a faded version of the selected source image as the background.
- Highlight regions assigned to that color with high-contrast, dense diagonal hatching.
- Show the number only in a single corner marker, not repeatedly across the regions.

## Palette controls and map viewer

- The Palette and maps step shows the source image selector and the color count in one row with the one primary action, which generates the palette. While generation runs, the action shows that work is in progress and the settings are locked.
- The colors of the palette are listed beside the map. Each entry shows the color's swatch, number, HEX value, and share of the image area. The first entry of the list is the numbered map.
- The step shows exactly one map at a time, in one viewer. After a palette is generated — also when a new palette replaces the current one — the viewer shows the numbered map. Selecting a color replaces it with that color's map; selecting the first entry returns to the numbered map.
- The entries are buttons: they are reached with Tab and selected with Enter or Space, show the focus ring, and report the selected one to assistive technology. The selected entry is marked by a check mark and heavier text, not by color alone.
- The viewer's caption names the map on screen: the numbered map, or the color's number, HEX value, and area share.
- The map is scaled to the width available without exceeding the height of the screen, and keeps its aspect ratio. With a six-color palette on a 1440 × 900 screen, every list entry and the whole map are visible without scrolling.
- The contour switch and the export action stand in the caption row of the viewer. The switch applies at once to the map on screen.
- The selected map is kept while another step is open.

## Layers and guides

- Contour emphasis is optional and applies to both combined and per-color maps.
- Show the selected aspect-ratio frame and grid on combined and per-color maps.
- The grid, frame, and contours are visual overlays above the current map layers; they do not change palette segmentation.
- Keep markers and color areas legible; grid lines must not obscure palette numbers.

## Updates and export

- One export action downloads the map shown in the viewer as a PNG. Each map is exported by selecting it first.
- The TypeScript application stores palette data in IndexedDB. When a project folder is attached, the numbered map and every per-color map are automatically saved under `generated/palettes` after generation and after a contour, frame, or grid change, whichever map the viewer shows. The step's status region reports the number of saved files.
- Restore the most recently saved palette and maps for the current source image after switching projects or reloading the application.
- Include the map type or palette number in the filename.
- Exported content must match the current palette, contour, aspect-ratio, and grid settings.
- After a setting changes, an old export link must not continue to serve a stale image.
- When an export fails, the step's status region explains the failure and the viewer keeps showing the map.
- Without an uploaded image, the step shows what is missing and a link to the Images step instead of the controls. If the image selected as the source has not been uploaded, the status region says so.

## Current MVP baseline

- The longest side of palette maps is 1000 px.
- The combined map and per-color maps use PNG format.
- Either the reference image or the in-progress image can be selected as the palette source.

## Acceptance examples

1. Generate a palette of six colors: the list shows the numbered map and six colors, and the viewer shows the numbered map with no color selected.
2. Select color 2: the viewer shows the map of color 2, and its caption states the number, the HEX value, and the area share. Select the first entry: the numbered map is shown again.
3. With a grid selected in the Composition step, the grid appears on the numbered map and on each of the six color maps.
4. Turn contours off while a color map is shown: the map is redrawn without the contour layer, the grid remains, and the same holds for every other map selected afterwards.
5. Export with the numbered map on screen, then with color 1 on screen: two PNG files are downloaded, the first named for the numbered map and the second for color 1, and each contains the map that was shown.
6. With a project folder connected, seven files are saved under `generated/palettes` and the status region reports seven, also while a color map is on screen.
