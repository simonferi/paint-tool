# Line & Tone design manual

This manual defines how the Line & Tone workspace looks and how its controls behave. It is the reference for every interface change: when the manual and the code disagree, one of them is wrong and gets fixed.

## 1. Character

The interface borrows from printed travel and exhibition posters: a few confident colour blocks, sheets of warm paper, type with a clear order of size, and one bright signal colour. Five rules follow from that.

1. **Paper on paper, not effects.** Fills are solid. Each section is a sheet of paper lying on the page: it has an edge and casts a soft shadow, so its boundary is visible on every side. No gradients, no blur, no glass, no glow.
2. **A frame and a sheet.** Application chrome (wordmark, project, language, appearance, workflow navigation) lives on a dark *frame*. Work lives on a paper *sheet* set into the frame. The boundary between the two is the strongest edge on the screen.
3. **One sun per poster.** Vermilion marks the single primary action of a view and the place you are in the workflow. Nothing else is vermilion.
4. **The painting is the only picture.** The chrome never competes with the user's images: no decorative illustration, no tinted panels behind images, and images and maps always sit on a neutral grey mount.
5. **Calm density.** Controls are compact enough to keep a task on one screen and large enough to hit without aiming.

## 2. Colour

### 2.1 Roles

Every colour in the interface is a token with a role. Components use tokens only; a raw colour value in a component is a defect.

| Token | Role | Light | Dark |
| --- | --- | --- | --- |
| `frame` | application chrome background | `#1f3d3a` | `#0d1312` |
| `frame-hover` | hovered item on the frame | `#2b4d49` | `#18211f` |
| `on-frame` | text and icons on the frame | `#f3ead6` | `#efe6cf` |
| `on-frame-muted` | secondary text on the frame | `#b7c5b9` | `#9fab9f` |
| `frame-line` | outlines on the frame | `#4f6f69` | `#55625c` |
| `canvas` | the sheet: page background of the working area | `#f1e8d5` | `#141c1b` |
| `surface` | a section or panel on the sheet | `#f9f3e6` | `#1b2523` |
| `raised` | fields, dialogs, the selected item | `#fffcf3` | `#24302d` |
| `sunken` | wells, hover fills, the segmented-control track | `#e6dcc5` | `#0f1615` |
| `matte` | mount behind images and maps (neutral, no hue) | `#d9d9d9` | `#1f1f1f` |
| `ink` | text and icons | `#172321` | `#efe6cf` |
| `muted` | secondary text | `#535d55` | `#a8ae9f` |
| `subtle` | disabled text, never body text | `#8d8a7a` | `#6c756d` |
| `line` | dividers and surface borders | `#dccfb4` | `#2c3936` |
| `line-control` | the quiet outline of controls, tags, swatches, dialogs and option lists | `#c4bba8` | `#46534f` |
| `line-strong` | marks that must be perceivable: a hovered control's outline, the knob of a switched-off switch, a drop zone's dashes | `#7d7561` | `#6e7a72` |
| `accent` | fill of the primary action and the current-step marker | `#c8401f` | `#e8603a` |
| `accent-hover` | hovered primary action | `#a83216` | `#f47a55` |
| `accent-text` | accent used as text or as the focus ring | `#a83216` | `#ff9272` |
| `on-accent` | text on the accent fill | `#fffaf0` | `#1c0a04` |
| `accent-soft` | quiet highlight behind accent-related content | `#f8dccf` | `#43201a` |
| `strong` | fill of selected and switched-on states | `#1f3d3a` | `#efe6cf` |
| `on-strong` | text on the strong fill | `#f9f3e6` | `#141c1b` |
| `success` / `success-soft` | completed operations | `#2f6b45` / `#dcebd6` | `#7fc48f` / `#17301f` |
| `warning` / `warning-soft` | missing input, approximations | `#7a5200` / `#f6e2ae` | `#e6b655` / `#35290f` |
| `danger` / `danger-soft` | failures, destructive actions | `#a3223a` / `#f6d9d8` | `#ff8fa0` / `#3d1a22` |
| `honey` | decoration only (the wordmark ampersand) | `#e0a93b` | `#e6b655` |
| `overlay` / `overlay-edge` | guides drawn on top of an image (same in both themes) | `#fffef6` / `#161c18` | `#fffef6` / `#161c18` |

### 2.2 Rules

