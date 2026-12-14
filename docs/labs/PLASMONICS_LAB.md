# The Plasmonics Lab

**Development plan • 14 December 2026 • Proposed expansion of the live LSPR and HAMR demo**

[Blog roadmap](../../PLAN.md) · [Current simulator](../../public/experiments/lspr-hamr-sim.html) · [Project description](../../src/content/projects/lspr-hamr-simulator.mdx)

> How can the same collective motion of electrons help give glass a ruby colour and let a hard drive write a tiny magnetic bit?

Give visitors a way to answer that question by changing one thing, predicting what will happen and checking the result. The first satisfying moment should take less than a minute. A visitor tunes a light source until a gold particle responds strongly, changes the particle, and discovers why the same light no longer works as well.

The final experiment is to write **HELLO** without damaging anything on either side. The visitor can trace a failed write back through the cooling grain, the heat spot and the antenna's response to the laser.

## 1. Delivery strategy

Build one independent browser lab inside the existing static Astro site. Keep the existing two experiences available throughout. Release the resonance experiment early, then add depth in small, testable steps. Keep the dark instrument styling inside the lab and the blog's existing design on the project page.

| Milestone | What a visitor can do | Work required | Rough developer-days |
| --- | --- | --- | ---: |
| A · Find resonance | Tune light, sweep a spectrum, compare against a pinned sample | Foundation + 1 | 5–8 |
| B · Explain colour | Separate absorption from scattering, identify a sample, explore a particle pair | 2 + 3 + 4 | 14–24 |
| C · Focus heat | Tune an antenna for a laser and measure the consequences for a moving medium | 5 | 6–10 |
| D · Write data | Recover a message, investigate errors, replay a write and follow the complete guided story | 6 + 7 | 11–19 |

**Planning allowance** — 36–61 focused developer-days for one developer, including tests and documentation. These are estimates, with the widest uncertainty in the numerical models and visualisation work. Re-estimate after the first sphere benchmark and the first moving heat simulation. No delivery date is assumed. Advanced extensions in section 9 are additional.

**Dependency order** — Foundation → 1 → 2. Phases 3 and 4 can then proceed independently. Phase 5 needs the optical results from 2 and the comparison controls started in 1. Phase 6 needs 5. Write one guided experiment with each phase and integrate them in 7. The pair model and optional 3D work should never delay a working route from resonance to recording.

**Best early stopping point** — Ship A with the existing recording view accessible. If time is tight after the calibrated sphere work in 2, go directly to 5 and 6 with one supported antenna preset and a fixed comparison. Defer the wider sample collection and 3D rendering. Preserve the full experiment from laser tuning through readback.

## 2. What needs to change

The current [standalone file](../../public/experiments/lspr-hamr-sim.html) contains the controls, model, drawing and animation loop. Preserve the gold and silver presets, refractive-index shortcuts, rod controls, spectrum, cuvette, recording presets, pause and manual pole controls while replacing their internals.

| Observed behaviour | Consequence | Resolution |
| --- | --- | --- |
| `drawLSPR` sets the incoming wavelength to the chosen resonance and moves the cloud by a fixed 15 or 16 pixels. | A visitor cannot miss a resonance or discover one. | Independent source and measured response in 1. |
| The default sample, ruby glass, silver sol and rod presets all return “Warm Rose” from `describeVialColor`. | The verbal answer contradicts visibly different samples. | Replace the catch-all label and test colour against reference spectra in 2. |
| The readout calls the peak “Absorbed Band” although the curve includes scattering. The footer implies a Drude/Mie calculation. | Visitors can confuse extinction with heat and overestimate model accuracy. | Correct the labels immediately. Identify the active model and its assumptions in every mode. |
| The head says 830 nm, but its temperature depends only on power and speed. The two tabs share no optical result. | Tuning the particle has no effect on the disk. | Introduce an explicit antenna experiment and transfer its response in 5. |
| At 63 mW and 1× speed, the display predicts bleeding at 642.4 °C while adjacent cells reach at most about 241 °C in the local heating formula. | A warning can claim data loss without a changed bit. | Separate predicted risk from measured changes, and regression-test the distinction. |
| The heat glow, heated cell index and drawn pole have different coordinates. Switching uses instantaneous heat while the display smooths temperatures per frame. | The drawing can disagree with the event and vary with frame rate. | Use a shared spatial model, fixed time steps and one history for display and decisions. |
| A 900 × 520 canvas scales its small labels down with the viewport. Text and spectra are rebuilt every frame. | A phone sacrifices readability and idle work consumes resources. | Separate live drawing from accessible text, plots and parameter updates. |

