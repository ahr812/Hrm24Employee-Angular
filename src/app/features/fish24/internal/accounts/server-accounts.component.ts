import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize, timeout, switchMap, EMPTY } from 'rxjs';
import { AccountEditor, accountCsrf, accountError } from './account-editor.model';
import { AuthService } from '../../../../core/auth/auth.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';

export interface ServerAccount { id: string; full_name: string|null; mobile: string; email: string|null; role_id: number; role_name: string|null; is_active: boolean; role_is_removed: boolean|null; company_name?: string|null; confirm_state?: 0|1|2|null;
  joined?: string|null; kind?: 'حقیقی'|'حقوقی'|null; credit?: boolean|null; rank?: number|null; expiry?: string|null;
}
type Recipient = Pick<ServerAccount, 'id'|'mobile'|'full_name'|'company_name'>;
interface RecipientPage { items: Recipient[]; page: number; has_more: boolean; }
interface AccountPage { total?: number; items: ServerAccount[]; page: number; has_more: boolean; }
const COLUMNS = [{id:'id',label:'شناسه'},{id:'name',label:'نام'},{id:'mobile',label:'موبایل'},{id:'email',label:'ایمیل'},{id:'role',label:'نقش'},{id:'status',label:'وضعیت'}];
interface Filters {
  search: string;
  active: string;
  company?: string;
  role_id?: string;
  grade?: string;
  name?: string;
  mobile?: string;
  approval?: string;
  document_activity?: string;
}

const USER_FILTERS = {
  search: '', active: '', company: '', role_id: '', grade: '', name: '', mobile: '',
  approval: '', document_activity: ''
};
@Component({selector:'app-server-accounts', standalone:true, imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, FormsModule,RouterLink,IconComponent], templateUrl:'./server-accounts.component.html',styleUrl:'../../../../shared/ui/data-list/server-list.css', styles: [`
  .business-grid .data-table { table-layout: fixed; min-width: var(--business-grid-width); }
  .business-grid .data-table th, .business-grid .cell-text { min-width: 0; }
  .business-grid .data-table .actions-cell { width: 112px; }
  .business-grid .sort-button { gap: .25rem; white-space: nowrap; }
  .business-grid .cell-text.literal { white-space: nowrap; }
  .business-grid .cell-text { overflow-wrap: anywhere; }
  .row-actions:has(.pending-approval) { flex-direction: column; align-items: center; gap: .35rem; }
  .pending-approval { background: #fef3c7; color: #854d0e; white-space: normal; line-height: 1.55; }
  :host-context(.dark) .pending-approval { background: #713f12; color: #fef3c7; }
  .business-filters .filter-actions { grid-column: 1 / -1; }
  @media (min-width: 640px) { .business-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (min-width: 1280px) { .business-filters { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
`]})
export class ServerAccountsComponent implements OnInit {
 readonly support = computed(() => this.auth.serverSession()?.role_id === 5);
 readonly total = signal<number | null>(null);
 readonly audience = signal<'selected' | 'results' | 'all'>('selected');
 readonly recipients = signal<Recipient[]>([]);
 readonly chosen = signal(new Map<string, Recipient>());
 readonly recipientLoading = signal(false);
 readonly recipientError = signal('');
 readonly recipientPage = signal(1);
 readonly recipientMore = signal(false);
 recipientSearch = '';
 private recipientRequest?: Subscription;
 private recipientTimer?: ReturnType<typeof setTimeout>;
 readonly directSms = signal(false);

 searchRecipients(value: string) {
   this.recipientSearch = value;
   this.cancelRecipientSearch();
   this.recipients.set([]);
   this.recipientError.set('');
   this.recipientLoading.set(true);
   this.recipientTimer = setTimeout(() => this.loadRecipients(1), 300);
 }

 private cancelRecipientSearch() {
   clearTimeout(this.recipientTimer);
   this.recipientRequest?.unsubscribe();
   this.recipientLoading.set(false);
 }

