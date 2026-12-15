// 01 Model (hero): the live classifier (hero-field.js) — waits for the loader, then trains.
import { startField } from './hero-field.js';
export default function init(ctx) {
  if (!ctx.section) return;
  startField(ctx);
}
