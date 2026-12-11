---
name: "Court Atlas"
description: "A dark NBA analysis workspace with a scoped champion portal, four linked team-analysis pages, and league fixtures."
colors:
  accent: "#c3d0da"
  ground: "#17181a"
  sheet: "rgba(41,43,46,.58)"
  surface: "rgba(69,72,77,.32)"
  raised: "rgba(111,115,121,.19)"
  active: "rgba(156,161,168,.19)"
  text: "#f1f2f3"
  muted: "#bbc0c7"
  border: "rgba(217,223,232,.16)"
  rule: "rgba(217,223,232,.1)"
  control: "#656b73"
  control-hover: "#76838e"
  selected-border: "#8299a7"
  forecast-field: "#1a2026"
  cutoff: "#6e7882"
  zero-line: "#626b74"
  win-text: "#9ecdb0"
  win-bg: "#1c3028"
  loss-text: "#d8a0ad"
  loss-bg: "#34232a"
  shot-ground: "#161619"
  shot-control: "#252528"
  shot-ink: "#f1eeea"
  shot-border: "#67646a"
  shot-accent: "#c8a766"
  onoff-positive: "#7bbfba"
  onoff-negative: "#d69da7"
  team-1610612737: "#cf777b"
  team-1610612738: "#659f82"
  team-1610612739: "#b36784"
  team-1610612740: "#cf806f"
  team-1610612741: "#749eb9"
  team-1610612742: "#74a4ba"
  team-1610612743: "#6d9acb"
  team-1610612744: "#7ba1b6"
  team-1610612745: "#c29a55"
  team-1610612746: "#d18b75"
  team-1610612747: "#bf80a1"
  team-1610612748: "#c4a252"
  team-1610612749: "#69adba"
  team-1610612750: "#7897ba"
  team-1610612751: "#7ea589"
  team-1610612752: "#cf7b72"
  team-1610612753: "#c69182"
  team-1610612754: "#9f89ba"
  team-1610612755: "#ab87b6"
  team-1610612756: "#c4926f"
  team-1610612757: "#cb7993"
  team-1610612758: "#bd7785"
  team-1610612759: "#c99564"
  team-1610612760: "#8ea56b"
  team-1610612761: "#92a5a9"
  team-1610612762: "#6baabb"
  team-1610612763: "#d29e89"
  team-1610612764: "#ba9576"
  team-1610612765: "#7babb9"
  team-1610612766: "#9c8cb3"
  portal-ground: "#03070c"
  portal-ink: "#f5f2eb"
  portal-muted: "#c3c4c5"
  portal-gold: "#e6d1a3"
  portal-action-ink: "#f8f5ef"
  portal-glass: "#080c1440"
  portal-glass-hover: "#121a256b"
  portal-glass-focus: "#15202a80"
  portal-edge: "#e9e6dc99"
  portal-edge-hover: "#f1e2bd"
  portal-divider: "#818992"
typography:
  headline:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.025em"
  title:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.55
  micro:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.55
  stat:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "24px"
    fontWeight: 400
    lineHeight: 1.25
  favorite-score:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "30px"
    fontWeight: 500
    lineHeight: 1.25
  portal-action:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.08em"
  portal-action-mobile:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.04em"
  portal-brand:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  portal-brand-mobile:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "19px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "-0.025em"
  portal-brand-small:
    fontFamily: "IBM Plex Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "-0.025em"
