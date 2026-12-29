import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timeout } from 'rxjs';

type Phase = 'ready' | 'busy' | 'failed';

// A page response contains several independent metrics. Replace only the selected metric.
export class ReportRequests<T> {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pending = new Map<string, Subscription>();
  private readonly phases = signal<Record<string, Phase>>({});
  readonly report = signal<T | null>(null);
  readonly error = signal('');

  constructor(private readonly url: string, private readonly failure: string) {}

  phase(key: string): Phase {
    return this.phases()[key] ?? (this.report() ? 'ready' : this.error() ? 'failed' : 'busy');
  }

  load(params: Record<string, string | number>, key?: string, merge?: (old: T, next: T) => T): void {
    const id = this.report() && key ? key : '';
    this.pending.get(id)?.unsubscribe();
    this.error.set('');
    this.setPhase(id, 'busy');
    const request = this.http.get<T>(this.url, {params}).pipe(
      timeout(15000), takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: next => {
        const old = this.report();
        this.report.set(id && old && merge ? merge(old, next) : next);
        this.setPhase(id, 'ready');
      },
      error: () => {
        if (!id) this.error.set(this.failure);
        this.setPhase(id, 'failed');
        this.pending.delete(id);
      },
      complete: () => this.pending.delete(id)
    });
    if (!request.closed) this.pending.set(id, request);
  }

  private setPhase(id: string, phase: Phase): void {
    this.phases.update(states => ({...states, [id]: phase}));
  }
}

@Component({
  selector: 'report-panel',
  standalone: true,
  host: {'[attr.aria-busy]': 'phase() === "busy"'},
  template: `
    <div class="content" [class.concealed]="phase() !== 'ready'" [attr.inert]="phase() === 'ready' ? null : ''">
      <ng-content/>
    </div>
    @if (phase() === 'busy') {
      <div class="skeleton" role="status">
        <span class="sr-only">در حال دریافت گزارش</span>
        <div class="values"><i></i><i></i></div>
        <div class="plot"><i></i><i></i><i></i></div>
      </div>
    } @else if (phase() === 'failed') {
      <div class="failure" role="alert">
        <span>دریافت گزارش ناموفق بود.</span>
        <button type="button" class="text-primary underline" (click)="retry.emit()">تلاش دوباره</button>
      </div>
    }
  `,
  styles: [`
    :host { position:relative; display:block; min-width:0; }
    .content.concealed:not(:has(> *)) { min-height:22rem; }
    .content.concealed { visibility:hidden; }
    .skeleton, .failure { position:absolute; inset:0; display:flex; flex-direction:column; gap:1rem;
      padding:1rem 0; justify-content:center; }
    .values, .plot { display:flex; gap:.75rem; }
    .values { height:4rem; }
    .plot { align-items:end; justify-content:center; flex:1; }
    i { display:block; background:rgb(148 163 184 / .22); border-radius:.75rem; }
    .values i { flex:1; }
    .plot i { width:16%; height:55%; }
    .plot i:nth-child(2) { height:85%; }
    .plot i:last-child { height:65%; }
    .failure { align-items:center; color:rgb(var(--color-danger)); text-align:center; }
    @media (prefers-reduced-motion: no-preference) {
      .skeleton { animation: pulse 1.6s ease-in-out infinite alternate; }
      @keyframes pulse { from { opacity:.58; } to { opacity:1; } }
    }
  `]
})
export class ReportPanel {
  readonly phase = input.required<Phase>();
  readonly retry = output<void>();
}
