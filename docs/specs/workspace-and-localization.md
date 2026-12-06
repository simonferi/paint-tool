# Specification: Workspace and Localization

## Workflow

The project workspace is divided into five steps that follow the order of painting preparation:

1. **Images** — upload the reference image and, optionally, the image of the work in progress.
2. **Composition** — choose Crop or Change canvas size, the aspect ratio, the planned dimensions, and the guide grid, and adjust the frame on the reference.
3. **Tone** — compare the original with a tone variant and read the tone measurements.
4. **Palette and maps** — generate a limited palette and view the numbered map or the map of one color.
5. **Paint planning** — keep the paint inventory, read mixing suggestions, and estimate quantities.

- Exactly one step is shown at a time. The content of the other steps is neither visible nor reachable with the keyboard until its step is opened.
- Opening another step discards nothing held in the session: the generated palette and the selected map, the selected tone variant and its adjustments, an unfinished paint form, unsaved mixing notes, and background processing remain as they were. A palette whose generation ends while another step is open is there when the user returns.
- Any step can be opened at any time. A step or view that lacks an earlier input shows one sentence naming what is missing and a link to the step that provides it, in place of disabled forms, blank previews, or empty tables.
- Each step has an address in the page URL: `#images`, `#composition`, `#tone`, `#palette`, and `#paint`. Opening the application at a step address shows that step, a reload keeps it, and the browser's back and forward actions move between the visited steps. Without a step address, or with an unknown one, the Images step is shown. The section addresses of the earlier single-page layout open the matching step.
- When the step changes, the content scrolls to its top and keyboard focus moves to the step's heading, so that the next Tab press reaches the step's first control.
- Every step ends with actions to the previous and the next step, each named after its target. The first step has only the next action and the last step only the previous one.

## Layout

- The application chrome sits on a dark frame: one top bar and the step navigation. The working content sits on a lighter sheet set into the frame.
- The top bar holds the product name, the button of the open project, the local-processing note, the language selector, and the appearance control. Nothing else stands between the top bar and the open step.
- The project button opens the project switcher, a dialog that lists every project on the device with its storage, opens the selected one, creates a project by name, and shows the open project's storage with the action that connects a project folder. Where the browser cannot offer folder access, the action is disabled and the reason is stated beside it. The dialog closes on Escape and returns focus to the project button.
- Without any project, a start view takes the place of the steps: one sentence about the application, a project name field, and the create action. The step navigation is not shown.
- The step navigation lists the five steps in order. Each entry shows the step's number, its name, one state — Not started, Ready, Working, Needs attention, or Complete — and, when the step has a result, a one-line summary of it: the uploaded images, the aspect ratio and grid, the number of palette colors, or the number of paints. A state is always named in text, never shown by color alone. The open step is marked visually and as the current step for assistive technology. States and summaries follow the project without a reload.
- From 1024 px width the navigation is a rail beside the sheet, the frame stays in place, and only the sheet scrolls. On narrower screens the page scrolls as a whole, and the navigation is a strip that stays at the top of the screen, scrolls sideways by itself, keeps the open step in view, and omits the summaries.
- A step opens directly on the sheet with its number ("Step 2 of 5"), its title, one sentence about its purpose, and its status region. Its content follows on one or more surfaces with a border and a soft shadow. A view shows at most one primary action. Groups inside a surface are separated by spacing, dividers, and headings rather than by nested boxes.
- With two images and a six-color palette on a 1440 × 900 screen, the Images, Composition, Tone, and Palette and maps steps each fit on one screen; only the row of previous and next actions may lie below it.
- The page never scrolls sideways from 320 px width up. A table wider than the screen scrolls inside its own container.
- Each image is shown with its details: the file name, the pixel dimensions, the aspect ratio, and where the file is stored stand under the preview in the Images step. Tone measurements are shown in the Tone step.
- Each image has a drop zone: a file can be dropped on it or chosen from the device. A file that is not a supported image is not uploaded, and the accepted formats are shown beside the drop zone.
- Colors, type roles, spacing, controls, and their states are defined in the [design manual](../design-manual.md).

## Appearance

- The workspace has a light and a dark appearance. The appearance control in the top bar offers Light, Dark, and System.
- System is the default and follows the device's color scheme, including a change while the application is open. Light and Dark stay as chosen regardless of the device.
- The choice is stored in browser local storage on the device, is not part of any project, and survives reloads and project switches. It is applied before the first paint, so a stored dark appearance does not flash light on load.
- A changed choice applies at once, without a reload, to every part of the interface, including option lists and dialogs.
- The appearance never changes user content: uploaded images, tone variants, palette swatches, maps, and exported files are the same in both appearances. Images, previews, and maps are shown on a neutral grey mount in both, and guide lines drawn over an image keep the same colors.
- When the device requests reduced motion, state changes are instant.

## Feedback

- Each step has one status region in its header. It reports the progress and the outcome of the step's operations and, in the steps that hold project settings, whether the settings are saved. Progress and completion are announced politely to assistive technology, failures as alerts.
- A message appears once, in the step where its action was taken. A notice about one image — for example that it was stored in the browser's own storage instead of the project folder — stands in that image's slot.
- Messages about the project itself — created, folder connected, folder access unavailable, loading failed — stand by the project switcher: inside it while it is open, beside the project button otherwise.
- An invalid value is explained beside the field that holds it, and its step shows Needs attention in the navigation. While a setting is invalid, the status region says that the settings cannot be saved.
- Notices that a result is an estimate or a screen-based approximation stay visible beside the result; they are never placed inside a closed disclosure.

## Project settings

- The complete composition settings, reference framing mode and frame state, palette source and requested color count, contour visibility, paint quantity and unit, and in-progress paint form are project metadata.
- Save metadata automatically to local IndexedDB after a short delay, without any action by the user. The status region of a step that holds settings states that they are being saved, are saved, or could not be saved and why.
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
