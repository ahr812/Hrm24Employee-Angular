import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal, viewChild, ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, finalize, timeout } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { FormsModule } from '@angular/forms';
import { TicketAttachmentPickerComponent } from '../../../../shared/fish24/tickets/ticket-attachment-picker.component';
import { EmployerTicketCountService } from '../../../../core/fish24/tickets/employer-ticket-count.service';
import { accountCsrf } from '../../internal/accounts/account-editor.model';

interface Attachment {
  id: string | null;
  name: string;
  size: number;
  mediaType: string;
}
interface Message {
  id: number;
  senderSide: 'employer' | 'other';
  authorName: string | null;
  authorRole: string | null;
  sentAt: string | null;
  text: string | null;
  attachments: Attachment[];
}
interface Ticket {
  id: number;
  subject: string | null;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  employerName: string | null;
  employerMobile: string | null;
  workshopName: string | null;
  recipientName: string | null;
  messages: Message[];
  version: string | null;
  commandsEnabled: boolean;
  fromEmployee: boolean;
  fileExtensions: string[];
}

interface Command {
  ticket: Ticket;
  key: string;
  body: FormData | {closed: boolean};
  expectedState: number;
}

interface Receipt {
  id: number;
  version: string;
  state: number;
  messageId: number | null;
}

const base = '/api/employer/tickets/';

