import { FormsModule } from '@angular/forms';
import { accountCsrf } from '../../internal/accounts/account-editor.model';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timeout } from 'rxjs';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { TicketAttachmentPickerComponent } from '../../../../shared/fish24/tickets/ticket-attachment-picker.component';

interface DocumentContext {
  id: number;
  title: string | null;
  companyName: string | null;
  existingTicketId: number | null;
  recipients: {id: number; name: string}[];
  fileExtensions: string[];
  creationEnabled: boolean;
  version: string | null;
}

@Component({
  selector: 'app-employer-ticket-create',
  standalone: true,
  imports: [FormsModule, ContentSkeletonComponent, RouterLink, IconComponent, TicketAttachmentPickerComponent],
  template: `
    @if (document(); as selectedDocument) {
      <div class="mx-auto max-w-4xl space-y-5 animate-fade-in-up sm:space-y-6" dir="rtl">
        <header class="flex min-w-0 items-center gap-4">
          <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 sm:h-14 sm:w-14"><ui-icon name="ticket" [size]="30" class="text-primary"></ui-icon></div>
          <div class="min-w-0">
            <h1 class="text-2xl font-bold text-primary sm:text-3xl">ایجاد تیکت برای سند</h1>
            <p class="mt-1 text-sm text-muted sm:text-base">درخواست مرتبط با سند انتخاب‌شده را ثبت کنید.</p>
          </div>
        </header>

        <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6" aria-labelledby="ticket-document-context-title">
          <div class="mb-4 flex items-center gap-3 border-b border-border pb-4 dark:border-slate-700">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><ui-icon name="file-text" [size]="20"></ui-icon></div>
            <div><h2 id="ticket-document-context-title" class="text-lg font-bold text-foreground dark:text-slate-100">مشخصات سند</h2><p class="mt-0.5 text-xs text-muted">موضوع و محل کار از سند ارسالی دریافت شده‌اند.</p></div>
          </div>
          <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div class="rounded-xl border border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/40"><dt class="text-xs text-muted">موضوع</dt><dd id="ticket-create-subject" class="mt-1.5 [overflow-wrap:anywhere] text-sm font-bold text-foreground dark:text-slate-100">{{ selectedDocument.title ?? '—' }}</dd></div>
            <div class="rounded-xl border border-border bg-background/60 p-3 dark:border-slate-700 dark:bg-slate-900/40"><dt class="text-xs text-muted">محل کار</dt><dd id="ticket-create-workplace" class="mt-1.5 [overflow-wrap:anywhere] text-sm font-bold text-foreground dark:text-slate-100">{{ selectedDocument.companyName ?? '—' }}</dd></div>
          </dl>
        </section>

        <section class="rounded-2xl border border-border bg-surface p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6" aria-labelledby="ticket-request-title">
          <div class="mb-5 flex items-center gap-3"><div class="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><ui-icon name="message-square" [size]="20"></ui-icon></div><div><h2 id="ticket-request-title" class="text-lg font-bold text-foreground dark:text-slate-100">درخواست تیکت</h2><p class="mt-0.5 text-xs text-muted">{{selectedDocument.creationEnabled ? 'برای این سند یک تیکت ثبت می‌شود.' : 'ثبت تیکت جدید فعلاً در دسترس نیست.'}}</p></div></div>
          <form novalidate (ngSubmit)="submit()">
            <div class="space-y-4">
              <div>
                <label for="ticket-create-department" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">دپارتمان دریافت کننده</label>
                <select id="ticket-create-department" name="ticketDepartment" [(ngModel)]="department" [disabled]="locked()" class="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                  <option value="">انتخاب دپارتمان</option>
                  @for (role of selectedDocument.recipients; track role.id) {
                    <option [value]="role.id">{{ role.name }}</option>
                  }
                </select>
              </div>
              <div>
                <label for="ticket-create-request" class="mb-1.5 block text-sm font-bold text-foreground dark:text-slate-200">درخواست</label>
                <textarea id="ticket-create-request" name="ticketRequest" [(ngModel)]="draft" [disabled]="locked()" maxlength="2000" rows="6" class="w-full resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" placeholder="درخواست خود را وارد کنید"></textarea>
              </div>
              <div><span class="block text-sm font-bold">پیوست‌ها</span><app-ticket-attachment-picker inputId="ticket-create-files" [disabled]="locked()" [files]="files()" [errorMessage]="fileError()" (filesSelected)="selectFiles($event)" (removeFile)="remove($event)" [accept]="extensions()" [formatHint]="extensions()"></app-ticket-attachment-picker></div>
            </div>
            <div class="mt-6 flex flex-col-reverse gap-2 border-t border-border pt-4 dark:border-slate-700 sm:flex-row sm:justify-end">
              <a routerLink="/fish24/employer/documents" class="inline-flex w-full items-center justify-center rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-foreground hover:bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto">انصراف</a>
              <button type="submit" [disabled]="locked() || !!fileError()" class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30 sm:w-auto"><ui-icon name="check" [size]="18"></ui-icon>{{saving() ? 'در حال ثبت…' : 'ثبت'}}</button>
            </div>
            @if (submitError()) { <p role="alert" class="mt-3 text-danger">{{submitError()}}</p> }
            @if (retryPending()) {
              <button type="button" class="secondary mt-3" [disabled]="saving()" (click)="submit()">تلاش دوباره</button>
            }
          </form>
        </section>
      </div>
    } @else if (loading()) {
      <app-content-skeleton shape="form" label="در حال دریافت مشخصات سند" />
    } @else if (error()) {
      <section dir="rtl" class="rounded-2xl border border-border bg-surface p-5">
        <p role="alert" class="text-danger">{{ error() }}</p>
        <a routerLink="/fish24/employer/documents" class="mt-4 inline-block text-primary">بازگشت به فهرست اسناد</a>
      </section>
    }
  `
})
export class EmployerTicketCreateComponent {
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  readonly document = signal<DocumentContext | null>(null);
  readonly error = signal('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly submitError = signal('');
  readonly fileError = signal('');
  readonly files = signal<readonly File[]>([]);
  readonly retryPending = signal(false);
  readonly blocked = signal(false);
  private submission?: Subscription;
  private pending?: {body: FormData; key: string};
  private session?: ReturnType<AuthService['serverSession']>;
  department = '';
  draft = '';


  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      this.request?.unsubscribe();
      this.submission?.unsubscribe();
      this.pending = undefined;
      this.saving.set(false);
      this.retryPending.set(false);
      this.blocked.set(false);
      this.submitError.set('');
      this.fileError.set('');
      this.files.set([]);
      this.draft = '';
      this.department = '';
      this.document.set(null);
      this.error.set('');
      const id = params.get('id') ?? '';
      const session = this.auth.serverSession();
      this.session = session;
      if (session?.role_id !== 2 || !/^[1-9][0-9]{0,9}$/.test(id) || Number(id) > 2147483647) {
        this.unavailable();
        return;
      }
      this.loading.set(true);
      this.request = this.http.get<DocumentContext>('/api/employer/documents/' + id + '/ticket').pipe(
        timeout(15000), takeUntilDestroyed(this.destroy)
      ).subscribe({
        next: value => {
          if (session !== this.auth.serverSession() || value?.id !== Number(id) ||
              !Array.isArray(value.recipients) || !Array.isArray(value.fileExtensions)) {
            this.unavailable();
            return;
          }
          if (value.existingTicketId !== null) {
            if (!Number.isInteger(value.existingTicketId) || value.existingTicketId < 1 ||
                value.existingTicketId > 2147483647) {
              this.unavailable();
              return;
            }
            void this.router.navigate(['/fish24/employer/tickets', value.existingTicketId], {replaceUrl: true});
            return;
          }
          this.document.set(value);
          this.loading.set(false);
        },
        error: failure => this.unavailable(failure.status === 409
          ? 'ارتباط تیکت‌های این سند نیازمند بررسی است.' : 'سند در دسترس نیست.')
      });
    });
  }

  locked(): boolean {
    return !this.document()?.creationEnabled || this.saving() || this.blocked() || this.retryPending();
  }

  selectFiles(selected: readonly File[]) {
    if (this.locked()) return;
    const files = [...this.files(), ...selected];
    const extensions = this.document()!.fileExtensions;
    const error = files.length > 5 ? 'حداکثر ۵ فایل مجاز است.'
      : files.some(f => !f.size || f.size > 10485760) ? 'حجم هر فایل باید بین ۱ بایت و ۱۰ مگابایت باشد.'
      : files.some(f => !f.name.includes('.') || !extensions.includes(f.name.split('.').pop()!.toLowerCase()))
        ? 'نوع فایل مجاز نیست.' : '';
    this.fileError.set(error);
    if (!error) this.files.set(files);
  }

  remove(index: number) {
    if (this.locked()) return;
    this.files.update(files => files.filter((_, i) => i !== index));
    this.fileError.set('');
  }

  submit() {
    const doc = this.document();
    if (!doc?.creationEnabled || !doc.version || this.session !== this.auth.serverSession() ||
        this.saving() || this.blocked() || this.fileError()) return;
    if (!this.pending) {
      const message = this.draft.trim();
      if (!doc.recipients.some(role => String(role.id) === this.department) || !message || message.length > 2000) {
        this.submitError.set('دپارتمان و متن درخواست تا ۲۰۰۰ نویسه را وارد کنید.');
        return;
      }
      const body = new FormData();
      body.append('message', message);
      body.append('roleId', this.department);
      for (const file of this.files()) body.append('files', file);
      this.pending = {body, key: crypto.randomUUID()};
    }
    const {body, key} = this.pending;
    const headers = {...accountCsrf(), 'If-Match': '"' + doc.version + '"', 'Idempotency-Key': key};
    this.saving.set(true);
    this.submitError.set('');
    this.submission = this.http.post<{id:number;created:boolean;messageId:number|null}>(
      '/api/employer/documents/' + doc.id + '/ticket', body, {headers}
    ).pipe(timeout(30000), takeUntilDestroyed(this.destroy)).subscribe({
      next: receipt => {
        if (this.session !== this.auth.serverSession() || this.document() !== doc) return;
        if (!Number.isSafeInteger(receipt?.id) || receipt.id < 1 || receipt.id > 2147483647 ||
            (receipt.created === true ? !Number.isSafeInteger(receipt.messageId) || receipt.messageId! < 1
              : receipt.created !== false || receipt.messageId !== null)) {
          this.uncertain();
          return;
        }
        this.blocked.set(true);
        void this.router.navigate(['/fish24/employer/tickets', receipt.id], {replaceUrl:true});
      },
      error: failure => {
        if (this.document() !== doc || this.session !== this.auth.serverSession()) return;
        if (!failure.status || failure.status >= 500) {
          this.uncertain();
          return;
        }
        this.saving.set(false);
        this.pending = undefined;
        this.retryPending.set(false);
        this.blocked.set(failure.status !== 422 && failure.status !== 413);
        this.submitError.set(this.blocked() ? 'اطلاعات سند یا مجوز تغییر کرده است. صفحه را تازه کنید.' :
          'متن درخواست، دپارتمان و فایل‌ها را بررسی کنید.');
      }
    });
  }

  private uncertain() {
    this.saving.set(false);
    this.retryPending.set(true);
    this.submitError.set('نتیجهٔ ثبت تأیید نشد. همین درخواست را دوباره بررسی کنید.');
  }

  extensions(): string {
    return (this.document()?.fileExtensions ?? []).map(ext => '.' + ext).join(',');
  }

  private unavailable(message = 'سند در دسترس نیست.'): void {
    this.document.set(null);
    this.loading.set(false);
    this.error.set(message);
  }
}
