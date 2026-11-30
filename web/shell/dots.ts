import type { WorldDesc } from '../worlds/world';
import './shell.css';

export class Dots {
  private readonly el: HTMLDivElement;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(root: HTMLElement) {
    this.el = root.ownerDocument.createElement('div');
    this.el.id = 'skindots';
    this.el.className = 'skindots';
    this.el.setAttribute('aria-hidden', 'true');
    root.append(this.el);
  }

  show(worlds: readonly WorldDesc[], current: string): void {
    const visible = worlds.filter((world) => world.inSwipe);
    visible.forEach((world, index) => {
      const dot = this.el.children.item(index)
        ?? this.el.appendChild(this.el.ownerDocument.createElement('i'));
      dot.classList.toggle('on', world.name === current);
    });
    while (this.el.children.length > visible.length) this.el.lastElementChild?.remove();
    this.el.classList.add('show');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.el.classList.remove('show'), 1500);
  }
}
