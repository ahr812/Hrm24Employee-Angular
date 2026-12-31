import { ListTotalComponent } from '../../../../shared/ui/data-list/list-total.component';
import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import { GridScrollDirective } from '../../../../shared/ui/data-list/grid-scroll.directive';
import { LIST_PAGE_SIZE } from '../../../../shared/ui/data-list/list-pagination';
import { EscToCloseDirective } from '../../../../shared/directives/esc-to-close.directive';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { IconComponent } from '../../../../shared/ui/icon/icon.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize, timeout, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
interface Column {id:string;label:string;}
interface ReferenceDetail {id:string;name?:string;question?:string;answer?:string;parent_id?:number;active:boolean|null;version:string;}
interface Dataset {columns:Column[];items:Record<string,string|null>[];}
const META:Record<string,{title:string;code:number}>={provinces:{title:'استان‌ها',code:1019},counties:{title:'شهرستان‌ها',code:1020},cities:{title:'شهرها',code:1021},faqs:{title:'سؤالات متداول',code:1023}};
export const referenceText=(v:string)=>v.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase();
@Component({selector:'app-server-reference',standalone:true,imports: [ListTotalComponent, ContentSkeletonComponent, GridScrollDirective, FormsModule,IconComponent,EscToCloseDirective],templateUrl:'./server-reference.component.html',styleUrl:'../../../../shared/ui/data-list/server-list.css',styles:[`
  .faq-grid { table-layout: fixed; min-width: 620px; }
  .faq-grid th { min-width: 0; }
  .faq-grid th[data-grid-column="id"] { width: 90px; }
  .faq-grid th[data-grid-column="question"] { width: 34%; }
  .faq-grid th[data-grid-column="state"] { width: 108px; }
  .faq-grid .actions-cell { width: 132px; }
  .geography-grid th[data-grid-column="id"] { min-width: 90px; }
  .geography-grid th[data-grid-column="name"] { min-width: 180px; }
  .geography-grid th[data-grid-column="createdAt"], .geography-grid td.date { white-space: nowrap; }
  .geography-grid th[data-grid-column="createdAt"] { min-width: 140px; }
 `]})
