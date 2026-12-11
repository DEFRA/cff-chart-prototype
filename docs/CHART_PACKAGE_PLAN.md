# Configurable chart package plan

Status: draft for discussion. This document records requirements and proposals; it is not approval to implement or a committed delivery estimate.

## Purpose

Turn the chart prototype into a reusable npm package, with Check for Flooding (CFF) as the first consumer, without making flood-specific data, terminology or business rules compulsory for other Defra teams.

The ambition is a reusable chart library, not simply an npm wrapper around the current station page.

Throughout this plan, the "consumer" or "consuming application" means any Defra team's application integrating the package, not the person viewing a chart. CFF is the initial consumer and a source of examples, not a restriction on who can use the library.

## Requirements discussed

### Chart types

- Retain water-level line/area charts.
- Support rainfall charts using time-based bars.
- Support other popular chart types for other consumers.
- Include candlestick charts.

The following is a proposed chart-family list, subject to agreement:

| Family | Variants / considerations |
| --- | --- |
| Line and area | Single and multiple series; observed and forecast data |
| Bar and column | Horizontal/vertical; grouped and stacked |
| Scatter | Numeric x/y coordinates |
| Pie and doughnut | Categories and proportions; accessible non-visual equivalents |
| Candlestick | Interval-based open, high, low and close values |

Candlesticks must describe all four values accessibly and distinguish rising/falling values without relying on colour alone.

### Time-range selection

- Configurable options, visible labels and default selection.
- Support the water-level ranges and rainfall's 5-day / 24-hour choices.
- Do not require time-based filters on charts with categorical or other numeric axes.
- Make range-change events available to the consuming application.

Rainfall readings represent amounts accumulated over intervals. Tooltips must be able to describe an interval, rather than only a timestamp. Missing readings must remain distinct from zero rainfall.

### Interactions and controls

- Independently optional zoom and left/right panning.
- Independently show or hide their accompanying controls.
- Configurable button order, words, symbols, or words plus symbols.
- Optional help labels on hover and keyboard focus.
- Accessible names for icon-only buttons.

Proposed API support:

- Allow consumers to replace built-in controls with their own UI.
- Expose zoom, pan and reset methods plus current availability states.
- Specify mouse, keyboard and touch interaction behaviour separately.
- Reject unsupported combinations explicitly, such as time-axis panning on a pie chart.

### Axes

Proposed options, to be prioritised:

| Area | Configuration |
| --- | --- |
| Visibility | Axis, tick marks, tick labels and grid lines independently |
| Titles | Optional title, units and placement |
| Position | X top/bottom; y left/right |
| Scale | Numeric, temporal or categorical; logarithmic where supported |
| Bounds | Automatic or explicit minimum/maximum; zero-baseline behaviour |
| Ticks | Automatic density, preferred divisions or explicit values |
| Formatting | Numbers, precision, percentages, dates, times and custom formatters |
| Time conventions | Timezone and locale, including GMT/BST transitions |
| Layout | Wrapping, rotation, spacing and edge alignment |
| Styling | Font size, colours and line thickness through shared styling tokens |
| Zoom response | Fixed y-range or recalculation from visible data |

Chart width should respond to its container; height and minimum height should be configurable. Axis margins should accommodate their contents rather than require consumers to position every label.

Define how explicit tick values, exact division counts and automatic overlap avoidance interact. For example, retaining six grid divisions need not require showing seven overlapping text labels on a narrow screen.

Multiple y-axes and reversed scales remain open scope decisions.

### Reference lines and bands

Provide generic reference lines whose values, wording and meaning are supplied by the consuming application. For example, CFF could configure a "top of normal range" line, while another Defra service could configure a target or regulatory limit.

Proposed configuration:

- Value and axis: horizontal numeric threshold or vertical date/category marker.
- Optional label and explanatory text.
- Colour, width and dash pattern.
- Label placement and alignment.
- Initial visibility and optional selection/dismissal.
- Whether a reference value expands the automatic axis bounds.
- Events and state for external visibility controls.
- Reference bands between two bounds, such as a normal range or reporting period.

Domain-specific explanations, checkbox wording and threshold calculations belong to the consuming application, not the generic renderer.

### Accessibility

Preserve and generalise the existing keyboard-navigation capability.

The current renderer uses explicitly marked significant observations when present, otherwise an evenly spaced selection. It supports a chart entry point with left/right arrow navigation between points. It should not be described as a general-purpose automatic peak/trough detector without implementing and validating that behaviour.

Proposed package capabilities:

- Built-in keyboard operation, visible focus, accessible names and no keyboard traps.
- Chart title, description and consumer-provided summary.
- Configurable spoken descriptions for series, values, units and intervals.
- Point selection from automatic strategies, consumer-marked points or a custom selector.
- Chart-appropriate strategies: line extrema, notable bars and candlestick descriptions need different treatment.
- A configurable navigation-density target that does not silently discard consumer-designated important points.
- Sensible focus preservation and restrained announcements during updates, filtering and zoom.
- Access to full data through an accessible table or equivalent presentation; selected points are not a complete alternative.
- An optional CSV export, separate from the accessible data presentation.
- Keyboard, screen-reader and touch-assistive-technology testing for every supported chart family.

