import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription, timeout, timer, switchMap, of } from 'rxjs';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { EmployerTicketCountService } from '../../../../core/fish24/tickets/employer-ticket-count.service';
import { AuthService } from '../../../../core/auth/auth.service';

const API = '/api/employer/tickets';
const STATUS = { 'جواب داده شده': 1, 'بسته شده': 2, 'نیاز به بررسی': 3 };
type TicketStatusFilter = 'all' | keyof typeof STATUS;
interface Ticket {
  id: number;
  subject: string | null;
  status: keyof typeof STATUS | null;
  origin: 'employerToSystem' | 'employeeToEmployer';
  updatedAt: string | null;
  employeeName: string | null;
  employeeMobile: string | null;
}
interface TicketPage {
  items: Ticket[];
  total: number;
  answeredCount: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-employer-tickets',
  standalone: true,
  imports: [ListTotalComponent, RouterLink, FormsModule, IconComponent, ContentSkeletonComponent, GridScrollDirective],
  template: `
    <div class="mx-auto max-w-[95%] space-y-5 animate-fade-in-up sm:space-y-6" dir="rtl">
      <header class="flex min-w-0 items-center gap-4">
        <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14">
          <ui-icon name="ticket" [size]="30" class="text-primary"></ui-icon>
        </div>
        <div class="min-w-0">
          <h1 class="text-2xl font-bold text-primary sm:text-3xl">فهرست تیکت‌ها</h1>
          <p class="mt-1 text-sm text-muted sm:text-base">پیگیری درخواست‌های مرتبط با اسناد ارسالی</p>
        </div>
      </header>

      <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="employer-ticket-filter-title">
        <div class="mb-4 flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ui-icon name="search" [size]="20"></ui-icon>
          </div>
          <div>
            <h2 id="employer-ticket-filter-title" class="text-lg font-bold text-foreground dark:text-slate-100">جستجوی تیکت‌ها</h2>
            <p class="mt-0.5 text-xs text-muted">وضعیت و عنوان سند ارسالی را بررسی کنید.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 md:grid-cols-[minmax(12rem,18rem)_minmax(16rem,1fr)_auto] md:items-end">
          <div>
            <label for="employer-ticket-status-filter" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">وضعیت</label>
            <select id="employer-ticket-status-filter" name="ticketStatusFilter" [ngModel]="statusFilter()" (ngModelChange)="setStatus($event)" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
              <option value="all">همه</option>
              <option value="نیاز به بررسی">نیاز به بررسی</option><option value="جواب داده شده">جواب داده شده</option>
              <option value="بسته شده">بسته شده</option>
            </select>
          </div>
          <div>
            <label for="employer-ticket-title-search" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">عنوان سند ارسالی</label>
            <div class="relative">
              <ui-icon name="search" [size]="18" class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"></ui-icon>
              <input id="employer-ticket-title-search" name="ticketTitleSearch" type="search" [ngModel]="titleQuery()" (ngModelChange)="setTitle($event)" maxlength="200" autocomplete="off" class="h-11 w-full rounded-xl border border-border bg-background pr-10 pl-3 text-sm text-foreground outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" placeholder="جستجو در عنوان...">
            </div>
          </div>
          <button type="button" (click)="showAll()" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-bold text-foreground transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:w-auto">
            <ui-icon name="list-check" [size]="18"></ui-icon>
            مشاهده همه
          </button>
        </div>
      </section>

      <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-5" aria-labelledby="employer-ticket-list-title">
        <div class="mb-4 flex items-center gap-3">
          <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ui-icon name="ticket" [size]="21"></ui-icon>
          </div>
          <div>
            <h2 id="employer-ticket-list-title" aria-live="polite" class="text-lg font-bold text-foreground dark:text-slate-100 sm:text-xl">لیست تیکت‌ها<app-list-total [total]="loading() || error() ? null : total()" /></h2>
            <p class="mt-0.5 text-xs text-muted">ایجاد تیکت فقط از عملیات یک سند ارسالی انجام می‌شود.</p>
          </div>
        </div>

        @if (loading()) {
          <app-content-skeleton shape="cards" label="در حال دریافت تیکت‌ها" />
        } @else if (error()) {
          <p role="alert" class="text-danger">{{ error() }}</p>
          <button type="button" class="text-primary underline" (click)="load(page())">تلاش دوباره</button>
        } @else if (tickets().length > 0) {
          <div appGridScroll class="hidden overflow-auto rounded-xl border border-border dark:border-slate-700 xl:block">
            <table class="w-full min-w-[980px] table-fixed text-[11px] 2xl:text-xs">
              <thead class="bg-background/80 dark:bg-slate-900/60">
                <tr>
                  <th class="w-16 px-2 py-3 text-right font-bold text-muted">شناسه</th>
                  <th class="px-2 py-3 text-right font-bold text-muted">عنوان</th>
                  <th class="w-36 px-2 py-3 text-right font-bold text-muted">از طرف</th>
                  <th class="w-28 px-2 py-3 text-right font-bold text-muted">وضعیت</th>
                  <th class="w-36 px-2 py-3 text-right font-bold text-muted">تاریخ بروزرسانی</th>
                  <th class="w-32 px-2 py-3 text-right font-bold text-muted">موبایل</th>
                  <th class="w-40 px-2 py-3 text-right font-bold text-muted">نام و نام خانوادگی</th>
                  <th class="w-32 px-2 py-3 text-center font-bold text-muted">عملیات</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border dark:divide-slate-700">
                @for (ticket of tickets(); track ticket.id) {
                  <tr class="transition-colors hover:bg-primary/5 dark:hover:bg-primary/10">
                    <td class="px-2 py-3 font-bold text-foreground dark:text-slate-200"><span dir="ltr">{{ ticket.id }}</span></td>
                    <td class="px-2 py-3 font-bold leading-5 text-foreground dark:text-slate-100">{{ ticket.subject ?? '—' }}</td>
                    <td class="px-2 py-3 leading-5 text-foreground dark:text-slate-200">{{ fromLabel(ticket) }}</td>
                    <td class="px-2 py-3"><span [class]="statusClass(ticket)">{{ ticket.status ?? 'نامشخص' }}</span></td>
                    <td class="whitespace-nowrap px-2 py-3 text-muted"><span dir="ltr">{{ ticket.updatedAt ?? '—' }}</span></td>
                    <td class="px-2 py-3 font-semibold text-foreground dark:text-slate-200">
                      @if (ticket.employeeMobile) { <span dir="ltr">{{ ticket.employeeMobile }}</span> } @else { <span class="sr-only">بدون موبایل کارمند</span> }
                    </td>
                    <td class="px-2 py-3 font-semibold text-foreground dark:text-slate-200">
                      @if (ticket.employeeName) { {{ ticket.employeeName }} } @else { <span class="sr-only">بدون نام کارمند</span> }
                    </td>
                    <td class="px-2 py-3">
                      <div class="flex items-center justify-center gap-2">
                        <a [routerLink]="['/fish24/employer/tickets', ticket.id]" title="مشاهدهٔ جزئیات" [attr.aria-label]="'مشاهده تیکت ' + ticket.id" class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-primary/30 text-primary transition-colors hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25">
                          <ui-icon name="eye" [size]="17"></ui-icon>
                        </a>
                        @if (ticket.status !== 'بسته شده') {
                          <a [routerLink]="['/fish24/employer/tickets', ticket.id]" [queryParams]="{close: 1}" [attr.aria-label]="'بستن تیکت ' + ticket.id" title="بستن تیکت" class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/30 text-danger transition-colors hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/25">
                            <ui-icon name="lock" [size]="17"></ui-icon>
                          </a>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="space-y-3 xl:hidden">
            @for (ticket of tickets(); track ticket.id) {
              <article class="rounded-xl border border-border bg-background/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <h3 class="break-words text-base font-extrabold leading-6 text-foreground dark:text-slate-100">{{ ticket.subject ?? '—' }}</h3>
                    <p class="mt-1 text-xs font-semibold text-muted">{{ fromLabel(ticket) }}</p>
                  </div>
                  <span [class]="statusClass(ticket)">{{ ticket.status ?? 'نامشخص' }}</span>
                </div>
                <dl class="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-3 dark:border-slate-700 dark:bg-slate-800">
                  <div><dt class="text-[11px] text-muted">شناسه</dt><dd class="mt-1 text-sm font-bold text-foreground dark:text-slate-200" dir="ltr">{{ ticket.id }}</dd></div>
                  <div><dt class="text-[11px] text-muted">تاریخ بروزرسانی</dt><dd class="mt-1 text-sm font-bold text-foreground dark:text-slate-200" dir="ltr">{{ ticket.updatedAt ?? '—' }}</dd></div>
                  @if (ticket.employeeMobile) { <div><dt class="text-[11px] text-muted">موبایل</dt><dd class="mt-1 text-sm font-bold text-foreground dark:text-slate-200" dir="ltr">{{ ticket.employeeMobile }}</dd></div> }
                  @if (ticket.employeeName) { <div><dt class="text-[11px] text-muted">نام و نام خانوادگی</dt><dd class="mt-1 text-sm font-bold text-foreground dark:text-slate-200">{{ ticket.employeeName }}</dd></div> }
                </dl>
                <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <a [routerLink]="['/fish24/employer/tickets', ticket.id]" title="مشاهدهٔ جزئیات" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/30 px-3 py-2 text-sm font-bold text-primary hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25"><ui-icon name="eye" [size]="17"></ui-icon>مشاهده تیکت</a>
                  @if (ticket.status !== 'بسته شده') { <a [routerLink]="['/fish24/employer/tickets', ticket.id]" [queryParams]="{close: 1}" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-sm font-bold text-danger hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/25"><ui-icon name="lock" [size]="17"></ui-icon>بستن تیکت</a> }
                </div>
              </article>
            }
          </div>
          @if (pageCount() > 1) {
            <nav aria-label="صفحه‌بندی تیکت‌ها" class="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <button type="button" class="text-primary disabled:opacity-50" [disabled]="page() === 1" (click)="load(page()-1)">قبلی</button>
              <span>صفحه {{ formatNumber(page()) }} از {{ formatNumber(pageCount()) }}</span>
              <button type="button" class="text-primary disabled:opacity-50" [disabled]="page() >= pageCount()" (click)="load(page()+1)">بعدی</button>
            </nav>
          }
        } @else {
          <div class="rounded-xl border border-dashed border-border bg-background/60 px-4 py-10 text-center dark:border-slate-600 dark:bg-slate-900/40">
            <ui-icon name="inbox" [size]="34" class="mx-auto text-muted opacity-70"></ui-icon>
            <p class="mt-3 text-sm font-bold text-foreground dark:text-slate-200">تیکتی مطابق فیلترهای انتخاب‌شده پیدا نشد.</p>
          </div>
        }
      </section>

    </div>
  `
})
export class EmployerTicketsComponent {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly badge = inject(EmployerTicketCountService);
  private readonly numberFormatter = new Intl.NumberFormat('fa-IR');
  private request?: Subscription;
  readonly tickets = signal<Ticket[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly total = signal<number | null>(null);
  readonly pageCount = computed(() => Math.max(1, Math.ceil((this.total() ?? 0) / LIST_PAGE_SIZE)));
  readonly statusFilter = signal<TicketStatusFilter>('all');
  readonly titleQuery = signal('');

  constructor() {
    effect(() => {
      this.auth.serverSession();
      untracked(() => this.showAll());
    });
  }

  setStatus(status: TicketStatusFilter): void {
    this.statusFilter.set(status);
    this.load(1);
  }

  setTitle(title: string): void {
    this.titleQuery.set(title);
    this.load(1, true);
  }

  showAll(): void {
    this.statusFilter.set('all');
    this.titleQuery.set('');
    this.load(1);
  }

  load(page: number, debounce = false): void {
    this.request?.unsubscribe();
    this.tickets.set([]);
    this.total.set(null);
    this.error.set('');
    this.page.set(page);
    const session = this.auth.serverSession();
    if (session?.role_id !== 2) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.badge.clear();
    let params = new HttpParams().set('page', page);
    const status = this.statusFilter();
    if (status !== 'all') params = params.set('status', STATUS[status]);
    const title = this.titleQuery().trim();
    if (title) params = params.set('title', title);
    this.request = (debounce ? timer(250) : of(0)).pipe(
      switchMap(() => this.http.get<TicketPage>(API, { params })),
      timeout(15000), takeUntilDestroyed(this.destroy)
    ).subscribe({
      next: result => {
        if (session !== this.auth.serverSession()) return;
        this.loading.set(false);
        this.total.set(result.total);
        if (page > this.pageCount()) return this.load(this.pageCount());
        this.tickets.set(result.items);
        this.badge.accept(session, result.answeredCount);
      },
      error: () => {
        if (session !== this.auth.serverSession()) return;
        this.loading.set(false);
        this.error.set('دریافت فهرست تیکت‌ها انجام نشد.');
      }
    });
  }

  fromLabel(ticket: Ticket): string {
    return ticket.origin === 'employerToSystem' ? 'از شما به سامانه' : 'از کارمند به شما';
  }

  statusClass(ticket: Ticket): string {
    const color = ticket.status === 'نیاز به بررسی' ? 'bg-warning/15 text-warning'
      : ticket.status === 'جواب داده شده' ? 'bg-success/15 text-success' : 'bg-muted/15 text-muted';
    return 'inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ' + color;
  }

  formatNumber(value: number): string {
    return this.numberFormatter.format(value);
  }
}
