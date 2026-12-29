import { Component, input } from '@angular/core';

@Component({
  selector: 'app-content-skeleton',
  standalone: true,
  host: {
    role: 'status',
    'aria-busy': 'true',
    '[attr.data-shape]': 'shape()'
  },
  template: `
    <span class="sr-only">{{ label() }}</span>
    <span class="placeholders" aria-hidden="true">
      @for (row of rows; track row) {
        <span class="line"><i></i><i></i><i></i><i></i></span>
      }
    </span>
  `,
  styles: `
    /* Contain the absolutely positioned screen-reader label inside the scrollable cell. */
    :host { position: relative; display: block; width: 100%; min-width: 0; max-width: 100%; }
    .sr-only { inset-block-start: 0; inset-inline-start: 0; }
    .placeholders { display: grid; gap: .75rem; padding: .5rem 0; }
    .line { display: grid; grid-template-columns: 2fr 3fr 2fr 1fr; gap: 5%; align-items: center; }
    i {
      display: block;
      height: 1rem;
      border-radius: .5rem;
      background: rgb(var(--color-muted-foreground, 100 116 139) / .2);
      animation: pulse 1.6s ease-in-out infinite;
    }
    :host-context(.dark) i { background: rgb(148 163 184 / .3); }
    @keyframes pulse { 50% { opacity: .5; } }
    :host([data-shape="detail"]) .line,
    :host([data-shape="form"]) .line { grid-template-columns: 1fr 2fr; }
    :host([data-shape="form"]) i:nth-child(2) { height: 2.75rem; }
    :host([data-shape="detail"]) i:nth-child(2) { height: 1.75rem; }
    :host([data-shape="detail"]) i:nth-child(n+3),
    :host([data-shape="form"]) i:nth-child(n+3),
    :host([data-shape="inline"]) i:nth-child(n+2),
    :host([data-shape="inline"]) .line:nth-child(n+2) { display: none; }
    :host([data-shape="inline"]) .placeholders { padding: .25rem 0; }
    :host([data-shape="inline"]) .line { grid-template-columns: minmax(0, 12rem); }
    :host([data-shape="inline"]) i { height: 1.5rem; }
    :host([data-shape="table"]) .line { min-height: 2.25rem; }
    :host([data-shape="cards"]) .line {
      grid-template-columns: 1fr 1fr;
      padding: 1rem;
      border: 1px solid rgb(var(--color-border));
      border-radius: 1rem;
      gap: 1.25rem;
    }
    :host([data-shape="cards"]) .line:nth-child(n+4) { display: none; }
    @media (min-width: 1024px) {
      :host([data-shape="cards"]) .line {
        grid-template-columns: 2fr 3fr 2fr 1fr;
        padding: 1rem 0;
        border: 0;
      }
    }
    @media (max-width: 640px) {
      :host([data-shape="form"]) .line { grid-template-columns: 1fr; gap: .5rem; }
      :host([data-shape="form"]) i:first-child { width: 40%; }
    }
    @media (prefers-reduced-motion: reduce) { i { animation: none; } }
  `
})
export class ContentSkeletonComponent {
  readonly shape = input<'table' | 'cards' | 'form' | 'detail' | 'inline'>('table');
  readonly label = input('در حال دریافت اطلاعات');
  readonly rows = [1, 2, 3, 4, 5, 6];
}