export class ServerReferenceComponent {
 readonly columnChooserOpen=signal(false);
 private http=inject(HttpClient);private route=inject(ActivatedRoute);private destroy=inject(DestroyRef);private prefs=inject(InternalListPreferencesService);private auth=inject(AuthService);private request?:Subscription;
 readonly editorOpen=signal(false);readonly saving=signal(false);readonly parentLoading=signal(false);readonly formError=signal('');readonly notice=signal('');readonly parents=signal<{id:number;name:string;province?:string}[]>([]);editing:ReferenceDetail|null=null;parentLabel='';form:{name:string;question:string;answer:string;parent_id:number|null}={name:'',question:'',answer:'',parent_id:null};private editorRequest?:Subscription;
 dataset='';meta=META['provinces'];listId='';readonly rows=signal<Record<string,string|null>[]>([]);readonly columns=signal<Column[]>([]);readonly selected=signal<readonly string[]>([]);readonly visible=computed(()=>this.columns().filter(c=>this.selected().includes(c.id)));
 readonly loading=signal(false);readonly exporting=signal(false);readonly error=signal('');readonly headers=signal<Record<string,string>>({});readonly sort=signal({id:'',direction:1});readonly page=signal(1);
 applied={search:'',state:''};draft={...this.applied};
 canExport(){const s=this.auth.serverSession();return !!s&&[1,4].includes(s.role_id)&&s.permissions.includes(this.meta.code);}
 readonly filtered=computed(()=>{const entries=Object.entries(this.headers()).filter(([,v])=>referenceText(v));const rows=this.rows().filter(row=>entries.every(([k,v])=>referenceText(row[k]??'').includes(referenceText(v))));const sort=this.sort();return sort.id?[...rows].sort((a,b)=>{const x=a[sort.id],y=b[sort.id];const delta=sort.id==='id'?Number(x)-Number(y):referenceText(x??'').localeCompare(referenceText(y??''),'fa');return delta*sort.direction||Number(a['id'])-Number(b['id']);}):rows;});
 readonly pageCount=computed(()=>Math.max(1,Math.ceil(this.filtered().length/LIST_PAGE_SIZE)));readonly paged=computed(()=>this.filtered().slice((this.page()-1)*LIST_PAGE_SIZE,this.page()*LIST_PAGE_SIZE));
 constructor(){this.route.data.pipe(takeUntilDestroyed(this.destroy)).subscribe(data=>{this.editorRequest?.unsubscribe();this.editorOpen.set(false);this.notice.set('');this.dataset=data['dataset'];this.meta=META[this.dataset];this.listId='server-reference-'+this.dataset;this.columns.set([]);this.selected.set([]);this.headers.set({});this.sort.set({id:'',direction:1});this.applied=this.prefs.loadFilters(this.listId,{search:'',state:''},v=>{const f=v as {search:string;state:string};return f&&typeof f.search==='string'&&f.search.length<=100&&['','present','removed','unknown'].includes(f.state)?{...f}:null;});this.draft={...this.applied};this.load();});}
 load(){this.request?.unsubscribe();this.rows.set([]);this.page.set(1);this.loading.set(true);this.error.set('');this.request=this.http.get<Dataset>('/api/internal/reference/'+this.dataset,{params:this.applied}).pipe(timeout(15000),takeUntilDestroyed(this.destroy),finalize(()=>this.loading.set(false))).subscribe({next:r=>{this.columns.set(r.columns.map(c=>c.id==='question'?{...c,label:'سوال'}:c));const ids=r.columns.map(c=>c.id);this.selected.set(this.loadColumns(ids));this.rows.set(r.items);},error:e=>this.error.set(this.message(e))});}
 apply(){this.applied={...this.draft};this.prefs.saveFilters(this.listId,this.applied);this.load();}clear(){this.applied={search:'',state:''};this.draft={...this.applied};this.prefs.resetFilters(this.listId);this.load();}
 header(id:string,value:string){this.headers.update(h=>({...h,[id]:value}));this.page.set(1);}sortBy(id:string){const s=this.sort();this.sort.set(s.id!==id?{id,direction:1}:s.direction===1?{id,direction:-1}:{id:'',direction:1});this.page.set(1);}
 private get columnListId(): string {
  return this.listId + (this.dataset === 'faqs' ? '-legacy' : '-dates');
 }
 private loadColumns(ids: readonly string[]): readonly string[] {
  const defaults = this.defaultColumns(ids);
  const previous = ids.filter(id => id !== 'createdAt');
  const saved = this.prefs.load(this.listId, previous, previous);
  const initial = saved.length === previous.length ? defaults : saved;
  return this.prefs.load(this.columnListId, ids, initial);
 }
 private defaultColumns(ids: readonly string[]): readonly string[] {
  return ids.filter(id => id !== 'state');
 }
 toggle(id:string){const next=this.selected().includes(id)?this.selected().filter(c=>c!==id):[...this.selected(),id];if(next.length)this.selected.set(this.prefs.save(this.columnListId,next,this.columns().map(c=>c.id)));}resetColumns(){const ids=this.columns().map(c=>c.id);this.prefs.reset(this.listId,ids,this.defaultColumns(ids));this.selected.set(this.prefs.reset(this.columnListId,ids,this.defaultColumns(ids)));}
 openCreate(){if(this.saving())return;this.editorRequest?.unsubscribe();this.editing=null;this.form={name:'',question:'',answer:'',parent_id:null};this.formError.set('');this.parents.set([]);this.parentLoading.set(false);this.editorOpen.set(true);if(['counties','cities'].includes(this.dataset)){this.parentLoading.set(true);this.editorRequest=this.http.get<{items:{id:number;name:string;province?:string}[]}>('/api/internal/reference/'+this.dataset+'/parents').pipe(timeout(15000),takeUntilDestroyed(this.destroy),finalize(()=>this.parentLoading.set(false))).subscribe({next:r=>this.parents.set(r.items),error:e=>this.formError.set(this.message(e))});}}
 openEdit(id:string){if(this.saving())return;this.editorRequest?.unsubscribe();this.error.set('');this.editorRequest=this.http.get<ReferenceDetail>('/api/internal/reference/'+this.dataset+'/'+id).pipe(timeout(15000),takeUntilDestroyed(this.destroy)).subscribe({next:r=>{this.editing=r;const row=this.rows().find(row=>row['id']===id);this.parentLabel=row?.[this.dataset==='counties'?'province':'county']??'';this.form={name:r.name??'',question:r.question??'',answer:r.answer??'',parent_id:r.parent_id??null};this.formError.set('');this.parentLoading.set(false);this.editorOpen.set(true);},error:e=>this.error.set(this.message(e))});}
 closeEditor(){if(this.saving())return;this.editorRequest?.unsubscribe();this.editorOpen.set(false);}
 csrf(){const token=document.cookie.split('; ').find(c=>c.startsWith('__Host-fish24_csrf_v1='))?.split('=').slice(1).join('=')??'';return {'X-CSRF-Token':token};}
 save(){if(this.saving()||this.parentLoading())return;const payload=this.dataset==='faqs'?{question:this.form.question.trim(),answer:this.form.answer.trim()}:{name:this.form.name.trim(),...(['counties','cities'].includes(this.dataset)?{parent_id:this.form.parent_id}:{})};if(this.dataset==='faqs'?(!this.form.question.trim()||!this.form.answer.trim()):(!this.form.name.trim()||(['counties','cities'].includes(this.dataset)&&!this.form.parent_id))){this.formError.set('فیلدهای الزامی را تکمیل کنید.');return;}
 const dataset=this.dataset;const url='/api/internal/reference/'+dataset;const request=this.editing?this.http.put(url+'/'+this.editing.id,payload,{headers:{...this.csrf(),'If-Match':this.editing.version}}):this.http.post(url,payload,{headers:this.csrf()});this.saving.set(true);this.formError.set('');request.pipe(timeout(20000),takeUntilDestroyed(this.destroy),finalize(()=>this.saving.set(false))).subscribe({next:()=>{if(this.dataset===dataset){this.editorOpen.set(false);this.notice.set('اطلاعات ذخیره شد.');this.load();}},error:e=>this.formError.set(this.message(e))});}
 setState(id:string,active:boolean,remove=false){if(this.saving())return;if(!window.confirm(remove?'این سؤال غیرفعال می‌شود و قابل بازیابی است. ادامه می‌دهید؟':active?'رکورد فعال شود؟':'رکورد غیرفعال شود؟'))return;const dataset=this.dataset;this.saving.set(true);this.error.set('');this.http.get<ReferenceDetail>('/api/internal/reference/'+dataset+'/'+id).pipe(timeout(15000),switchMap(r=>remove?this.http.delete('/api/internal/reference/'+dataset+'/'+id,{headers:{...this.csrf(),'If-Match':r.version}}):this.http.patch('/api/internal/reference/'+dataset+'/'+id+'/state',{active},{headers:{...this.csrf(),'If-Match':r.version}})),timeout(20000),takeUntilDestroyed(this.destroy),finalize(()=>this.saving.set(false))).subscribe({next:()=>{if(this.dataset===dataset){this.notice.set(active?'رکورد فعال شد.':'رکورد غیرفعال شد و قابل بازیابی است.');this.load();}},error:e=>this.error.set(this.message(e))});}
 message(e:HttpErrorResponse){const code=e.error?.error?.code;const known:Record<string,string>={DUPLICATE:'نام یا سؤال تکراری است.',PARENT_IMMUTABLE:'والد رکورد قابل تغییر نیست.',PARENT_UNAVAILABLE:'والد انتخاب‌شده فعال و قابل استفاده نیست.',STALE_RECORD:'رکورد هم‌زمان تغییر کرده؛ فرم را ببندید و دوباره باز کنید.',RECORD_NOT_FOUND:'رکورد یافت نشد.',INVALID_NAME:'نام باید بین ۱ تا ۵۰ نویسه باشد.',VERSION_REQUIRED:'رکورد را دوباره باز کنید.',DELETE_NOT_SUPPORTED:'حذف مستقل برای این فهرست مجاز نیست.',CSRF_VALIDATION_FAILED:'نشست را تازه‌سازی و دوباره تلاش کنید.'};if(known[code])return known[code];return e.status===401?'دوباره وارد شوید.':e.status===403?'مجوز این عملیات را ندارید.':e.status===422?'اطلاعات ورودی یا اندازه فهرست قابل پردازش نیست.':'نتیجه عملیات تأیید نشد؛ پیش از تلاش مجدد فهرست را به‌روزرسانی کنید.';}
 exportExcel(){if(!this.canExport()||this.exporting()||!this.selected().length)return;const dataset=this.dataset;this.exporting.set(true);this.error.set('');this.http.get('/api/internal/reference/'+dataset+'/export',{params:{...this.applied,columns:this.visible().map(c=>c.id).join(',')},responseType:'blob'}).pipe(timeout(30000),takeUntilDestroyed(this.destroy),finalize(()=>this.exporting.set(false))).subscribe({next:blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='fish24-'+dataset+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},error:e=>this.error.set(this.message(e))});}
}
