import { InternalRoleListComponent } from '../../features/fish24/internal/roles/internal-role-list.component';
import { ProfileMenuComponent } from '../../shared/layout/header/profile-menu/profile-menu.component';
import { CurrentAccountComponent } from './account.component';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router, ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from './auth.service';
import { Fish24PermissionService } from '../fish24/permissions/fish24-permission.service';
import { Fish24RolePreviewService } from '../fish24/dev/fish24-role-preview.service';
import { permissionCodeGuard } from '../fish24/permissions/permission-code.guard';
import { authGuard } from './auth.guard';

const principal = { account_id: 71, role_id: 20, permissions: [1002] };
describe('API authentication boundary', () => {
  let auth: AuthService; let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService); http = TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
  });
  afterEach(() => http.verify());
  async function restore(value = principal) { const p = auth.refresh(); http.expectOne('/api/auth/session').flush(value); return p; }
  it('deduplicates concurrent restoration and ignores locally selected admin', async () => {
    const a = auth.refresh(), b = auth.refresh(); http.expectOne('/api/auth/session').flush(principal);
    expect(await a).toBeTrue(); expect(await b).toBeTrue();
    const preview = TestBed.inject(Fish24RolePreviewService);
    preview.setPreviewRole('super-admin'); preview.resetToDefault();
    expect(preview.getPreviewRole()).toBe('server-role-20'); expect(preview.signInAccount(2001)).toBeFalse();
  });
  it('uses server grants, never implied administrator permissions', async () => {
    await restore(); const permissions = TestBed.inject(Fish24PermissionService);
    expect(permissions.hasCode('super-admin', 1002)).toBeTrue();
    expect(permissions.hasCode('super-admin', 1010)).toBeFalse();
    expect(permissions.canExport('super-admin', [1002])).toBeFalse();
    await restore({ ...principal, role_id: 1, permissions: [] });
    expect(permissions.hasCode('super-admin', 1002)).toBeFalse();
  });
  it('limits Excel to permitted administrator and sales sessions', async () => {
    const permissions = TestBed.inject(Fish24PermissionService);
    await restore({ ...principal, role_id: 4 }); expect(permissions.canExport([], [1002])).toBeTrue();
    expect(permissions.canExport([], [1010])).toBeFalse();
    await restore({ ...principal, role_id: 5 }); expect(permissions.canExport([], [1002])).toBeFalse();
  });
  it('requires fresh server session after successful login and never stores a token', async () => {
    const promise = auth.login('09123456789', 'synthetic-only');
    const login = http.expectOne('/api/auth/login'); expect(login.request.body.password).toBe('synthetic-only');
    login.flush({ csrf_token: 'synthetic', expires_in_seconds: 28800 });
    await Promise.resolve(); http.expectOne('/api/auth/session').flush(principal);
    expect((await promise).success).toBeTrue(); expect(localStorage.getItem('hrm24_session')).toBeNull();
  });
  it('does not restore fabricated local sessions', () => {
    expect(auth.isAuthenticated()).toBeFalse(); expect(auth.currentUser()).toBeNull();
  });
  it('fails closed on unavailable or malformed session responses', async () => {
    await restore(); const failed = auth.refresh(); http.expectOne('/api/auth/session').flush({}, {status:503,statusText:'Unavailable'});
    expect(await failed).toBeFalse(); expect(auth.isAuthenticated()).toBeFalse();
    expect(await restore({...principal, role_id: -1})).toBeFalse();
  });
  it('shows rate-limit errors without treating them as login', async () => {
    const p = auth.login('09123456789', 'synthetic');
    http.expectOne('/api/auth/login').flush({}, {status:429,statusText:'Limited'});
    expect((await p).success).toBeFalse(); expect(auth.error()).toContain('تعداد تلاش'); expect(auth.busy()).toBeFalse();
  });
  it('does not claim logout success when server cannot revoke', async () => {
    await restore(); const p = auth.logout(); http.expectOne('/api/auth/logout').flush({}, {status:503,statusText:'Unavailable'});
    await p; expect(auth.isAuthenticated()).toBeTrue(); expect(auth.error()).toContain('خروج تأیید نشد');
  });
  it('blocks late refresh from resurrecting a logged-out session', async () => {
    await restore(); const refresh = auth.refresh(); const pending = http.expectOne('/api/auth/session');
    const logout = auth.logout(); http.expectOne('/api/auth/logout').flush(null); await logout;
    pending.flush(principal); expect(await refresh).toBeFalse(); expect(auth.isAuthenticated()).toBeFalse();
  });
  it('awaits restoration inside numeric guards before authorizing deep links', async () => {
    const result = TestBed.runInInjectionContext(() => permissionCodeGuard(1002)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
    http.expectOne('/api/auth/session').flush(principal); expect(await result).toBeTrue();
  });
  it('denies numeric deep links after permission removal', async () => {
    await restore(); const result = TestBed.runInInjectionContext(() => permissionCodeGuard(1002)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
    http.expectOne('/api/auth/session').flush({...principal,permissions:[]}); expect(await result instanceof UrlTree).toBeTrue();
  });
  it('isolates employer from internal routes', async () => {
    const result = TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, {url:'/fish24/internal/users'} as RouterStateSnapshot));
    http.expectOne('/api/auth/session').flush({...principal,role_id:2,permissions:[]});
    expect(String(await result)).toBe('/fish24/employer/dashboard');
  });
});