- **Vermilion budget.** `accent` fills exactly two things: the one primary button of a view and the marker of the current workflow step. Links, selection, toggles and tabs do not use it as a fill.
- **Selected is dark, not bright.** A chosen segment, a switched-on switch and a slider's filled track use `strong`. A selected list item uses the `raised` fill with the control outline and heavier text.
- **On the frame, the frame's tokens apply.** Anything placed on the frame reads `on-frame` for text and `frame-line` for outlines. Something that opens from the frame onto its own surface — an option list, a dialog — uses the sheet's tokens again. The current step is a paper chip (`raised` with dark text) holding the vermilion marker; vermilion never sits directly on the frame.
- **Status colours carry status only.** `success`, `warning` and `danger` appear in status messages, field errors and destructive buttons, always with an icon or a word. `danger` is never the fill or the outline of a button.
- **Outlines are quiet.** No outline is drawn in the text colour. A control is recognised by its label, fill and shape; its outline is a thin grey line that only finishes the shape.
- **Honey is not a status.** It decorates the wordmark and nothing else.
- **Meaning never depends on colour alone.** Every state also differs by text, icon, weight, outline or position.

### 2.3 Contrast

Measured per theme and enforced by an automated check over the token values:

- body text (`ink`, `muted`, `accent-text`, `success`, `warning`, `danger`) on `canvas`, `surface`, `raised` and `sunken`: at least 4.5:1, and `ink` at least 7:1;
- `on-accent` on `accent` and `accent-hover`, `on-frame-muted` on `frame`: at least 4.5:1; `on-strong` on `strong` and `on-frame` on `frame`: at least 7:1;
- `line-strong`, `accent` and `strong` against the four sheet backgrounds: at least 3:1. These carry every state indicator: the filled part of a switch, slider or segmented control, the check mark, the switch knob and the focus ring.
- `line-control` against `canvas`, `surface` and `raised`: at least 1.5:1 and deliberately below 3:1. It is never the only sign that a control exists or of the state it is in.

## 3. Typography

Two families, both bundled with the application so the interface looks the same offline and on every device.

- **Fraunces** (display serif) for the wordmark, the view title, section titles and dialog titles. Never below 20 px.
- **DM Sans** for everything else.

The hierarchy of a screen is carried by type first. There are four heading levels, each visibly weaker than the one above it, and they are used in order.

| Level | Style | Family | Size / line height | Weight | Use |
| --- | --- | --- | --- | --- | --- |
| 1 | Display | Fraunces | 40 / 1.08, −0.02 em tracking (30 below 640 px) | 600 | the title of the view; one per screen, set directly on the sheet |
| 2 | Title | Fraunces | 24 / 1.2, −0.01 em tracking (22 below 640 px) | 600 | the title of a section surface; the title of a dialog |
| 3 | Heading | DM Sans | 18 / 1.3 | 700 | a sub-section inside a surface |
| 4 | Subheading | DM Sans | 15 / 1.3 | 700 | a group of controls or a table inside a sub-section |
| — | Lead | DM Sans | 17 / 1.45, `muted` | 400 | one sentence under the view title |
| — | Body | DM Sans | 15 / 1.45 | 400 | text, labels inside controls |
| — | Label | DM Sans | 13 / 1.3 | 600 | field labels |
| — | Meta | DM Sans | 12 / 1.4, `muted` | 400 | hints, captions, units, counts |
| — | Eyebrow | DM Sans | 12 / 1.3, uppercase, 0.14 em tracking, `muted` | 700 | the one short label above the view title |

- **One of each at the top.** A view has exactly one Display title; a surface has exactly one Title. Levels are not skipped, and a level is never restyled locally to look bigger or smaller.
- **Three signals separate the levels**: size (40 → 24 → 18 → 15), family (serif for levels 1–2, sans below) and weight. Secondary information is set apart by the `muted` colour, not by shrinking it below Meta.
- **Space follows rank.** The space above a title or heading is at least twice the space below it, so a heading belongs visibly to what follows.
- The wordmark is Fraunces 22 px.
- 12 px is the smallest text size.
- Numbers that can be compared (HEX values, percentages, amounts, dimensions) use tabular figures.
- Uppercase is reserved for the eyebrow.
- Components take these styles by name; a font size written ad hoc in a component is a defect.

## 4. Shape, line and depth

