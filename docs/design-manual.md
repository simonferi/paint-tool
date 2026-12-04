# Paint Tool Design Manual

This is the practical UI/UX baseline for the active Vite/React application in
`src/`. It translates the product intent in the [PRD](PRD.md) and the
workspace rules in [workspace and localization](specs/workspace-and-localization.md)
into decisions that can be implemented consistently. It is a design constraint
for new work, not a request for a broad visual rewrite.

## 1. Product UX principles

1. **Guide a painting decision, not a data-entry marathon.** The product
   supports the sequence image → composition → tone → palette/maps → paint
   plan. Keep the next useful action obvious.
2. **One primary question per view.** A section may contain supporting data,
   but never make upload, crop, analysis, map export, and paint inventory look
   equally important.
3. **Show the visual evidence first.** Images, frames, swatches, maps, and
   comparisons precede measurements and advanced metadata.
4. **Progressive disclosure beats simultaneous completeness.** Defaults should
   be useful; advanced controls, provenance, and model assumptions should be
   available without dominating the workspace.
5. **Be explicit about uncertainty.** RGB mixing, tone variants, area
   percentages, and consumption are screen-based estimates. Physical-model
   results must expose their assumptions and provenance.
6. **Preserve the artist's source.** Framing and guides are non-destructive;
   never imply that the uploaded image was edited.
7. **Local-first is visible, not noisy.** Show local processing/storage as a
   concise status and explain fallback or permission problems at the point of
   impact.
8. **Calm, consistent, and inspectable.** Use a restrained warm neutral
   canvas, one green action color, predictable spacing, and stable labels.

### Current implementation audit

The current UI already has a useful foundation: a warm neutral canvas, a
sticky project/navigation rail, workflow anchors, localized labels, semantic
sections, canvas previews, and status messages. The main UX risks are the
single long scrolling page, many nested cards, multiple competing status
messages, all analysis and map outputs being visible at once, and controls
that look equally prominent whether they are primary or advanced. The migration
below addresses hierarchy before changing domain behavior.

## 2. Information hierarchy and workflow

Use this order in every project:

1. **Project context:** project name, storage mode, local-processing status,
   save/error feedback.
2. **Images:** reference (required) and work in progress (optional), with
   complete-image previews and dimensions.
3. **Composition:** planned dimensions/aspect ratio, crop or canvas operation,
   guides, and two-up preview.
4. **Tone review:** original versus selected tone variant, with a short
   interpretation and metrics on demand.
5. **Palette and maps:** source, color count, generate action, numbered map,
   then selectable per-color maps and exports.
6. **Paint planning:** inventory, recipe method, suggestions, notes, and
   quantity estimates.

Each step has:

- a numbered heading and a one-sentence purpose;
- one primary action;
- a visible state (`Not started`, `Ready`, `Working`, `Needs attention`, or
  `Complete`);
- a compact summary when the step is collapsed or revisited.

Do:

