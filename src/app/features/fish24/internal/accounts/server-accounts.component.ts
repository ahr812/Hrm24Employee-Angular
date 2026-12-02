import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize, timeout } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';

export interface ServerAccount { id: string; full_name: string|null; mobile: string; email: string|null; role_id: number; role_name: string|null; is_active: boolean; role_is_removed: boolean|null; }
interface AccountPage { items: ServerAccount[]; page: number; has_more: boolean; }
const COLUMNS = [{id:'id',label:'شناسه'},{id:'name',label:'نام'},{id:'mobile',label:'موبایل'},{id:'email',label:'ایمیل'},{id:'role',label:'نقش'},{id:'status',label:'وضعیت'}];
interface Filters { search: string; active: string; }
@Component({selector:'app-server-accounts', standalone:true, imports:[FormsModule,RouterLink], template:`
<main dir="rtl" class="min-w-0 space-y-5">
  <h1 class="text-2xl font-bold">{{ staff ? 'کارکنان داخلی' : 'حساب‌های سامانه' }}</h1>
  <p class="text-sm text-muted">اطلاعات واقعی و فقط‌خواندنی؛ تغییر حساب‌ها در این مرحله فعال نیست.</p>
  <form (ngSubmit)="apply()" class="flex flex-wrap items-end gap-3 rounded-xl border border-border p-4">
    <label class="min-w-0 flex-1">جستجوی اصلی<input name="search" [(ngModel)]="draft.search" maxlength="100" class="mt-2 block w-full rounded-lg border border-border bg-transparent p-2" placeholder="شناسه، نام، موبایل یا ایمیل"></label>
    <label>وضعیت<select name="active" [(ngModel)]="draft.active" class="mt-2 block rounded-lg border border-border bg-surface p-2"><option value="">همه</option><option value="true">فعال</option><option value="false">غیرفعال</option></select></label>
    <button class="rounded-lg bg-primary px-4 py-2 text-white">جستجو</button><button type="button" (click)="clear()" class="rounded-lg border border-border px-4 py-2">مشاهده همه</button>
  </form>
  <div class="flex flex-wrap items-start gap-3">
    <details class="rounded-lg border border-border p-3"><summary class="cursor-pointer">انتخاب ستون‌ها</summary><div class="mt-3 flex flex-wrap gap-4">@for(c of columns;track c.id){<label><input type="checkbox" [checked]="selected().includes(c.id)" [disabled]="selected().length===1 && selected().includes(c.id)" (change)="toggle(c.id)"> {{c.label}}</label>}<button (click)="resetColumns()">بازگردانی ستون‌ها</button></div></details>
    @if(canExport()){<button type="button" [disabled]="exporting()" (click)="exportExcel()" class="rounded-lg border border-border p-3">{{exporting() ? 'آماده‌سازی…' : 'Excel'}}</button>}
    <button type="button" (click)="load(page())" class="rounded-lg border border-border p-3">به‌روزرسانی</button>
  </div>
  @if(error()){<p role="alert" class="rounded-lg bg-danger/10 p-4 text-danger">{{error()}}</p>}
  @if(loading()){<p role="status">در حال دریافت…</p>}
  <div class="max-w-full overflow-x-auto rounded-xl border border-border" [attr.aria-busy]="loading()">
    <table class="w-full text-right text-sm"><thead><tr>@for(c of visible();track c.id){<th class="min-w-40 p-3" [attr.aria-sort]="sort===c.id ? (direction==='asc'?'ascending':'descending') : 'none'"><button type="button" (click)="sortBy(c.id)" class="mb-2 font-bold">{{c.label}} {{sort===c.id ? (direction==='asc'?'↑':'↓') : ''}}</button><input [attr.aria-label]="'جستجوی '+c.label" [ngModel]="headers[c.id] || ''" (ngModelChange)="searchColumn(c.id,$event)" maxlength="100" class="block w-full rounded border border-border bg-transparent p-2"></th>}<th class="p-3">جزئیات</th></tr></thead>
    <tbody>@for(a of rows();track a.id){<tr class="border-t border-border">@for(c of visible();track c.id){<td class="max-w-80 break-words p-3"><bdi>{{value(a,c.id)}}</bdi></td>}<td class="p-3"><a class="text-primary" [routerLink]="['/fish24/internal/users',a.id]">مشاهده</a></td></tr>}</tbody></table>
  </div>
  @if(!loading() && !error() && !rows().length){<p>حسابی با این شرایط یافت نشد.</p>}
  <nav aria-label="صفحه‌بندی حساب‌ها" class="flex items-center justify-center gap-4"><button [disabled]="loading() || page()===1" (click)="load(page()-1)">قبلی</button><span>صفحه {{page()}}</span><button [disabled]="loading() || !hasMore()" (click)="load(page()+1)">بعدی</button></nav>
</main>`})
export class ServerAccountsComponent implements OnInit {
  private http=inject(HttpClient); private destroy=inject(DestroyRef); private prefs=inject(InternalListPreferencesService); private auth=inject(AuthService);
  readonly staff=inject(ActivatedRoute).snapshot.data['scope']==='staff'; readonly listId=this.staff?'server-staff':'server-accounts'; readonly columns=COLUMNS;
  readonly selected=signal<readonly string[]>(this.prefs.load(this.listId,COLUMNS.map(c=>c.id),COLUMNS.map(c=>c.id)));
  readonly visible=computed(()=>COLUMNS.filter(c=>this.selected().includes(c.id)));
  readonly canExport=computed(()=>[1,4].includes(this.auth.serverSession()?.role_id ?? 0) && !!this.auth.serverSession()?.permissions.includes(1009));
  readonly rows=signal<ServerAccount[]>([]); readonly loading=signal(false); readonly exporting=signal(false); readonly error=signal(''); readonly page=signal(1); readonly hasMore=signal(false);
  applied: Filters=this.prefs.loadFilters(this.listId,{search:'',active:''},v=>{const f=v as Filters;return f && typeof f.search==='string' && f.search.length<=100 && ['','true','false'].includes(f.active)?{search:f.search,active:f.active}:null;});
  draft={...this.applied}; headers:Record<string,string>={}; sort=''; direction='asc'; private request?:Subscription; private timer?:ReturnType<typeof setTimeout>;
  constructor(){this.destroy.onDestroy(()=>clearTimeout(this.timer));}
  ngOnInit(){this.load(1);}
  mainParams():Record<string,string|number>{return {scope:this.staff?'staff':'all',search:this.applied.search,...(this.applied.active?{active:this.applied.active}:{})};}
  apply(){this.applied={...this.draft};this.prefs.saveFilters(this.listId,this.applied);this.load(1);}
  clear(){this.draft={search:'',active:''};this.applied={...this.draft};this.prefs.resetFilters(this.listId);this.load(1);}
  toggle(id:string){const next=this.selected().includes(id)?this.selected().filter(c=>c!==id):[...this.selected(),id];if(next.length)this.selected.set(this.prefs.save(this.listId,next,COLUMNS.map(c=>c.id)));}
  resetColumns(){this.selected.set(this.prefs.reset(this.listId,COLUMNS.map(c=>c.id),COLUMNS.map(c=>c.id)));}
  searchColumn(id:string,value:string){this.headers[id]=value;clearTimeout(this.timer);this.timer=setTimeout(()=>this.load(1),300);}
  sortBy(id:string){if(this.sort!==id){this.sort=id;this.direction='asc';}else if(this.direction==='asc')this.direction='desc';else this.sort='';this.load(1);}
  value(a:ServerAccount,id:string):string{return ({id:a.id,name:a.full_name,mobile:a.mobile,email:a.email,role:a.role_name ?? String(a.role_id),status:a.is_active?'فعال':'غیرفعال'} as Record<string,string|null>)[id] ?? '—';}
  load(page:number){clearTimeout(this.timer);this.request?.unsubscribe();this.rows.set([]);this.error.set('');this.loading.set(true);this.hasMore.set(false);
    const params={...this.mainParams(),page,page_size:50,sort:this.sort||'id',direction:this.sort?this.direction:'asc',...Object.fromEntries(Object.entries(this.headers).map(([k,v])=>[k+'_search',v]))};
    this.request=this.http.get<AccountPage>('/api/internal/accounts',{params}).pipe(timeout(15000),takeUntilDestroyed(this.destroy),finalize(()=>this.loading.set(false))).subscribe({next:r=>{this.rows.set(r.items);this.page.set(r.page);this.hasMore.set(r.has_more);},error:e=>this.error.set(this.message(e))});
  }
  message(e:HttpErrorResponse){return e.status===401?'نشست شما پایان یافته؛ دوباره وارد شوید.':e.status===403?'مجوز این عملیات را ندارید.':e.status===422?'برای خروجی، فیلتر اصلی را محدودتر کنید (حداکثر ۱۰٬۰۰۰ حساب).':'دریافت اطلاعات انجام نشد؛ دوباره تلاش کنید.';}
  exportExcel(){if(!this.canExport()||this.exporting())return;this.exporting.set(true);this.error.set('');this.http.get('/api/internal/accounts/export',{params:{...this.mainParams(),columns:this.visible().map(c=>c.id).join(',')},responseType:'blob'}).pipe(timeout(60000),takeUntilDestroyed(this.destroy),finalize(()=>this.exporting.set(false))).subscribe({next:blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=this.staff?'fish24-staff.xlsx':'fish24-accounts.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},error:e=>this.error.set(this.message(e))});}
}
