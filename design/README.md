# Design

- `screens/`: every screen as an image. `desktop-` is 1280px wide, `phone-` is 390px. `-dark` is the dark theme. `investments-editing` shows the invest plan being edited, which was called AutoInvest then.
- `system/`: the design system. Start with `system/README.md`, then `system/tokens.json`. Each folder in `system/components/` has a guide and a web preview.

The previews are plain HTML and need the values from `tokens.json` as CSS variables, so they look unstyled if opened directly. Use them to read structure and states, and build the real components in React Native.

If a screen and the design system disagree, follow the design system. The screens and some examples contain real portfolio numbers, so keep this folder out of public repositories.