Accessibility is a baseline quality requirement, not a feature consumers must opt into. The prototype is a starting point, not evidence that the packaged library already meets the required standard.

## Proposed package boundaries

### Shared library

- Chart rendering and responsive layout.
- Axis, series, legend and tooltip primitives.
- Reference lines/bands.
- Interaction state and optional built-in controls.
- Keyboard navigation and accessible data presentation.
- Validated public configuration and lifecycle methods.

### Consuming application

- Fetching data, authentication, caching and persistence.
- Domain metadata and page-level content, such as station details in CFF.
- Domain calculations, such as rainfall accumulation and normal-range values in CFF.
- Loading/error messaging for application-owned requests.
- Service-specific summaries, explanations and external controls.

Prefer a framework-neutral browser API first. Framework adapters can follow demonstrated demand. Do not require Hapi, Nunjucks, CFF globals, fixed DOM IDs or a particular service's routes.

The existing prototype can remain a demonstration and regression consumer during extraction.

## Technical decisions to resolve

1. **Build or adopt:** compare extending the existing D3 renderer with adopting an existing library. Assess accessibility, all proposed chart types, licensing, bundle size and maintenance before choosing.
2. **Public data model:** distinguish timestamp/value, interval/value, categorical, scatter and OHLC data. Define series identity, missing data and invalid-input handling.
3. **Distribution:** agree package name, registry, ownership, licence and release permissions.
4. **Styling:** decide whether GOV.UK styling is mandatory, a supported theme, or a separately imported stylesheet. Establish how custom icons are supplied safely.
5. **Compatibility:** agree browser support, framework needs, JavaScript/TypeScript consumers and any server-rendering expectations.
6. **Lifecycle:** specify create, update and destroy behaviour, including cleanup of listeners, observers and asynchronous work.
7. **Multiple instances:** remove global selectors and shared identifiers so multiple charts can coexist independently.
8. **Performance:** agree representative data sizes, navigation-point limits and measurable interaction/rendering targets.
9. **Accessibility acceptance:** agree the applicable standard, test matrix and independent review arrangements.
10. **Configuration precedence:** define defaults and conflicting settings; report invalid configuration explicitly.

## Proposed delivery phases and indicative effort

These are early planning ranges in engineer-weeks for one experienced engineer, assuming access to product/design and accessibility specialists. They are not elapsed-time commitments and do not include waiting for approvals or specialist availability.

| Phase | Deliverable | Indicative effort |
| --- | --- | --- |
| 1. Discovery and technical spike | Agree scope, data contracts, accessibility approach and build-versus-adopt decision | 1-2 weeks |
| 2. Package foundation | Framework-neutral API, configuration validation, lifecycle, multi-instance support, packaging and consumer example | 2-3 weeks |
| 3. Flood pilot | Line/area and rainfall bars, configurable axes/ranges/controls/reference lines, keyboard behaviour and CFF integration | 3-5 weeks |
| 4. Wider chart families | Grouped/stacked bars, scatter, pie/doughnut and candlesticks, with family-specific interactions and accessible descriptions | 4-7 weeks |
| 5. Release hardening | Cross-browser and assistive-technology testing, performance work, documentation, release automation and migration guidance | 2-4 weeks |

**Initial full-scope range: approximately 12-21 engineer-weeks**, with substantial uncertainty until phase 1 is complete. A usable Flood pilot could be available earlier, but is not equivalent to a production-ready library covering every family.

The range assumes selective reuse of proven code or dependencies, not building every rendering primitive from scratch. Custom visual editors, framework adapters, additional specialist chart types and long-term support are not included.

Accessibility testing must happen throughout delivery; phase 5 is final hardening, not the first accessibility check.

## Release acceptance

- A consuming application can install and render charts from the packed npm artifact, without the prototype server.
- CFF can reproduce water-level and rainfall experiences using public APIs rather than private overrides.
- At least one non-Flood example demonstrates that terminology and data contracts are not CFF-specific.
- Multiple chart instances remain independent and release their resources when destroyed.
- Every supported chart family has documented data shapes, configuration, interaction limits and accessible alternatives.
- Edge dates remain visible and correctly aligned; configured grid divisions remain stable across zoom/pan.
- Missing, empty and invalid data have defined, tested outcomes.
- Agreed accessibility, browser and performance checks pass.
- Versioning, changelog, dependency policy, ownership and support expectations are documented.

## Next discussion

- Confirm the chart families and which are required for the first release.
- Prioritise the axis and reference-band proposals.
- Agree whether a Flood pilot should precede the broader library.
- Confirm styling expectations, package ownership and accessibility review capacity.
- Refine effort after a bounded extraction/adoption spike.
