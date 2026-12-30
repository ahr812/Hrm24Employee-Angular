import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, timeout } from 'rxjs';
import { FISH24_PERMISSION_CATALOG } from '../../../../core/fish24/permissions/fish24-permission-catalog';

export interface ServerRole { id: number; name: string; created_at: string | null; is_removed: boolean; permission_codes: number[]; }
export interface ServerRolePage { items: ServerRole[]; page: number; page_size: number; has_more: boolean; total: number; }

@Component({
  selector: 'app-internal-role-list', standalone: true, imports: [GridScrollDirective, ListTotalComponent, ContentSkeletonComponent, IconComponent], styleUrl:'../../../../shared/ui/data-list/server-list.css',
  template: `
    <main dir="rtl" class="list-page">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div class="page-heading"><div class="heading-icon"><ui-icon name="shield" [size]="28" /></div><div><h1>نقش‌ها و مجوزها<app-list-total [total]="total()" /></h1><p>اطلاعات واقعی سامانه؛ ایجاد، ویرایش و حذف در این مرحله فعال نیست.</p></div></div>
        <button type="button" [disabled]="loading()" (click)="load(page())" class="toolbar-button"><ui-icon name="history" [size]="16" />به‌روزرسانی</button>
      </header>
      @if (loading()) { <app-content-skeleton shape="table" label="در حال دریافت نقش‌ها…" /> }
      @if (error()) { <p role="alert" class="rounded-xl bg-danger/10 p-4 text-danger">{{ error() }}</p> }
      @if (!loading() && !error() && roles().length === 0) { <p class="rounded-xl border border-border p-5 text-muted">نقشی برای نمایش وجود ندارد.</p> }
      @if (roles().length) {
        <section aria-label="فهرست نقش‌ها" class="list-card">
          <div appGridScroll class="table-scroll">
            <table class="data-table">
              <thead><tr>
                <th scope="col" data-grid-column="id">شناسه</th>
                <th scope="col" data-grid-column="created_at">تاریخ ایجاد</th>
                <th scope="col" data-grid-column="name">نام نقش</th>
                <th scope="col" data-grid-column="__actions">عملیات</th>
              </tr></thead>
              <tbody>
                @for (role of roles(); track role.id) {
                  <tr>
                    <td><bdi>{{ role.id }}</bdi></td>
                    <td class="whitespace-nowrap"><bdi>{{ role.created_at || '—' }}</bdi></td>
                    <td>
                      <h2 class="break-words font-bold">{{ role.name }}</h2>
                      <span class="rounded-full px-2 py-1 text-xs" [class]="role.is_removed ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success'">{{ role.is_removed ? 'غیرفعال' : 'فعال' }}</span>
                    </td>
                    <td>
            <details class="min-w-48">
              <summary class="cursor-pointer text-sm font-semibold text-primary">مشاهده مجوزها ({{ role.permission_codes.length }})</summary>
              <ul class="mt-3 space-y-2 text-sm">
                @for (code of role.permission_codes; track code) {
                  <li class="break-words"><b>{{ code }}</b> — {{ label(code) }}</li>
                } @empty { <li class="text-muted">مجوزی برای این نقش ثبت نشده است.</li> }
              </ul>
            </details>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
      <nav aria-label="صفحه‌بندی نقش‌ها" class="flex items-center justify-center gap-4">
        <button type="button" [disabled]="loading() || page() === 1" (click)="load(page()-1)" class="rounded-lg border border-border px-4 py-2 disabled:opacity-40">قبلی</button>
        <span class="text-sm">صفحه {{ page() }}</span>
        <button type="button" [disabled]="loading() || !hasMore()" (click)="load(page()+1)" class="rounded-lg border border-border px-4 py-2 disabled:opacity-40">بعدی</button>
      </nav>
    </main>`
})
export class InternalRoleListComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  readonly total = signal<number | null>(null);
  readonly roles = signal<ServerRole[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly hasMore = signal(false);
  private readonly labels = new Map<number,string>(FISH24_PERMISSION_CATALOG.map(p => [p.code, p.label]));
  ngOnInit(): void { this.load(1); }
  label(code: number): string { return this.labels.get(code) ?? 'عنوان این کد در کاتالوگ فعلی موجود نیست'; }
  load(page: number): void {
    if (this.loading()) return;
    this.loading.set(true); this.error.set(''); this.roles.set([]); this.total.set(null); this.hasMore.set(false);
    this.http.get<ServerRolePage>('/api/internal/roles', {params:{page, page_size:LIST_PAGE_SIZE}}).pipe(
      timeout(15000), takeUntilDestroyed(this.destroy), finalize(() => this.loading.set(false))
    ).subscribe({
      next: result => { this.roles.set(result.items); this.total.set(result.total ?? null); this.page.set(result.page); this.hasMore.set(result.has_more); },
      error: (e: HttpErrorResponse) => this.error.set(e.status === 401 ? 'نشست شما معتبر نیست؛ دوباره وارد شوید.' : e.status === 403 ? 'مجوز مشاهده نقش‌ها را ندارید.' : 'دریافت نقش‌ها انجام نشد. دوباره تلاش کنید.')
    });
  }
}
