import './shell.css';

export class LockFrame {
  private readonly frame: HTMLDivElement;
  private readonly html: HTMLElement;
  private hotTimer?: ReturnType<typeof setTimeout>;
  private shakeTimer?: ReturnType<typeof setTimeout>;

  constructor(root: HTMLElement) {
    const doc = root.ownerDocument;
    this.html = doc.documentElement;
    this.frame = doc.createElement('div');
    this.frame.id = 'lockframe';
    this.frame.setAttribute('aria-hidden', 'true');
    root.append(this.frame);
  }

  setLocked(v: boolean): void {
    this.html.classList.toggle('locked', v);
  }

  hot(ms: number): void {
    this.frame.classList.add('hot');
    clearTimeout(this.hotTimer);
    this.hotTimer = setTimeout(() => this.frame.classList.remove('hot'), ms);
  }

  shake(dir: 1 | -1): void {
    this.html.style.setProperty('--shk', String(dir));
    this.html.classList.remove('lock-shake');
    void this.html.offsetWidth; // Restart the CSS animation on consecutive swipes.
    this.html.classList.add('lock-shake');
    clearTimeout(this.shakeTimer);
    this.shakeTimer = setTimeout(() => this.html.classList.remove('lock-shake'), 400);
  }
}
