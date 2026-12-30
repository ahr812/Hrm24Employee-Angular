import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { TicketReviewCountService } from '../../../../core/fish24/tickets/ticket-review-count.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timeout, finalize, catchError, from, EMPTY, switchMap } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EmployerTicketRecord, Fish24TicketStatus } from '../../../../core/fish24/tickets/fish24-ticket-preview.service';
import { InternalListColumn, InternalListSort, nextInternalListSort } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';

export interface InternalTicketFilters { readonly status: 'all' | Fish24TicketStatus; readonly title: string; readonly department: string; }
export const INTERNAL_TICKET_LIST_ID='internal-tickets'; export const INTERNAL_TICKET_DEFAULTS:InternalTicketFilters={status:'all',title:'',department:'all'};
export function validateInternalTicketFilters(value:unknown):InternalTicketFilters|null{if(typeof value!=='object'||value===null)return null;const v=value as Partial<InternalTicketFilters>;const legacy:Record<string,string>={management:'role:super-admin',sales:'role:sales-expert',support:'role:support-expert'};return{status:v.status==='نیاز به بررسی'||v.status==='جواب داده شده'||v.status==='بسته شده'?v.status:'all',title:typeof v.title==='string'?v.title.slice(0,200):'',department:v.department==='management'||v.department==='sales'||v.department==='support'||(typeof v.department==='string'&&/^role:[a-zA-Z0-9_-]{1,100}$/.test(v.department))?(legacy[v.department]??v.department):'all'};}
export function filterInternalTickets(rows:readonly EmployerTicketRecord[],f:InternalTicketFilters,recipientMatches:(row:EmployerTicketRecord,selection:string)=>boolean=(row,selection)=>row.recipientDepartment===selection):readonly EmployerTicketRecord[]{const q=f.title.trim().toLocaleLowerCase('fa-IR');return rows.filter(r=>(f.status==='all'||r.status===f.status)&&(!q||r.subject.toLocaleLowerCase('fa-IR').includes(q))&&(f.department==='all'||recipientMatches(r,f.department)));}