## 3. Visitor experience

### The first minute

1. Open on a gold sphere in water under a fixed red probe. Ask **“Which colour of light makes these electrons move most?”** Show one wavelength slider, a sweep button and a clearly visible particle. Leave the answer unmarked in guided mode.
2. Drag towards green. The source, field arrow, charge separation, response meter and plot cursor move together. A short trace keeps the last few oscillations visible. Pause at any point and step through one cycle.
3. Pin the result. Change gold to silver without moving the probe. Overlay the original response as a dashed line and show how the response at the same wavelength changed.
4. Sweep again. Reveal the measured maxima and their difference. Offer **Why does the liquid look different?** and **Try a rod** as the next experiments. Allow free exploration at every step.

### Layout and controls

- **Desktop** — Large central sample or head view. Put the source and sample controls beside it. Place the linked plot directly underneath with a persistent cursor and a short sentence interpreting the current result. Put secondary settings behind labelled disclosure controls.
- **Phone** — Stack the scene, primary slider, measurement and plot before secondary controls. Use independent responsive plots with fewer ticks at small widths. Provide buttons and number inputs for drag operations. Keep the value and its control visible together.
- **Explorer** — Use everyday questions, named samples and a small number of controls. **Advanced** exposes units, equations, material data, validity limits, axes, phase, model choices and export. Switching levels keeps the same state and results.
- **Shared tools** — Pause, step, reset experiment, pin reference, swap samples, show differences and expand to full screen. Retain an in-page expanded view if the Fullscreen API is unavailable. Returning to an experiment restores its inputs. Changing a preset is explicit about what it resets.
- **Visual language** — Use gold for the active trace, a dashed neutral reference, labelled positive and negative charges, and distinct symbols for magnetic states. Give field and temperature maps numerical or relative legends. Lock scales while comparing. Label slowed time, exaggerated displacement, invisible wavelengths and schematic geometry.

## 4. Work packages and acceptance checks

### Foundation · Preserve the current experience (2–3 days)

- [ ] Capture the two views and inputs for each preset, plus the two inconsistencies in section 2. Save reproducible inputs and observed outputs separately from expected scientific results. Record current loading and interaction timings.
- [ ] Introduce the isolated Astro page and browser entry described in section 5. Port the two existing views with a single state owner. Separate calculation, ticking and drawing before changing equations. Add tests for input bounds, reset and switching views.
- [ ] Make warnings truthful immediately. Call the current spectrum illustrative extinction, describe the colour as approximate, suppress the misleading fallback name and distinguish a heat warning from observed corruption. Retain a plain-language educational disclaimer.
- [ ] Establish keyboard-accessible controls, reduced motion, a pause control for both views and a reproducible test runner. Keep the replacement out of the public navigation until milestone A passes.

**Accept when** both views still work with every existing control, the original demo remains reachable, and the model can be evaluated without a DOM or canvas. The known incorrect labels are recorded as regressions to prevent.

### 1 · Find a resonance (3–5 days)

- [ ] Add an independent 350–1100 nm source with keyboard increments, numeric entry, drag cursor, sweep, stop, restart and optional snap to measured peak. Identify ultraviolet and near-infrared regions. Do not colour invisible light as if it were visible.
- [ ] Start with a labelled driven, damped oscillator for each active axis. Use a complex response proportional to `1 / (ω₀² − ω² − iγω)` under the `exp(−iωt)` convention. Derive amplitude and phase from it. Explain the sign of electron displacement relative to the dipole. Keep the animation slow and preserve phase.
- [ ] Project the driving field onto the long and short axes of a rod. Show field direction, moving surface charges and an illustrative dipole field. Plot the response being animated with a labelled relative scale. Keep the existing white-light sample separate from the single-wavelength probe.
- [ ] Add one reference snapshot, a fixed vertical scale, current and reference values at the cursor, and a reset. Complete the first-minute exercise above.

