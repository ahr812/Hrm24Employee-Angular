import { feedAccessGuard } from '../../../../core/fish24/permissions/permission-code.guard';
import { provideRouter, ActivatedRoute, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {InternalSubscribersComponent} from './internal-subscribers.component';
import {AuthService} from '../../../../core/auth/auth.service';
import {InternalListPreferencesService} from '../../../../shared/ui/data-list/internal-list-preferences.service';
describe('P03 API subscribers',()=>{
 let http:HttpTestingController;
 const rows=[{id:'1',name:'اول',mobile:'09120000001',email:null},{id:'2',name:'دوم',mobile:'09120000002',email:'x@example.test'}];
 beforeEach(()=>{localStorage.clear();TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),{provide:InternalListPreferencesService,useValue:{load:(_:string,ids:string[])=>ids,save:(_:string,ids:string[])=>ids,reset:(_:string,ids:string[])=>ids}}]});http=TestBed.inject(HttpTestingController);});
 afterEach(()=>{http.verify();localStorage.clear();});
 function screen(role=1,permissions=[1024]){const auth=TestBed.inject(AuthService);(auth as any).state.set({account_id:10,role_id:role,permissions});const f=TestBed.createComponent(InternalSubscribersComponent);f.detectChanges();return f;}
 it('loads API values and keeps table controls local',()=>{const f=screen();http.expectOne('/api/internal/subscribers').flush({items:rows});f.detectChanges();const c=f.componentInstance;expect(c.subscribers().length).toBe(2);c.searches.set({name:'NO MATCH'});expect(c.pageRows().length).toBe(0);c.searches.set({});c.sort('name');expect(c.tableSort().direction).toBe('asc');});
 it('does not show mock on failure and permits retry',()=>{const f=screen();http.expectOne('/api/internal/subscribers').flush({error:'x'},{status:503,statusText:'Unavailable'});f.detectChanges();expect(f.nativeElement.textContent).toContain('دریافت مشترکین انجام نشد');expect(f.componentInstance.subscribers()).toEqual([]);f.componentInstance.load();http.expectOne('/api/internal/subscribers').flush({items:[]});f.detectChanges();expect(f.nativeElement.textContent).toContain('مشترکی ثبت نشده است');});
 it('enforces export role and selected columns',()=>{const f=screen();http.expectOne('/api/internal/subscribers').flush({items:rows});const c=f.componentInstance;c.selectedColumns.set(['mobile','email']);c.exportRows();const req=http.expectOne(r=>r.url==='/api/internal/subscribers/export');expect(req.request.params.get('columns')).toBe('mobile,email');req.flush(new Blob(),{status:503,statusText:'Unavailable'});(TestBed.inject(AuthService) as any).state.set({account_id:10,role_id:5,permissions:[1024]});f.detectChanges();expect(f.nativeElement.textContent).not.toContain('خروجی Excel');c.exportRows();http.expectNone(r=>r.url.includes('/export'));});
});

describe('mobile feed records',()=>{
 it('waits for session restoration on direct navigation and rejects missing access',async()=>{
  TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
  const http=TestBed.inject(HttpTestingController);
  const router=TestBed.inject(Router);
  const auth=TestBed.inject(AuthService);
  const check=()=>TestBed.runInInjectionContext(()=>feedAccessGuard({} as ActivatedRouteSnapshot,{} as RouterStateSnapshot));
  for(const role_id of [1,4,5,20,2,3]){
   const restoring=auth.refresh();
   const decision=check();
   http.expectOne('/api/auth/session').flush({account_id:10,role_id,permissions:[1024]});
   expect(await restoring).toBeTrue();
   const result=await decision;
   expect(result===true ? result : router.serializeUrl(result as ReturnType<Router['parseUrl']>))
    .toEqual(role_id===1 || role_id===4 ? true : '/dashboard');
  }
  const noPermission=check();
  http.expectOne('/api/auth/session').flush({account_id:10,role_id:1,permissions:[]});
  expect(String(await noPermission)).toBe('/dashboard');
  const expired=check();
  http.expectOne('/api/auth/session').flush({}, {status:401,statusText:'Unauthorized'});
  expect(String(await expired)).toBe('/login');
  http.verify();
 });
 it('keeps repeat mobiles and uses the independent feed endpoint and columns',()=>{
  TestBed.configureTestingModule({providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),
   {provide:ActivatedRoute,useValue:{snapshot:{data:{feeds:true}}}}]});
  const fixture=TestBed.createComponent(InternalSubscribersComponent);
  fixture.detectChanges();
  const http=TestBed.inject(HttpTestingController);
  const items=Array.from({length:201},(_,i)=>({id:String(i+1),createdAt:'1404/01/01',mobile:'09000000001',ip:'192.0.2.1'}));
  http.expectOne('/api/internal/subscribers/feeds').flush({items});
  fixture.detectChanges();
  const c=fixture.componentInstance;
  expect(c.columns.map(column=>column.label)).toEqual(['شناسه','تاریخ ایجاد','موبایل','IP']);
  expect(c.pageRows().length).toBe(200);
  expect(c.tableRows().length).toBe(201);
  c.page.set(2);
  expect(c.pageRows().length).toBe(1);
  expect(c.canExport()).toBeFalse();
  http.verify();
 });
});
