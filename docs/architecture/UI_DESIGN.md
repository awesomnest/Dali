# DALI and MONET interface alignment plan

Bring post-M4 DALI into the same interface family as MONET. Use MONET’s layout, navigation, controls, interaction states, typography, and neutral surfaces as the reference. Emerald green is DALI’s brand accent. Use DALI’s wordmark, food-management destinations, account permissions, and existing domain workflows.

## Reference and current UI

The DALI baseline is `a921ab8` (0.5.0, through M4). Its shell puts account, locale, and theme controls in the header and opens major features as panels inside the household workspace. Planner and Shopping rely on long native forms and lists. Its global stylesheet defines a separate warm canvas, control treatment, and heading scale. `UI-001` already calls for MONET-aligned navigation, forms, dialogs, themes, accessibility, and responsive layouts. [DALI shell](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/App.vue) · [Workspace](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/household/Workspace.vue) · [Styles](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/style.css) · [UI-001](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/docs/milestones/M0_FOUNDATION.md#ui-001--shared-design-language)

Pin MONET `4b90acc` as the design reference. Its route-driven shell uses a desktop rail, a compact header and profile menu, and a mobile dock with a More sheet. Its theme and controls styles define neutral surfaces, a system font, visible state changes, compact workspaces, and 44 px controls. Use the same interaction conventions for dialogs, tables, list rows, and editable states. [MONET shell](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/App.vue) · [Router](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/router/index.ts) · [Theme](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/styles/theme.css) · [Controls](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/styles/controls.css)

## Design decisions

### Shell and navigation

Use one route per primary workspace with active navigation, deep links, browser Back and Forward, and a main-content focus target. Use MONET’s desktop rail and its 64 px mobile dock below 960 px, including safe-area spacing and room to scroll past the dock. Put language, system/light/dark theme, and sign-out in the profile menu. Persist DALI theme choice locally and follow live OS theme changes in system mode. Keep account locale synchronized through DALI’s current account flow. [MONET shell](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/App.vue) · [Navigation links](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/components/ShellLink.vue) · [User menu](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/components/UserMenu.vue) · [Theme preference](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/composables/useThemeMode.ts)

Proposed navigation map. Use the existing DALI route and deployment conventions where they already cover a destination.

| Destination | Proposed placement |
| --- | --- |
| Plan | Primary, with Preparation and Feedback/History reachable from the plan or execution context and from More |
| Shopping | Primary, with active lists, stock checks, purchase confirmation, and discovery entry points |
| Recipes | Primary, with library, details, and “What can I cook?” discovery |
| Inventory | Primary, with stock, batches, transfers, and Catalogue |
| Settings | More and profile menu, with household, members, attendance defaults, preferences, and onboarding |
| Accounts and MONET connection | Settings sections visible to admins with the current permissions |
| Sign-in and first-run claim | Public shell with the same control and form language |

For adults, open Plan as the proposed signed-in landing destination. Preserve the existing restricted child experience and server-side authorization. Map existing useful fragments to the new destinations where practical. Respect an authorized deep link through sign-in and verify refresh through DALI’s production proxy. Keep users’ in-progress edits across layout changes and prompt before a navigation would discard an unsaved draft. These are navigation and presentation changes within the shipped feature set.

### Color, type, and control tokens

Use MONET’s light and dark neutral palette as the starting point. For example, light canvas is `#F0F1F2` and light surface is `#F8F9FA`. Dark canvas is `#17191B` and dark surface is `#232629`. Carry across the rail, selected surface, text, divider, control-border, and semantic colors. Keep DALI accent values in one local token file and use them for links, focus rings, checked controls, selected navigation marks, and primary actions. [MONET theme definitions](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/styles/theme.css)

| Token role | Light | Dark |
| --- | --- | --- |
| Accent text and links | `#065F46` | `#34D399` |
| Focus outline | `#047857` | `#34D399` |
| Primary action fill | `#34D399` | `#34D399` |
| Text and border on primary fill | `#052E24` | `#052E24` |

These are proposed implementation values. The primary label against its fill calculates to 7.68:1. Link text against the selected surface calculates to 5.96:1 in light mode and 6.53:1 in dark mode. Verify rendered contrast for hover, focus, selected, error, and disabled states. Keep warning, danger, and success semantic roles distinct and pair them with text or icons.

Use MONET’s system typography, spacing, borders, target sizing, and button hierarchy. Build local DALI primitives for page headings, toolbars, buttons, fields, pickers, dialogs/sheets, status notices, and responsive tables where multiple screens need them. Compare MONET’s Vue source directly. Adapt only the reusable pieces, retain attribution and license notices for imported code, and bundle dependencies and assets locally. Keep DALI integration and auth clients separate from the presentation primitives. [MONET controls](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/styles/controls.css) · [Dialog](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/components/ui/UiDialog.vue) · [Data table](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/components/ui/UiDataTable.vue) · [License](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/README.md)

## Implementation sequence

### 1. Foundation and Shopping pilot

Capture reference screenshots with synthetic data from MONET and DALI. Build the DALI token layer, route shell, shared controls, public auth styling, and preference menu. Provide existing feature views through the new navigation as the migration starts. Apply the system to Shopping first, using MONET’s active-list, row, editor, and feedback patterns. Keep DALI’s generated and manual items, actual purchase confirmation, stock checks, and conflict states intact. Review a small-screen and desktop flow before rolling out the shared primitives. [MONET Shopping](https://github.com/awesomnest/monet/blob/4b90accb43c9ad8f1443ab31bc3d05f179fd5d3a/apps/web/src/views/ShoppingListsView.vue) · [DALI Shopping](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/shopping/Shopping.vue)

### 2. Feature migration

Start independent workers from the verified shell and Shopping pilot. Assign one owner to global styles, route wiring, and shared primitives. Feature workers use agreed page layouts and hand back any shared changes they need.

- **Plan, Preparation, and Feedback.** Use a period and revision toolbar, a day/meal list with clear state and next actions, and grouped editors for attendance, recurrence, and execution. Keep shortages, approvals, conflicts, unsaved edits, and quantities visible. Make the pending feedback list and execution history easy to scan. [Planner](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/plans/Planner.vue) · [Preparation](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/preparation/Preparation.vue) · [Feedback](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/feedback/Feedback.vue)

- **Recipes, Inventory, and Catalogue.** Use search and filter toolbars, compact lists/tables, details and focused editors. Keep scaling, availability, low stock confidence, storage guidance, and merge confirmation visible. [Recipes](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/recipes/Recipes.vue) · [Inventory](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/inventory/Inventory.vue) · [Catalogue](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/catalogue/Catalogue.vue)

- **Settings, household, and MONET.** Group settings and onboarding steps by task. Adapt forms, profile controls, connection status and review, plus admin-only account management. Preserve validation, progress, and resumability. [Preferences](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/settings/Preferences.vue) · [Household workspace](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/household/Workspace.vue) · [MONET connection](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/apps/web/src/monet/Connection.vue)

### 3. Integration and regression

Remove old panel toggles and obsolete global styles after every shipped destination is reachable. Keep shared tokens and components local to DALI so the app still runs standalone. Use an isolated topic branch for each reviewable slice or a single focused UI follow-up PR when the whole change is reviewable together. Reuse scoped branches for parallel workers. Follow the DALI versioning rule on every PR targeting main, with matching root, API, web, and lockfile versions. Update the Unreleased changelog and UI-001 evidence. [DALI agent instructions](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/AGENTS.md) · [Versioning](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/docs/VERSIONING.md)

## Acceptance checks

- Compare MONET and DALI with synthetic desktop and mobile examples of navigation, Shopping, dialogs, settings, and light/dark theme. Capture DALI reference screenshots for the migrated workspaces.

- Exercise 320–390 px phones, a tablet, the 959/960 px breakpoint, and a wide desktop. Check EN/SK text, zoom, safe areas, scroll containers, touch targets, and content behind the mobile dock.

- Verify keyboard navigation, skip link, visible focus, dialog focus containment and return, status announcements, and WCAG AA contrast in both themes. Active items and critical statuses need cues beyond color.

- Verify direct navigation, reload, Back/Forward, expired session, sign-out, first-run claim, child restrictions, and admin-only sections. Exercise invalid input and stale edits with drafts retained where applicable.

- Re-run the real-stack M4 scenario after updating selectors to the new controls. Verify plan approval, retained manual shopping edits, purchase confirmation, prep reuse, and independent feedback. Retain the API, inventory, and audit assertions.

- Run lint, unit, build, integration, affected Playwright tests, deployment smoke, security audit, and PR evidence/version checks. Record actual results and separate browser network restriction from host API egress isolation. M4’s final deployment build and host egress check were left open after a disk-space failure. [M4 scenario](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/tests/e2e/m4-scenario.spec.mjs) · [M4 review](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/docs/milestones/M4_REVIEW.md) · [Commands](https://github.com/awesomnest/Dali/blob/a921ab8b100e7ad077e17a64033d5a3059c3a1ad/package.json)

Record the final token and navigation decisions in this document during implementation.

## Implementation and verification

The UI uses local emerald and neutral tokens, a route-based desktop rail and mobile dock, and an account menu. The mobile More control uses a native dialog. Workspace views stay mounted after first visit so navigation preserves drafts; the browser warns before leaving after form edits. The bundled TrueNAS server serves the application entry point for supported deep links, while nginx retains its existing history fallback. ADMIN access is required for the MONET connection route.

The synthetic M4 scenario passed against PostgreSQL and Redis with inventory and audit assertions, and the browser suite covered English and Slovak workflows, theme changes, navigation, roles and keyboard access. The Compose deployment rerun was blocked by the test host running out of disk while Docker created the application container. Ten shell and real-session checks passed through the built nginx proxy against the local API, including direct route reloads. Full component contrast and complete Compose and TrueNAS deployment reruns remain open.