 loadRecipients(page: number) {
   this.cancelRecipientSearch();
   this.recipientLoading.set(true);
   this.recipientError.set('');
   this.recipientMore.set(false);
   this.recipients.set([]);
   this.recipientPage.set(page);
   this.recipientRequest = this.http.get<RecipientPage>('/api/internal/accounts/recipients', {
     params: { search: this.recipientSearch.trim(), page, page_size: 30 }
   }).pipe(timeout(15000), takeUntilDestroyed(this.destroy),
     finalize(() => this.recipientLoading.set(false))).subscribe({
       next: result => {
         this.recipients.set(result.items);
         this.recipientMore.set(result.has_more);
       },
       error: e => this.recipientError.set(this.message(e))
     });
 }

 toggleRecipient(recipient: Recipient) {
   const next = new Map(this.chosen());
   if (next.has(recipient.id)) next.delete(recipient.id);
   else next.set(recipient.id, recipient);
   this.chosen.set(next);
   this.notice.set('');
 }

 closeSms() {
   this.cancelRecipientSearch();
   this.smsOpen.set(false);
   this.chosen.set(new Map());
   this.recipients.set([]);
   this.notice.set('');
 }

 readonly actionAccount=signal<ServerAccount|null>(null);readonly saving=signal(false);readonly notice=signal('');readonly smsOpen=signal(false);smsRecipient='';smsText='';
 canManage(a:ServerAccount){const session=this.auth.serverSession();return [2,3].includes(a.role_id)||(session?.role_id===1 && session.permissions.includes(1010));}
 openActions(a:ServerAccount){this.notice.set('');this.actionAccount.set(a);}
 closeActions(){if(!this.saving())this.actionAccount.set(null);}
 deferred(label:string){this.notice.set(label+' هنوز به سرویس واقعی متصل نشده است؛ هیچ عملیاتی انجام نشد.');}
 openSms(a?:ServerAccount){
   this.closeSms();
   this.directSms.set(!!a);
   this.audience.set('selected');
   this.recipientSearch = '';
   if (!a && !this.staff) this.loadRecipients(1);
   this.smsRecipient=a?.mobile??'';this.smsText='';this.smsOpen.set(true);this.actionAccount.set(null);}
 submitSms(){
   if (!this.directSms() && this.audience()==='selected' && !this.chosen().size) {
     this.notice.set('حداقل یک گیرنده انتخاب کنید.');
     return;
   }
   this.notice.set(this.smsText.trim()?'ارسال واقعی پیامک هنوز متصل نیست؛ هیچ پیامکی ارسال یا در تاریخچه ثبت نشد.':'متن پیامک را وارد کنید.');}
 changeAccount(operation:'state'|'approval',value:boolean){
  const a=this.actionAccount();if(!a||this.saving()||!this.canManage(a))return;
  this.saving.set(true);this.notice.set('');this.error.set('');
  this.http.get<AccountEditor>('/api/internal/accounts/'+a.id+'/editor').pipe(timeout(15000),switchMap(record=>{
   const label=operation==='state'?(value?'فعال':'غیرفعال'):(value?'تأیید':'رد تأیید');
   if(!window.confirm(`${label} کردن حساب ${a.full_name||a.mobile}؟`))return EMPTY;
   return this.http.patch('/api/internal/accounts/'+a.id+'/'+operation,operation==='state'?{active:value}:{confirmed:value},{headers:{...accountCsrf(),'If-Match':record.version}});
  }),timeout(20000),takeUntilDestroyed(this.destroy),finalize(()=>this.saving.set(false))).subscribe({next:()=>{this.actionAccount.set(null);this.notice.set('عملیات با موفقیت ثبت شد.');this.load(this.page());},error:e=>this.error.set(accountError(e))});
 }
 readonly columnChooserOpen=signal(false);
  private http=inject(HttpClient); private destroy=inject(DestroyRef); private prefs=inject(InternalListPreferencesService); private auth=inject(AuthService);
  readonly staff=inject(ActivatedRoute).snapshot.data['scope']==='staff'; readonly listId=this.staff?'server-staff':'server-accounts'; readonly columns=this.staff ? COLUMNS : [
    {id:'id',label:'شناسه'}, {id:'joined',label:'عضویت'}, {id:'role',label:'نقش'},
    {id:'name',label:'نام و نام خانوادگی'}, {id:'company',label:'نام شرکت'}, {id:'mobile',label:'موبایل'},
    {id:'kind',label:'نوع'}, {id:'credit',label:'اعتباری'}, {id:'rank',label:'رتبه'},
    {id:'status',label:'وضعیت'}, {id:'expiry',label:'انقضاء'},
    {id:'lastOtp',label:'آخرینOTP'}, {id:'otpCount',label:'تعدادOTP'}, {id:'email',label:'ایمیل'}
  ];
  private readonly defaultColumns = this.columns.filter(c => this.staff || c.id !== 'email').map(c => c.id);
  readonly selected=signal<readonly string[]>(this.initialColumns());
  private initialColumns() {
    const ids = this.columns.map(c => c.id);
    const saved = this.prefs.load(this.listId, ids, this.defaultColumns);
    const previous = [...COLUMNS.map(c => c.id),'company'];
    if (!this.staff && saved.length === previous.length && previous.every(c => saved.includes(c))) {
      return this.prefs.save(this.listId, this.defaultColumns, ids);
    }
    return saved;
  }
  unavailable(id: string): boolean { return id === 'lastOtp' || id === 'otpCount'; }
  readonly visible=computed(()=>this.columns.filter(c=>this.selected().includes(c.id)));
  private readonly widths: Record<string, number> = {
    id: 92, joined: 116, role: 94, name: 168, company: 156, mobile: 122,
    kind: 78, credit: 90, rank: 72, status: 90, expiry: 116,
    lastOtp: 112, otpCount: 104, email: 160
  };
  columnWidth(id: string): number | null { return this.staff ? null : this.widths[id]; }
  readonly minimumWidth = computed(() => this.staff ? null
    : 112 + this.visible().reduce((sum, column) => sum + this.widths[column.id], 0));
  readonly canExport=computed(()=>(this.staff?[1]:[1,4]).includes(this.auth.serverSession()?.role_id ?? 0) && !!this.auth.serverSession()?.permissions.includes(1009));
  readonly rows=signal<ServerAccount[]>([]); readonly loading=signal(false); readonly exporting=signal(false); readonly error=signal(''); readonly page=signal(1); readonly hasMore=signal(false);
  readonly rankOptions = ['1', '2', '3', '4', '5'];
  private readonly defaults: Filters = this.staff ? {search: '', active: ''} : USER_FILTERS;
  applied: Filters = this.prefs.loadFilters(this.listId, this.defaults, value => {
    const f = value as Filters;
    if (!f || typeof f.search !== 'string' || f.search.length > 100 || !['', 'true', 'false'].includes(f.active)) return null;
    if (this.staff) return {search: f.search, active: f.active};
    const restored = {...USER_FILTERS, ...f};
    const valid = ['', '2', '3'].includes(restored.role_id)
      && ['', ...this.rankOptions].includes(restored.grade)
      && ['', 'pending', 'approved', 'rejected'].includes(restored.approval)
      && ['', 'sent', 'not-sent'].includes(restored.document_activity)
      && [restored.name, restored.mobile, restored.company].every(v => typeof v === 'string')
      && restored.name.length <= 100 && restored.mobile.length <= 100 && restored.company.length <= 250;
    return valid ? restored : null;
  });
  draft = {...this.applied};
  headers: Record<string, string> = {};
  sort = this.staff ? '' : 'id';
  direction = this.staff ? 'asc' : 'desc';
  private request?: Subscription;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(){this.destroy.onDestroy(()=>{clearTimeout(this.timer);this.cancelRecipientSearch();});}
  ngOnInit(){this.load(1);}
  mainParams(): Record<string, string | number> {
    const params: Record<string, string> = {scope: this.staff ? 'staff' : 'business', search: this.applied.search};
    for (const [key, value] of Object.entries(this.applied)) {
      if (value && (!this.staff || key === 'active' || key === 'search')) params[key] = value;
    }
    return params;
  }
  apply(){this.applied={...this.draft};this.prefs.saveFilters(this.listId,this.applied);this.load(1);}
  clear(){
    this.draft = {...this.defaults};
    if (!this.staff) {
      this.headers = {};
      this.resetSort();
    }
    this.applied = {...this.draft};
    this.prefs.resetFilters(this.listId);
    this.load(1);
  }
  private resetSort() {
    this.sort = this.staff ? '' : 'id';
    this.direction = this.staff ? 'asc' : 'desc';
  }
  toggle(id:string){const next=this.selected().includes(id)?this.selected().filter(c=>c!==id):[...this.selected(),id];if(!next.length)return;
    if (!this.staff && id === 'company') {
      try { localStorage.setItem(this.prefs.storageKeyFor(this.listId) + '.company-added', '1'); } catch {}
    }
    this.selected.set(this.prefs.save(this.listId,next,this.columns.map(c=>c.id)));
    if(!this.staff && (this.headers[id] || this.sort===id)){
      if(this.sort===id && !next.includes(id))this.resetSort();
      this.load(1);
    }}
  resetColumns(){this.selected.set(this.prefs.reset(this.listId,this.columns.map(c=>c.id),this.defaultColumns));if(!this.staff && Object.values(this.headers).some(Boolean))this.load(1);}
  searchColumn(id:string,value:string){this.headers[id]=value;clearTimeout(this.timer);this.timer=setTimeout(()=>this.load(1),300);}
  sortBy(id: string) {
    if (this.sort !== id || (!this.staff && id === 'id' && this.direction === 'desc')) {
      this.sort = id;
      this.direction = 'asc';
    } else if (this.direction === 'asc') {
      this.direction = 'desc';
    } else {
      this.resetSort();
    }
    this.load(1);
  }
  value(a:ServerAccount,id:string):string{return ({id:a.id,joined:a.joined,kind:a.kind,credit:a.credit==null?null:a.credit?'بله':'خیر',rank:a.rank==null?null:String(a.rank),expiry:a.expiry,name:a.full_name,company:a.company_name??'',mobile:a.mobile,email:a.email,role:a.role_name ?? String(a.role_id),status:a.is_active?'فعال':'غیرفعال'} as Record<string,string|null>)[id] ?? '—';}
  load(page:number){clearTimeout(this.timer);this.request?.unsubscribe();this.rows.set([]);this.total.set(null);this.error.set('');this.loading.set(true);this.hasMore.set(false);
    const params={...this.mainParams(),page,page_size:LIST_PAGE_SIZE,sort:this.sort||'id',direction:this.sort?this.direction:'asc',...Object.fromEntries(Object.entries(this.headers).filter(([k])=>this.staff||this.selected().includes(k)).map(([k,v])=>[k+'_search',v]))};
    this.request=this.http.get<AccountPage>('/api/internal/accounts',{params}).pipe(timeout(15000),takeUntilDestroyed(this.destroy),finalize(()=>this.loading.set(false))).subscribe({next:r=>{this.rows.set(r.items);this.total.set(r.total??null);this.page.set(r.page);this.hasMore.set(r.has_more);},error:e=>this.error.set(this.message(e))});
  }
  message(e:HttpErrorResponse){return e.status===401?'نشست شما پایان یافته؛ دوباره وارد شوید.':e.status===403?'مجوز این عملیات را ندارید.':e.status===422?'برای خروجی، فیلتر اصلی را محدودتر کنید (حداکثر ۱۰٬۰۰۰ حساب).':'دریافت اطلاعات انجام نشد؛ دوباره تلاش کنید.';}
  exportExcel(){if(!this.canExport()||this.exporting())return;this.exporting.set(true);this.error.set('');this.http.get('/api/internal/accounts/export',{params:{...this.mainParams(),columns:this.visible().map(c=>c.id).join(',')},responseType:'blob'}).pipe(timeout(60000),takeUntilDestroyed(this.destroy),finalize(()=>this.exporting.set(false))).subscribe({next:blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=this.staff?'fish24-staff.xlsx':'fish24-accounts.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},error:e=>this.error.set(this.message(e))});}
}