rounded:
  bar: "1px"
  text: "2px"
  compact: "3px"
  tag: "4px"
  row: "5px"
  control: "6px"
  inset: "8px"
  mobile-panel: "10px"
  panel: "12px"
  sheet: "16px"
  circle: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  field: "16px"
  panel: "20px"
  grid: "24px"
  sheet: "28px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
    typography: "{typography.body}"
  button-hover:
    backgroundColor: "{colors.raised}"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0"
    size: "36px"
  text-button:
    backgroundColor: "transparent"
    textColor: "{colors.accent}"
    rounded: "{rounded.text}"
    padding: "0"
    typography: "{typography.label}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "6px 9px"
    typography: "{typography.body}"
  neutral-tag:
    textColor: "{colors.muted}"
    rounded: "{rounded.tag}"
    padding: "2px 6px"
    typography: "{typography.micro}"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
  standing-row:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.row}"
    padding: "7px 9px"
    typography: "{typography.label}"
  standing-row-selected:
    backgroundColor: "{colors.active}"
  settings-dialog:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sheet}"
    padding: "26px"
    width: "min(720px, calc(100% - 32px))"
  portal-entry:
    backgroundColor: "{colors.portal-glass}"
    textColor: "{colors.portal-action-ink}"
    rounded: "{rounded.compact}"
    padding: "18px 24px"
    typography: "{typography.portal-action}"
  portal-entry-hover:
    backgroundColor: "{colors.portal-glass-hover}"
  portal-entry-focus:
    backgroundColor: "{colors.portal-glass-focus}"
  event-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "18px 20px"
---

# Design System: Court Atlas

## Overview

**Creative North Star: "Season comparison sheet"**

A smoke-grey application background holds translucent grey working surfaces. The user requested layered grey glass for every page except the homepage on 2026-12-11; this replaces the previous flat dark surface rule. Fine neutral borders, pale text, aligned numbers, compact labels, and locally served IBM Plex Sans establish the visual hierarchy. Team badges and brighter data lines carry most of the chromatic variation; controls remain neutral. The user explicitly selected the dark theme.

The season comparison sheet remains a descriptive name for the analytical system. Four linked documents sit behind “我的主队”; the separate “赛事总览” destination uses the same dark working-sheet language. The champion portal presents the real Oklahoma City Thunder team lifting the trophy at the 2025 NBA championship ceremony, with two transparent entrances. The user requires authentic event photography and rejected both the earlier single-player composition and generated team imagery. Warm ink, gold interface detail, authentic photography and subtle camera motion remain scoped to the portal. Other pages use a separate neutral grey glass material.

This record captures implementation and review evidence; user visual acceptance remains unconfirmed. Earlier analysis, low-resolution curved-photo captures, interaction checks, and ship verdicts are historical and do not cover the current high-resolution depth revision. The current source-and-asset review found no material issue within its limited provenance, dimensions, hashes, generated-page consistency, shader, and loading scope. No current browser capture has been reviewed: browser authorization is pending, so composition, cropping, occlusion, stretching, runtime performance, and interaction remain unverified for this revision. This is not a current interface ship verdict or a global application review.

**Key Characteristics:**
- Smoke-grey backdrop, translucent grey sheet, pale edges and raised glass panels.
- Compact labels and tabular figures for repeated comparison.
- Stable, brightened team colours and badges, with one favourite emphasized.
- Solid actual results and dashed probability forecasts.
- Four native page links, persistent mobile navigation, and labelled mobile roster rows.
- A separately scoped high-resolution authentic team-championship photograph, estimated 2.5D depth parallax and bounded browsing, two transparent native entrances, and an independent league-fixtures destination.

Source of truth: `project/src/site.css` for analysis/events styling, `project/src/app.js` for data and route state, `project/src/build-pages.py` for document generation, and `project/src/portal.html`, `portal.css`, `portal-entry.js`, and `portal-scene.js` for the portal. Earlier analysis evidence is in `other/M4-multipage/final/`. The portal captures and `check-panorama.cjs` / `check-portal.cjs` results in `other/M4-portal/` predate this high-resolution depth revision; they are not current verification. Current photography and depth provenance, dimensions, processing, and per-file hashes are recorded in `project/assets/portal/*.json` and `proof-material/M4-高清深度重建说明.md`. The 8640 × 5760 source is retained locally as `other/M4-portal/team-lift-hd-candidate.jpg`, with the source gallery saved as `hd-gallery.html`. The old 720 × 480 served asset was removed; the current colour textures are non-generative downsampled derivatives, not pixel-identical copies of that old asset. Current static coverage is recorded by `other/M4-portal/check-hd-depth.py`; fresh rendered captures and interaction verification remain pending browser authorization. This documentation pass changes only DESIGN.md and its sidecar. The user previously removed the homepage promotional title, description, and freshness strip; snapshot dates remain methodology details. The player profile's portrait header is a separate data component.

