import { ContentSkeletonComponent } from '../../../../shared/ui/content-skeleton.component';
import {Component,DestroyRef,inject,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {finalize,forkJoin,timeout} from 'rxjs';
import {IconComponent} from '../../../../shared/ui/icon/icon.component';
import {AuthService} from '../../../../core/auth/auth.service';
import {ACCOUNT_SECTIONS,CREATE_FIELDS,AccountEditor,AccountValue,EditorField,EditorOption,accountCsrf,accountError,accountDateToIso,displayAccountDate} from './account-editor.model';

@Component({selector:'app-server-account-editor',standalone:true,imports: [ContentSkeletonComponent, FormsModule,RouterLink,IconComponent],templateUrl:'./server-account-editor.component.html',styleUrls:['../../../../shared/ui/data-list/server-list.css','./server-account-editor.component.css']})
export class ServerAccountEditorComponent {
 private http=inject(HttpClient);private route=inject(ActivatedRoute);private router=inject(Router);private destroy=inject(DestroyRef);private auth=inject(AuthService);
 readonly id=this.route.snapshot.paramMap.get('id');readonly creating=!this.id;
 readonly sections=this.creating?[{title:'ایجاد کارمند',fields:CREATE_FIELDS}]:ACCOUNT_SECTIONS;
 readonly loading=signal(!this.creating);readonly saving=signal(false);readonly error=signal('');readonly notice=signal('');readonly imageBusy=signal(false);
 record:AccountEditor|null=null;form:Record<string,AccountValue>={};original:Record<string,AccountValue>={};options:Record<string,EditorOption[]>={};imageNames:Record<string,string>={};
 constructor(){if(this.creating){for(const f of CREATE_FIELDS)this.form[f.key]='';}else this.load();}
 load(){this.loading.set(true);this.error.set('');forkJoin({record:this.http.get<AccountEditor>('/api/internal/accounts/'+this.id+'/editor'),options:this.http.get<Record<string,EditorOption[]>>('/api/internal/accounts/editor-options')}).pipe(timeout(20000),takeUntilDestroyed(this.destroy),finalize(()=>this.loading.set(false))).subscribe({next:({record,options})=>{this.record=record;this.form={...record.fields};if(this.form['expires_at'])this.form['expires_at']=displayAccountDate(String(this.form['expires_at']));this.original={...this.form};this.options=options;this.imageNames={};},error:e=>this.error.set(accountError(e))});}
 fieldOptions(f:EditorField):EditorOption[]{
  if(f.options)return f.options.map(o=>({...o,removed:false}));
  const key={role_id:'roles',province_id:'provinces',county_id:'counties',city_id:'cities'}[f.key];
  if(!key)return [];
  let items=this.options[key]??[];
  if(f.key==='county_id')items=items.filter(o=>o.parent_id===this.form['province_id']);
  if(f.key==='city_id')items=items.filter(o=>o.parent_id===this.form['county_id']);
  return items.filter(o=>o.removed===false||o.id===this.form[f.key]);
 }
 unknown(f:EditorField){const value=this.form[f.key];return value!==null&&value!==undefined&&!this.fieldOptions(f).some(o=>o.id===value);}
 changed(key:string){if(key==='province_id'){this.form['county_id']=null;this.form['city_id']=null;}if(key==='county_id')this.form['city_id']=null;}
 canEdit(){const role=this.record?.fields['role_id'];return !role||[2,3].includes(Number(role))||(this.auth.serverSession()?.role_id===1 && !!this.auth.serverSession()?.permissions.includes(1010));}
 async image(event:Event,key:string){
  const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;
  if(file.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){this.error.set('تصویر باید PNG، JPEG یا WebP و حداکثر ۵ مگابایت باشد.');return;}
  this.imageBusy.set(true);try {const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);});this.form[key]=data;this.imageNames[key]=file.name;this.error.set('');}catch{this.error.set('خواندن تصویر انجام نشد.');}finally{this.imageBusy.set(false);}
 }
 downloadImage(key:string){this.http.get('/api/internal/accounts/'+this.id+'/images/'+key,{responseType:'blob'}).pipe(timeout(20000),takeUntilDestroyed(this.destroy)).subscribe({next:blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=key;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},error:e=>this.error.set(accountError(e))});}
 save(){
  if(this.saving()||this.loading()||this.imageBusy()||!this.canEdit())return;
  this.error.set('');this.notice.set('');const fields=Object.fromEntries(Object.entries(this.form).filter(([k,v])=>this.creating||v!==this.original[k]));
  if(this.creating&&['full_name','mobile','national_code'].some(k=>!String(fields[k]??'').trim())){this.error.set('نام، موبایل و کد ملی الزامی هستند.');return;}
  if('expires_at' in fields){const value=String(fields['expires_at']??'').trim();fields['expires_at']=value?accountDateToIso(value):null;if(value&&!fields['expires_at']){this.error.set('تاریخ انقضا را به صورت شمسی مانند ۱۴۰۵/۱۲/۲۹ وارد کنید.');return;}}
  if(!Object.keys(fields).length){this.notice.set('تغییری برای ذخیره وجود ندارد.');return;}
  const request=this.creating?this.http.post<AccountEditor>('/api/internal/accounts',{fields},{headers:accountCsrf()}):this.http.patch<AccountEditor>('/api/internal/accounts/'+this.id,{fields},{headers:{...accountCsrf(),'If-Match':this.record!.version}});
  this.saving.set(true);request.pipe(timeout(25000),takeUntilDestroyed(this.destroy),finalize(()=>this.saving.set(false))).subscribe({next:r=>{if(this.creating){void this.router.navigate(['/fish24/internal/users',r.id]);}else{this.notice.set('اطلاعات ذخیره شد.');this.load();}},error:e=>this.error.set(accountError(e))});
 }
}
