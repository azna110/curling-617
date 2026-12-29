// Keyboard and mouse: aim with the pointer, hold to charge the weight,
// release to deliver, hold again (or mash) to sweep, Q/E for the turn.
import { VIEW, clamp } from './config.js';

export class RinkInput {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.pointer = { x: VIEW.width * 0.72, y: VIEW.height * 0.55, down: false };
    this.keys = new Set();
    this.bind();
  }

  toCanvas(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width * VIEW.width, 0, VIEW.width),
      y: clamp((event.clientY - rect.top) / rect.height * VIEW.height, 0, VIEW.height),
    };
  }

  bind() {
    const h = this.handlers;
    this.canvas.addEventListener('pointermove', (e) => {
      const p = this.toCanvas(e);
      this.pointer.x = p.x; this.pointer.y = p.y;
      h.onAim(p.x, p.y);
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      const p = this.toCanvas(e);
      this.pointer.x = p.x; this.pointer.y = p.y; this.pointer.down = true;
      this.canvas.setPointerCapture(e.pointerId);
      h.onPress(p.x, p.y);
    });
    const release = (e) => {
      if (!this.pointer.down) return;
      this.pointer.down = false;
      const p = this.toCanvas(e);
      h.onRelease(p.x, p.y);
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.repeat) { this.keys.add(e.code); return; }
      this.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); h.onPress(this.pointer.x, this.pointer.y); }
      else if (e.code === 'KeyQ' || e.code === 'KeyA') h.onTurn(-1);
      else if (e.code === 'KeyE' || e.code === 'KeyD') h.onTurn(1);
      else if (e.code === 'Digit1') h.onCall('guard');
      else if (e.code === 'Digit2') h.onCall('draw');
      else if (e.code === 'Digit3') h.onCall('hit');
      else if (e.code === 'KeyF') h.onFastForward();
      else if (e.code === 'KeyM') h.onMute();
      else if (e.code === 'KeyP' || e.code === 'Escape') h.onPause();
      else if (e.code === 'Enter') h.onConfirm();
      else if (e.code === 'ArrowUp') { e.preventDefault(); h.onNudgeAim(-1); }
      else if (e.code === 'ArrowDown') { e.preventDefault(); h.onNudgeAim(1); }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') h.onRelease(this.pointer.x, this.pointer.y);
    });
  }

  get sweeping() {
    return this.pointer.down || this.keys.has('Space') || this.keys.has('KeyS');
  }
}