## Colors

### Primary

**Pale silver** (`accent`) marks the wordmark symbol, text actions, native checkbox accent, links, caret, and keyboard focus. It is an interaction accent rather than a large coloured page field.

### Neutral

**Near-black ground** (`ground`) surrounds the **charcoal working sheet** (`sheet`). **Dark panel** (`surface`) holds data and native fields; **raised charcoal** (`raised`) marks inset areas and hover states; **selected slate** (`active`) marks the current team row. **Pale ink** (`text`) is the reading colour; **slate annotation** (`muted`) carries metadata. **Panel border** (`border`), **fine rule** (`rule`), and **control edge** (`control`) distinguish structure from interactive affordances. Native controls use `color-scheme: dark`.

### Portal-only palette

The `portal-` tokens are a surface-scoped extension. Midnight blue-black ground, warm pale ink, neutral credits, and trophy gold support the champion image; the entrance uses a translucent dark fill, warm light edge, and brighter hover edge. Gold marks the portal symbol and focus outline. These choices do not replace the analytical accent or team series colours. The atmosphere reuses the same event photograph with blur and reduced brightness. Vignette alpha stops and photo-presentation settings belong in the sidecar rather than general application primitives.

The current mechanical report `other/M4-portal/hd-depth-detector.json` records one font-stack normalized-string warning and two selection-colour advisories from one run. The implementation retains the documented IBM Plex Sans / Chinese fallback stack; it does not introduce a new font family. The selection colours are documented as rendering details in the sidecar. No detector rerun or zero-finding result is claimed. `real-detector.json` and `detector.json` are historical.

**The Surface Scope Rule.** The homepage keeps its existing photographic design. All other documents load `project/src/glass.css` after their base styles: smoke-grey background, translucent layers, pale silver focus and fine neutral edges. Team data colours and win/loss semantics stay intact. Portal trophy-gold accents remain local to the homepage.

### Data colours

