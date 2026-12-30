import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Subscription, timeout } from 'rxjs';
import { AuthService, ServerSession } from '../../auth/auth.service';

@Injectable({providedIn: 'root'})
export class EmployerTicketCountService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private request?: Subscription;
  private readonly result = signal<{session: ServerSession; count: number} | null>(null);
  readonly count = computed(() => {
    const current = this.result();
    return current && current.session === this.auth.serverSession() ? current.count : null;
  });

  clear(): void {
    this.request?.unsubscribe();
    this.result.set(null);
  }

  refresh(): void {
    this.clear();
    const session = this.auth.serverSession();
    if (session?.role_id !== 2) return;
    this.request = this.http.get<{answeredCount: number}>('/api/employer/tickets/answered-count')
      .pipe(timeout(12000)).subscribe({
        next: value => this.accept(session, value?.answeredCount),
        error: () => this.clear()
      });
  }

  accept(session: ServerSession | null, count: number): void {
    if (session?.role_id !== 2 || session !== this.auth.serverSession()) return;
    this.clear();
    if (Number.isSafeInteger(count) && count >= 0) this.result.set({session, count});
  }
}