describe('Authenticated profile display', () => {
  it('uses current server values and falls back only when name is absent', async () => {
    TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
    const auth=TestBed.inject(AuthService), http=TestBed.inject(HttpTestingController);
    const first=auth.refresh();
    http.expectOne('/api/auth/session').flush({...principal,profile:{full_name:'نام تستی',email:'sample@example.test',mobile:'09123456789',role_name:'نقش سفارشی'}});
    await first;
    expect(auth.currentUser()?.fullName).toBe('نام تستی');
    expect(auth.currentUser()?.role).toBe('نقش سفارشی');
    expect(auth.currentUser()?.mobile).toBe('09123456789');
    const second=auth.refresh();
    http.expectOne('/api/auth/session').flush({...principal,profile:{full_name:null,email:null,mobile:'09123456789',role_name:'عنوان جدید'}});
    await second;
    expect(auth.currentUser()?.fullName).toBe('حساب 71');
    expect(auth.currentUser()?.role).toBe('عنوان جدید');
    expect(auth.currentUser()?.email).toBe('');
    http.verify();
  });
});


describe('Read-only account page', () => {
  it('renders server profile literally without editable inputs or demo data', async () => {
    TestBed.configureTestingModule({imports:[CurrentAccountComponent],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
    const auth=TestBed.inject(AuthService), http=TestBed.inject(HttpTestingController);
    const restored=auth.refresh();
    http.expectOne('/api/auth/session').flush({...principal,profile:{full_name:'<img src=x onerror=alert(1)>',email:null,mobile:'09123456789',role_name:'حساب آزمایشی'}});
    await restored;
    const fixture=TestBed.createComponent(CurrentAccountComponent); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('حساب آزمایشی');
    http.verify();
  });
});


describe('Profile icon layout regression', () => {
  it('centres the real SVG in both directions and themes and opens the menu', () => {
    TestBed.configureTestingModule({imports:[ProfileMenuComponent],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
    const fixture=TestBed.createComponent(ProfileMenuComponent);
    fixture.detectChanges();
    const button: HTMLButtonElement=fixture.nativeElement.querySelector('button[aria-label="منوی کاربر"]');
    const svg=button.querySelector('svg')!;
    const root=fixture.nativeElement as HTMLElement;
    root.style.display='block';
    root.style.width='350px';
    for (const direction of ['rtl','ltr']) {
      root.dir=direction;
      for (const dark of [false,true]) {
        root.classList.toggle('dark',dark);
        const b=button.getBoundingClientRect(), icon=svg.getBoundingClientRect();
        expect(b.width).toBeCloseTo(40,0); expect(b.height).toBeCloseTo(40,0);
        expect(icon.width).toBeCloseTo(24,0); expect(icon.height).toBeCloseTo(24,0);
        expect(Math.abs((b.left+b.width/2)-(icon.left+icon.width/2))).toBeLessThan(0.5);
        expect(Math.abs((b.top+b.height/2)-(icon.top+icon.height/2))).toBeLessThan(0.5);
      }
    }
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click(); fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(root.textContent).toContain('شناسه حساب');
    button.click(); fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});


describe('Server-backed role list', () => {
  beforeEach(() => TestBed.configureTestingModule({imports:[InternalRoleListComponent],providers:[provideHttpClient(),provideHttpClientTesting()]}));
  it('renders stored roles, removed state and unknown permissions without edit controls', () => {
    const fixture=TestBed.createComponent(InternalRoleListComponent), http=TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    expect(fixture.componentInstance.loading()).toBeTrue();
    http.expectOne(r=>r.url==='/api/internal/roles' && r.params.get('page')==='1' && r.params.get('page_size')==='200').flush({items:[{id:9,name:'<b>نقش آزمایشی</b>',created_at:'1403/01/01',is_removed:true,permission_codes:[1010,1999]}],page:1,page_size:200,has_more:false});
    fixture.detectChanges();
    const root=fixture.nativeElement as HTMLElement;
    expect(Array.from(root.querySelectorAll('th'), h => h.textContent?.trim())).toEqual(['شناسه','تاریخ ایجاد','نام نقش','عملیات']);
    expect(root.textContent).toContain('1403/01/01');
    expect(root.querySelector('h2')?.textContent).toBe('<b>نقش آزمایشی</b>');
    expect(root.querySelector('h2 b')).toBeNull();
    expect(root.textContent).toContain('غیرفعال');
    expect(root.textContent).toContain('1999');
    expect(root.textContent).toContain('عنوان این کد در کاتالوگ فعلی موجود نیست');
    expect(root.querySelector('input')).toBeNull();
    expect(root.querySelector('#create-role-button')).toBeNull();
    http.verify();
  });
  it('clears prior data after permission denial and supports retry without parallel requests', () => {
    const fixture=TestBed.createComponent(InternalRoleListComponent), http=TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(r=>r.url==='/api/internal/roles').flush({items:[{id:20,name:'stored',is_removed:false,permission_codes:[]}],page:1,page_size:200,has_more:true,total:401});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1 app-list-total').textContent).toContain('۴۰۱');
    fixture.componentInstance.load(2); fixture.componentInstance.load(2);
    const request=http.expectOne(r=>r.url==='/api/internal/roles' && r.params.get('page')==='2');
    request.flush({}, {status:403,statusText:'Forbidden'}); fixture.detectChanges();
    expect(fixture.componentInstance.roles()).toEqual([]);
    expect(fixture.componentInstance.total()).toBeNull();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('مجوز');
    expect(fixture.componentInstance.loading()).toBeFalse();
    fixture.componentInstance.load(1);
    http.expectOne(r=>r.url==='/api/internal/roles').flush({items:[],page:1,page_size:200,has_more:false});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('نقشی برای نمایش وجود ندارد');
    http.verify();
  });
});

import { ServerAccountsComponent } from '../../features/fish24/internal/accounts/server-accounts.component';
import { ServerAccountDetailComponent } from '../../features/fish24/internal/accounts/server-account-detail.component';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
describe('real account list and export boundary',()=>{
 let http:HttpTestingController;
 const row={id:'9007199254740993',full_name:'<script>literal</script>',mobile:'09120000000',email:null,role_id:4,role_name:'فروش',is_active:true,role_is_removed:false};
 beforeEach(()=>{localStorage.clear();TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),{provide:ActivatedRoute,useValue:{snapshot:{data:{scope:'staff'}},paramMap:of(convertToParamMap({id:'123'}))}}]});http=TestBed.inject(HttpTestingController);});
 afterEach(()=>{http.verify();localStorage.clear();});
 function flush(){const r=http.expectOne(r=>r.url==='/api/internal/accounts');r.flush({items:[row],page:1,has_more:false});return r;}
 it('requests actual staff scope, safely renders text and clears rows on failure',()=>{
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();const r=flush();expect(r.request.params.get('scope')).toBe('staff');f.detectChanges();expect(f.nativeElement.textContent).toContain(row.full_name);expect(f.nativeElement.querySelector('tbody script')).toBeNull();
  f.componentInstance.load(2);http.expectOne(r=>r.url==='/api/internal/accounts').flush({}, {status:503,statusText:'Unavailable'});expect(f.componentInstance.rows()).toEqual([]);expect(f.componentInstance.error()).toBeTruthy();
 });
 it('applies header AND searches and sort server-side and preserves main filters separately',()=>{
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();flush();const c=f.componentInstance;c.draft={search:'اصلی',active:'true'};c.apply();flush();c.headers={name:'علی',mobile:'۰۹'};c.sortBy('name');const r=flush();expect(r.request.params.get('name_search')).toBe('علی');expect(r.request.params.get('mobile_search')).toBe('۰۹');expect(r.request.params.get('search')).toBe('اصلی');
  c.sortBy('name');expect(flush().request.params.get('direction')).toBe('desc');c.sortBy('name');expect(flush().request.params.get('sort')).toBe('id');
  f.destroy();const g=TestBed.createComponent(ServerAccountsComponent);g.detectChanges();const restored=flush();expect(restored.request.params.get('search')).toBe('اصلی');expect(restored.request.params.has('name_search')).toBeFalse();g.componentInstance.clear();expect(flush().request.params.get('search')).toBe('');
 });
 it('blocks staff export for Sales and allows business export with only main filters and selected columns',async()=>{
  const auth=TestBed.inject(AuthService);let p=auth.refresh();http.expectOne('/api/auth/session').flush({account_id:71,role_id:4,permissions:[1009,1010]});await p;
  const staff=TestBed.createComponent(ServerAccountsComponent);
  expect(staff.componentInstance.canExport()).toBeFalse();
  staff.componentInstance.exportExcel();
  http.expectNone(r=>r.url==='/api/internal/accounts/export');
  staff.destroy();
  TestBed.inject(ActivatedRoute).snapshot.data={};
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();
  expect(flush().request.params.get('scope')).toBe('business');
  const c=f.componentInstance;c.applied={search:'export-main',active:''};c.headers={name:'invisible'};c.sort='name';c.direction='desc';c.selected.set(['mobile','name']);
  spyOn(URL,'createObjectURL').and.returnValue('blob:synthetic');spyOn(URL,'revokeObjectURL');spyOn(HTMLAnchorElement.prototype,'click');c.exportExcel();const r=http.expectOne(r=>r.url==='/api/internal/accounts/export');expect(r.request.params.get('scope')).toBe('business');expect(r.request.params.get('search')).toBe('export-main');expect(r.request.params.get('columns')).toBe('name,mobile');expect(r.request.params.has('name_search')).toBeFalse();expect(r.request.params.has('sort')).toBeFalse();expect(r.request.params.has('page')).toBeFalse();r.flush(new Blob(['workbook']));expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
  p=auth.refresh();http.expectOne('/api/auth/session').flush({account_id:71,role_id:20,permissions:[1009]});await p;c.exportExcel();http.expectNone(r=>r.url==='/api/internal/accounts/export');
 });
 it('does not hide the last column or reset filters when resetting columns',()=>{
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();flush();const c=f.componentInstance;c.selected.set(['id']);c.toggle('id');expect(c.selected()).toEqual(['id']);c.applied={search:'keep',active:''};c.resetColumns();expect(c.applied.search).toBe('keep');
 });
 it('keeps table overflow inside its container at mobile, tablet and desktop widths',()=>{
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();flush();f.detectChanges();
  const host=f.nativeElement as HTMLElement;host.style.display='block';
  for(const width of [390,768,1440]){host.style.width=width+'px';for(const dark of [false,true]){document.documentElement.classList.toggle('dark',dark);const main=host.querySelector('main') as HTMLElement;expect(main.scrollWidth).toBeLessThanOrEqual(width+1);const table=host.querySelector('table')!;expect(getComputedStyle(table.parentElement!).overflowX).toBe('auto');}}
  document.documentElement.classList.remove('dark');
 });
 it('loads details without preview editing or HTML interpretation',()=>{
  const f=TestBed.createComponent(ServerAccountDetailComponent);http.expectOne('/api/internal/accounts/123').flush(row);f.detectChanges();expect(f.nativeElement.textContent).toContain(row.full_name);expect(f.nativeElement.querySelector('script,input,textarea')).toBeNull();
  f.componentInstance.load();http.expectOne('/api/internal/accounts/123').flush({}, {status:404,statusText:'Not found'});expect(f.componentInstance.account()).toBeNull();
 });
});

import { InternalListPreferencesService } from '../../shared/ui/data-list/internal-list-preferences.service';
import { ServerReferenceComponent } from '../../features/fish24/internal/reference/server-reference.component';
import { BehaviorSubject } from 'rxjs';
describe('real reference lists',()=>{
 let http:HttpTestingController;let data:BehaviorSubject<Record<string,string>>;
 beforeEach(()=>{localStorage.clear();data=new BehaviorSubject<Record<string,string>>({dataset:'faqs'});TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),{provide:ActivatedRoute,useValue:{data}}]});http=TestBed.inject(HttpTestingController);});
 afterEach(()=>{http.verify();localStorage.clear();});
 const result={columns:[{id:'id',label:'شناسه'},{id:'question',label:'سؤال'},{id:'state',label:'وضعیت'}],items:[{id:'1',question:'<script>علی</script>',state:'ثبت نشده'},{id:'2',question:'دیگر',state:'فعال'}]};
 it('uses the FAQ legacy headers and preserves optional state across reloads',()=>{
  const f=TestBed.createComponent(ServerReferenceComponent);
  const response={columns:[{id:'id',label:'شناسه'},{id:'question',label:'سؤال'},{id:'answer',label:'پاسخ'},{id:'state',label:'وضعیت'}],items:[{id:'1',question:'نمونه',answer:'پاسخ',state:'فعال'}]};
  const load=()=>http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(response);
  load();
  f.detectChanges();
  const screen=f.componentInstance;
  expect(screen.visible().map(c=>c.label)).toEqual(['شناسه','سوال','پاسخ']);
  screen.toggle('state');
  screen.load();
  load();
  expect(screen.selected()).toEqual(['id','question','answer','state']);
  screen.resetColumns();
  expect(screen.selected()).toEqual(['id','question','answer']);
 });
 it('migrates geography defaults, keeps deliberate column choices and restores the date',()=>{
  const prefs=TestBed.inject(InternalListPreferencesService);
  const key='server-reference-provinces';
  const old=['id','name','state'];
  prefs.save(key,old,old);
  data.next({dataset:'provinces'});
  const f=TestBed.createComponent(ServerReferenceComponent);
  const columns=['id','name','createdAt','state'].map(id=>({id,label:id}));
  const response={columns,items:[{id:'1',name:'نمونه',createdAt:'1404/01/01',state:'فعال'}]};
  const load=()=>http.expectOne(r=>r.url==='/api/internal/reference/provinces').flush(response);
  load();
  f.detectChanges();
  const screen=f.componentInstance;
  expect(screen.selected()).toEqual(['id','name','createdAt']);
  expect(f.nativeElement.querySelector('td.date').textContent).toContain('1404/01/01');
  screen.toggle('state');
  screen.load();
  load();
  expect(screen.selected()).toEqual(['id','name','createdAt','state']);
  screen.resetColumns();
  expect(screen.selected()).toEqual(['id','name','createdAt']);
  prefs.save(key,['name'],old);
  screen.load();
  load();
  expect(screen.selected()).toEqual(['name']);
 });
 it('reports the full filtered reference count before pagination, including zero and unavailable',()=>{
  const f=TestBed.createComponent(ServerReferenceComponent);
  const c=f.componentInstance;
  const count=()=>{f.detectChanges();return f.nativeElement.querySelector('#reference-list-title app-list-total').textContent;};
  expect(count()).toContain('—');
  const items=Array.from({length:401},(_,i)=>({id:String(i+1),question:i===400?'آخرین':'سؤال',state:'فعال'}));
  http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush({...result,items});
  expect(count()).toContain('۴۰۱');
  c.page.set(3);
  expect(count()).toContain('۴۰۱');
  c.header('question','آخرین');
  expect(count()).toContain('۱');
  expect(c.page()).toBe(1);
  c.header('question','نبود');
  expect(count()).toContain('۰');
  data.next({dataset:'cities'});
  http.expectOne(r=>r.url==='/api/internal/reference/cities').flush({}, {status:503,statusText:'Unavailable'});
  expect(count()).toContain('—');
 });
 it('renders literal content, AND searches, three-state sorting and separate main-filter persistence',()=>{
  const f=TestBed.createComponent(ServerReferenceComponent);http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(result);f.detectChanges();const c=f.componentInstance;expect(f.nativeElement.querySelector('script')).toBeNull();expect(f.nativeElement.textContent).toContain('<script>علی</script>');c.header('question','علي');c.header('state','ثبت نشده');expect(c.filtered().length).toBe(1);c.sortBy('id');c.sortBy('id');c.sortBy('id');expect(c.sort().id).toBe('');c.draft={search:'اصلی',state:'unknown'};c.apply();const req=http.expectOne(r=>r.url==='/api/internal/reference/faqs');expect(req.request.params.get('search')).toBe('اصلی');req.flush(result);c.resetColumns();expect(c.applied.state).toBe('unknown');c.selected.set(['id']);c.toggle('id');expect(c.selected()).toEqual(['id']);
 });
 it('keeps restored grid controls, long cells and FAQ form inside the page in both themes',()=>{
  const f=TestBed.createComponent(ServerReferenceComponent);
  http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush({columns:[...result.columns,{id:'answer',label:'پاسخ'}],items:[{...result.items[0],answer:'long-unbroken-content'.repeat(60)}]});
  f.detectChanges();const root=f.nativeElement as HTMLElement;root.style.display='block';
  expect(root.querySelectorAll('thead tr').length).toBe(2);
  expect(root.querySelectorAll('.search-row input').length).toBe(3);
  root.style.width='1080px';
  const table=root.querySelector('table')!;
  const [id,question,answer,actions]=Array.from(table.tHead!.rows[0].cells);
  expect(id.offsetWidth).toBe(90);
  expect(actions.offsetWidth).toBe(132);
  expect(answer.offsetWidth).toBeGreaterThan(question.offsetWidth);
  expect(table.offsetWidth).toBeLessThanOrEqual(1080);
  f.componentInstance.toggle('state');
  f.detectChanges();
  expect(root.querySelectorAll('.search-row input').length).toBe(4);
  const edit=root.querySelector('button[aria-label="ویرایش"]') as HTMLButtonElement;
  expect(edit.querySelector('svg')).not.toBeNull();
  edit.click();http.expectOne('/api/internal/reference/faqs/1').flush({id:'1',question:'سؤال',answer:'پاسخ',version:'v1',active:true});f.detectChanges();
  expect(root.querySelector('[role="dialog"]')).not.toBeNull();
  (root.querySelector('[role="dialog"] button[type="button"]') as HTMLButtonElement).click();f.detectChanges();
  expect(root.querySelector('[role="dialog"]')).toBeNull();
  (root.querySelector('button[aria-controls="reference-columns"]') as HTMLButtonElement).click();f.detectChanges();
  expect(root.querySelector('#reference-columns')).not.toBeNull();
  for(const width of [390,768,1440]){root.style.width=width+'px';for(const dark of [false,true]){
   document.documentElement.classList.toggle('dark',dark);
   expect(root.querySelector('main')!.scrollWidth).toBeLessThanOrEqual(width+1);
   expect(getComputedStyle(root.querySelector('.table-scroll')!).overflowX).toBe('auto');
   expect(getComputedStyle(root.querySelector('.column-search')!).height).toBe('36px');
  }}
  document.documentElement.classList.remove('dark');
 });
 it('uses active parent options for creation and keeps the existing parent immutable during edits',()=>{
  data.next({dataset:'counties'});const f=TestBed.createComponent(ServerReferenceComponent);http.expectOne(r=>r.url==='/api/internal/reference/counties').flush({columns:[{id:'id',label:'شناسه'},{id:'name',label:'نام'},{id:'province',label:'استان'},{id:'state',label:'وضعیت'}],items:[{id:'4',name:'شهرستان',province:'تهران',state:'ثبت نشده'}]});const c=f.componentInstance;c.openCreate();http.expectOne('/api/internal/reference/counties/parents').flush({items:[{id:1,name:'تهران'}]});c.form.name='نام تازه';c.form.parent_id=1;c.save();const create=http.expectOne(r=>r.method==='POST');expect(create.request.body).toEqual({name:'نام تازه',parent_id:1});create.flush({id:'5'});http.expectOne(r=>r.url==='/api/internal/reference/counties').flush({columns:[],items:[]});c.openEdit('4');http.expectOne('/api/internal/reference/counties/4').flush({id:'4',name:'شهرستان',parent_id:1,active:null,version:'v4'});f.detectChanges();expect(f.nativeElement.textContent).toContain('والد رکورد موجود قابل تغییر نیست');c.form.name='ویرایش';c.save();const edit=http.expectOne(r=>r.method==='PUT');expect(edit.request.body.parent_id).toBe(1);expect(edit.request.body.active).toBeUndefined();edit.flush({id:'4'});http.expectOne(r=>r.url==='/api/internal/reference/counties').flush({columns:[],items:[]});
 });
 it('creates FAQ through the API, preserves drafts on failure and keeps order disabled',()=>{
  const f=TestBed.createComponent(ServerReferenceComponent);http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(result);const c=f.componentInstance;c.openCreate();f.detectChanges();expect(f.nativeElement.querySelector('input[aria-describedby="reference-order-note"]').disabled).toBeTrue();c.form.question='پرسش';c.form.answer='پاسخ';c.save();const r=http.expectOne(r=>r.url==='/api/internal/reference/faqs'&&r.method==='POST');expect(r.request.body).toEqual({question:'پرسش',answer:'پاسخ'});expect(r.request.headers.has('X-CSRF-Token')).toBeTrue();r.flush({error:{code:'DUPLICATE'}},{status:409,statusText:'Conflict'});expect(c.editorOpen()).toBeTrue();expect(c.form.answer).toBe('پاسخ');c.save();http.expectOne(r=>r.method==='POST').flush({id:'3'});http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(result);expect(c.editorOpen()).toBeFalse();
 });
 it('edits with a version and soft-deletes with explicit confirmation',()=>{
  const f=TestBed.createComponent(ServerReferenceComponent);http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(result);const c=f.componentInstance;c.openEdit('1');http.expectOne('/api/internal/reference/faqs/1').flush({id:'1',question:'سؤال',answer:'پاسخ',version:'v1',active:true});c.form.answer='جدید';c.save();const r=http.expectOne(r=>r.method==='PUT');expect(r.request.headers.get('If-Match')).toBe('v1');r.flush({error:{code:'STALE_RECORD'}},{status:409,statusText:'Conflict'});expect(c.form.answer).toBe('جدید');expect(c.formError()).toContain('هم‌زمان');c.closeEditor();spyOn(window,'confirm').and.returnValue(true);c.setState('1',false,true);http.expectOne('/api/internal/reference/faqs/1').flush({id:'1',version:'v2',active:true});const del=http.expectOne(r=>r.method==='DELETE');expect(del.request.headers.get('If-Match')).toBe('v2');del.flush({id:'1',active:false});http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(result);expect(c.notice()).toContain('قابل بازیابی');
 });
 it('rechecks export permission when navigating between datasets and ignores header state in exports',async()=>{
  const auth=TestBed.inject(AuthService);const ready=auth.refresh();http.expectOne('/api/auth/session').flush({account_id:71,role_id:4,permissions:[1023]});await ready;
  const f=TestBed.createComponent(ServerReferenceComponent);http.expectOne(r=>r.url==='/api/internal/reference/faqs').flush(result);const c=f.componentInstance;c.header('question','notfound');c.exportExcel();const r=http.expectOne(r=>r.url==='/api/internal/reference/faqs/export');expect(r.request.params.has('header_search')).toBeFalse();expect(r.request.params.has('sort')).toBeFalse();r.flush(new Blob(['{}'],{type:'application/json'}), {status:503,statusText:'Unavailable'});
  data.next({dataset:'cities'});http.expectOne(r=>r.url==='/api/internal/reference/cities').flush({columns:[],items:[]});expect(c.canExport()).toBeFalse();c.exportExcel();http.expectNone(r=>r.url.endsWith('/export'));
 });
});