The 30 palette entries below are the actual dark-theme output of `teamColor`, in sorted team-ID order. Each original palette RGB channel is brightened with `round(channel × .7 + 255 × .3)` to remain visible against the black ground. These are data colours, not official NBA brand colours. At runtime `--team-color` follows the selected entry: the default Lakers use `team-1610612747`; the CSS pre-load fallback is (#d2b779). A valid URL team takes precedence over the locally saved favourite, which takes precedence over the Lakers default.

| Team ID | Team | Frontmatter token |
| --- | --- | --- |
| 1610612737 | 亚特兰大老鹰 | `team-1610612737` |
| 1610612738 | 波士顿凯尔特人 | `team-1610612738` |
| 1610612739 | 克利夫兰骑士 | `team-1610612739` |
| 1610612740 | 新奥尔良鹈鹕 | `team-1610612740` |
| 1610612741 | 芝加哥公牛 | `team-1610612741` |
| 1610612742 | 达拉斯独行侠 | `team-1610612742` |
| 1610612743 | 丹佛掘金 | `team-1610612743` |
| 1610612744 | 金州勇士 | `team-1610612744` |
| 1610612745 | 休斯敦火箭 | `team-1610612745` |
| 1610612746 | 洛杉矶快船 | `team-1610612746` |
| 1610612747 | 洛杉矶湖人 | `team-1610612747` |
| 1610612748 | 迈阿密热火 | `team-1610612748` |
| 1610612749 | 密尔沃基雄鹿 | `team-1610612749` |
| 1610612750 | 明尼苏达森林狼 | `team-1610612750` |
| 1610612751 | 布鲁克林篮网 | `team-1610612751` |
| 1610612752 | 纽约尼克斯 | `team-1610612752` |
| 1610612753 | 奥兰多魔术 | `team-1610612753` |
| 1610612754 | 印第安纳步行者 | `team-1610612754` |
| 1610612755 | 费城76人 | `team-1610612755` |
| 1610612756 | 菲尼克斯太阳 | `team-1610612756` |
| 1610612757 | 波特兰开拓者 | `team-1610612757` |
| 1610612758 | 萨克拉门托国王 | `team-1610612758` |
| 1610612759 | 圣安东尼奥马刺 | `team-1610612759` |
| 1610612760 | 俄克拉荷马城雷霆 | `team-1610612760` |
| 1610612761 | 多伦多猛龙 | `team-1610612761` |
| 1610612762 | 犹他爵士 | `team-1610612762` |
| 1610612763 | 孟菲斯灰熊 | `team-1610612763` |
| 1610612764 | 华盛顿奇才 | `team-1610612764` |
| 1610612765 | 底特律活塞 | `team-1610612765` |
| 1610612766 | 夏洛特黄蜂 | `team-1610612766` |

Win/loss chips use text plus separate muted green/rose backgrounds. On-Off diverging bars use their own positive and negative colours. Team badges sit on pale circular backplates to preserve legibility. The player shot viewer retains its contained dark canvas and warm captions within the shared dark interface.

**The Data Colour Rule.** Keep every team’s stable colour and badge association. The user-required 30-team palette overrides a generic four-hue chart limit; do not spread those colours into neutral controls.

**The Actual / Forecast Rule.** Use solid lines for completed results and dashed lines for forecast expectations. Keep the cutoff, forecast field, and 80% favourite prediction interval distinct.

## Typography

**Display / Body Font:** IBM Plex Sans, with PingFang SC, Microsoft YaHei, and sans-serif fallbacks. Regular, medium, and heavier faces are served from `project/assets/` using `@font-face`, with `font-display: swap`. Chinese text uses the available fallback face. Body numerals use `tabular-nums`.

Within analysis and events, the hierarchy stays modest: headline for page toolbars, title for panels, body for controls, compact annotation for data context. The frontmatter records the reused desktop roles; it does not introduce a separate display face. The portal uses the same family at its separately prefixed roles: warm (22px) medium brand text, (19px) at mobile and (18px) at very narrow widths; the two entrances use (17px) desktop and (15px) mobile. Portal season context is (12px), reducing to (11px), and credits are (11px). The events score uses (22px) medium text, reducing to (20px), with a contained (10px) score qualifier.

- **Headline:** visible page headings use (22px), reducing to (20px) on mobile. The standings page has an accessible visually hidden heading.
- **Title:** panel headings use (16px); the chart title becomes (15px) on narrow screens.
- **Body:** base reading and controls use (14px); player/table rows commonly use (13px).
- **Label / micro:** dates, axes, table labels, source notes, and qualifiers use (12px) and (11px).
- **Stat:** neutral summary figures use (24px); favourite score uses (30px), medium weight. On narrow screens these become (20px) and (24px).
- **Forecast summary:** expected wins/losses use (28px), regular weight; player detail metrics use (25px), reducing to (23px) on mobile. The profile name uses (30px), reducing to (24px).

**The Numeric Alignment Rule.** Keep tabular numerals and right-aligned numeric table columns; mobile roster values use explicit labels above each value.

Advisory scale drift is retained from the implementation: desktop text includes closely spaced sizes such as (19px) for the wordmark, (20px) for the favourite identity, (21px) for the dialog title, and (22px) for page headings, alongside data-specific sizes. These are observed values, not a newly normalized type scale; this documentation pass does not repair the UI.

## Layout

The desktop header is (64px) tall. The working sheet is fluid, with an (8px) outer margin, a (1624px) maximum width, and desktop padding of (26px 28px 0). The main rhythm is the `grid` spacing token. Panel headings use (18px 20px). The standings page pairs a flexible chart with a (288px) standings rail; above (1450px), the rail grows to (310px) and sheet side padding grows to (36px). The forecast page places a (390px) probability column beside the chart and methodology; at (1100px) and below that column narrows to (330px).

At (1150px) and below, legacy shared gaps/columns tighten and recent-result chips disappear. At (900px) and below, chart and standings stack. The standings are a native disclosure, initialized closed below (900px), and can be expanded; an expanded narrow list has a (240px) scroll region. Above (900px), the final standings list height is (418px).

At (1000px) and below, the header uses two rows: settings, wordmark, and season selector above four equal-width navigation links. Every navigation item remains visible. The header has a (106px) minimum height and the navigation a (44px) height. The forecast page stacks its probability panel above the chart and method content; the desktop probability panel is sticky at (16px), becoming static in the stacked layout.

At (650px) and below, the header minimum height is (100px), navigation text is (12px), and the sheet reaches the viewport edges with square outer corners and (16px) side padding. The favourite identity spans the row above a three-column summary. Roster rows become player identities followed by five labelled key/value cells; the table header hides. The separate roster page removes the earlier roster height cap, and the forecast page removes the earlier forecast-list height cap. Player filters become single-column; player metrics use two columns. Dense history tables retain horizontal scrolling.

The SVG chart measures its container on resize, preserving date-based x positions. It uses a (300px) plot at container widths below (550px) and (320px) otherwise, fewer date ticks on compact plots, and a wrapping legend. The standings chart container has a desktop minimum height of (420px), reducing to (300px) on mobile. It fits its column rather than imposing a fixed desktop canvas width.

The portal is a clipped viewport stage at (100svh), with a (400px) minimum height. The brand and season sit above the scene; two equal native entrance links sit near the lower centre, above a separate credit footer. Desktop links have a (235px) minimum width and (66px) minimum height with a (20px) gap. At (700px) and below they share the available width, retain (58px) minimum height, and use a (12px) gap. At short desktop heights (540px) and below, the links reduce to a (54px) minimum height. The fallback photograph fills the stage with `object-fit: cover` and a top-centred crop (`50% 0`) at all sizes. The WebGL view preserves the source photograph’s approximately (3:2) aspect ratio on an estimated-depth displaced mesh and adjusts its width to the viewport; reference-view perspective compensation retains the photographic composition. Below (700px), it provides a wider horizontal browsing window with drag and pinch guidance; there is no separate tablet portrait-sizing correction. The hint sits above the actions, and the footer stacks into two centred lines on mobile. These are portal composition rules rather than general panel sizing.

League fixtures use a two-column card grid with an (18px) gap, becoming one column at (1000px) and below. Filters wrap in reading order. Mobile date/select fields and day buttons have a (38px) minimum height; card padding reduces to (16px), team badges/names stack within the matchup, and the centre score column narrows from (95px) to (78px). League fixtures remain in the analytical sheet rather than adopting the portal stage.

## Elevation & Depth

The dashboard uses translucent grey layers at rest. The sheet uses 20px backdrop blur and panels use 16px blur with reduced saturation; pale edges and lighter inset surfaces provide separation. This material is explicitly requested by the user. Unsupported backdrop filtering falls back to opaque grey. There are no resting card shadows. A charcoal chart tooltip uses `0 3px 12px #0002`; the native settings dialog uses `0 20px 70px #00000055`, with a `#000000a6` backdrop. These exceptions distinguish transient overlays from the analytical surface.

The portal uses the authentic Thunder team trophy celebration at Paycom Center on June 22, 2025, photographed by Kyle Terada / Imagn Images and published in the June 23 Thunder Wire / Yahoo Sports gallery. Its (8640 × 5760) original is downsampled to a desktop (4096 × 2731) JPEG, approximately (4.1MB), and a mobile (1920 × 1280) JPEG, approximately (838KB). The old (720 × 480) photograph and arbitrary curved mesh have been replaced. No generative enlargement, added people, face edits, inpainting, invented stadium, or added confetti is used.

Depth Anything V2 Small, pinned at revision `5426e4f0f36572d16453bbda7a8389317b1bef99`, predicts relative inverse depth from the single photograph. Its percentile-normalized, lightly smoothed (768 × 512) depth texture drives a `PlaneGeometry(1,1,384,256)` with (98,945) vertices and up to (.55) scene units of displacement. Reference-view perspective compensation preserves the front-view image layout. This is estimated 2.5D reconstruction of the visible surface, not measured metric geometry or calibrated multi-view reconstruction; hidden surfaces and people’s backs cannot be recovered, and camera travel remains bounded by the source image. It does not provide true 360-degree capture, a complete character model, skeletal animation, or video playback.

The background is the matching desktop or mobile photographic derivative under CSS blur (18px) and brightness (.32), with a dark vignette. The renderer caps device pixel ratio at (2.5) on desktop and (2) below (700px), uses the device maximum texture anisotropy, and retains a (40fps) drawing ceiling. Transparent entrance links use a (9px) backdrop blur. Without WebGL, the same photograph and native document links remain visible, and the interaction hint hides. Reduced motion stops automatic camera motion and entrance transforms while preserving immediate active browsing feedback. Hidden documents suspend scene drawing. These effects remain confined to the portal.

## Shapes

The shared panel radius is `panel`; the outer sheet and dialog use `sheet`. Controls have compact rounded corners, selected standings rows are subtly rounded, and tags use tighter corners. Small inset detail areas use `inset`. Team badges preserve their source shape through `object-fit: contain` on pale circular backplates; player avatars are circular. Borders are thin (1px). Probability bars are (3px) high and have a (1px) radius.

Advisory radius drift is preserved: the implementation uses (1px), (2px), (3px), (4px), (5px), (6px), (8px), (10px), (12px), and (16px), plus circular avatars/badges. The frontmatter records these observed roles; it does not claim a reduced or normalized corner scale.

Portal entrance links reuse the existing compact (3px) radius and thin (1px) edge, with a broad rectangular silhouette. Fixture cards reuse the analytical panel radius; neither adds a new global corner scale.

## Components

### Buttons and fields

The default button is transparent with a neutral edge, compact padding, and a charcoal hover fill. Icon buttons are (36px) square, increasing to (40px) on mobile. Text actions use pale silver, gain an underline on hover, and keep a (24px) minimum height. Search, date, and select fields use dark panel fill, neutral edges, and a (34px) minimum height; team search is (40px) tall. The shared season selector has transparent fill and border. Keyboard focus uses a (2px) silver outline with a (3px) offset. Disabled buttons reduce opacity to (.5).

State transitions are brief: control background/border changes take (.16s), series opacity/width changes take (.12s). Reduced-motion preferences disable transitions and smooth scrolling. The analytical pages do not rely on an entrance animation.

### Navigation

The shared header has four native links: 战绩走势 (`my-team.html`), 主队球员 (`players.html`), 球员数据 (`player.html`), and 战绩预测 (`forecast.html`). Each loads its own document. The current link carries `aria-current="page"`, pale medium text, and a (2px) underline. Compact layouts retain all four links in a second row. The wordmark returns to the portal (`index.html`) while preserving current context.

Links carry the current `team`, `season`, `stage`, and valid selected `player` context. Direct opening, refresh, and browser back remain ordinary document navigation. Season, stage, and player selectors update their own page locally and synchronize its URL. The shared active navigation identifies the document rather than tracking scroll position.

The root `index.html` now serves the champion portal. “我的主队” enters `my-team.html`; “赛事总览” enters `events.html`. The portal entry script carries valid incoming `team`, `season`, `stage`, and `player` values and falls back to the saved favourite when no team is supplied. Both links are present in HTML before JavaScript/WebGL succeeds. The portal does not load full season datasets. The events header offers “我的主队” and “赛事总览”, with the latter active. Returning through the wordmark and browser back uses normal document navigation; the WebGL scene resumes on a persisted page restore.

### Champion portal entrance

Two transparent text-and-arrow links give equal access to the two destinations. Hover brightens the edge and fill, lifts the link (3px), and shifts its arrow (4px), over (.22s). Keyboard focus uses a (2px) trophy-gold outline with a (6px) offset. Reduced-motion removes transitions and transforms. The brand, season, browsing hint, and photographic credit occupy separate layers; the action layer stays above the photograph and canvas. The small footer source link identifies the Thunder Wire / Yahoo Sports gallery and Kyle Terada / Imagn Images, with an underline and a visible gold focus outline. It remains a source credit rather than a third primary entrance. The focusable canvas supports dragging, wheel zoom, two-finger pinch, left/right arrows, plus/minus, Home reset, and double-click reset. Zoom is bounded from (.65) to (1.75); horizontal pan stays within the photograph’s available width. Do not turn this portal component into the default analysis button.

### League fixture card and filters

The independent schedule page provides archived-date selection, previous/next day, season, stage, team, and completed/scheduled filters. Each grey glass card combines a game-status header, two linked team identities, a central score or scheduled time, and a ruled venue line. Team links enter that team's analysis; the external game link opens the archived NBA game. The page identifies archive match dates and Beijing opening times. Empty and failed-data states use the existing dark working-sheet vocabulary.

### Panels and disclosure

Bordered panels share translucent grey fill and rounded corners. Headings pair title/context at left with compact controls at right. Methodology and schedule/history use native disclosures with top rules. Loading, empty, and retry states use restrained charcoal inset areas and explanatory text. Each document shows only its own analysis content beneath the common favourite summary.

### Favourite settings

The top-left gear opens a native dark modal dialog and focuses search. Team choices form a three-column grid, changing to two columns on mobile. Each choice combines badge, team name, abbreviation, and selected text. Selection uses a slate fill and lighter neutral border; it persists locally when browser storage is available. The Lakers are the initial favourite without an existing preference or valid URL team. Selection updates the current page's data and all contextual navigation links.

### Standings and team chart

The standings row combines rank, badge, short team name, a stable coloured series swatch, win/loss record, and score. Its entire row is selectable. The chosen row gains a slate fill and an `aria-pressed` state. This is also the chart's team legend, so team identity never depends on colour alone.

Actual favourite lines use a stroke width of (3.4) and full opacity; other actual lines use (1.5) at (.48) opacity. Forecast lines use a (6 5) dash pattern, with widths of (2.8) and (1.25) and opacities of (1) and (.35). The favourite is drawn after other teams and carries its badge at the actual endpoint. Its forecast endpoint is hollow and labelled. The final CSS sets the 80% interval to (.12) fill opacity, overriding the markup's (.09). The legend band retains a (9%) colour mix with the panel surface. A dark tinted forecast region and dashed cutoff separate expectations from completed games. Line hover/focus increases emphasis; actual paths and legend rows are keyboard selectable.

### Roster, player profile, and forecast

The roster uses fixed numeric alignment, fine horizontal rules, and a player link with an initials/image avatar. Selecting a player navigates to `player.html` with the shared context and player ID; it no longer expands a profile beneath the roster. On mobile, each player becomes a labelled metric row. Estimates remain explicitly qualified alongside their values.

The player document includes a player selector, portrait header, metrics, influence and career records, and a context-preserving return link to the roster. Only this document loads the shot-animation script and its shot viewer. When a selected player is invalid for the current team/season/stage, the first player with an appearance is selected; a roster with no appearances produces an explicit empty state.

The forecast document combines expected wins/losses, an 80% win interval, explanatory probability text, one compact row per scheduled game, the chart, and a horizontal matchup court. The user removed method validation and the expectation disclaimer from the page. The chart initially shows only the favourite. Rows pair date, opponent badge/name, venue, percentage, and a short favourite-coloured probability bar. A neutral outlined tag labels probability prediction. Scheduled-game buttons select the matchup panel below the chart without navigating. Its separate details link opens the NBA game page. No additional decorative card layer is used around each opponent.

## Do's and Don'ts

### Do:
- **Do** keep neutral grey glass layers and fine pale borders on all non-homepage documents.
- **Do** preserve stable brightened team colours and badge associations when the favourite changes.
- **Do** identify forecasts by dash pattern, boundary, probability language, and an interval key.
- **Do** retain snapshot dates in the method details and align numerical columns. The user removed the homepage promotional title, description, and freshness strip.
- **Do** expose labels alongside mobile roster values, retain visible keyboard focus, and keep all four navigation links available on mobile.
- **Do** carry team, season, stage, and valid player context through native links between the four analysis documents and portal destinations.
- **Do** keep both portal entrances usable while the scene loads, under reduced motion, and without WebGL; retain the authentic photograph, photographer credit, gallery source link, and browsing guidance where interactive rendering is available.

### Don't:
- **Don't** apply the multi-team data palette to ordinary buttons or page backgrounds.
- **Don't** present a forecast as a completed result or remove its actual/forecast boundary.
- **Don't** rely on colour alone for favourite selection or forecast meaning.
- **Don't** add dashboard shadows, entrance choreography, or a decorative map to the analytical surfaces; the separately scoped champion portal is the explicit motion exception.
- **Don't** spread trophy-gold homepage accents into analysis or fixtures; their grey glass material is shared independently.
- **Don't** replace page navigation with section anchors or restore inline roster profile expansion.
- **Don't** replace the authentic event photograph with generated players, a synthetic stadium, or added confetti; describe the depth as an estimated 2.5D visible surface, never as true 360-degree capture, measured multi-view reconstruction, a complete character model, character animation, or video playback.
- **Don't** interpret historical captures, interaction checks, or ship verdicts as evidence for the current high-resolution depth revision; the current source-and-asset review does not establish rendered quality, runtime behaviour, user visual acceptance, or a global application review.


## 2026-12-11 alignment and playback update

Forecast columns stretch to the same bottom edge. The horizontal court shows the five players with most minutes per appearance from the selected team/season/stage roster, excluding zero appearances. It represents major rotation players, never confirmed starters or positions. Badges show actual points per game. Selecting a scheduled opponent updates only this court; historical seasons show a clear empty state.

The player selector is followed immediately by a “投篮回放” button. Shot bundles load only on activation, inside a native dialog capped at 860px and 88svh, preserving the surrounding page. Closing, Escape and changing context invalidate pending results and release animation. Error states offer retry; missing records show an empty state. The shot animation retains its existing data colours.

The neutral glass layer also covers dynamic analysis and voice result panels; the voice court is desaturated and its particles and microphone are silver-grey. No voice service or model request is triggered by this visual update.


### Voice brightness refinement · 2026-12-11

The voice page has a locally scoped brighter silver-grey atmosphere (`.voice-page`): #7a818b / #5b646f / #3d444e background, court brightness 1.5 at .24 opacity, #f1f4f8 particles and microphone. Its result glass uses rgba(54,61,70,.82) to retain contrast with existing chart labels; notices, table headers and loading surfaces follow #414852 and rgba(56,64,75,.94). Other pages retain the shared smoke-grey palette. Recording remains an inverted microphone state.