@Component({
  selector: 'app-employer-ticket-view',
  standalone: true,
  imports: [FormsModule, TicketAttachmentPickerComponent, RouterLink, IconComponent, ContentSkeletonComponent],
  template: `
@if (loading()) {
  <app-content-skeleton shape="detail" label="در حال دریافت جزئیات تیکت" />
} @else if (error()) {
  <section class="card p-4" dir="rtl">
    <p role="alert">{{ error() }}</p>
    <a class="secondary mt-3" routerLink="/fish24/employer/tickets">بازگشت به فهرست</a>
  </section>
}
@if (visibleTicket(); as t) {<div class="mx-auto max-w-6xl space-y-4" dir="rtl">
  <header class="card flex min-w-0 flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"><div class="min-w-0"><div class="flex min-w-0 flex-wrap items-center gap-2"><h1 class="min-w-0 max-w-full text-xl font-extrabold sm:text-2xl">{{ t.subject ?? '—' }}</h1><span [class]="statusClass(t.status ?? '')">{{ t.status ?? 'نامشخص' }}</span></div><p class="mt-1 text-sm text-muted">تیکت #{{ t.id }} · ایجاد {{ t.createdAt ?? '—' }} · بروزرسانی {{ t.updatedAt ?? '—' }}</p></div><div class="flex flex-wrap gap-2"><a routerLink="/fish24/employer/tickets" class="secondary">بازگشت به فهرست</a><button type="button" [disabled]="!enabled() || locked()" (click)="toggleClosed()" [class]="t.status === 'بسته شده' ? 'primary' : 'danger'">{{ t.status === 'بسته شده' ? 'بازگشایی تیکت' : 'بستن تیکت' }}</button></div></header>
  <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
    <main class="min-w-0 space-y-4"><section class="card p-4 sm:p-5"><h2 class="mb-4 text-lg font-extrabold">گفت‌وگو</h2>@if (!t.messages.length) { <p class="text-muted">پیامی ثبت نشده است.</p> }
      <ol class="space-y-3">@for (message of t.messages; track message.id) {<li [class]="message.senderSide === 'employer' ? 'flex justify-start' : 'flex justify-end'"><article [class]="message.senderSide === 'employer' ? 'message employer' : 'message internal'"><div class="flex flex-wrap items-center justify-between gap-2"><div><strong>{{ message.authorName ?? '—' }}</strong><span class="mr-2 text-xs text-muted">{{ message.authorRole }}</span></div><time class="text-xs text-muted" dir="ltr">{{ message.sentAt ?? '—' }}</time></div><p class="mt-3 whitespace-pre-wrap break-words leading-7">{{ message.text }}</p>@if (message.attachments.length) {<div class="mt-3 grid gap-2 sm:grid-cols-2">@for (file of message.attachments; track file.id) {<button type="button" [disabled]="downloading()" (click)="download(message, file)" class="attachment"><ui-icon [name]="file.mediaType.startsWith('image/') ? 'image' : 'paperclip'" [size]="18"></ui-icon><span class="min-w-0 flex-1 truncate text-right">{{ file.name }}</span><small>{{ size(file.size) }}</small></button>}</div>}</article></li>}</ol></section>
    <section class="card p-4">
      @if (!enabled()) {
        <p class="text-sm text-muted">ثبت پاسخ و تغییر وضعیت فعلاً در دسترس نیست.</p>
      } @else if (t.status === 'بسته شده') {
        <p class="font-bold">این تیکت بسته است و امکان ثبت پاسخ ندارد.</p>
        <button type="button" class="primary mt-3" [disabled]="locked()" (click)="toggleClosed()">بازگشایی تیکت</button>
      } @else {
        <h2 class="text-lg font-extrabold">ثبت پاسخ</h2>
        <form class="mt-3 space-y-3" (ngSubmit)="reply()" [attr.aria-busy]="sending()">
          <textarea [(ngModel)]="draft" name="reply" rows="5" maxlength="2000" required
            class="input h-auto py-3" aria-label="متن پاسخ" placeholder="متن پاسخ را بنویسید..." [disabled]="locked()"></textarea>
          <app-ticket-attachment-picker inputId="employer-reply-files" [files]="files()" [disabled]="locked()"
            [accept]="accept()" [formatHint]="accept()"
            [errorMessage]="fileError()" (filesSelected)="selectFiles($event)" (removeFile)="remove($event)" />
          @if (fileError()) {
            <button type="button" class="secondary" (click)="fileError.set('')">ادامه با پیوست‌های فعلی</button>
          }
          <button type="submit" class="primary" [disabled]="locked() || !draft.trim() || !!fileError()">ارسال پاسخ</button>
        </form>
      }
      @if (commandError()) { <p class="mt-3 text-danger" role="alert">{{ commandError() }}</p> }
      @if (uncertain()) {
        <button type="button" class="secondary mt-2" [disabled]="sending() || !enabled()" (click)="retry()">تلاش دوباره برای همان درخواست</button>
      }
      @if (stale()) { <button type="button" class="secondary mt-2" (click)="load()">دریافت آخرین وضعیت</button> }
      @if (downloadError()) { <p role="alert" class="text-danger">{{ downloadError() }}</p> }
    </section>
    </main>
    <aside class="card min-w-0 h-fit p-4"><h2 class="text-lg font-extrabold">اطلاعات تیکت</h2><dl class="mt-3 space-y-3 text-sm"><div><dt>کارفرما</dt><dd>{{ t.employerName ?? '—' }}</dd></div><div><dt>کارگاه</dt><dd>{{ t.workshopName ?? '—' }}</dd></div><div><dt>موبایل</dt><dd dir="ltr">{{ t.employerMobile ?? '—' }}</dd></div><div><dt>دریافت‌کننده</dt><dd>{{ t.recipientName ?? '—' }}</dd></div></dl></aside>
  </div>
</div>}
<dialog #confirmation dir="rtl" class="card m-auto w-[min(90vw,26rem)] p-5 text-foreground backdrop:bg-black/60"
  aria-labelledby="close-ticket-title">
  <h2 id="close-ticket-title" class="font-bold">بستن تیکت</h2>
  <p class="my-4 break-words">آیا از بستن تیکت «{{ visibleTicket()?.subject }}» اطمینان دارید؟</p>
  <div class="flex gap-2">
    <button type="button" class="secondary" autofocus (click)="confirmation.close()">انصراف</button>
    <button type="button" class="danger" [disabled]="locked() || !enabled()" (click)="confirmClose()">بستن تیکت</button>
  </div>
</dialog>
`, styles: [`header,aside,dialog{overflow-wrap:anywhere}.card{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));box-shadow:0 1px 3px rgb(15 23 42/.08)}.input{width:100%;min-height:2.75rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;background:rgb(var(--color-background));padding-inline:.75rem}.primary,.secondary,.danger{display:inline-flex;min-height:2.65rem;align-items:center;justify-content:center;border-radius:.75rem;padding-inline:1rem;font-size:.85rem;font-weight:700}.primary{background:rgb(var(--color-primary));color:white}.danger{background:rgb(var(--color-danger));color:white}.secondary{border:1px solid rgb(var(--color-border))}.message{min-width:0;overflow-wrap:anywhere;width:100%;max-width:46rem;border:1px solid rgb(var(--color-border));border-radius:1rem;padding:1rem}.employer{background:rgb(var(--color-background)/.65)}.internal{background:rgb(var(--color-primary)/.08);border-color:rgb(var(--color-primary)/.2)}.attachment{display:flex;align-items:center;gap:.5rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding:.6rem}.file-chip{border:1px solid rgb(var(--color-border));border-radius:.6rem;padding:.35rem .6rem;font-size:.75rem}.file-chip button{color:rgb(var(--color-danger));margin-right:.4rem}button:disabled{opacity:.5}dt{color:rgb(var(--color-muted));font-size:.75rem}dd{margin-top:.25rem;font-weight:700}`] })
export class EmployerTicketViewComponent {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly badge = inject(EmployerTicketCountService);
  private readonly confirmation = viewChild<ElementRef<HTMLDialogElement>>('confirmation');
  private session = this.auth.serverSession();
  private id = '';
  private request?: Subscription;
  private mutation?: Subscription;
  private pending?: Command;
  draft = '';
  readonly files = signal<readonly File[]>([]);
  readonly fileError = signal('');
  readonly commandError = signal('');
  readonly sending = signal(false);
  readonly uncertain = signal(false);
  readonly stale = signal(false);
  readonly locked = computed(() => this.sending() || this.uncertain() || this.stale());
  readonly accept = computed(() => (this.ticket()?.fileExtensions ?? []).map(ext => '.' + ext).join(','));
  readonly enabled = computed(() => {
    const t = this.ticket();
    return !!t && this.session === this.auth.serverSession() && this.session?.role_id === 2 &&
      t.commandsEnabled === true && /^[a-f0-9]{64}$/.test(t.version ?? '') &&
      typeof t.fromEmployee === 'boolean' && Array.isArray(t.fileExtensions) &&
      ['بسته شده', 'جواب داده شده', 'نیاز به بررسی'].includes(t.status ?? '');
  });
  private downloadRequest?: Subscription;
  readonly ticket = signal<Ticket | null>(null);
  readonly visibleTicket = computed(() => this.session === this.auth.serverSession() ? this.ticket() : null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly downloading = signal(false);
  readonly downloadError = signal('');

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      this.confirmation()?.nativeElement.close();
      this.mutation?.unsubscribe();
      this.pending = undefined;
      this.sending.set(false);
      this.uncertain.set(false);
      this.clearDraft();
      this.id = params.get('id') ?? '';
      this.session = this.auth.serverSession();
      this.load(this.route.snapshot.queryParamMap.has('close'));
    });
  }

  load(confirmClose = false): void {
    this.request?.unsubscribe();
    this.downloadRequest?.unsubscribe();
    this.ticket.set(null);
    this.error.set('');
    this.commandError.set('');
    this.stale.set(false);
    this.downloadError.set('');
    const id = this.id;
    if (this.session !== this.auth.serverSession() || this.session?.role_id !== 2 ||
        !/^[1-9][0-9]{0,9}$/.test(id) || Number(id) > 2147483647) {
      this.unavailable();
      return;
    }
    this.loading.set(true);
    this.request = this.http.get<Ticket>(base + id).pipe(
      timeout(15000), takeUntilDestroyed(this.destroy)
    ).subscribe({
      next: value => {
        if (this.session !== this.auth.serverSession() || value?.id !== Number(id) || !Array.isArray(value.messages)) {
          this.unavailable();
          return;
        }
        this.ticket.set(value);
        this.loading.set(false);
        if (confirmClose && this.enabled() && value.status !== 'بسته شده') {
          this.confirmation()?.nativeElement.showModal();
        }
      },
      error: () => this.unavailable()
    });
  }

  private clearDraft(): void {
    this.draft = '';
    this.files.set([]);
    this.fileError.set('');
  }

  selectFiles(selected: readonly File[]): void {
    if (this.locked() || !this.enabled()) return;
    const files = [...this.files(), ...selected];
    const extensions = this.ticket()!.fileExtensions;
    const error = files.length > 5 ? 'حداکثر ۵ فایل مجاز است.'
      : files.some(f => !f.size || f.size > 10485760) ? 'حجم هر فایل باید بین ۱ بایت و ۱۰ مگابایت باشد.'
      : files.some(f => !f.name.includes('.') || !extensions.includes(f.name.split('.').pop()!.toLowerCase()))
        ? 'نوع فایل مجاز نیست.' : '';
    this.fileError.set(error);
    if (!error) this.files.set(files);
  }

  remove(index: number): void {
    if (this.locked()) return;
    this.files.update(files => files.filter((_, i) => i !== index));
    this.fileError.set('');
  }

  reply(): void {
    const ticket = this.ticket();
    if (!ticket || !this.enabled() || this.locked() || ticket.status === 'بسته شده' || this.fileError()) return;
    const message = this.draft.trim();
    if (!message || message.length > 2000) {
      this.commandError.set('متن پاسخ الزامی است و حداکثر ۲۰۰۰ کاراکتر دارد.');
      return;
    }
    const body = new FormData();
    body.append('message', message);
    for (const file of this.files()) body.append('files', file);
    this.send({ticket, body, expectedState: ticket.fromEmployee ? 1 : 3, key: crypto.randomUUID()});
  }

  toggleClosed(): void {
    const ticket = this.ticket();
    if (!ticket || !this.enabled() || this.locked()) return;
    if (ticket.status !== 'بسته شده') {
      this.confirmation()?.nativeElement.showModal();
      return;
    }
    this.send({ticket, body: {closed: false}, expectedState: 3, key: crypto.randomUUID()});
  }

  confirmClose(): void {
    const dialog = this.confirmation()?.nativeElement;
    const ticket = this.ticket();
    if (!dialog?.open || !ticket || !this.enabled() || this.locked() || ticket.status === 'بسته شده') return;
    dialog.close();
    this.send({ticket, body: {closed: true}, expectedState: 2, key: crypto.randomUUID()});
  }

  retry(): void {
    if (this.uncertain() && this.pending && !this.sending() && this.enabled()) this.send(this.pending);
  }

  private send(command: Command): void {
    const {ticket, body, key, expectedState} = command;
    const reply = body instanceof FormData;
    const headers = {...accountCsrf(), 'If-Match': '"' + ticket.version + '"', 'Idempotency-Key': key};
    this.pending = command;
    this.sending.set(true);
    this.commandError.set('');
    const url = base + ticket.id;
    const result = reply ? this.http.post<Receipt>(url + '/replies', body, {headers})
      : this.http.patch<Receipt>(url + '/status', body, {headers});
    this.mutation = result.pipe(timeout(60000), takeUntilDestroyed(this.destroy),
      finalize(() => this.sending.set(false))).subscribe({
      next: receipt => {
        if (!this.enabled() || this.ticket() !== ticket) {
          this.unavailable();
          return;
        }
        if (receipt?.id !== ticket.id || receipt.state !== expectedState ||
            !/^[a-f0-9]{64}$/.test(receipt.version) || receipt.version === ticket.version ||
            (reply ? !Number.isSafeInteger(receipt.messageId) || receipt.messageId! <= 0 : receipt.messageId !== null)) {
          this.unknownResult();
          return;
        }
        this.pending = undefined;
        this.uncertain.set(false);
        if (reply) this.clearDraft();
        this.badge.refresh();
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        if (this.session !== this.auth.serverSession() || [401, 403, 404].includes(error.status)) {
          this.badge.clear();
          this.unavailable();
        } else if ([409, 412, 428].includes(error.status)) {
          this.pending = undefined;
          this.uncertain.set(false);
          this.badge.refresh();
          this.stale.set(true);
          this.commandError.set('اطلاعات تیکت تغییر کرده است. آخرین وضعیت را دریافت کنید.');
        } else if ([400, 413, 415, 422].includes(error.status)) {
          this.pending = undefined;
          this.uncertain.set(false);
          this.commandError.set('متن یا پیوست‌های پاسخ معتبر نیستند. اطلاعات را بررسی کنید.');
        } else {
          this.unknownResult();
        }
      }
    });
  }

  private unknownResult(): void {
    this.badge.clear();
    this.uncertain.set(true);
    this.commandError.set('نتیجهٔ درخواست تأیید نشد. برای جلوگیری از ثبت تکراری، همان درخواست را دوباره بفرستید.');
  }

  private unavailable(): void {
    this.confirmation()?.nativeElement.close();
    this.ticket.set(null);
    this.pending = undefined;
    this.uncertain.set(false);
    this.clearDraft();
    this.loading.set(false);
    this.error.set('تیکت در دسترس نیست.');
  }

  download(message: Message, file: Attachment): void {
    const ticket = this.ticket();
    if (!ticket || this.session !== this.auth.serverSession() || !ticket.messages.includes(message) || !message.attachments.includes(file) ||
        this.downloading() || (file.id !== null && !/^[1-9][0-9]*$/.test(file.id))) return;
    this.downloadError.set('');
    this.downloading.set(true);
    const url = base + ticket.id + '/messages/' + message.id +
      (file.id === null ? '/attachment' : '/attachments/' + file.id);
    this.downloadRequest = this.http.get(url, { responseType: 'blob' }).pipe(
      timeout(60000), takeUntilDestroyed(this.destroy), finalize(() => this.downloading.set(false))
    ).subscribe({
      next: blob => {
        if (this.session !== this.auth.serverSession() || this.ticket() !== ticket) return;
        if (blob.type !== 'application/octet-stream' || blob.size !== file.size) {
          this.downloadError.set('نوع یا اندازهٔ فایل دریافتی با پیوست مطابقت ندارد.');
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      },
      error: () => this.downloadError.set('دریافت پیوست انجام نشد.')
    });
  }

  size(value: number): string {
    return value < 1048576 ? `${Math.ceil(value / 1024)} کیلوبایت` : `${(value / 1048576).toFixed(1)} مگابایت`;
  }

  statusClass(status: string): string {
    const color = status === 'نیاز به بررسی' ? 'bg-warning/15 text-warning'
      : status === 'جواب داده شده' ? 'bg-success/15 text-success' : 'bg-muted/15 text-muted';
    return 'inline-flex rounded-full px-3 py-1 text-xs font-bold ' + color;
  }
}