import {ServerAccountEditorComponent} from '../../features/fish24/internal/accounts/server-account-editor.component';
import {accountDateToIso,displayAccountDate} from '../../features/fish24/internal/accounts/account-editor.model';
describe('real account commands',()=>{
 let http:HttpTestingController;
 const editor={id:'123',version:'v1',active:true,approval:0,fields:{mobile:'09120000000',full_name:'نام',national_code:null,email:null,role_id:2,grade:null,expires_at:null,province_id:1,county_id:2,city_id:3},images:{}};
 const options={roles:[{id:2,name:'کارفرما',removed:false},{id:3,name:'کارمند',removed:false}],provinces:[{id:1,name:'استان',removed:false}],counties:[{id:2,name:'شهرستان',parent_id:1,removed:false}],cities:[{id:3,name:'شهر',parent_id:2,removed:false}]};
 beforeEach(()=>{localStorage.clear();TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),provideRouter([]),{provide:ActivatedRoute,useValue:{snapshot:{data:{},paramMap:convertToParamMap({id:'123'})}}}]});http=TestBed.inject(HttpTestingController);});
 afterEach(()=>{http.verify();localStorage.clear();document.documentElement.classList.remove('dark');});
 function flushEditor(){http.expectOne('/api/internal/accounts/123/editor').flush(editor);http.expectOne('/api/internal/accounts/editor-options').flush(options);}
 it('only patches changed fields with version and preserves null fields',()=>{
  const f=TestBed.createComponent(ServerAccountEditorComponent);flushEditor();f.detectChanges();const c=f.componentInstance;c.form['full_name']='نام جدید';c.save();
  const r=http.expectOne('/api/internal/accounts/123');expect(r.request.method).toBe('PATCH');expect(r.request.body).toEqual({fields:{full_name:'نام جدید'}});expect(r.request.headers.get('If-Match')).toBe('v1');
  r.flush({...editor,version:'v2'});flushEditor();expect(c.notice()).toContain('ذخیره');
 });
 it('keeps form on conflict, clears inconsistent geography and blocks invalid date',()=>{
  const f=TestBed.createComponent(ServerAccountEditorComponent);flushEditor();const c=f.componentInstance;c.form['full_name']='نگه دار';c.save();http.expectOne('/api/internal/accounts/123').flush({error:{code:'STALE_RECORD'}},{status:409,statusText:'Conflict'});expect(c.form['full_name']).toBe('نگه دار');expect(c.error()).toContain('هم‌زمان');
  c.form['province_id']=9;c.changed('province_id');expect(c.form['county_id']).toBeNull();expect(c.form['city_id']).toBeNull();c.form['expires_at']='1405/13/01';c.save();http.expectNone('/api/internal/accounts/123');expect(c.error()).toContain('شمسی');
 });
 it('renders all approved sections and fits mobile/tablet/desktop in both themes',()=>{
  const f=TestBed.createComponent(ServerAccountEditorComponent);flushEditor();f.detectChanges();const host=f.nativeElement as HTMLElement;host.style.display='block';expect(host.querySelectorAll('section.list-card').length).toBe(6);expect(host.textContent).toContain('مشخصات مسئول مالی');
  for(const width of [390,768,1440]){host.style.width=width+'px';for(const dark of [false,true]){document.documentElement.classList.toggle('dark',dark);expect((host.querySelector('main') as HTMLElement).scrollWidth).toBeLessThanOrEqual(width+1);}}
 });
 it('requires confirmation and sends real activation with version, never a preview mutation',()=>{
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();http.expectOne(r=>r.url==='/api/internal/accounts').flush({items:[],page:1,has_more:false});const c=f.componentInstance;c.openActions({id:'123',full_name:'نام',mobile:'09120000000',email:null,role_id:2,role_name:'کارفرما',is_active:true,role_is_removed:false});spyOn(window,'confirm').and.returnValue(true);c.changeAccount('state',false);http.expectOne('/api/internal/accounts/123/editor').flush(editor);const r=http.expectOne('/api/internal/accounts/123/state');expect(r.request.body).toEqual({active:false});expect(r.request.headers.get('If-Match')).toBe('v1');r.flush({...editor,active:false});http.expectOne(r=>r.url==='/api/internal/accounts').flush({items:[],page:1,has_more:false});expect(c.actionAccount()).toBeNull();
 });
 it('retains explicit deferred SMS and impersonation without any HTTP command',()=>{
  const f=TestBed.createComponent(ServerAccountsComponent);f.detectChanges();http.expectOne(r=>r.url==='/api/internal/accounts').flush({items:[],page:1,has_more:false});const c=f.componentInstance;c.openSms();
  const recipients = http.expectOne(r => r.url === '/api/internal/accounts/recipients');
  expect(recipients.request.params.get('page_size')).toBe('30');
  const recipient = {id:'123', mobile:'09120000000', full_name:'نمونه', company_name:null};
  recipients.flush({items:[recipient],page:1,has_more:false});
  c.smsText='متن آزمایشی';
  c.submitSms();
  expect(c.notice()).toContain('حداقل یک گیرنده');
  c.toggleRecipient(recipient);
  c.submitSms();expect(c.notice()).toContain('هیچ پیامکی');c.deferred('ورود به حساب کاربر');expect(c.notice()).toContain('هیچ عملیاتی');http.expectNone(r=>r.method!=='GET');
 });
 it('converts valid Persian dates exactly and rejects non-existent days',()=>{
  expect(accountDateToIso('۱۴۰۵/۰۱/۰۱')).toBe('2026-03-21T23:59:59.997');expect(displayAccountDate('2026-03-21T00:00:00')).toBe('1405/01/01');expect(accountDateToIso('1405/12/30')).toBeNull();expect(accountDateToIso('1405/07/31')).toBeNull();expect(accountDateToIso('1403/12/30')).toBe('2025-03-20T23:59:59.997');
 });
});