- **Radii.** Pill (fully rounded) for buttons, segmented controls, tags and selectable swatch rows; 10 px for fields, steppers and status messages; 16 px for surfaces, the image viewer and drop zones; 22 px for the sheet's corner and dialogs.
- **Lines.** Every line is 1 px. `line` for dividers and the borders of surfaces and status messages; `line-control` for the outline of buttons, fields, selects, switches, steppers, slider tracks, tags, swatches, the selected list item, dialogs and option lists; `line-strong` only for a hovered control's outline and the dashed edge of a drop zone; `danger` for an invalid field.
- **Depth.** Three levels, shown by fill (`sunken` → `canvas` → `surface` → `raised`) and by shadow:
  - *Flat* — the sheet, wells, controls, rows and tags cast no shadow.
  - *Resting* — a section surface lies on the sheet with a 1 px `line` border and the `shadow-surface` shadow: soft, short and falling straight down, so the section's edge reads on all four sides.
  - *Notice* — a status message has a 1 px `line` border and the small `shadow-message` shadow, just enough to lift it off the surface it reports on.
  - *Floating* — dialogs and option lists sit above the page with the control outline and the larger `shadow-floating` shadow.

  | Token | Light | Dark |
  | --- | --- | --- |
  | `shadow-surface` | `0 1px 2px rgb(58 44 16 / 10%), 0 6px 14px -4px rgb(58 44 16 / 14%), 0 18px 32px -14px rgb(58 44 16 / 24%)` | `inset 0 1px 0 rgb(239 230 207 / 7%), 0 1px 2px rgb(0 0 0 / 50%), 0 8px 18px -4px rgb(0 0 0 / 55%), 0 20px 36px -14px rgb(0 0 0 / 70%)` |
  | `shadow-message` | `0 1px 2px rgb(58 44 16 / 8%), 0 3px 8px -3px rgb(58 44 16 / 16%)` | `0 1px 2px rgb(0 0 0 / 40%), 0 4px 10px -3px rgb(0 0 0 / 55%)` |
  | `shadow-floating` | `0 2px 6px rgb(23 35 33 / 16%), 0 22px 44px -10px rgb(23 35 33 / 40%)` | `0 2px 6px rgb(0 0 0 / 55%), 0 24px 48px -10px rgb(0 0 0 / 85%)` |

  In the dark theme a shadow is hard to see, so the lighter `surface` fill, the border and the faint top-edge highlight carry most of the separation. These three are the only shadows: nothing else glows or lifts, and a shadow never marks a state such as hover or selection.
- **Spacing.** A 4 px unit; use 4, 8, 12, 16, 24, 32 and 48.
- **Motion.** State changes may ease over at most 150 ms. With reduced motion requested, changes are instant.

## 5. Layout

- The frame carries the top bar and, from 1024 px, the workflow navigation beside the sheet. Below 1024 px the navigation is a horizontal strip on the frame.
- The sheet is the only scrolling region of the page. Its top corner next to the navigation is rounded.
- The view opens directly on the sheet with its eyebrow, Display title, an optional lead sentence and a status message aligned with the title.
- Each workflow section is one `surface` on the sheet, with its border and resting shadow, opened by a Title. Surfaces are separated from each other by 32 px and from the sheet's edge by at least 16 px, so every shadow has room and no two sections touch.
- Inside a surface, groups are separated by spacing, a `line` divider and a Heading. A surface never contains another surface — no nested border, no nested shadow; the exceptions are discrete objects: a drop zone and a dialog. An image or map inside a surface sits on its `matte` mount, which is a fill, not a surface.
- Controls that set up an operation sit in one toolbar row above its result, with the primary action at the end of the row.
- Lists of many similar items are rows separated by `line` dividers, 46 px tall, not cards.
- No page-level horizontal scrolling from 320 px. Grids use shrinkable tracks; wide tables scroll inside their own container.

## 6. Controls

Controls are 36 px tall, and at least 44 px tall on touch devices. Every control has a visible label or an accessible name, a visible focus ring, and a disabled state that is explained in text when the reason is not obvious.

| Need | Control | Notes |
| --- | --- | --- |
| The main action of a view | **Primary button** | vermilion fill; one per view |
| Any other action | **Secondary button** | `raised` fill with the control outline |
| A low-emphasis action (cancel, previous) | **Quiet button** | no outline |
| Deleting or discarding | **Destructive button** | a secondary button with `danger` text and an icon; asks for confirmation when the loss cannot be undone |
| An action in a dense row | **Icon button** | 36 px, an accessible name and a tooltip with the same text |
| One of 2–4 short options | **Segmented control** | all options visible; the choice applies immediately |
| One of many options | **Select** | the closed field and the open option list both use the theme: a `raised` list with the control outline and the floating shadow, hover in `sunken`, the chosen option in the `strong` fill with a check mark |
| On or off, applied immediately | **Switch** | label beside it states what is on |
| Agreement or confirmation inside a form | **Checkbox** | saved with the form |
| A value on a continuous range | **Slider with value** | an 8 px track in `sunken` with the control outline, filled in `strong` up to the thumb; a 22 px round thumb in solid `strong`; editable number and a reset button on the same row |
| A whole-number count | **Stepper** | minus, editable number, plus; clamps to its range |
| A measured number | **Number field** | unit shown inside the field's trailing edge |
| Text | **Text field** / **Text area** | label above, hint below, error replaces the hint |
| A colour | **Colour well** | circular swatch that opens the platform colour picker, with the HEX value beside it |
| An image file | **Drop zone** | accepts a dropped file or opens the file chooser; shows accepted formats |
| Peer views of one section | **Tabs** | underline style; the selected tab is heavier with a vermilion underline |
| A focused sub-task | **Dialog** | `raised` fill, control outline, floating shadow; returns focus to the control that opened it |
| Optional detail | **Disclosure** | a labelled row that opens in place and keeps its values when closed |