**Accept when** a stationary probe can fall off resonance after a material change, sweeping finds the maximum within one sample step, and stopping leaves the cursor where it stopped. For the oscillator, phase passes through 90° at the natural frequency. Rotating polarisation through 90° exchanges the rod modes while a sphere is invariant. The maximum displacement need not occur at the maximum extinction.

### 2 · Explain where the light goes (6–10 days)

- [ ] Build the material-data pipeline in section 6. Start with gold and silver spheres in a transparent, non-absorbing host. Specify vacuum wavelength, particle diameter, medium index and the sign convention for the optical constants.
- [ ] Implement a small-particle dipole limit as a check and a Mie solution for spheres. Compute wavelength-dependent extinction, scattering and absorption cross-sections. Use the computed response for the optical readouts. Identify any remaining illustrative animation separately.
- [ ] For small elongated particles, use the quasistatic ellipsoid model with axis-specific depolarisation factors. Define length and width explicitly. Offer constant-volume stretching so a shape comparison can hold the amount of metal fixed. Flag unsupported sizes and shapes instead of silently extrapolating.
- [ ] Implement transmission using `T(λ) = exp(−N Cext(λ) L)` for dilute independent particles, with number density, cross-section and path length in consistent units. Integrate transmitted daylight against CIE colour-matching functions, normalise to the blank, convert XYZ to sRGB and disclose clipping. Offer a colour swatch and a conservative descriptive name.
- [ ] Show incident, removed and transmitted spectra. Compare a backlit sample with a dark-field view based on scattered light, labelling the assumed collection geometry. Distinguish an immobilised glass sample from a suspension.

**Accept when** the independent checks in section 7 pass. A blank transmits the illuminant, doubling the path doubles optical density, and tuning the probe alone leaves the daylight cuvette unchanged. The default gold and silver samples have independently checked, distinguishable colours and descriptions. Preset names follow the calculated appearance.

### 3 · Bring two particles together (4–7 days)

- [ ] Display two equal spheres. Allow drag or numeric gap entry, polarisation parallel or perpendicular to the pair, and a return to isolated particles. Measure surface gap in nanometres. Pin an isolated reference.
- [ ] Solve the mutual dipole response self-consistently within a documented validity range. Plot the pair response alongside the reference. Show a spatial map of relative intensity `|E/E₀|²` outside the metal with a shared legend, a probe point and a clear indication of clipped values.
- [ ] Reject overlap and unsupported close gaps. Determine the minimum defensible gap from comparison data. Explain why multipoles and eventually nonlocal or tunnelling effects make simple dipoles unreliable at very small gaps.
- [ ] Add a separate aggregation illustration using documented mixtures of isolated and paired spectra. Let the visitor vary the paired fraction while holding the total particle count fixed. Explain what a disordered cluster would add.

**Accept when** increasing separation approaches the two-isolated-particle result, swapping identical spheres changes nothing, and longitudinal excitation shows the expected red shift for the reference pair. Rotation changes the field pattern. The aggregation display identifies its assumptions and never promises a particular colour for every sample.

### 4 · Build a virtual spectroscopy bench (4–7 days)

- [ ] Give the plot selectable quantities and units, cursor readouts, peak positions, peak shift and full width at half maximum where a peak is resolved. Report unresolved or overlapping peaks honestly. Use a coarse sweep while dragging and refine on release.
- [ ] Add concentration, path length and a bounded particle-size distribution. Average cross-sections using normalised number weights before computing transmission. Display the distribution and compare it with a single-size sample.
- [ ] Add an index-sensing exercise. Measure a reference, change only the surrounding index and estimate sensitivity as `Δλpeak / Δn`. Explain that a bulk-index change is an analogy for surface binding. Avoid claims about measured chemical concentrations.
- [ ] Extend the pinned reference to a small local notebook. Compare two saved runs side by side, restore one, remove entries, and download labelled CSV spectra and a versioned JSON configuration. Handle blocked storage with session-only snapshots. Keep typed recording messages out of saved state by default.

**Accept when** changing a live sample cannot mutate a saved sample, a zero-width distribution reproduces the single-size calculation, and exported data reproduces the plotted values. A visitor can identify an unknown gold or silver sample from a blind comparison and explain the evidence.