import { InternalNewsListComponent } from '../../features/fish24/internal/news/internal-news-list.component';
describe('connected news grid',()=>{
 it('keeps the approved order and counts filtered rows before pagination',()=>{
  TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
  const fixture=TestBed.createComponent(InternalNewsListComponent);
  const screen=fixture.componentInstance;
  fixture.detectChanges();
  const http=TestBed.inject(HttpTestingController);
  const items=Array.from({length:201},(_,i)=>({id:i+1,title:'خبر '+i,createdAt:'2025-03-21',imageAlt:'',imageTitle:'',active:true,categoryIds:[1],categoryName:'نمونه',approvedCommentCount:3,likeCount:2,viewCount:5,mainImageUrl:'/internal/news/1/image'}));
  http.expectOne('/api/internal/news').flush({items,categories:[{id:1,name:'نمونه'}]});
  expect(screen.columns.map(c=>c.label)).toEqual(['شناسه','تاریخ ایجاد','تصویر خبر','عنوان خبر','دسته‌بندی','کامنت‌ها','لایک‌ها','بازدیدها','وضعیت']);
  expect(screen.pageRows().length).toBe(200);
  screen.imageErrors.set(Object.fromEntries(items.map(row=>[row.id,true])));
  const root=fixture.nativeElement as HTMLElement;
  root.style.cssText='display:block;width:1080px';
  fixture.detectChanges();
  const table=root.querySelector('table')!;
  const headers=Array.from(table.tHead!.rows[0].cells);
  expect(table.offsetWidth).toBe(1372);
  expect(headers.map(cell=>cell.offsetWidth)).toEqual([85,125,106,260,150,90,85,95,100,276]);
  expect(headers[3].offsetWidth).toBe(table.tBodies[0].rows[0].cells[3].offsetWidth);
  expect(table.tBodies[0].rows[0].cells[9].scrollWidth).toBeLessThanOrEqual(276);
  screen.page.set(2);
  expect(screen.pageRows().length).toBe(1);
  screen.searches.set({title:'خبر 200'});
  expect(screen.tableRows().length).toBe(1);
  expect(screen.currentPage()).toBe(1);
  http.verify();
 });
});