@Component({selector:'app-internal-tickets',standalone:true,imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, FormsModule,IconComponent,RouterLink],template:`<div class="mx-auto max-w-[95%] space-y-4" dir="rtl"><header class="flex items-center gap-3"><div class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10"><ui-icon name="ticket" [size]="26" class="text-primary"></ui-icon></div><div><h1 class="text-2xl font-bold text-primary sm:text-3xl">مدیریت تیکت‌ها</h1><p class="text-sm text-muted">تاریخچه مشترک تیکت‌های کارفرمایان</p></div></header>
<section class="card p-4"><h2 class="mb-3 text-lg font-extrabold">جستجو</h2><form class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" (submit)="apply($event)"><div><label class="label">وضعیت</label><select [(ngModel)]="draft.status" name="status" class="input"><option value="all">همه وضعیت‌ها</option><option value="نیاز به بررسی">نیاز به بررسی</option><option value="جواب داده شده">جواب داده شده</option><option value="بسته شده">بسته شده</option></select></div><div><label class="label">عنوان تیکت</label><input name="title" [(ngModel)]="draft.title" maxlength="200" class="input"></div><div><label class="label">دریافت‌کننده</label><select [(ngModel)]="draft.department" name="department" class="input" [disabled]="recipientLoading() || !!recipientError()"><option value="">همه نقش‌ها</option>@if(unavailableSelection()){<option [value]="draft.department">شناسه {{draft.department}} (نام در دسترس نیست)</option>}@for(role of departments();track role.id){<option [value]="role.id">{{role.name}}</option>}</select>@if(recipientLoading()){<app-content-skeleton shape="inline" label="در حال دریافت نقش‌ها..." />}@if(recipientError()){<p role="alert">{{recipientError()}}</p><button type="button" class="secondary" (click)="loadRecipients()">تلاش دوباره</button>}</div><div class="flex gap-2 xl:col-span-3 xl:justify-end"><button class="primary" type="submit">جستجو</button><button class="secondary" type="button" (click)="showAll()">مشاهده همه</button></div></form></section>
<section class="card overflow-hidden"><p class="px-4 pt-3">نیاز به بررسی: {{needsReviewCount() === null ? "—" : number(needsReviewCount()!)}}</p>@if(exportError()){<p role="alert" class="px-4">{{exportError()}}</p>}@if(filterError()){<p role="alert" class="px-4">{{filterError()}}</p>}<div class="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between"><h2 class="text-lg font-extrabold">لیست تیکت‌ها<app-list-total [total]="loading() || error() ? null : total()" /></h2><div class="flex gap-2"><button type="button" class="toolbar" (click)="chooser.set(!chooser())">انتخاب ستون</button>@if(canExport()){<button type="button" class="toolbar" [disabled]="!exportReady()" (click)="exportRows()">{{exporting() ? "در حال دریافت Excel…" : "Excel"}}</button>}</div></div>@if(chooser()){<div class="flex flex-wrap gap-2 border-b border-border p-3">@for(c of columns;track c.id){<label class="choice"><input type="checkbox" [checked]="visible(c.id)" [disabled]="only(c.id)" (change)="toggle(c.id,$event)">{{c.label}}</label>}<button type="button" class="text-xs font-bold text-primary" (click)="restore()">ستون‌های پیش‌فرض</button></div>}
<div appGridScroll class="max-h-[58vh] max-w-full overflow-auto"><table class="w-full min-w-max text-sm"><thead class="sticky top-0 z-20 bg-background/95 dark:bg-slate-900/95"><tr>@for(c of visibleColumns();track c.id){<th [attr.data-grid-column]="c.id" class="px-2 py-3 text-right" [style.min-width]="c.minWidth"><button type="button" class="flex w-full justify-between" [disabled]="!canSort(c.id)" [title]="canSort(c.id) ? 'مرتب‌سازی ' + c.label : 'مرتب‌سازی ستونی فعلاً در دسترس نیست'" [attr.aria-label]="'مرتب‌سازی ' + c.label" (click)="cycleSort(c.id)"><span>{{c.label}}</span><span>{{sort().columnId === c.id ? (sort().direction === 'asc' ? '▲' : sort().direction === 'desc' ? '▼' : '') : ''}}</span></button></th>}<th data-grid-column="__actions" class="sticky left-0 min-w-24 bg-background/95 px-2">عملیات</th></tr><tr>@for(c of visibleColumns();track c.id){<th class="px-2 pb-2"><input type="search" class="header-search" maxlength="200" [value]="headerSearch[c.id] || ''" (input)="setHeader(c.id,$event)" [attr.aria-label]="'جستجو در '+c.label"></th>}<th class="sticky left-0 bg-background/95"></th></tr></thead><tbody class="divide-y divide-border">@for(row of pageRows();track row.id){<tr>@for(c of visibleColumns();track c.id){<td class="px-2 py-3" [attr.dir]="c.ltr?'ltr':null">@if(c.id==='status'){<span [class]="statusClass(row.status)">{{row.status}}</span>}@else{ {{cell(c,row)}} }</td>}<td class="sticky left-0 bg-surface px-2 text-center"><a class="op" [routerLink]="['/fish24/internal/tickets',row.id]" title="مشاهده جزئیات" [attr.aria-label]="'مشاهده جزئیات تیکت '+row.id"><ui-icon name="eye" [size]="16"/></a></td></tr>}@if(!pageRows().length){<tr><td [attr.colspan]="visibleColumns().length+1" class="p-10 text-center">@if(loading()){<app-content-skeleton label="در حال دریافت تیکت‌ها…" />} @else if(error()){<span role="alert">{{error()}}</span> <button type="button" class="secondary" (click)="load(page())">تلاش دوباره</button>} @else {رکوردی پیدا نشد.}</td></tr>}</tbody></table></div><div class="flex items-center justify-between border-t border-border p-3"><span>صفحه {{page()}} از {{pageCount()}}</span><div class="flex gap-2"><button class="secondary" [disabled]="loading() || !!error() || page()<=1" (click)="load(page()-1)">قبلی</button><button class="secondary" [disabled]="loading() || !!error() || page()>=pageCount()" (click)="load(page()+1)">بعدی</button></div></div></section></div>`,styles:[`.card{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));box-shadow:0 1px 3px rgb(15 23 42/.08)}.label{display:block;margin-bottom:.35rem;font-size:.8rem;font-weight:700}.input{width:100%;min-height:2.75rem;border:1px solid rgb(var(--color-border));border-radius:.75rem;background:rgb(var(--color-background));padding-inline:.75rem}.primary,.secondary,.toolbar{display:inline-flex;min-height:2.5rem;align-items:center;justify-content:center;border-radius:.75rem;padding-inline:.85rem;font-size:.8rem;font-weight:700}.primary{background:rgb(var(--color-primary));color:white}.secondary,.toolbar{border:1px solid rgb(var(--color-border))}.header-search{height:2.25rem;width:100%;border:1px solid rgb(var(--color-border));border-radius:.5rem;background:rgb(var(--color-surface));padding-inline:.5rem}.choice{display:flex;align-items:center;gap:.4rem;border:1px solid rgb(var(--color-border));border-radius:.5rem;padding:.4rem .6rem;font-size:.75rem}.op{display:inline-flex;height:2rem;width:2rem;align-items:center;justify-content:center;border:1px solid rgb(var(--color-primary)/.4);border-radius:.5rem;color:rgb(var(--color-primary))}`]})
export class InternalTicketsComponent {
  private readonly http = inject(HttpClient);
  private readonly reviews = inject(TicketReviewCountService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly prefs = inject(InternalListPreferencesService);
  private request?: Subscription;
  private recipientRequest?: Subscription;
  headerSearch: Record<string,string> = {};

  readonly columns: readonly InternalListColumn<TicketRow>[] = [
    {id:'id', label:'شناسه', value:r=>r.id, minWidth:'7rem', ltr:true},
    {id:'recipient', label:'دریافت‌کننده', value:r=>r.recipientName ?? String(r.recipientRoleId), minWidth:'9rem'},
    {id:'subject', label:'عنوان‌تیکت', value:r=>r.subject, minWidth:'18rem'},
    {id:'mobile', label:'موبایل‌ارسال‌کننده', value:r=>r.senderMobile, minWidth:'10rem', ltr:true},
    {id:'name', label:'نام‌ارسال‌کننده', value:r=>r.senderName, minWidth:'11rem'},
    {id:'company', label:'شرکت‌ارسال‌کننده', value:r=>r.companyName, minWidth:'14rem'},
    {id:'status', label:'وضعیت', value:r=>r.status, minWidth:'10rem'},
    {id:'updated', label:'بروز‌رسانی', value:r=>r.updatedAtDisplay, minWidth:'11rem', ltr:true},
  ];
  readonly defaults = this.columns.map(c=>c.id);
  readonly selected = signal(this.prefs.load(INTERNAL_TICKET_LIST_ID, this.defaults, this.defaults));
  readonly visibleColumns = computed(()=>this.columns.filter(c=>this.selected().includes(c.id)));
  private readonly permissions = inject(Fish24PermissionService);
  readonly canExport = computed(()=>this.permissions.canExport(null,[1008]));
  readonly sort = signal<InternalListSort>({columnId:null,direction:null});
  readonly exporting = signal(false);
  readonly exportError = signal('');
  private listRevision = 0;
  readonly chooser = signal(false);
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filterError = signal('');
  readonly pageRows = signal<TicketRow[]>([]);
  readonly total = signal<number | null>(null);
  readonly needsReviewCount = signal<number | null>(null);
  readonly pageCount = computed(()=>Math.max(1, Math.ceil((this.total() ?? 0)/LIST_PAGE_SIZE)));
  readonly departments = signal<{id:string; name:string}[]>([]);
  private applied = this.prefs.loadFilters(INTERNAL_TICKET_LIST_ID, INTERNAL_TICKET_DEFAULTS, value => {
    const saved = validateInternalTicketFilters(value);
    if (!saved) return null;
    const department = (value as InternalTicketFilters).department;
    return {...saved, title:saved.title.trim(), department: typeof department === 'string' && /^\d{1,10}$/.test(department) ? department : ''};
  });
  draft = {...this.applied, department: this.applied.department === 'all' ? '' : this.applied.department};
  readonly recipientLoading = signal(false);
  readonly recipientError = signal('');
  unavailableSelection() {
    return !!this.draft.department && !this.departments().some(role => role.id === this.draft.department);
  }

  loadRecipients() {
    this.recipientRequest?.unsubscribe();
    this.recipientLoading.set(true);
    this.recipientError.set('');
    this.departments.set([]);
    this.recipientRequest = this.http.get<{items:{id:number; name:string}[]}>('/api/internal/tickets/recipients')
      .pipe(timeout(20000),takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.departments.set(result.items.map(role => ({id:String(role.id),name:role.name})));
          this.recipientLoading.set(false);
        },
        error: () => {
          this.recipientLoading.set(false);
          this.recipientError.set('دریافت نام نقش‌های گیرنده انجام نشد.');
        },
      });
  }

  constructor() { this.loadRecipients(); this.load(1); }

  load(page: number) {
    this.listRevision++;
    this.exportError.set('');
    this.request?.unsubscribe();
    this.page.set(page);
    this.loading.set(true);
    this.error.set('');
    this.pageRows.set([]);
    this.total.set(null);
    this.needsReviewCount.set(null);
    const session = this.auth.serverSession();
    this.reviews.clear();
    const params = this.effectiveFilters().set('page',page).set('pageSize',LIST_PAGE_SIZE);
    this.request = this.http.get<TicketPage>('/api/internal/tickets',{params})
      .pipe(timeout(20000),takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.pageRows.set(result.items);
          this.total.set(result.total);
          this.needsReviewCount.set(result.needsReviewCount);
          this.reviews.accept(session, result.needsReviewCount);
          this.loading.set(false);
        },
        error: failure => {
          this.loading.set(false);
          this.error.set(failure.status === 401 ? 'نشست شما پایان یافته است.' :
            failure.status === 403 ? 'دسترسی به تیکت‌ها مجاز نیست.' :
            this.sortFailure(failure.error?.error?.code) ?? 'دریافت تیکت‌ها انجام نشد.');
        },
      });
  }

  effectiveFilters(): HttpParams {
    let params = new HttpParams();
    const states = {'نیاز به بررسی':3,'جواب داده شده':1,'بسته شده':2};
    if (this.applied.status !== 'all') params = params.set('status',states[this.applied.status]);
    if (this.applied.department && this.applied.department !== 'all') params = params.set('roleId',this.applied.department);
    if (this.applied.title.trim()) params = params.set('title',this.applied.title.trim());
    for (const column of this.visibleColumns()) {
      const value = this.headerSearch[column.id]?.trim();
      if (value) params = params.set('header_' + column.id, value);
    }
    const {columnId,direction} = this.sort();
    if (columnId && direction && this.visible(columnId)) params = params.set('sort',columnId).set('direction',direction);
    return params;
  }

  canSort(id: string): boolean { return this.columns.some(column=>column.id===id); }

  cycleSort(id: string) {
    if (!this.canSort(id) || !this.visible(id)) return;
    this.sort.set(nextInternalListSort(this.sort(),id));
    this.load(1);
  }

  exportReady(): boolean {
    return this.canExport() && !this.loading() && !this.error() && !this.filterError()
      && this.total() !== null && !this.exporting();
  }

  exportRows() {
    if (!this.exportReady()) return;
    const revision = this.listRevision;
    const columns = this.visibleColumns().map(column => column.id).join(',');
    const params = this.effectiveFilters().set('columns', columns);
    this.exportError.set('');
    this.exporting.set(true);
    this.http.get('/api/internal/tickets/export', {params, responseType: 'blob'})
      .pipe(timeout(20000), catchError(failure => {
        return from(this.exportFailure(failure)).pipe(switchMap(message => {
          if (revision === this.listRevision) this.exportError.set(message);
          return EMPTY;
        }));
      }), takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
      .subscribe(blob => {
        if (revision !== this.listRevision || !this.canExport() ||
            columns !== this.visibleColumns().map(column => column.id).join(',')) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'fish24-tickets.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
  }

  private sortFailure(code: unknown): string | undefined {
    switch (code) {
      case 'SORT_MATCH_LIMIT': return 'مرتب‌سازی متنی حداکثر برای ۱۰٬۰۰۰ نتیجه ممکن است. فیلترها را محدودتر کنید.';
      case 'SORT_SCAN_LIMIT': return 'حجم بررسی مرتب‌سازی زیاد است. فیلترهای اصلی را محدودتر کنید.';
      case 'SORT_TIMEOUT': return 'زمان مرتب‌سازی به پایان رسید. فیلترها را محدودتر کنید و دوباره تلاش کنید.';
      case 'SORT_UNAVAILABLE': return 'مرتب‌سازی متنی فعلاً در دسترس نیست. دوباره تلاش کنید یا مرتب‌سازی دیگری انتخاب کنید.';
      default: return undefined;
    }
  }

  private async exportFailure(failure: {status?: number; error?: unknown}): Promise<string> {
    if (failure.status === 403) return 'دسترسی به خروجی Excel مجاز نیست.';
    if (failure.status === 401) return 'نشست شما پایان یافته است.';
    try {
      const body = failure.error instanceof Blob ? JSON.parse(await failure.error.text()) : failure.error;
      if (body?.error?.code === 'EXPORT_LIMIT') return 'حداکثر ۵۰۰۰ ردیف قابل دریافت است. فیلترها را محدودتر کنید.';
      if (body?.error?.code === 'EXPORT_CELL_LIMIT') return 'طول متن یکی از سلول‌ها بیش از حد مجاز Excel است.';
      const sortMessage = this.sortFailure(body?.error?.code);
      if (sortMessage) return sortMessage;
    } catch { /* Invalid error response uses the generic message. */ }
    return 'دریافت فایل Excel انجام نشد.';
  }

  setHeader(id: string, event: Event) {
    this.headerSearch[id] = (event.target as HTMLInputElement).value.slice(0,200);
    this.load(1);
  }

  apply(event: Event) {
    event.preventDefault();
    const department = this.draft.department.trim();
    if (department && department !== 'all' && (!/^[1-9][0-9]{0,9}$/.test(department) || Number(department)>2147483647 || (department !== this.applied.department && !this.departments().some(role => role.id === department)))) {
      this.filterError.set('شناسه نقش گیرنده معتبر نیست.');
      return;
    }
    this.filterError.set('');
    this.applied = {...this.draft,title:this.draft.title.trim(),department};
    this.prefs.saveFilters(INTERNAL_TICKET_LIST_ID,this.applied);
    this.load(1);
  }

  showAll() {
    this.headerSearch = {};
    this.sort.set({columnId:null,direction:null});
    this.draft = this.applied = {...INTERNAL_TICKET_DEFAULTS,department:''};
    this.filterError.set('');
    this.prefs.resetFilters(INTERNAL_TICKET_LIST_ID);
    this.load(1);
  }

  visible(id: string) { return this.selected().includes(id); }
  only(id: string) { return this.visible(id) && this.selected().length === 1; }
  toggle(id:string,event:Event) {
    const next = (event.target as HTMLInputElement).checked
      ? [...this.selected(),id] : this.selected().filter(value=>value!==id);
    if (next.length) {
      const before = this.effectiveFilters().toString();
      this.selected.set(this.prefs.save(INTERNAL_TICKET_LIST_ID,next,this.defaults));
      if (before !== this.effectiveFilters().toString()) this.load(1);
    }
  }
  restore() {
    const before = this.effectiveFilters().toString();
    this.selected.set(this.prefs.reset(INTERNAL_TICKET_LIST_ID,this.defaults,this.defaults));
    if (before !== this.effectiveFilters().toString()) this.load(1);
  }
  cell(column:InternalListColumn<TicketRow>,row:TicketRow) { return String(column.value(row) ?? ''); }
  number(value:number) { return new Intl.NumberFormat('fa-IR').format(value); }
  statusClass(status:string|null) {
    return 'inline-flex rounded-full px-2 py-1 text-xs font-bold ' + (status==='نیاز به بررسی'
      ? 'bg-warning/15 text-warning' : status==='جواب داده شده' ? 'bg-success/15 text-success' : 'bg-muted/15 text-muted');
  }
}

interface TicketRow {
  id:number;
  recipientRoleId:number;
  recipientName:string|null;
  subject:string|null;
  senderMobile:string|null;
  senderName:string|null;
  companyName:string|null;
  status:string|null;
  updatedAt:string|null;
  updatedAtDisplay:string|null;
}

interface TicketPage {
  items:TicketRow[];
  total:number;
  needsReviewCount:number;
}
