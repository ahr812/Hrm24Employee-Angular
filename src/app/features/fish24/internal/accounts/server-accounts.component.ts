import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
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
@Component({selector:'app-server-accounts', standalone:true, imports:[FormsModule,RouterLink,IconComponent], templateUrl:'./server-accounts.component.html',styleUrl:'../../../../shared/ui/data-list/server-list.css'})
export class ServerAccountsComponent implements OnInit {
 readonly columnChooserOpen=signal(false);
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
