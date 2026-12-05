# Specification: Workspace and Localization

## Workflow

The project workspace follows the order of painting preparation:

1. Upload the reference image and the image of the work in progress; choose Crop or Change canvas size and adjust the reference frame.
2. Review aspect ratio, canvas dimensions, grid, and tone analysis for the selected reference framing.
3. Generate a palette and numbered/per-color maps.
4. Review the paint inventory, mixing suggestions, and quantity estimates.

Visible, responsive, keyboard-accessible section navigation links to the main steps. Image-upload thumbnails show the complete image and preserve its original aspect ratio.

## Layout

- The application chrome — the product name, the project list, the language and appearance controls, and the section navigation — sits on a dark frame. The working content sits on a lighter sheet set into the frame.
- The open project's name is the title of the view. Without an open project, the start heading takes its place.
- Each workflow section is one surface on the sheet with a border and a soft shadow, a single section title, and at most one primary action. Groups inside a section are separated by spacing, dividers, and headings rather than by nested boxes.
- From 1024 px width the frame stays in place and the sheet scrolls; on narrower screens the page scrolls as a whole and the section navigation becomes a horizontally scrollable row.
- Each image has a drop zone: a file can be dropped on it or chosen from the device. A file that is not a supported image is not uploaded, and the accepted formats are shown beside the drop zone.
- Colors, type roles, spacing, controls, and their states are defined in the [design manual](../design-manual.md).

## Appearance

- The workspace has a light and a dark appearance. The appearance control in the top bar offers Light, Dark, and System.
- System is the default and follows the device's color scheme, including a change while the application is open. Light and Dark stay as chosen regardless of the device.
- The choice is stored in browser local storage on the device, is not part of any project, and survives reloads and project switches. It is applied before the first paint, so a stored dark appearance does not flash light on load.
- A changed choice applies at once, without a reload, to every part of the interface, including option lists and dialogs.
- The appearance never changes user content: uploaded images, tone variants, palette swatches, maps, and exported files are the same in both appearances. Images, previews, and maps are shown on a neutral grey mount in both, and guide lines drawn over an image keep the same colors.
- When the device requests reduced motion, state changes are instant.

## Project settings

- The complete composition settings, reference framing mode and frame state, palette source and requested color count, contour visibility, paint quantity and unit, and in-progress paint form are project metadata.
- Save metadata automatically to local IndexedDB after a short delay.
- Restore the latest saved state after switching projects or reloading the page.
- Paint inventory and mixing notes are separate project data and are also stored locally.

## Supported languages

- The interface is available in English (`en`), Slovak (`sk`), Czech (`cs`), and Hungarian (`hu`).
- English is the default; the browser language is not detected automatically.
- Persist the language selected by the user in browser local storage.
- Translation resources use `i18next` / `react-i18next`, with English as the default and fallback language.
- Visible text, status and error messages, document title and language, and accessibility labels follow the current locale.
- Labels, buttons, and option groups wrap or grow with longer translations; no text is clipped down to a 320 px wide viewport.
- The interface typefaces are bundled with the application and contain the characters of all four languages.
