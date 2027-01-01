import { loadAssets } from "./assets";
import type { Street } from "./street";

/** Builds the live scene on a canvas in small steps, so the page can paint, scroll and answer clicks in between. Gives null when it can't run or is no longer wanted. */
export async function startStreet(canvas: HTMLCanvasElement, gone: () => boolean): Promise<Street | null> {
  // Hidden tabs draw no frames, so don't wait for one.
  const rest = () => new Promise<void>((next, stop) => {
    const go = () => {
      clearTimeout(timer);
      if (gone()) stop(new Error("Left the page"));
      else next();
    };
    const timer = setTimeout(go, 120);
    requestAnimationFrame(() => setTimeout(go));
  });
  let street: Street | null = null;
  try {
    await rest();
    const [{ buildStreet }, assets] = await Promise.all([import("./street"), loadAssets()]);
    await rest();
    street = await buildStreet(canvas, assets, rest);
    await street.ready();
    await rest();
    return street;
  } catch {
    street?.dispose();
    return null;
  }
}
