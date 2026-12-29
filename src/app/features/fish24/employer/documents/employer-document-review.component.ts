import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { timeout } from 'rxjs';
import { accountCsrf } from '../../internal/accounts/account-editor.model';
import { EscToCloseDirective } from '../../../../shared/directives/esc-to-close.directive';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { EmployerDocumentWorkflowService, ReviewQuote } from './employer-document-workflow.service';

@Component({
  selector: 'app-employer-document-review',
  standalone: true,
  imports: [ContentSkeletonComponent, IconComponent, EscToCloseDirective],
  template: `
    @if (reviewState(); as state) {
      <div class="mx-auto max-w-5xl space-y-5 animate-fade-in-up sm:space-y-6" dir="rtl">
        <header class="flex items-center gap-4">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14">
            <ui-icon name="clipboard-check" [size]="30" class="text-primary"></ui-icon>
          </div>
          <div class="min-w-0">
            <h1 class="text-2xl font-bold text-primary sm:text-3xl">مشاهده و تایید نهایی</h1>
            <p class="mt-1 break-words text-sm font-bold text-foreground dark:text-slate-200 sm:text-base">{{ state.documentTitle }}</p>
          </div>
        </header>

        <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6" aria-labelledby="document-review-summary-title">
          <div class="flex flex-col gap-4 border-b border-border pb-5 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="document-review-summary-title" class="text-lg font-bold text-foreground dark:text-slate-100 sm:text-xl">خلاصه بررسی سند</h2>
              <p class="mt-1 text-xs leading-5 text-muted">فایل و مالکیت کارگاه دوباره بررسی شدند. مبلغ فقط پیش‌نمایش است.</p>
            </div>
            <span class="inline-flex w-fit items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
              <ui-icon name="file-text" [size]="15"></ui-icon>
              بررسی پیش از توزیع
            </span>
          </div>

          <dl class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <dt class="text-xs text-muted">عنوان سند</dt>
              <dd class="mt-1 break-words text-sm font-extrabold text-foreground dark:text-slate-100">{{ state.documentTitle }}</dd>
            </div>
            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <dt class="text-xs text-muted">شرکت / کارگاه</dt>
              <dd class="mt-1 text-sm font-extrabold text-foreground dark:text-slate-100">{{ state.companyName }}</dd>
            </div>
            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <dt class="text-xs text-muted">فایل انتخاب‌شده</dt>
              <dd class="mt-1 truncate text-sm font-extrabold text-foreground dark:text-slate-100" dir="ltr">{{ fileName }}</dd>
            </div>
            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <dt class="text-xs text-muted">مدت میزبانی</dt>
              <dd class="mt-1 text-sm font-extrabold text-foreground dark:text-slate-100">{{ state.months + " ماهه" }}</dd>
            </div>
            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <dt class="text-xs text-muted">تاریخ انقضاء میزبانی</dt>
              <dd class="mt-1 text-sm font-extrabold text-foreground dark:text-slate-100" dir="ltr">{{ state.expiresAt }}</dd>
            </div>
            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <dt class="text-xs text-muted">تعداد صفحات</dt>
              <dd class="mt-1 text-sm font-extrabold text-foreground dark:text-slate-100" dir="ltr">{{ state.pages.length }}</dd>
            </div>
          </dl>

          <div class="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div class="rounded-xl border border-primary/20 bg-primary/5 p-4">
              <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p class="text-xs font-bold text-muted">کل شماره موبایل ها</p>
                  <p class="mt-1 text-2xl font-black text-primary" dir="ltr">{{ state.pages.length }}</p>
                </div>
                <button
                  type="button"
                  (click)="openMobileModal()"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/25 bg-surface px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/10 focus:outline-none focus:ring-2 focus:ring-primary/25 dark:bg-slate-800 sm:w-auto">
                  <ui-icon name="eye" [size]="17"></ui-icon>
                  مشاهده همه
                </button>
              </div>
            </div>

            <div class="rounded-xl border border-border bg-background/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
              <p class="text-xs font-bold text-muted">مبلغ نهایی قابل پرداخت (ریال)</p>
              <p class="mt-2 text-xl font-black text-foreground dark:text-slate-100 break-words">{{ formatAmount(state.payable) }}</p>
              @if (state.freeCredit) {
                <p class="text-sm text-success">اعتبار رایگان معتبر است.</p>
              }
            </div>
          </div>

          @if (changed()) {
            <p role="alert" class="mt-4 text-danger">مبلغ یا اعتبار تغییر کرده است. مبلغ جدید را بررسی و دوباره تأیید کنید.</p>
          }
        </section>

        <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6" aria-labelledby="document-final-confirmation-title">
          <h2 id="document-final-confirmation-title" class="text-lg font-bold text-foreground dark:text-slate-100 sm:text-xl">تأیید اطلاعات سند</h2>

          <label class="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background/60 p-4 text-sm font-semibold leading-7 text-foreground transition-colors hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
            <input
              type="checkbox"
              [checked]="acknowledgement()"
              (change)="acknowledgement.set($any($event.target).checked)"
              class="mt-1 h-5 w-5 shrink-0 rounded border-border text-primary focus:ring-primary/25 dark:border-slate-600 dark:bg-slate-900">
            <span>تأیید می‌کنم فایل انتخاب‌شده و شماره‌های موبایل نمایش‌داده‌شده صحیح است و مبلغ نمایش‌داده‌شده را بررسی کرده‌ام.</span>
          </label>

          <p class="mt-4 text-sm text-muted">ثبت نهایی، پرداخت و توزیع در دسترس نیستند.</p>
          <div class="mt-6 flex flex-col-reverse gap-2 border-t border-border pt-5 dark:border-slate-700 sm:flex-row sm:justify-end">
            <button
              type="button"
              (click)="cancel()"
              class="inline-flex w-full items-center justify-center rounded-xl border border-border bg-surface px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto">
              انصراف
            </button>
            <button type="button" class="text-primary underline" (click)="refresh()">بررسی دوباره مبلغ</button>
            <button
              type="button"
              disabled
              class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-primary/15 transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none sm:w-auto">
              <ui-icon name="wallet" [size]="18"></ui-icon>
              کسر مبلغ از کیف پول و توزیع سند
            </button>
          </div>
        </section>

        @if (isMobileModalOpen()) {
          <div
            appEscToClose
            (escPressed)="closeMobileModal()"
            class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 pt-6 backdrop-blur-sm sm:items-center sm:pt-4"
            (click)="closeMobileModal()">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="extracted-mobile-modal-title"
              class="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl dark:border-slate-700 dark:bg-slate-800"
              (click)="$event.stopPropagation()">
              <div class="flex items-start justify-between gap-3 border-b border-border p-4 dark:border-slate-700 sm:p-5">
                <div class="min-w-0">
                  <h2 id="extracted-mobile-modal-title" class="text-base font-extrabold leading-6 text-foreground dark:text-slate-100 sm:text-lg">همه شماره موبایل های موجود در سند ارسالی</h2>
                  <p class="mt-1 text-xs text-muted">شماره‌ها از متن همان فایل استخراج شده‌اند.</p>
                </div>
                <button
                  type="button"
                  (click)="closeMobileModal()"
                  class="shrink-0 rounded-lg p-2 text-muted transition-colors hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/25 dark:hover:bg-slate-700"
                  aria-label="بستن پنجره">
                  <ui-icon name="x" [size]="20"></ui-icon>
                </button>
              </div>

              <div class="max-h-[60vh] overflow-y-auto p-4 sm:p-5">
                <div class="overflow-hidden rounded-xl border border-border dark:border-slate-700">
                  <table class="w-full table-fixed text-sm">
                    <thead class="bg-background/80 dark:bg-slate-900/60">
                      <tr>
                        <th class="w-1/3 px-3 py-3 text-right font-bold text-muted">شماره صفحه</th>
                        <th class="px-3 py-3 text-right font-bold text-muted">موبایل</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-border dark:divide-slate-700">
                      @for (page of state.pages; track page.pageNumber) {
                        <tr>
                          <td class="px-3 py-3 font-bold text-foreground dark:text-slate-200" dir="ltr">{{ page.pageNumber }}</td>
                          <td class="px-3 py-3 font-bold text-foreground dark:text-slate-100" dir="ltr">{{ page.mobile }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="border-t border-border p-4 dark:border-slate-700 sm:p-5">
                <button
                  type="button"
                  (click)="closeMobileModal()"
                  class="inline-flex w-full items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30 sm:w-auto">
                  بستن
                </button>
              </div>
            </section>
          </div>
        }
      </div>
    } @else {
      <section dir="rtl" class="mx-auto max-w-5xl space-y-4 rounded-xl bg-surface p-6">
        @if (error()) {
          <p role="alert">{{ error() }}</p>
          @if (canRetry()) {
            <button type="button" class="text-primary underline" (click)="refresh()">تلاش دوباره</button>
          }
        } @else {
          <app-content-skeleton shape="detail" label="در حال بررسی فایل و مبلغ" />
        }
        <button type="button" class="text-primary underline" (click)="startAgain()">بازگشت به فرم سند</button>
      </section>
    }
  `
})
export class EmployerDocumentReviewComponent {
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly workflow = inject(EmployerDocumentWorkflowService);
  private readonly draft = this.workflow.draft();
  readonly fileName = this.draft?.file.name;
  readonly reviewState = signal<ReviewQuote | null>(null);
  readonly acknowledgement = signal(false);
  readonly isMobileModalOpen = signal(false);
  readonly changed = signal(false);
  readonly error = signal<string | null>(null);
  readonly canRetry = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => this.workflow.clear());
    this.refresh();
  }

  refresh(): void {
    const draft = this.draft;
    const previous = this.reviewState();
    this.reviewState.set(null);
    this.error.set(null);
    this.acknowledgement.set(false);
    this.isMobileModalOpen.set(false);
    if (!draft) {
      this.error.set('برای بررسی، فایل را دوباره انتخاب کنید.');
      return;
    }
    this.http.post<ReviewQuote>('/api/employer/documents/review', draft.file, {
      headers: {...draft.headers, ...accountCsrf()}
    }).pipe(timeout(30000), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: quote => {
        this.changed.set(!!previous && (previous.payable !== quote.payable || previous.freeCredit !== quote.freeCredit));
        this.reviewState.set(quote);
      },
      error: failure => {
        this.canRetry.set(failure.status === 503 || !failure.status);
        this.error.set(this.canRetry() ? 'دریافت مبلغ ناموفق بود. دوباره تلاش کنید.'
          : 'بررسی معتبر نیست یا مبلغ قابل محاسبه نیست. فایل را دوباره بررسی کنید.');
      }
    });
  }

  openMobileModal(): void {
    this.isMobileModalOpen.set(true);
  }

  closeMobileModal(): void {
    this.isMobileModalOpen.set(false);
  }

  startAgain(): void {
    void this.router.navigate(['/fish24/employer/documents/new'], {replaceUrl:true});
  }

  cancel(): void {
    void this.router.navigate(['/fish24/employer/documents']);
  }

  formatAmount(amount: string): string {
    return new Intl.NumberFormat('fa-IR').format(BigInt(amount)) + ' ریال';
  }
}