### 5 · From an antenna to a moving heat spot (6–10 days)

- [ ] Introduce a separate gold near-field transducer (NFT) view. Carry over the selected wavelength and resonance as a starting comparison. Explain the difference between a suspended rod and a fabricated antenna coupled to a waveguide and disk. Offer a reset to the 830 nm example.
- [ ] Use a documented, adjustable resonance centre, linewidth and peak transfer efficiency for the illustrative antenna. Vary laser wavelength, input power and head clearance. Plot the laser line on the transfer curve. Distinguish power deposited in the medium, losses in the antenna and remaining optical power. Never equate particle extinction with useful heating.
- [ ] Let visitors compare a diffraction-limited spot at a stated numerical aperture with the assumed near-field footprint at the same deposited power. State the width convention, such as full width at half maximum. Show the difference between optical width and the thermally affected region.
- [ ] Start with a normalised moving Gaussian heat source on a thin recording layer. Include lateral diffusion and cooling to a substrate. Define the layer thickness, heat capacity, diffusivity, boundary conditions and speed in physical units. Derive the time step from the stability limit of the method and check convergence. Use a moving source in material coordinates or moving medium in head coordinates, once only.
- [ ] Draw aligned side and top views with a common distance scale along the track. Mark the antenna, downstream pole, moving grains and one tracked grain's temperature over time. Plot matched and detuned passes together. Show the time spent in the selected material's writable range.

**Accept when** identical incident power at different detunings produces different deposited power and heat histories. The power fractions remain nonnegative and sum to one. A cold start with no power stays at ambient, a hot region cools after switch-off, and symmetric inputs give symmetric cross-track heating. The plotted grain and displayed hotspot use the same samples as the solver.

### 6 · Write a message and read it back (7–12 days)

- [ ] Define a reproducible disk with three patterned tracks, a seed, bit pitch, track spacing and multiple grains per bit. Give grains a bounded distribution of switching properties. Keep the initial magnetisation for comparison, including neighbouring data.
- [ ] Derive a write window from the local temperature history and write field. Show coercivity dropping as temperature rises. Above the Curie point, ordered magnetisation is lost. Model the field-biased recovery of magnetisation during cooling and its eventual lock-in. Document the simplified switching rule and the source of any probabilities. Mark illustrative material parameters, including the existing 450 °C example.
- [ ] Add a pole timing offset, field strength, speed, track spacing and a heat-off comparison on the same high-coercivity medium. For a separate conventional recording example, use an explicitly different material and bit spacing. Compare the assumptions alongside the result.
- [ ] Encode a short message as UTF-8, show bytes and bits in a declared order, drive the pole from the target pattern and read the cooled track independently by majority vote. Define ties as unreadable. Display sent versus recovered text, mark differing or unreadable positions and show raw bytes when decoding fails. Keep auto and manual patterns available.
- [ ] Show target errors divided by attempted bits, separate unreadable counts, and changed neighbouring bits divided by inspected neighbouring bits. Count each bit once after cooling. Distinguish grains disturbed from bits lost. The risk indicator may warn before readback, but the measured counter must wait.
- [ ] Add pause, one-step, slow motion, replay from identical initial conditions and reset. Record seed, model version, controls and timed changes for the current run. Changing geometry starts a fresh run with explicit feedback.

**Accept when** a documented clean case writes and reads the 40 bits of HELLO with zero errors and no changed neighbours. A cold case fails to overwrite a deliberately different initial pattern. A high-power case can recover the target message while changing neighbouring data. Show the original and recovered neighbours as proof. A repeated run gives the same bit outcomes at different display frame rates. Presets must exercise the model without forcing a result.

### 7 · Connect the story and polish the instruments (4–7 days)

