# Lantern Loops

A calm tile puzzle, made for [Tinkerbin](https://tinkerbin.co.uk).

Every tile holds a piece of lantern string. Tap a tile to turn it. When every string is joined up, with no loose ends, the whole night market lights up.

- **Play:** endless generated boards that grow from 4×4 to 10×10. Your progress is saved.
- **Daily Loop:** the same 8×8 board for everyone today, with a day streak.
- No timer and no way to lose. Strings glow as they join, so you can feel your way to the answer.
- The end card shows your taps against the fewest possible, with up to three stars.

Play it at **https://plan2pixel.github.io/lantern-loops/**

Works in a sandboxed iframe, on phones and in the 16:9 Tinkerbin player. Progress in `localStorage`, sound after the first tap with a mute button, and pause with ❚❚, P or Esc.

```bash
npm install
npm run dev
npm run build
```

Vite and TypeScript with no runtime libraries. MIT licence.