### States

- **Hover**: `sunken` fill (on the frame: `frame-hover`) and, for outlined controls and fields, the outline strengthens to `line-strong`; the primary button darkens to `accent-hover`.
- **Focus**: a 2 px ring with a 2 px gap, in `accent-text` on the sheet and `on-frame` on the frame. Shown for keyboard focus on every interactive element.
- **Selected**: `strong` fill for segments and switches; `raised` fill with the control outline and heavier text for list items.
- **Disabled**: `subtle` text, `line` border, no fill.
- **Invalid**: 1 px `danger` border, and a message under the field with an icon.
- **Busy**: the control that started the work shows that it is running and cannot be activated again.

No part of a control is left in the platform's default colours: option lists, the chosen option's highlight, slider tracks and checkbox marks all take theme tokens. In a browser that cannot style a select's option list, the list is drawn by the platform in the matching light or dark scheme.

### Icons

One outline icon set, drawn at 16 px with a 1.9 px stroke in the current text colour. An icon beside a text label is decorative and hidden from assistive technology; an icon alone always has an accessible name.

## 7. Feedback

- Every status message is a small notice: 10 px radius, a 1 px `line` border and the `shadow-message` shadow.
- **Neutral** status (saved, counts): `raised` fill, `muted` text, no icon.
- **Success**: `raised` fill, `success` text with a check icon.
- **Warning**: `warning-soft` fill, `ink` text, warning icon in `warning`.
- **Failure**: `danger-soft` fill, `ink` text, error icon in `danger`, announced immediately to assistive technology.
- A message appears next to what caused it, says what happened, and for a failure says what to do next.
- **Empty**: one sentence saying what is missing and the action or link that resolves it. No empty tables, no disabled forms.
- **Loading**: the result area keeps its size and says what is being prepared.

## 8. Images, maps and swatches

- Images and maps sit on the `matte` mount, a neutral grey without hue, so warm paper and dark surfaces do not shift how their colours are judged.
- User content is never recoloured by a theme. Images, generated maps, palette swatches and exported files are identical in the light and dark themes; a map keeps its own paper and contour colours.
- Overlays drawn on top of an image (composition frame, grid lines) use a fixed light line with a dark edge so they stay visible on any image in either theme.
- A swatch always has a `line-control` border, so near-white and near-black colours remain visible on every background.
- Colour values next to a swatch are text, never conveyed by the swatch alone.

## 9. Themes

- Two themes, light and dark, share every token name. A component is written once against the tokens and is correct in both.
- The appearance control offers Light, Dark and System. System follows the device setting, including while the application is open. The choice belongs to the device and is not part of a project.
- The theme is applied before the first paint; the page never flashes the other theme.
- Adding a colour means adding a token with a value for both themes and a contrast expectation. There is no theme-specific styling in components.

## 10. Accessibility

- Text meets WCAG 2.1 AA contrast in both themes, and state indicators and the focus ring reach 3:1 (§2.3). Control outlines are intentionally quieter than 3:1, so no control relies on its outline alone: each has a visible label or accessible name, a fill and a shape, and its outline strengthens on hover.
- Everything works with the keyboard; focus is always visible and never hidden behind sticky chrome.
- Controls keep their native semantics: a segmented control is a radio group, a switch is a switch, tabs are tabs, a dialog is a modal dialog.
- Field errors are tied to their field and announced; status regions announce changes without moving focus.
- Reduced-motion settings are honoured.

## 11. Localization

- The interface ships in English, Slovak, Czech and Hungarian. Text may be 40 % longer than English; labels wrap, buttons grow, segmented controls wrap to a second line, and nothing is truncated.
- Both typefaces include the characters of all four languages.
- Text is never baked into an image or icon.

## 12. Keeping the system honest

- Token values live in one stylesheet; components reference tokens through utility classes named after them.
- Shared controls live in one place and carry their own styling; feature code composes them and does not restyle them.
- Automated checks fail the build when a token pair falls below its contrast expectation; when a component uses a raw colour utility, theme-specific styling, an ad hoc font size or a shadow other than the three elevation tokens; when the heading levels of a view are not in descending size; and when a workflow view shows more than one primary button.
