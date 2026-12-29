import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { TicketReviewCountService } from '../../../../core/fish24/tickets/ticket-review-count.service';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { distinctUntilChanged, finalize, map, Subscription, timeout } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { TicketAttachmentPickerComponent } from '../../../../shared/fish24/tickets/ticket-attachment-picker.component';
import { accountCsrf } from '../accounts/account-editor.model';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';

interface Attachment {
  id: string | null;
  source: 'extension' | 'legacy';
  name: string;
  size: number;
  position: number;
}

interface Referral {
  id: string;
  fromName: string | null;
  toName: string;
  actorName: string | null;
  actorRole: string;
  occurredTehran: string;
  gapBefore: boolean;
}

interface Command {
  operation: 'replies' | 'status' | 'referrals';
  ticketId: number;
  version: string;
  key: string;
  body: FormData | {closed: boolean} | {roleId: number};
  state: number;
  recipientRoleId: number;
}

interface CommandResult {
  id: number;
  state: number;
  recipientRoleId: number;
  messageId: number | null;
  version: string;
}

interface TicketMessage {
  attachments?: Attachment[];
  authorRole?: string | null;
  id: number;
  authorName: string | null;
  type: boolean;
  sentAtDisplay: string | null;
  text: string | null;
  hasAttachment: boolean;
  attachmentSize: number | null;
}

interface TicketDetail {
  version: string | null;
  recipientRoleId: number;
  capabilities?: {commands: boolean; multiAttachment: boolean; referralAudit: boolean; fileExtensions: string[]};
  referrals?: Referral[] | null;
  unrecordedChange?: boolean | null;
  id: number;
  state: number;
  status: string | null;
  subject: string | null;
  senderName: string | null;
  senderMobile: string | null;
  companyName: string | null;
  companyAmbiguous: boolean;
  workshopName: string | null;
  recipientName: string | null;
  recipientRemoved: boolean | null;
  createdAtDisplay: string | null;
  updatedAtDisplay: string | null;
  messages: TicketMessage[];
}

