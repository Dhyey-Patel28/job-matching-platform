import cloudOne from "./cloud-1.webp";
import cloudTwo from "./cloud-2.webp";

/** Ready-made pieces of the scene, made by scripts/bake-film.mjs. */
export type Assets = { people: Response; clouds: HTMLImageElement[] };

export async function loadAssets(): Promise<Assets> {
  const picture = async (src: string) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  const [people, ...clouds] = await Promise.all([fetch(new URL("./people.bin", import.meta.url)), picture(cloudOne.src), picture(cloudTwo.src)]);
  return { people, clouds };
}
