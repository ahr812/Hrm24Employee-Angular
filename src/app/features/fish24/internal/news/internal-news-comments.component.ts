import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpParams } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription, timeout } from 'rxjs';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListColumn, InternalListColumnSearches, InternalListSort, nextInternalListSort, sortInternalListRows } from '../../../../shared/ui/data-list/internal-list.model';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { ToastService } from '../../../../shared/ui/toast/toast.service';

interface CommentRow {
  id: number;
  newsId: number | null;
  createdAt: string | null;
  createdAtDisplay: string | null;
  newsTitle: string | null;
  authorName: string | null;
  authorMobile: string | null;
  message: string | null;
  response: string | null;
  state: number | null;
  status: string;
  approved: boolean;
}
const API = '/api/internal/news/comments';

interface CommentFilters { readonly name: string; readonly mobile: string; }
const LIST_ID = 'internal-news-comments';
const DEFAULT_FILTERS: CommentFilters = { name: '', mobile: '' };

@Component({
  selector: 'app-internal-news-comments',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, GridScrollDirective, ContentSkeletonComponent, ListTotalComponent],
  template: `
    <div class="mx-auto max-w-[96%] space-y-4 animate-fade-in-up sm:space-y-5" dir="rtl">
      <header class="flex items-center gap-3"><span class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10"><ui-icon name="message-square" [size]="25" class="text-primary"></ui-icon></span><div><h1 class="text-2xl font-black text-primary sm:text-3xl">مدیریت دیدگاه‌های اخبار</h1><p class="text-sm text-muted">رد دیدگاه آن را پنهان می‌کند و حذف نمی‌کند.</p></div></header>

      <nav class="flex flex-wrap gap-2" aria-label="بخش‌های مدیریت اخبار">
        <a routerLink="/fish24/internal/news" class="tab">لیست اخبار</a><a routerLink="/fish24/internal/news/categories" class="tab">دسته‌بندی اخبار</a><a routerLink="/fish24/internal/news/comments" class="tab active">مدیریت دیدگاه‌ها</a>
      </nav>

      <section class="card p-4 sm:p-5">
        <div class="mb-3 flex items-center gap-2"><ui-icon name="search" [size]="18" class="text-primary"></ui-icon><h2 class="text-lg font-extrabold">جستجو</h2></div>
        <form class="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" (submit)="applyFilters($event)">
          <label class="label">نام<input class="input" name="name" [(ngModel)]="draftFilters.name"></label>
          <label class="label">موبایل<input class="input" name="mobile" inputmode="numeric" dir="ltr" [(ngModel)]="draftFilters.mobile"></label>
          <div class="flex gap-2"><button class="primary" type="submit">جستجو</button><button class="secondary" type="button" (click)="showAll()">مشاهده همه</button></div>
        </form>
      </section>

      <section class="card overflow-hidden">
        <div class="flex flex-col gap-3 border-b border-border p-4 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
          <h2 class="text-lg font-extrabold">لیست دیدگاه‌ها<app-list-total [total]="loading() || error() ? null : tableRows().length" /></h2>
          <div class="flex flex-wrap gap-2"><button type="button" class="toolbar" (click)="columnChooserOpen.set(!columnChooserOpen())">انتخاب ستون‌ها</button>@if(canExport()){<button type="button" class="toolbar" (click)="exportRows()" [disabled]="!exportReady()">خروجی Excel</button>}</div>
        </div>
        @if(actionError() || (needsRefresh() && !replyTarget())){<p role="alert" class="p-4 text-danger">{{actionError()}} @if(needsRefresh()){<button type="button" class="secondary" (click)="retry()">تازه‌سازی فهرست</button>}</p>}
        @if(columnChooserOpen()) {<div class="border-b border-border bg-background p-4 dark:border-slate-700"><div class="flex flex-wrap gap-3">@for(column of columns;track column.id){<label class="flex items-center gap-2 text-sm font-bold"><input type="checkbox" [checked]="visible(column.id)" [disabled]="onlyVisible(column.id)" (change)="toggleColumn(column.id,$event)">{{column.label}}</label>}</div><button type="button" class="secondary mt-3" (click)="restoreColumns()">بازگردانی ستون‌های پیش‌فرض</button></div>}
        <div appGridScroll class="table-scroll max-w-full overflow-x-auto"><table class="w-full table-fixed border-collapse text-right text-sm" [style.min-width.px]="gridWidth()"><thead><tr class="bg-background">@for(column of visibleColumns();track column.id){<th [attr.data-grid-column]="column.id" class="border-b border-border px-3 py-3 align-top dark:border-slate-700" [style.width]="column.minWidth"><button type="button" class="flex w-full items-center justify-between gap-2 font-extrabold" (click)="sort(column.id)"><span>{{column.label}}</span><span class="text-muted">{{sortMark(column.id)}}</span></button><input class="header-search mt-2" [value]="columnSearches()[column.id]||''" (input)="searchColumn(column.id,value($event))" [attr.aria-label]="'جستجو در '+column.label"></th>}<th data-grid-column="__actions" class="w-[218px] border-b border-border px-3 py-3 dark:border-slate-700">عملیات</th></tr></thead>
          <tbody>@for(row of pageRows();track row.id){<tr class="hover:bg-primary/5">@for(column of visibleColumns();track column.id){<td class="max-w-[30rem] border-b border-border px-3 py-3 align-top dark:border-slate-700">@switch(column.id){@case('newsTitle'){@if(row.newsTitle && row.newsId){<a class="font-bold text-primary hover:underline" [routerLink]="['/fish24/internal/news',row.newsId]">{{row.newsTitle}}</a>}@else{<span>{{row.newsTitle || '—'}}</span>}}@case('message'){<span class="literal-text">{{row.message}}</span>}@case('response'){<span class="literal-text">{{row.response||'—'}}</span>}@case('status'){<span [class]="statusClass(row.approved)">{{row.status}}</span>}@default{<span [attr.dir]="column.ltr?'ltr':null">{{cellValue(column,row)}}</span>}}</td>}<td class="border-b border-border px-3 py-3 align-top dark:border-slate-700"><div class="flex flex-wrap gap-2">@if(row.approved){<button type="button" class="danger" [disabled]="!canModerate(row)" (click)="setApproval(row,false)">تأیید نشود ×</button><button type="button" class="action" [disabled]="!canModerate(row)" (click)="openReply(row)">{{row.response ? 'ویرایش پاسخ' : 'پاسخ'}}</button>}@else{<button type="button" class="action" [disabled]="!canModerate(row)" (click)="setApproval(row,true)">تأیید دیدگاه ✓</button>}</div></td></tr>}@empty{<tr><td [attr.colspan]="visibleColumns().length+1" class="p-8 text-center text-muted">@if(error()){<span role="alert">{{error()}}</span><button type="button" class="secondary" (click)="retry()">تلاش دوباره</button>}@else if(loading()){<app-content-skeleton shape="table" />}@else{دیدگاهی یافت نشد.}</td></tr>}</tbody></table></div>
        @if(totalPages()>1){<div class="flex items-center justify-center gap-3 border-t border-border p-4 dark:border-slate-700"><button class="secondary" type="button" [disabled]="page()===1" (click)="page.set(page()-1)">قبلی</button><span class="text-sm font-bold">صفحه {{number(page())}} از {{number(totalPages())}}</span><button class="secondary" type="button" [disabled]="page()===totalPages()" (click)="page.set(page()+1)">بعدی</button></div>}
      </section>

      @if(replyTarget(); as target){
        <div class="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-3" role="dialog" aria-modal="true" aria-labelledby="reply-title">
          <form class="card max-h-[92vh] w-full max-w-2xl overflow-y-auto p-4 sm:p-6" (ngSubmit)="saveReply()">
            <h2 id="reply-title" class="text-xl font-black">{{target.response ? 'ویرایش پاسخ' : 'ثبت پاسخ'}}</h2>
            <dl class="my-4 grid gap-2 rounded-xl bg-background p-4 text-sm">
              <div><dt>عنوان خبر</dt><dd>{{target.newsTitle || '—'}}</dd></div>
              <div><dt>نام کاربر</dt><dd>{{target.authorName || '—'}}</dd></div>
              <div><dt>متن دیدگاه</dt><dd class="literal-text">{{target.message}}</dd></div>
            </dl>
            <label class="label">پاسخ متنی
              <textarea class="input min-h-32" name="response" [(ngModel)]="replyDraft" maxlength="2000" [disabled]="saving()"></textarea>
            </label>
            @if(replyError()){<p role="alert" class="mt-3 text-danger">{{replyError()}}</p>}
            @if(needsRefresh()){<button type="button" class="secondary mt-3" [disabled]="loading()" (click)="retry()">تازه‌سازی فهرست</button>}
            <div class="mt-4 flex justify-end gap-2">
              <button type="button" class="secondary" [disabled]="saving()" (click)="closeReply()">انصراف</button>
              <button type="submit" class="primary" [disabled]="saving() || loading() || needsRefresh()">{{saving() ? 'در حال ذخیره…' : 'ذخیره پاسخ'}}</button>
            </div>
          </form>
        </div>
      }
    </div>
  `,
  styles: [`th>button{white-space:nowrap}th[data-grid-column]{padding-inline:.5rem}td{overflow-wrap:anywhere}
    .card{border:1px solid rgb(var(--color-border));border-radius:1rem;background:rgb(var(--color-surface));box-shadow:0 1px 3px rgb(15 23 42/.08)}
    .primary,.secondary,.toolbar,.action,.danger,.tab,.icon-button{display:inline-flex;min-height:2.55rem;align-items:center;justify-content:center;gap:.4rem;border-radius:.7rem;padding-inline:.9rem;font-size:.78rem;font-weight:800}
    .primary{background:rgb(var(--color-primary));color:#fff}.secondary,.toolbar,.action,.tab,.icon-button{border:1px solid rgb(var(--color-border));background:rgb(var(--color-surface))}.tab.active{border-color:rgb(var(--color-primary));background:rgb(var(--color-primary)/.1);color:rgb(var(--color-primary))}.danger{border:1px solid rgb(var(--color-danger)/.3);color:rgb(var(--color-danger))}
    .label{display:flex;flex-direction:column;gap:.4rem;font-size:.75rem;font-weight:800}.input,.header-search{width:100%;min-width:0;border:1px solid rgb(var(--color-border));border-radius:.65rem;background:rgb(var(--color-background));padding:.68rem .8rem;outline:none}.input:focus,.header-search:focus{border-color:rgb(var(--color-primary))}.header-search{display:block;box-sizing:border-box;width:100%;min-width:0;max-width:100%;padding:.45rem .55rem;font-size:.72rem;font-weight:500}.literal-text{display:block;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8}.status-approved,.status-pending{display:inline-flex;border-radius:999px;padding:.3rem .7rem;font-size:.7rem;font-weight:800}.status-approved{background:rgb(var(--color-success)/.15);color:rgb(var(--color-success))}.status-pending{background:rgb(var(--color-danger)/.12);color:rgb(var(--color-danger))}dt{color:rgb(var(--color-muted));font-size:.72rem}dd{margin-top:.2rem;font-weight:800}button:disabled{cursor:not-allowed;opacity:.45}
  `]
})
export class InternalNewsCommentsComponent {
  private readonly permissions = inject(Fish24PermissionService);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly prefs = inject(InternalListPreferencesService);
  private readonly toast = inject(ToastService);
  readonly page = signal(1);
  readonly pageSize = LIST_PAGE_SIZE;
  readonly columnChooserOpen = signal(false);
  readonly appliedFilters = signal(this.loadFilters());
  draftFilters = { ...this.appliedFilters() };
  readonly columnSearches = signal<InternalListColumnSearches>({}); readonly tableSort = signal<InternalListSort>({ columnId: null, direction: null });
  readonly columns: readonly InternalListColumn<CommentRow>[] = [
    {id:'id',label:'شناسه',value:r=>String(r.id),exportValue:r=>String(r.id),minWidth:'86px',ltr:true},
    {id:'createdAt',label:'تاریخ',value:r=>r.createdAtDisplay,minWidth:'158px',ltr:true},
    {id:'newsTitle',label:'عنوان خبر',value:r=>r.newsTitle,minWidth:'210px'},
    {id:'authorName',label:'نام کاربر',value:r=>r.authorName,minWidth:'150px'},
    {id:'authorMobile',label:'موبایل',value:r=>r.authorMobile,exportValue:r=>r.authorMobile,minWidth:'130px',ltr:true},
    {id:'message',label:'متن پیام',value:r=>r.message,minWidth:'266px'},
    {id:'response',label:'پاسخ',value:r=>r.response||'',exportValue:r=>r.response||'',minWidth:'224px'},
    {id:'status',label:'وضعیت',value:r=>r.status,minWidth:'130px'}
  ];
  readonly allColumnIds=this.columns.map(column=>column.id); readonly defaultColumnIds=[...this.allColumnIds];
  readonly selectedColumns=signal<readonly string[]>(this.prefs.load(LIST_ID,this.allColumnIds,this.defaultColumnIds));
  readonly visibleColumns=computed(()=>this.columns.filter(column=>this.selectedColumns().includes(column.id)));
  readonly gridWidth = computed(() => 218 + this.visibleColumns().reduce(
    (width, column) => width + parseInt(column.minWidth ?? '120', 10), 0
  ));
  private readonly query = computed(() => {
    const {name, mobile} = this.appliedFilters();
    let params = new HttpParams();
    if (name) params = params.set('name', name);
    if (mobile) params = params.set('mobile', mobile);
    for (const column of this.visibleColumns()) {
      const search = this.columnSearches()[column.id]?.trim();
      if (search) params = params.set('search_' + column.id, search);
    }
    return params.toString();
  });
  private readonly revision = signal(0);
  private readonly snapshot = computed(() => ({query: this.query(), revision: this.revision()}));
  private readonly result = signal<{snapshot: {query: string; revision: number}; rows: CommentRow[]; error: string} | null>(null);
  private readonly currentResult = computed(() => {
    const result = this.result();
    return result?.snapshot === this.snapshot() ? result : null;
  });
  readonly loading = computed(() => !this.currentResult());
  readonly error = computed(() => this.currentResult()?.error ?? '');
  readonly filteredRows = computed(() => this.currentResult()?.rows ?? []);
  readonly tableRows = computed(() => sortInternalListRows(this.filteredRows(), this.columns, this.tableSort()));
  readonly pageRows = computed(() => this.tableRows().slice((this.page()-1)*this.pageSize, this.page()*this.pageSize));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.tableRows().length / this.pageSize)));
  readonly exporting = signal(false);
  readonly saving = signal(false);
  readonly replyTarget = signal<CommentRow | null>(null);
  readonly replyError = signal('');
  replyDraft = '';
  readonly actionError = signal('');
  readonly needsRefresh = signal(false);

  constructor() {
    effect(onCleanup => {
      const snapshot = this.snapshot();
      const request = setTimeout(() => {
        const resolvingUncertainWrite = this.needsRefresh();
        subscription = this.http.get<{items: CommentRow[]}>(API, {
          params: new HttpParams({fromString: snapshot.query}),
        }).pipe(timeout(20000)).subscribe({
          next: response => {
            if (snapshot !== this.snapshot()) return;
            this.result.set({snapshot, rows: response.items, error: ''});
            this.page.update(page => Math.min(page, this.totalPages()));
            if (resolvingUncertainWrite) {
              this.needsRefresh.set(false);
              this.actionError.set('');
            }
          },
          error: error => this.result.set({snapshot, rows: [], error:
            error.status === 401 ? 'نشست شما پایان یافته است.' :
            error.status === 403 ? 'دسترسی به دیدگاه‌ها مجاز نیست.' :
            error.status === 422 ? 'فیلترهای جستجو معتبر نیستند.' : 'دریافت دیدگاه‌ها انجام نشد.'}),
        });
      }, 200);
      let subscription: Subscription | undefined;
      onCleanup(() => {
        clearTimeout(request);
        subscription?.unsubscribe();
      });
    });
  }

  retry() { this.revision.update(value => value + 1); }
  canExport() { return this.permissions.canExport(null, [1017]); }
  exportReady() { return this.canExport() && !this.loading() && !this.error() && !this.exporting() && !this.saving() && !this.needsRefresh(); }

  visible(id:string){return this.selectedColumns().includes(id);} onlyVisible(id:string){return this.visible(id)&&this.selectedColumns().length===1;} value(e:Event){return(e.target as HTMLInputElement).value;} number(v:number){return new Intl.NumberFormat('fa-IR').format(v);} cellValue(column:InternalListColumn<CommentRow>,row:CommentRow){return (column.id === 'createdAt' ? row.createdAtDisplay : column.value(row)) ?? '—';} statusClass(approved:boolean){return approved?'status-approved':'status-pending';}
  applyFilters(e:Event){e.preventDefault();const filters={name:this.draftFilters.name.trim(),mobile:this.draftFilters.mobile.trim()};this.appliedFilters.set(filters);this.prefs.saveFilters(LIST_ID,filters);this.page.set(1);} showAll(){this.draftFilters={...DEFAULT_FILTERS};this.appliedFilters.set(DEFAULT_FILTERS);this.columnSearches.set({});this.prefs.resetFilters(LIST_ID);this.page.set(1);}
  toggleColumn(id:string,e:Event){const checked=(e.target as HTMLInputElement).checked;const next=checked?[...this.selectedColumns(),id]:this.selectedColumns().filter(item=>item!==id);if(!next.length)return;this.selectedColumns.set(this.prefs.save(LIST_ID,next,this.allColumnIds));if(!checked)this.searchColumn(id,'');}
  restoreColumns(){this.selectedColumns.set(this.prefs.reset(LIST_ID,this.allColumnIds,this.defaultColumnIds));this.columnSearches.set({});this.tableSort.set({columnId:null,direction:null});this.page.set(1);}
  searchColumn(id:string,query:string){this.columnSearches.update(value=>({...value,[id]:query}));this.page.set(1);} sort(id:string){this.tableSort.update(value=>nextInternalListSort(value,id));} sortMark(id:string){const sort=this.tableSort();return sort.columnId===id?(sort.direction==='asc'?'↑':'↓'):'↕';}
  canModerate(row: CommentRow) {
    return this.permissions.hasCode(null, 1017) && !this.saving() && !this.needsRefresh()
      && !this.loading() && !this.error() && [0, 1, 2].includes(row.state ?? -1);
  }

  setApproval(row: CommentRow, approved: boolean) {
    if (this.replyTarget() || !this.canModerate(row) || !this.filteredRows().includes(row) || row.approved === approved) return;
    this.saving.set(true);
    this.actionError.set('');
    this.http.patch<{id: number; state: number; approved: boolean}>(API + '/' + row.id + '/status',
      {approved}, {headers: {'X-CSRF-Token': this.csrfToken()}})
      .pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: result => {
          if (result?.id !== row.id || result.state !== (approved ? 1 : 2) || result.approved !== approved) {
            this.markUncertain();
            return;
          }
          this.retry();
        },
        error: error => {
          if (!error.status || error.status >= 500) {
            this.markUncertain();
            return;
          }
          this.actionError.set(error.status === 401 ? 'نشست شما پایان یافته است.' :
            error.status === 403 ? 'دسترسی به تغییر وضعیت مجاز نیست.' :
            error.status === 404 ? 'دیدگاه یافت نشد؛ فهرست را تازه کنید.' : 'تغییر وضعیت دیدگاه انجام نشد.');
        },
      });
  }

  openReply(row: CommentRow) {
    if (this.replyTarget() || !this.canModerate(row) || row.state !== 1 || !row.approved
      || !this.filteredRows().includes(row)) return;
    this.replyDraft = row.response ?? '';
    this.replyError.set('');
    this.replyTarget.set(row);
  }

  closeReply() {
    if (this.saving()) return;
    this.replyTarget.set(null);
  }

  saveReply() {
    const target = this.replyTarget();
    if (!target || this.saving() || this.loading() || this.error() || this.needsRefresh()) return;
    const row = this.filteredRows().find(item => item.id === target.id);
    if (!row || row.state !== 1 || !row.approved || !this.canModerate(row)) {
      this.replyError.set('دیدگاه برای پاسخ‌دهی در دسترس نیست.');
      return;
    }
    const response = this.replyDraft;
    if (!response.trim() || response.length > 2000) {
      this.replyError.set('پاسخ باید متنی غیرخالی و حداکثر ۲۰۰۰ واحد باشد.');
      return;
    }
    if (row.response !== target.response && row.response !== response) {
      this.replyError.set('پاسخ قبلی تغییر کرده است. برای ویرایش، فرم را دوباره باز کنید.');
      return;
    }
    this.saving.set(true);
    this.replyError.set('');
    this.http.patch<{id: number; response: string}>(API + '/' + row.id + '/reply', {response},
      {headers: {'X-CSRF-Token': this.csrfToken()}})
      .pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false)))
      .subscribe({
        next: result => {
          if (result?.id !== row.id || result.response !== response) {
            this.markReplyUncertain();
            return;
          }
          this.replyTarget.set(null);
          this.retry();
        },
        error: error => {
          if (!error.status || error.status >= 500) {
            this.markReplyUncertain();
            return;
          }
          if (error.status === 409 || error.status === 404) this.needsRefresh.set(true);
          this.replyError.set(error.status === 409 ? 'دیدگاه دیگر تأییدشده نیست.' :
            error.status === 404 ? 'دیدگاه یافت نشد.' :
            error.status === 401 ? 'نشست شما پایان یافته است.' :
            error.status === 403 ? 'دسترسی به ثبت پاسخ مجاز نیست.' : 'ذخیره پاسخ انجام نشد.');
        },
      });
  }

  private markReplyUncertain() {
    this.needsRefresh.set(true);
    this.replyError.set('نتیجه ذخیره پاسخ مشخص نیست. فهرست را تازه کنید.');
  }

  private csrfToken() {
    const csrf = document.cookie.split('; ')
      .find(cookie => cookie.startsWith('__Host-fish24_csrf_v1='))?.split('=').slice(1).join('=') ?? '';
    return csrf;
  }

  private markUncertain() {
    this.needsRefresh.set(true);
    this.actionError.set('نتیجه تغییر وضعیت مشخص نیست. فهرست را تازه کنید.');
  }

  exportRows() {
    if (!this.exportReady()) return;
    const snapshot = this.snapshot();
    const params = new HttpParams({fromString: snapshot.query})
      .set('columns', this.visibleColumns().map(column => column.id).join(','));
    this.exporting.set(true);
    this.http.get(API + '/export', {params, responseType: 'blob'})
      .pipe(timeout(20000), takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
      .subscribe({
        next: blob => {
          if (snapshot !== this.snapshot() || !this.canExport() || this.saving() || this.needsRefresh()) return;
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'fish24-news-comments.xlsx';
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: () => this.toast.show('دریافت فایل Excel انجام نشد.', 'error'),
      });
  }
  private loadFilters(){return this.prefs.loadFilters<CommentFilters>(LIST_ID,DEFAULT_FILTERS,value=>{if(typeof value!=='object'||value===null)return null;const candidate=value as Partial<CommentFilters>;return typeof candidate.name==='string'&&typeof candidate.mobile==='string'?{name:candidate.name,mobile:candidate.mobile}:null;});}
}
