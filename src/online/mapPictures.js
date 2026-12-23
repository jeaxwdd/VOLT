// What every map looks like: small pictures taken in the game, shown where a map is chosen.
// A map without a picture still works, it only shows its name.
const files = import.meta.glob('../assets/maps/*.webp', { eager: true, query: '?inline', import: 'default' });
const named = (list) => Object.fromEntries(Object.entries(list).map(([path, url]) => [path.split('/').pop().slice(0, -5), url]));
export const mapPicture = named(files);
// The arenas of the drills
export const arenaPicture = named(import.meta.glob('../assets/arenas/*.webp', { eager: true, query: '?inline', import: 'default' }));

// For the boards, unpacked before they are needed so that drawing one never waits
const images = {};
export function loadPictures() {
  for (const id in mapPicture) if (!images[id]) {
    const image = images[id] = new Image();
    image.src = mapPicture[id];
    image.decode().then(() => { image.ready = true; }, () => {});
  }
}
export const mapImage = (id) => (images[id]?.ready ? images[id] : null);