- Keep the order aligned with the [PRD workflow](PRD.md#5-primary-user-workflow).
- Let users revisit any completed step without losing context.
- Surface dependencies (“Upload a reference image first”) beside the blocked
  action.
- Keep saved settings and generated results visually distinct.

Don't:

- Put paint inventory before the user has a usable palette.
- Show empty tables that resemble valid zero results.
- Make users infer whether a number is a source measurement, a derived result,
  or an estimate.
- Use a dashboard of unrelated metrics as the landing experience.

## 3. App shell and navigation

### Desktop (≥1024px)

- Use a centered shell with a maximum content width of `1280px`.
- Keep a `280px` project/navigation rail; make it sticky only while it does
  not obscure the page header or keyboard focus.
- Put the active project and storage state above workflow navigation.
- Use navigation links for major workflow steps. The active step is indicated
  by scroll position or route state, not by color alone.
- Keep the main column readable: visual work may span the content width, but
  text and forms should generally stay below `900px`.

### Mobile and tablet (<1024px)

- Move project selection and workflow navigation above the content; do not
  preserve a narrow desktop rail.
- Use a horizontally scrollable step navigation with a visible active item,
  or a compact “Step N of 5” control when width is constrained.
- Stack image comparisons and form columns. Never shrink a preview until its
  frame or labels become unreadable.
- Keep the primary action reachable without scrolling past a large result.

The current anchor-based navigation may remain during migration. Any replacement
must preserve keyboard access, deep links, and visible focus.

## 4. Page layout

Use the following composition:

```text
App shell
├─ Global header: product, project context, language, local status
├─ Step navigation
└─ Main workflow
   ├─ Step header: eyebrow, title, purpose, state, primary action
   ├─ Controls / visual workspace
   ├─ Result summary
   └─ Advanced details or exports
```

Recommended Tailwind structure:

```tsx
<section className="rounded-2xl border border-stone-200 bg-white/85 p-6 shadow-sm">
  <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
    {/* eyebrow, h2, purpose, state/action */}
  </header>
  <div className="mt-5">{/* controls or visual result */}</div>
</section>
```

Rules:

- Use one outer section surface per workflow step. Nest a card only when it
  represents a separate object or comparison.
- Prefer `gap-4`/`gap-6` and `p-4`/`p-6`; do not create arbitrary spacing for
  individual elements.
- Align labels and controls to a shared grid. Keep primary actions at the
  step header or immediately after the controls.
- Use `scroll-mt-6` (or the shell's documented offset) for anchored sections.
- Keep result regions visually quieter than the action region.

## 5. Responsive breakpoints

Use Tailwind's existing breakpoints; do not invent component-specific widths.

| Range | Layout rule |
| --- | --- |
| `<640px` (`sm`) | One column, stacked previews, full-width actions, compact headings. |
| `640–767px` | Two-column forms where labels remain readable; maps may use two columns. |
| `768–1023px` (`md`) | Two-up image/comparison layouts; no fixed side rail. |
| `1024–1279px` (`lg`) | Desktop rail plus main workspace; maps up to three columns. |
| `≥1280px` (`xl`) | Full shell width; allow five palette swatches, never five dense forms. |

Responsive acceptance: at `320px` there must be no horizontal page scroll,
controls must remain operable, and map/table overflow must be contained in its
own region.

## 6. Visual tokens

These tokens match the current `src/styles.css` and Tailwind utility usage.
Use semantic names in new components even if the implementation initially maps
them to utilities.

### Color

| Token | Current direction | Use |
| --- | --- | --- |
| `canvas` | `#f5f1e8` / warm stone | Page background. |
| `surface` | white with slight opacity | Workflow sections and cards. |
| `surface-muted` | `stone-50` / `stone-100` | Control groups, preview wells, disabled context. |
| `ink` | `stone-800` | Headings and primary text. |
| `muted` | `stone-500`/`stone-600` | Supporting text and metadata. |
| `accent` | `emerald-800` | Primary actions, active step, focus-adjacent emphasis. |
| `accent-soft` | `emerald-50`/`emerald-100` | Selected, local, or completed state background. |
| `warning` | amber | Missing input, approximation, fallback, or clamping. |
| `danger` | red | Actionable failure only. |

Do not use green for every status, red for ordinary estimates, or arbitrary
per-component colors. Swatches and maps may use image colors, but their labels
must remain readable.

### Typography

- Body: `DM Sans`, with the existing system fallback.
- Product wordmark or a rare editorial accent may use the existing serif italic
  treatment; do not use serif for controls or dense data.
- Step title: `text-xl`/`text-2xl`, `font-semibold`.
- Page title: responsive `text-4xl` to `text-5xl`, used once.
- Body: `text-sm` with `leading-6` for explanatory copy.
- Metadata and labels: `text-xs`; uppercase eyebrow labels are optional and
  short (`tracking-[0.18em]` maximum).
- Numbers in tables should be easy to scan; use consistent locale formatting,
  not decorative typography.

### Spacing, radii, elevation, borders

- Base rhythm: Tailwind spacing units; prefer `2`, `3`, `4`, `5`, `6`, and `8`.
- Section radius: `rounded-2xl`; card/control radius: `rounded-xl` or
  `rounded-lg`; pills are reserved for compact statuses or toggles.
- Border: `border-stone-200`; use `border-stone-300` for active boundaries and
  dashed borders only for upload/drop affordances.
- Elevation: `shadow-sm` for sections/cards. Avoid floating panels and stacked
  shadows unless they are overlays.
- Focus: use a consistent visible `focus-visible` ring; never remove the
  browser focus indicator without replacing it.

## 7. Component patterns

### Cards and sections

- A section explains a workflow step; a card represents an image, paint,
  palette color, result, or independent choice.
- Card headers contain identity first, status second, actions last.
- Avoid a card inside a card inside a card. Use dividers and whitespace for
  related content.

### Controls

- Every control has a visible label or a localized accessible name.
- Put helper text below the control; put validation next to the invalid field,
  not only at the top of the page.
- Use one primary button per section. Secondary actions are bordered; destructive
  actions are rare and explicit.
- Disable only when the action is truly unavailable and explain why nearby.
- Preserve the current range-slider pattern: label, current value, keyboard
  control, and a concise unit.

### Tables

- Use semantic `<table>`, `caption` or an adjacent heading, scoped headers,
  and a minimum width inside `overflow-x-auto`.
- Right-align quantities and percentages; keep identifiers left-aligned.
- Show units in headers or a nearby summary, not ambiguously in every cell.
- On small screens, allow contained horizontal scrolling or switch to labeled
  rows; never squeeze numeric columns into unreadable text.

### Tabs and step navigation

- Use tabs only for peer views of the same subject (for example numbered map
  versus per-color map), with `aria-selected` and keyboard navigation.
- Use workflow navigation for sequential steps; do not style it as a tablist.
- A selected tab must not silently discard unsaved controls.

### Status, alerts, and feedback

- `role="status"` / `aria-live="polite"` for progress, autosave, and completion.
- `role="alert"` for failures that need immediate attention.
- Status copy states what happened and what the user can do next.
- Keep one authoritative status region per step; avoid duplicating the same
  message in a button, header, and footer.
- Distinguish: neutral progress, success/completion, warning/approximation,
  and error/recovery.

### Empty, loading, and error states

- Empty: explain the missing prerequisite and provide the next action.
- Loading: preserve the expected layout with a short status; do not flash an
  empty result or report zero.
- Error: identify the failed operation, preserve existing data, and offer retry
  or fallback where possible.
- Partial results must say which part succeeded (for example palette saved
  locally but folder export failed).

## 8. Tone Lab

Tone Lab is a decision aid, not a second image editor.

- Keep the source selector and variant chooser at the top, followed by a
  consistent original/variant comparison.
- Use equal preview wells, identical fit rules, captions, and a shared visual
  scale. Never let the transformed image appear more authoritative by being
  larger or more saturated.
- Keep exposure/contrast controls together in an “Adjust” disclosure; expose
  the reset action there.
- Show mean tone, histogram, and clipping as a compact metrics row. Detailed
  counts and interpretation can expand on demand.
- Keep the caveat adjacent to the result: variants are screen-based aids and
  do not simulate pigment.
- When no image exists, replace the comparison with the upload prerequisite,
  not blank canvases.

## 9. Image preview and comparison

- Preserve the complete source aspect ratio in upload previews.
- Composition previews use the same frame ratio, guide treatment, and sizing
  rules for reference and work in progress.
- Put the frame and handles over the image, with clear contrast against light
  and dark content; provide the equivalent sliders/numeric controls for
  keyboard users.
- Distinguish crop from added canvas: dim outside-frame content, and show
  unpainted extension as a separate blank region. Never use dimming to imply
  that pixels were deleted.
- Use `figure`/`figcaption` for visual outputs and localized descriptive
  labels for canvases.
- On mobile, stack comparisons in the same order used by the workflow:
  reference first, work in progress second.

## 10. Progressive disclosure

Use three levels:

1. **Essential:** upload, source, dimensions, frame mode, grid, palette size,
   generate/save, and the next step.
2. **Helpful:** contour toggle, frame sliders, histogram metrics, export
   actions, and saved-state summaries.
3. **Advanced:** spectral provenance, reflectance samples, density, model
   assumptions, detailed error metrics, and raw data.

Advanced controls must be discoverable, preserve values when collapsed, and
state their effect before opening. Do not hide a required error or a privacy
notice inside a disclosure.

## 11. Accessibility

- Maintain a logical heading hierarchy: one page title, one heading per step,
  then card/result headings.
- Use native buttons, links, labels, selects, inputs, and fieldsets before
  custom widgets.
- All interactions must work with keyboard alone, including frame movement,
  resizing, tabs, map selection, and export.
- Provide visible `:focus-visible` states and do not rely on color alone for
  active, warning, selected, or error states.
- Ensure text and controls meet WCAG AA contrast; add outlines or patterns to
  color-only map semantics.
- Give canvas previews a meaningful localized label and expose important
  measurements as text.
- Announce long-running worker progress, completion, fallback, and errors
  without stealing focus.
- Respect reduced-motion preferences for transitions and dragging feedback.

## 12. Localization

- All user-facing text, status, errors, button labels, units, and accessible
  names come from `src/i18n/resources.ts`.
- Keep translation keys grouped by feature and avoid concatenating sentence
  fragments in JSX.
- Expect English, Slovak, Czech, and Hungarian text to expand; controls must
  wrap without clipping and buttons must not depend on a fixed width.
- Format numbers, percentages, dates, and decimal separators with the active
  locale. Keep technical units (`cm`, `px`, `g`, `ml`) explicit.
- Do not translate user-entered paint names, filenames, HEX values, or pigment
  codes.
- Test the longest likely labels at mobile width and verify that changing
  language updates status text and accessible labels as well as headings.

## 13. Phased migration plan

### Phase 0 — Foundations (no behavior change)

- Establish shared section, card, field, status, and preview patterns using
  existing Tailwind utilities.
- Remove one-off spacing/color choices only when touching a component.
- Add visual regression/checklist examples for focus, mobile width, and status
  states.

**Exit:** new UI uses the token table and no new arbitrary colors, radii, or
shadows are introduced without a documented exception.

### Phase 1 — Shell and hierarchy

- Keep the current project rail on desktop, but give each workflow step a
  clear state and compact summary.
- Move mobile navigation above content and reduce repeated project/status copy.
- Make the current single-page workflow scannable before considering routes.

**Exit:** a new user can identify the current step, next action, storage state,
and completion state without reading every section.

### Phase 2 — Images, composition, and Tone Lab

- Consolidate composition and tone review around the shared preview/comparison
  pattern.
- Move advanced frame controls into a disclosure while preserving keyboard
  sliders and direct manipulation.
- Make crop, canvas extension, original, and variant states visually explicit.

**Exit:** reference/work-in-progress comparisons remain equivalent at desktop
and mobile widths, and no framing caveat is hidden.

### Phase 3 — Palette and maps

- Keep the numbered map as the primary result.
- Replace an always-visible wall of per-color maps with a selectable view or
  tabs while retaining individual PNG export.
- Keep contour/grid provenance adjacent to the map and export action.

**Exit:** users can find the numbered map, select a color, understand its area,
and export the same state shown on screen.

### Phase 4 — Paint planning

- Separate inventory entry, mix suggestions, notes, and consumption into
  clearly labeled subsections or tabs.
- Put RGB/Kubelka–Munk method, provenance, and approximation notices next to
  the relevant suggestion; keep spectral data advanced.
- Make missing palette, paints, quantity, density, and optical data explicit
  states rather than empty tables.

**Exit:** a user can tell what is estimated, what is physically modeled, what
  is missing, and which quantity/unit is being used.

### Phase 5 — Quality and refinement

- Run keyboard, screen-reader, contrast, localization-expansion, and
  `320px` checks for every changed workflow step.
- Add focused Playwright coverage for navigation, responsive stacking, status
  announcements, and map/export state consistency.
- Review copy and remove redundant status surfaces.

**Exit:** the acceptance criteria below pass for English and at least one
  expanded-language layout; no unrelated domain behavior changes are bundled
  into visual migration work.

## 14. Acceptance criteria for future UI work

A UI change is ready when:

- It has one clear user outcome and fits the workflow order in the [PRD](PRD.md).
- It uses the documented tokens and Tailwind conventions, or documents a
  justified exception.
- It has a labeled empty, loading, error, and success/progress state where
  asynchronous work is involved.
- It remains usable at `320px`, `768px`, and `1280px` without clipped labels,
  inaccessible controls, or page-level horizontal scroll.
- Keyboard users can reach and operate every new action; focus is visible.
- Visual outputs use consistent captions, aspect-ratio handling, and localized
  accessible names.
- Estimates, fallback storage, and model/data provenance are labeled where
  applicable, consistent with [palette and paint planning](specs/palette-and-paint-planning.md).
- All strings are localized and numbers/units use the active locale.
- The change does not overwrite the source image, bypass local-first behavior,
  or silently invalidate persisted settings.
- Relevant tests or an explicit manual verification note cover the changed
  interaction and responsive state.