import { InternalNewsCategoriesComponent } from '../../features/fish24/internal/news/internal-news-categories.component';
describe('category list from the authorized API',()=>{
 it('uses real counts, filters before paging and clears failed loads',()=>{
  TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
  const fixture=TestBed.createComponent(InternalNewsCategoriesComponent);
  const http=TestBed.inject(HttpTestingController);
  const screen=fixture.componentInstance;
  fixture.detectChanges();
  const items=Array.from({length:201},(_,i)=>({id:i+1,name:'دسته '+i,imageUrl:'/internal/news/categories/1/image',imageAlt:'',newsCount:i}));
  const endpoint='/api/internal/news/categories';
  http.expectOne(endpoint).flush({items});
  expect(screen.columns.map(c=>c.label)).toEqual(['شناسه','تصویر','عنوان دسته‌بندی','تعداد اخبار']);
  const root=fixture.nativeElement as HTMLElement;
  root.style.display='block';
  screen.imageErrors.set(Object.fromEntries(items.map(item=>[item.id,true])));
  fixture.detectChanges();
  const table=root.querySelector('table')!;
  const grid=table.parentElement!;
  const headers=Array.from(table.tHead!.rows[0].cells);
  for(const width of [390,768,1440]){
   root.style.width=width+'px';
   expect(table.offsetWidth).toBe(Math.max(778,grid.clientWidth));
   expect(headers.map(cell=>cell.offsetWidth)).toEqual([86,106,table.offsetWidth-568,116,260]);
   expect(headers[2].offsetWidth).toBe(table.tBodies[0].rows[0].cells[2].offsetWidth);
   expect(table.tBodies[0].rows[0].cells[4].scrollWidth).toBeLessThanOrEqual(260);
   expect(root.scrollWidth).toBeLessThanOrEqual(width+1);
  }
  expect(screen.pageRows().length).toBe(200);
  screen.page.set(2);
  expect(screen.pageRows().length).toBe(1);
  screen.searches.set({name:'دسته 200'});
  expect(screen.tableRows().length).toBe(1);
  expect(screen.pageRows()[0].newsCount).toBe(200);
  screen.load();
  http.expectOne(endpoint).flush({}, {status:503,statusText:'Unavailable'});
  expect(screen.rows()).toEqual([]);
  expect(screen.error()).toBeTruthy();
  http.verify();
 });
});