- [ ] Link the exercises in section 8. Each has a starting configuration, a prediction, a measurable goal, a hint, an explanation and a reset. Include “continue with my settings” and “load example” wherever the next step needs a different model.
- [ ] Add explanatory diagrams and expandable derivations. Define localised surface plasmon resonance (LSPR), heat-assisted magnetic recording (HAMR), FePt, coercivity and the Curie point at first use. Keep plain-language explanations visible without opening the maths.
- [ ] Improve the particle lighting, cuvette, glass, field contours and cutaway recording head. Prototype WebGL for the field map and 3D particle view. Keep it only if it improves clarity or measured performance. Preserve the 2D view, numerical summaries and interaction when GPU support is absent or lost.
- [ ] Update the project description, stack, screenshots, links and educational disclaimer to match delivered features. Draft a companion article that walks through the ruby glass and HELLO experiments. Keep publication separate from development.
- [ ] Run the release checks below and collect feedback from a first-time visitor and a technically experienced reader. Record confusing moments and address the ones that prevent completion.

**Accept when** a new visitor can find a resonance and explain what changed without instructions from the developer. A technical reader can identify the source, units, assumptions and limitations behind the final measurement. A full guided run works with keyboard controls and reduced motion.

## 5. Proposed implementation in this repository

Use Astro's existing static build and TypeScript support. Keep each model callable from tests without a browser. Start with native controls, Canvas 2D for moving scenes and SVG or HTML for responsive axes, legends and annotations. Avoid loading the lab on the home or project listing pages.

```text
src/pages/experiments/plasmonics.astro     Standalone page, scoped styles, browser entry
src/labs/plasmonics/
  main.ts                                Initialise, bind inputs, dispose views
  state/                                 Inputs, actions, snapshots, versions, replay
  physics/optics/                        Material tables, sphere, ellipsoid, pair
  physics/colour/                        Transmission, observer, XYZ and sRGB
  physics/recording/                     Antenna, heat, grains, pole, readback
  views/                                 Particle, cuvette, plot, field, head, tracks
  controls/                              Accessible controls and text equivalents
  lessons/                               Presets, questions, success checks, hints
  data/                                  Approved numerical tables and provenance
  workers/                               Heavy calculations if profiling warrants
tests/plasmonics/                         Reference cases, model tests, browser flows
docs/labs/                                This plan, model notes, validation evidence
```

**Migration** — Develop the replacement on a branch, leaving the current HTML intact. At milestone A, set the project MDX `demoUrl` to `/experiments/plasmonics/` and replace the old standalone file with a small compatibility page that uses `location.replace`, preserves query and fragment, and includes an ordinary link for visitors without JavaScript. Verify both paths from the built static site. Keep the old implementation recoverable in version control before replacing it. The current working tree has untracked files, so confirm that a baseline has actually been saved first. Roll back the page, its assets and the project link together if the release fails.

### State and calculation boundaries

| Boundary | Inputs and outputs | Rule |
| --- | --- | --- |
| Sample → optical solver | Geometry, metal, host, orientation, wavelength grid → complex response and cross-sections by wavelength | Include units, model version and validity messages. Keep the probe separate from the grid. |
| Spectrum → observation | Cross-sections, concentration, path, illuminant → transmission, colour, scattering and peak metrics | Distinguish one oriented particle from a randomly oriented suspension. |
| Optical bench → antenna | Chosen resonance and laser wavelength → editable antenna scenario | Copy a snapshot. Show what transferred and which antenna assumptions were introduced. |
| Antenna → heat | Power fractions, spot widths and position → deposited power density | Integrate the source over area to check deposited watts. |
| Heat → recording | Grain temperature history, pole field, time and seed → ordered states, transitions and readback | Rendering only observes results. It cannot change the disk. |
| Run → notebook | Versioned inputs, seed, source identifiers and optional results → immutable entry | Reject incompatible versions clearly. Never silently reinterpret saved values. |

Use SI units internally and explicit conversions at the UI boundary. Distinguish kelvin from degrees Celsius and vacuum wavelength from wavelength in the host. Cache spectra by physical inputs. Moving a probe should sample the cached curve. Compute new text only on changed measurements. Run thermal and magnetic updates on a fixed simulation clock with a separate animation clock. Pause hidden tabs and avoid a large catch-up when returning. If work moves to a worker, tag requests and discard stale responses.

## 6. Scientific sources and limits

Before incorporating numerical tables, record the source edition, original units, supported wavelength range, redistribution terms, attribution, checksum, conversion script and interpolation policy. Use local, versioned data. If a table cannot be redistributed, choose a permitted alternative or retain an explicitly illustrative mode. A publication citation alone does not grant reuse rights.