@Component({
  selector: 'app-internal-ticket-view',
  standalone: true,
  imports: [ContentSkeletonComponent, RouterLink, IconComponent, FormsModule, TicketAttachmentPickerComponent],
  templateUrl: './internal-ticket-view.component.html',
  styles: [`.card{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));box-shadow:0 1px 3px rgb(15 23 42/.08)}.input{width:100%;min-height:2.75rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;background:rgb(var(--color-background));padding-inline:.75rem}.primary,.secondary,.danger{display:inline-flex;min-height:2.6rem;align-items:center;justify-content:center;border-radius:.75rem;padding-inline:1rem;font-size:.85rem;font-weight:700}.primary{background:rgb(var(--color-primary));color:#fff}.danger{background:rgb(var(--color-danger));color:#fff}.secondary{border:1px solid rgb(var(--color-border))}.message{width:100%;max-width:46rem;border:1px solid rgb(var(--color-border));border-radius:1rem;padding:1rem}.employer{background:rgb(var(--color-background)/.7)}.internal{background:rgb(var(--color-primary)/.08);border-color:rgb(var(--color-primary)/.2)}.attachment{display:flex;align-items:center;gap:.5rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;padding:.6rem}.chip{border:1px solid rgb(var(--color-border));border-radius:.5rem;padding:.35rem .6rem;font-size:.75rem}.chip button{color:rgb(var(--color-danger))}dt{color:rgb(var(--color-muted));font-size:.75rem}dd{margin-top:.2rem;font-weight:700}
    .message,.attachment,main,aside{min-width:0}
    .message,dd,h1{overflow-wrap:anywhere}
    button:disabled,select:disabled,textarea:disabled{opacity:.6;cursor:not-allowed}
  `]
})
export class InternalTicketViewComponent {
  private readonly http = inject(HttpClient);
  private readonly reviews = inject(TicketReviewCountService);
  private readonly destroy = inject(DestroyRef);
  private readonly base = '/api/internal/tickets';
  private request?: Subscription;
  private downloadRequest?: Subscription;
  private rolesRequest?: Subscription;
  private commandRequest?: Subscription;
  private id = 0;
  readonly roles = signal<{id: number; name: string}[]>([]);
  readonly roleError = signal('');
  readonly roleLoading = signal(false);
  readonly selectedRole = signal<number | null>(null);
  readonly files = signal<readonly File[]>([]);
  readonly draft = signal('');
  readonly fileError = signal('');
  readonly commandError = signal('');
  readonly notice = signal('');
  readonly saving = signal(false);
  readonly stale = signal(false);
  readonly uncertain = signal<Command | null>(null);
  readonly enabled = computed(() => {
    const t = this.ticket();
    return !!t?.capabilities?.commands && /^[a-f0-9]{64}$/.test(t.version ?? '') &&
      [1, 2, 3].includes(t.state);
  });
  readonly locked = computed(() => this.saving() || this.stale() || !!this.uncertain());
  readonly extensions = computed(() => this.ticket()?.capabilities?.fileExtensions ?? []);
  readonly accepts = computed(() => this.extensions().map(ext => '.' + ext).join(','));
  readonly canAttach = computed(() => !!this.ticket()?.capabilities?.multiAttachment && this.extensions().length > 0);
  readonly canRefer = computed(() => this.enabled() && this.ticket()?.state !== 2 &&
    !!this.ticket()?.capabilities?.referralAudit);
  readonly ticket = signal<TicketDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly downloadError = signal('');
  readonly downloading = signal<number | null>(null);

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(
      map(params => params.get('id')),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroy)
    ).subscribe(raw => {
      this.commandRequest?.unsubscribe();
      this.uncertain.set(null);
      this.draft.set('');
      this.files.set([]);
      this.notice.set('');
      this.commandError.set('');
      this.fileError.set('');
      this.id = raw && /^[0-9]+$/.test(raw) ? Number(raw) : 0;
      this.load();
    });
  }

  load() {
    if (this.saving()) return;
    this.rolesRequest?.unsubscribe();
    this.roles.set([]);
    this.roleError.set('');
    this.selectedRole.set(null);
    this.request?.unsubscribe();
    this.downloadRequest?.unsubscribe();
    this.ticket.set(null);
    this.error.set('');
    this.downloadError.set('');
    if (this.id < 1 || this.id > 2147483647) {
      this.error.set('شناسهٔ تیکت نامعتبر است.');
      return;
    }
    this.loading.set(true);
    this.request = this.http.get<TicketDetail>(this.base + '/' + this.id).pipe(
      timeout(15000), takeUntilDestroyed(this.destroy), finalize(() => this.loading.set(false))
    ).subscribe({
      next: result => {
        if (result?.id !== this.id || !Array.isArray(result.messages)) {
          this.error.set('جزئیات تیکت قابل تأیید نیست.');
          return;
        }
        this.ticket.set(result);
        this.stale.set(false);
        if (!this.uncertain()) this.commandError.set('');
        if (this.canRefer()) this.loadRoles();
      },
      error: e => this.error.set(this.message(e, false))
    });
  }

  loadRoles() {
    if (!this.canRefer()) return;
    this.rolesRequest?.unsubscribe();
    this.roles.set([]);
    this.roleError.set('');
    this.roleLoading.set(true);
    this.rolesRequest = this.http.get<{items: {id: number; name: string}[]}>(this.base + '/referral-roles').pipe(
      timeout(15000), takeUntilDestroyed(this.destroy), finalize(() => this.roleLoading.set(false))
    ).subscribe({
      next: result => this.roles.set(result.items.filter(r => r.id === 1 || (r.id >= 4 && r.id <= 199))),
      error: () => this.roleError.set('دریافت نقش‌های مجاز انجام نشد.')
    });
  }

  selectFiles(selected: readonly File[]) {
    if (this.locked() || !this.canAttach()) return;
    const files = [...this.files(), ...selected];
    const error = this.validateFiles(files);
    this.fileError.set(error);
    if (!error) this.files.set(files);
  }

  removeFile(index: number) {
    if (this.locked()) return;
    this.files.set(this.files().filter((_, i) => i !== index));
    this.fileError.set('');
  }

  private validateFiles(files: readonly File[]): string {
    if (files.length > 5) return 'حداکثر ۵ فایل مجاز است.';
    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (ext === 'doc' || ext === 'xls') return 'فایل‌های قدیمی DOC و XLS پشتیبانی نمی‌شوند.';
      if (!file.name.includes('.') || !this.extensions().includes(ext)) return 'نوع فایل مجاز نیست.';
      if (!file.size || file.size > 10 * 1024 * 1024) return 'حجم هر فایل باید بین ۱ بایت و ۱۰ مگابایت باشد.';
    }
    return '';
  }

  reply(event: Event) {
    event.preventDefault();
    const t = this.ticket();
    if (!t || !this.enabled() || this.locked() || t.state === 2) return;
    const message = this.draft().trim();
    if (!message || message.length > 2000) {
      this.commandError.set('متن پاسخ الزامی است و حداکثر ۲۰۰۰ کاراکتر دارد.');
      return;
    }
    const error = this.validateFiles(this.files());
    this.fileError.set(error);
    if (error || (this.files().length && !this.canAttach())) return;
    const body = new FormData();
    body.append('message', message);
    for (const file of this.files()) body.append('files', file);
    this.start('replies', body, 1, t.recipientRoleId);
  }

  toggleClosed() {
    const t = this.ticket();
    if (!t || !this.enabled() || this.locked()) return;
    const closed = t.state !== 2;
    this.start('status', {closed}, closed ? 2 : 3, t.recipientRoleId);
  }

  refer() {
    const t = this.ticket();
    const roleId = this.selectedRole();
    if (!t || !this.canRefer() || this.locked() || !roleId || roleId === t.recipientRoleId ||
        !this.roles().some(role => role.id === roleId)) return;
    this.start('referrals', {roleId}, t.state, roleId);
  }

  private start(operation: Command['operation'], body: Command['body'], state: number, recipientRoleId: number) {
    const t = this.ticket();
    if (!t?.version || this.locked()) return;
    this.send({operation, body, state, recipientRoleId, ticketId: t.id, version: t.version,
               key: crypto.randomUUID()});
  }

  retryUncertain() {
    const previous = this.uncertain();
    if (previous && !this.saving() && previous.ticketId === this.id) this.send(previous);
  }

  private send(command: Command) {
    this.saving.set(true);
    this.commandError.set('');
    this.notice.set('');
    const headers = {...accountCsrf(), 'If-Match': '"' + command.version + '"', 'Idempotency-Key': command.key};
    const url = this.base + '/' + command.ticketId + '/' + command.operation;
    this.commandRequest = this.http.request<CommandResult>(command.operation === 'status' ? 'PATCH' : 'POST',
      url, {body: command.body, headers}).pipe(timeout(60000), takeUntilDestroyed(this.destroy),
      finalize(() => this.saving.set(false))).subscribe({
        next: result => {
          if (result?.id !== command.ticketId || result.state !== command.state ||
              result.recipientRoleId !== command.recipientRoleId || !/^[a-f0-9]{64}$/.test(result.version) ||
              (command.operation === 'replies' ? !Number.isSafeInteger(result.messageId) || result.messageId! < 1 :
                result.messageId !== null)) {
            this.markUncertain(command);
            return;
          }
          this.uncertain.set(null);
          if (command.operation === 'replies') {
            this.draft.set('');
            this.files.set([]);
            this.fileError.set('');
          }
          this.notice.set('عملیات ثبت شد.');
          this.saving.set(false);
          this.reviews.refresh();
          this.load();
        },
        error: (error: HttpErrorResponse) => {
          if (!error.status || error.status >= 500) {
            this.markUncertain(command);
            return;
          }
          this.uncertain.set(null);
          if (error.status === 412 || error.status === 409) {
            this.stale.set(true);
            this.commandError.set('وضعیت تیکت تغییر کرده یا عملیات مجاز نیست. جزئیات را به‌روز کنید.');
          } else if (error.status === 413) {
            this.commandError.set('حجم پیوست یا درخواست از سقف مجاز بیشتر است.');
          } else if (error.status === 422) {
            this.commandError.set(error.error?.error?.code === 'FORMAT_VALIDATOR_UNAVAILABLE'
              ? 'اعتبارسنجی این نوع فایل در دسترس نیست. DOC و XLS پشتیبانی نمی‌شوند.'
              : 'متن یا پیوست معتبر نیست. فایل‌های دارای محتوای فعال، پیوند خارجی یا ساختار نامعتبر پذیرفته نمی‌شوند.');
          } else {
            this.commandError.set(this.message(error, false));
          }
        }
      });
  }

  private markUncertain(command: Command) {
    this.uncertain.set(command);
    this.reviews.clear();
    this.commandError.set('نتیجهٔ عملیات تأیید نشد. برای بررسی، همان درخواست را با همان شناسه دوباره ارسال کنید.');
  }

  attachments(ticket: TicketDetail, message: TicketMessage): Attachment[] {
    if (message.attachments) return message.attachments;
    if (!message.hasAttachment || message.attachmentSize === null) return [];
    return [{id: null, source: 'legacy', size: message.attachmentSize, position: 1,
             name: this.filename(ticket.id, message.id)}];
  }

  download(message: TicketMessage, file: Attachment) {
    const ticket = this.ticket();
    if (!ticket || !ticket.messages.includes(message) || this.downloading() !== null) return;
    if (file.source === 'extension' && !/^[1-9][0-9]*$/.test(file.id ?? '')) return;
    this.downloadError.set('');
    this.downloading.set(message.id);
    const url = this.base + '/' + ticket.id + '/messages/' + message.id +
      (file.source === 'extension' ? '/attachments/' + file.id : '/attachment');
    this.downloadRequest = this.http.get(url, { responseType: 'blob' }).pipe(
      timeout(60000), takeUntilDestroyed(this.destroy), finalize(() => this.downloading.set(null))
    ).subscribe({
      next: blob => {
        if (blob.type !== 'application/octet-stream' || blob.size !== file.size) {
          this.downloadError.set('نوع یا اندازهٔ فایل دریافتی با پیوست مطابقت ندارد.');
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = file.source === 'legacy' ? this.filename(ticket.id, message.id) : file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      },
      error: e => this.downloadError.set(this.message(e, true))
    });
  }

  filename(ticketId: number, messageId: number) {
    return 'ticket-' + ticketId + '-message-' + messageId + '.bin';
  }

  size(bytes: number) {
    if (bytes < 1024) return bytes + ' بایت';
    return bytes < 1048576 ? Math.ceil(bytes / 1024) + ' کیلوبایت' : (bytes / 1048576).toFixed(1) + ' مگابایت';
  }

  statusClass(state: number) {
    const color = state === 3 ? 'bg-warning/15 text-warning' : state === 1 ? 'bg-success/15 text-success' : 'bg-muted/15 text-muted';
    return 'inline-flex rounded-full px-3 py-1 text-xs font-bold ' + color;
  }

  private message(error: HttpErrorResponse, file: boolean) {
    if (error.status === 401) return 'نشست پایان یافته است. دوباره وارد شوید.';
    if (error.status === 403) return 'مجوز دسترسی به این بخش را ندارید.';
    if (error.status === 404) return file ? 'پیوست یافت نشد.' : 'تیکت یافت نشد.';
    if (error.status === 413) return file ? 'حجم پیوست از سقف دانلود بیشتر است.' : 'گفت‌وگو از سقف دریافت یکجا بیشتر است.';
    return file ? 'دریافت پیوست انجام نشد.' : 'دریافت جزئیات تیکت انجام نشد.';
  }
}
