import { coverPath, type DrawOptions, type LoadedImage, type Xf } from './render';
import { boxRatio, darkness, distance, pixels, type Feature } from './tactics';

// The saved adventure only carries a generation ID. Keep the actual terrain local,
// outside state broadcasts, undo history and adventure exports.
type RecordImage = { id: string; updated: number; image: Blob };
let database: Promise<IDBDatabase> | undefined;
function storage() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('sg-map-exploration', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('terrain');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function read(key: string) {
  const db = await storage();
  return new Promise<RecordImage | undefined>((resolve, reject) => {
    const req = db.transaction('terrain').objectStore('terrain').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function write(key: string, value: RecordImage) {
  const db = await storage();
  const store = db.transaction('terrain', 'readwrite').objectStore('terrain');
  const req = store.get(key);
  // A slow encoder in a second window must not undo a later reset.
  req.onsuccess = () => {
    if (!req.result || req.result.updated <= value.updated) store.put(value, key);
  };
}

function surface(img: LoadedImage) {
  const el = document.createElement('canvas');
  const scale = Math.min(1, 1536 / Math.max(img.w, img.h));
  el.width = Math.max(1, Math.round(img.w * scale));
  el.height = Math.max(1, Math.round(img.h * scale));
  return el.getContext('2d')!;
}

export type SightMask = (ctx: CanvasRenderingContext2D) => void;

export class Exploration {
  private terrain: CanvasRenderingContext2D;
  private mask: CanvasRenderingContext2D;
  private frame: CanvasRenderingContext2D;
  private last = '';
  private surroundings = '';
  private ready = false;
  private dirty = false;
  private timer?: ReturnType<typeof setTimeout>;
  private disposed = false;
  private updated = 0;

  constructor(private key: string, private id: string, private img: LoadedImage, redraw: () => void) {
    this.terrain = surface(img);
    this.mask = surface(img);
    this.frame = surface(img);
    void read(key).then(async saved => {
      if (saved?.id !== id || this.disposed) return;
      const pic = await createImageBitmap(saved.image);
      // A token may have moved while the previous snapshot was loading.
      this.terrain.save();
      this.terrain.globalCompositeOperation = 'destination-over';
      this.terrain.drawImage(pic, 0, 0, this.terrain.canvas.width, this.terrain.canvas.height);
      this.terrain.restore();
      pic.close();
    }).catch(console.warn).finally(() => {
      this.ready = true;
      if (this.dirty) this.schedule();
      if (!this.disposed) redraw();
    });
  }

  private schedule() {
    if (!this.ready || this.timer) return;
    if (this.disposed) return this.flush();
    this.timer = setTimeout(() => this.flush(), 450);
  }

  private flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.dirty || !this.ready) return;
    this.dirty = false;
    const { key, id, updated } = this;
    this.terrain.canvas.toBlob(image => {
      if (image) void write(key, { id, updated, image }).catch(console.warn);
    }, 'image/webp', .88);
  }

  dispose() {
    this.disposed = true;
    this.flush();
  }

  // Capture only the base map and opaque roofs, never tokens, labels or live effects.
  private capture(covers: NonNullable<DrawOptions['covers']>) {
    const c = this.frame, img = this.img;
    const { width, height } = c.canvas;
    c.clearRect(0, 0, width, height);
    c.save();
    c.scale(width / img.w, height / img.h);
    c.drawImage(img.el, 0, 0, img.w, img.h);
    for (const cv of covers) {
      c.save();
      c.clip(coverPath(cv.area, img));
      c.drawImage(cv.img.el, 0, 0, img.w, img.h);
      c.restore();
    }
    c.restore();
    c.save();
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(this.mask.canvas, 0, 0);
    c.restore();
    // Apply the tint at the bounded storage resolution, not on every zoom frame.
    this.terrain.save();
    this.terrain.filter = 'grayscale(1) brightness(.46)';
    this.terrain.drawImage(c.canvas, 0, 0);
    this.terrain.restore();
  }

  paint(target: CanvasRenderingContext2D, xf: Xf, fillSight: SightMask, signature: string,
    surroundings: string, fog: HTMLCanvasElement, covers: DrawOptions['covers'], features: Feature[]) {
    const img = this.img;
    const c = this.mask, { width, height } = c.canvas;
    // Do not sample interiors while the roof image is loading. Geometry is
    // stored in map coordinates so panning or resizing never reveals new land.
    if (covers && (this.last !== signature || this.surroundings !== surroundings)) {
      if (this.last && this.surroundings === surroundings && img.el instanceof HTMLVideoElement) {
        // Freeze the outgoing view at the transition, without polling the video.
        this.capture(covers);
      }
      this.last = signature;
      this.surroundings = surroundings;
      c.clearRect(0, 0, width, height);
      c.save();
      c.scale(width / img.w, height / img.h);
      c.save();
      c.translate(-xf.ox / xf.s, -xf.oy / xf.s);
      c.scale(1 / xf.s, 1 / xf.s);
      fillSight(c);
      c.restore();
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(fog, 0, 0, img.w, img.h);
      for (const f of features) {
        if (!darkness(f)) continue;
        const { a, b } = pixels(f, img), r = distance(a, b), ratio = boxRatio(f);
        c.beginPath();
        if (ratio) c.rect(a.x-r, a.y-r*ratio, r*2, r*2*ratio);
        else c.arc(a.x, a.y, r, 0, Math.PI*2);
        c.fill();
      }
      c.restore();
      this.capture(covers);
      this.updated = Date.now();
      this.dirty = true;
      this.schedule();
    }
    target.drawImage(this.terrain.canvas, xf.ox, xf.oy, img.w * xf.s, img.h * xf.s);
  }
}