| Topic | Starting reference | What to verify during development |
| --- | --- | --- |
| Gold and silver | [Johnson and Christy, Optical Constants of the Noble Metals](https://doi.org/10.1103/PhysRevB.6.4370) and [Polyanskiy, refractiveindex.info database](https://doi.org/10.1038/s41597-023-02898-2) | Select the precise Au and Ag datasets, check range and terms, and document limitations of bulk constants for small particles. |
| Shape and surroundings | [Kelly et al., The Optical Properties of Metal Nanoparticles](https://doi.org/10.1021/jp026731y) and [miepython documentation](https://miepython.readthedocs.io/en/latest/) | Compare against independent sphere calculations with matching host, wavelength and complex-index conventions. Establish ellipsoid limits. |
| Perceived colour | [CIE 1931 2° observer](https://cie.co.at/datatable/cie-1931-colour-matching-functions-2-degree-observer) and [CIE standard illuminant D65](https://cie.co.at/datatable/cie-standard-illuminant-d65) | Verify observer, daylight normalisation, visible sampling, conversion and terms for each dataset. |
| Pair interaction | [Jain et al., plasmon ruler equation](https://doi.org/10.1021/nl071008a) | Match the specific geometry and polarisation before comparing gap-dependent shifts. |
| Recording head | [Challener et al., Heat-assisted magnetic recording by a near-field transducer](https://doi.org/10.1038/nphoton.2009.26) | Distinguish a published device from the illustrative antenna and thermal model. Source a separate FePt parameter set before making quantitative magnetic claims. |

Give each view a short **How this is calculated** disclosure. Distinguish a result checked against reference data, a simplified physical model and a schematic drawing. Provide the assumptions even when the result looks realistic. Retain a visible one-line disclaimer throughout, for example “Educational simulation with simplified models. Unsuitable for optical or recording-head design.”

## 7. Verification and release gates

Add a dedicated model-test command to [package.json](../../package.json) and the existing [Node 24 CI workflow](../../.github/workflows/ci.yml). Follow the arcade tests' Node convention with `node --test tests/plasmonics/*.test.ts`. Keep the existing arcade suite running and keep reference generation separate from runtime dependencies. Introduce browser automation for the core journeys when the replacement page exists. The current project already provides `npm run check` and `npm run build`. The lab-specific commands below are proposed.

### Numerical evidence

For each reference case, save inputs, units, expected values from an independent calculation, source or tool version, numeric tolerance and observed deviation. Keep previous versions when a model changes. The following are **initial engineering targets** for implementation agreement. They do not establish experimental accuracy.

| Check | Proposed pass condition |
| --- | --- |
| Sphere cross-sections | Compare Au and Ag at 20, 60 and 100 nm diameter in air and water at 405, 532, 650 and 830 nm. Agree within 1% of independent Mie results away from zero. Specify an absolute floor for near-zero values. Check nonnegative absorption and scattering and `Cext ≈ Cabs + Csca`. |
| Resonance and geometry | Compare peak positions on the same wavelength grid within one sample. A spherical ellipsoid converges to the small-sphere result in the overlapping validity range. Flag endpoint maxima as potentially out of range. |
| Colour | A blank gives neutral daylight white. Check a neutral attenuator and two coloured transmission spectra against an independent colour calculation, targeting ΔE00 below 2 before display clipping. Check text labels separately. |
| Thermal solver | Compare peak temperature rise and time in the writable window after halving space and time steps with a stable scheme. Target under 5% change for a specified nonzero reference case. Check energy input, cooling and zero-source limits independently. |
| Recording | Repeat fixed seeds at 30, 60 and 120 Hz display rates. Expect identical cooled bits and counters. Cover zero writes, all-zero and alternating patterns, HELLO, a multibyte character, a tie and an already matching cold bit. |
| Regression | Revisit the original colour presets and the 63 mW case. A model change can alter temperatures. The invariant is that reported data loss requires observed changes. |

### Before each milestone ships

- [ ] Run `npm run check`, proposed `npm run test:plasmonics` and `npm run build` under the CI version of Node. Run proposed `npm run test:plasmonics:e2e` against the static build. Verify project card → project page → demo, old bookmarks, reload and back navigation.
- [ ] Test desktop Chromium, Firefox and WebKit, then a real touch device. At 360, 768 and 1440 CSS pixels and 200% zoom, check clipping, legend overlap, touch targets, focus order, usable sliders, pause and full-screen exit. Keep controls operable without colour or drag.
- [ ] Provide a text summary and accessible data table for each essential plot. Announce completed measurements, avoiding announcements on every frame. Respect reduced motion with a still initial scene and manual stepping.
- [ ] Record hardware and browser with measurements. Aim for 60 fps on a typical laptop, 30 fps on a mid-range phone and a visible response within 100 ms of a slider change. Use a lower-resolution preview during expensive calculations and label it until the final result arrives. Check idle and background CPU use.
- [ ] Exercise slow devices, rapid tab switching, invalid saved entries, unavailable storage, missing data and lost graphics contexts. A failed optional feature must leave a usable experiment or a clear recovery action.
- [ ] Record the tested build, screenshots, failed cases, accepted limitations and rollback point. Keep the project page accurate for the release that actually shipped.

## 8. Guided experiment scripts

| Question | Visitor action | Evidence and explanation |
| --- | --- | --- |
| Which light moves the electrons most? | Sweep a gold sphere, pin it and switch to silver. | Mark each maximum and compare responses at one fixed wavelength. |
| Why does gold look red? | Hold the sample fixed and compare daylight before and after the cuvette. Then double the path length. | Identify the depleted wavelengths and the change in optical density. Explain scattering as well as absorption. |
| Can we hide a resonance from our eyes? | Stretch a small gold particle and rotate the polarisation. | Move a mode beyond visible red and recover the other mode by rotating the field. |
| What happens between two particles? | Reduce the gap while keeping the source and display scale fixed, then rotate the field. | Compare the gap intensity and peak shift to the isolated reference. |
| Can light detect a change in the surroundings? | Save a reference, change the index without changing the particle and estimate the shift. | Show the measured sensitivity and whether the shift is resolvable at the selected sampling step. |
| How can a laser heat such a small region? | Compare broad and localised heating, detune the antenna and restore it at fixed laser power. | Compare deposited power, spot width and the temperature history of one grain. |
| Can you save HELLO without damaging its neighbours? | Start cold, tune the head and replay at higher power. | Require exact target readback and zero changed neighbours. Explain why successful decoding alone is insufficient. |

## 9. Extensions after the core experiments

| Extension | Prerequisite | Completion test |
| --- | --- | --- |
| Gold nanoshells | Validated sphere solver and optical tables for the core | Compare with an independent coated-sphere solution. Recover the solid-sphere limit and show a tunable shell resonance. |
| Surface sensing | Validated coated sphere and index exercise | Compare a thin dielectric coating with a bulk-index change. State assumptions about coverage and thickness. |
| Richer aggregation | Pair benchmarks and an independent cluster solver or approved reference spectra | Compare distributions of orientations and gaps with the two-particle illustration. Identify the domain of agreement. |
| More realistic dark-field microscopy | Angular scattering model and collection aperture | Changing the collection angle changes measured scattering while leaving the sample's extinction fixed. |
| Higher-fidelity recording | Sourced material and head parameters and a validated thermal baseline | Compare field timing and error distributions across multiple seeds with a published benchmark. Report uncertainty and remaining simplifications. |

## 10. First implementation sequence

Work through these as separate reviewable changes. Stop after each one with a runnable build and recorded evidence.

1. **Baseline and tests** — Capture the presets, register the colour and warning regressions, preserve the original file and add the model test command.
2. **Extract the existing views** — Move state, calculations and drawing behind the new page. Confirm both modes still work and fix the misleading labels.
3. **Build the resonance experiment** — Implement independent wavelength and oscillator response with numerical tests first. Add the source, plot cursor, sweep and pause.
4. **Make the comparison meaningful** — Add polarisation, an immutable reference, the first guided question and accessible measurement text.
5. **Release milestone A** — Complete the device and navigation checks, update the project description and switch the entry point with the compatibility page in the same change.
6. **Start the next scientific check** — Generate the independent Au and Ag sphere references before implementing the production solver. Use the results to refine the scope and estimate for milestone B.
