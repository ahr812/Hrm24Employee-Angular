import { TicketReviewCountService } from '../../../../core/fish24/tickets/ticket-review-count.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { InternalTicketsComponent } from './internal-tickets.component';

describe('connected internal tickets', () => {
  it('cancels stale loads and sends explicit recipient, status and paging', fakeAsync(() => {
    const allowed = signal(false);
    TestBed.configureTestingModule({providers:[
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      {provide:Fish24PermissionService,useValue:{canExport:()=>allowed()}},
      {provide:AuthService,useValue:{serverSession:signal({account_id:1, role_id:4, permissions:[1008]})}},
      {provide:InternalListPreferencesService,useValue:{
        load: (_:string, defaults:string[])=>defaults,
        loadFilters: (_:string, defaults:object)=>defaults,
        saveFilters:()=>undefined, resetFilters:()=>undefined,
        save: (_:string, selected:string[])=>selected, reset: (_:string, defaults:string[])=>defaults,
      }},
    ]});
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(InternalTicketsComponent);
    const screen = fixture.componentInstance;
    http.expectOne('/api/internal/tickets/recipients').flush({items:[{id:4,name:'Sales'},{id:21,name:'Historical'}]});
    const initial = http.expectOne(r=>r.params.get('page')==='1');
    fixture.detectChanges();
    flushMicrotasks();
    const picker = fixture.nativeElement.querySelector('select[name=department]') as HTMLSelectElement;
    picker.value = '21';
    picker.dispatchEvent(new Event('change'));
    const title = fixture.nativeElement.querySelector('input[name=title]') as HTMLInputElement;
    title.value = '  sample title  ';
    title.dispatchEvent(new Event('input'));
    screen.draft.status = 'بسته شده';
    screen.apply(new Event('submit'));
    expect(initial.cancelled).toBeTrue();
    const filtered = http.expectOne(r=>r.url==='/api/internal/tickets' &&
      r.params.get('status')==='2' && r.params.get('roleId')==='21' && r.params.get('title')==='sample title');
    filtered.flush({items:[],total:201,needsReviewCount:7});
    fixture.detectChanges();
    expect(screen.needsReviewCount()).toBe(7);
    expect(TestBed.inject(TicketReviewCountService).count()).toBe(7);
    expect(screen.departments()).toEqual([{id:'4',name:'Sales'},{id:'21',name:'Historical'}]);
    flushMicrotasks();
    expect((fixture.nativeElement.querySelector('select[name=department]') as HTMLSelectElement).selectedOptions[0].textContent).toContain('Historical');
    expect(screen.pageCount()).toBe(2);
    screen.load(2);
    expect(TestBed.inject(TicketReviewCountService).count()).toBeNull();
    expect(screen.loading()).toBeTrue();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody app-content-skeleton')).not.toBeNull();
    const next = http.expectOne(r=>r.params.get('page')==='2' && r.params.get('roleId')==='21' && r.params.get('title')==='sample title');
    next.flush({}, {status:503,statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-content-skeleton')).toBeNull();
    expect(screen.error()).toBeTruthy();
    expect(screen.pageRows()).toEqual([]);
    expect(screen.total()).toBeNull();
    screen.draft.department = 'invalid';
    screen.apply(new Event('submit'));
    expect(screen.filterError()).toBeTruthy();
    screen.loadRecipients();
    http.expectOne('/api/internal/tickets/recipients').flush({}, {status:503,statusText:'Unavailable'});
    expect(screen.recipientError()).toBeTruthy();
    expect(screen.departments()).toEqual([]);
    expect(screen.pageRows()).toEqual([]);
    screen.loadRecipients();
    http.expectOne('/api/internal/tickets/recipients').flush({items:[{id:21,name:'Historical'}]});
    expect(screen.recipientError()).toBe('');
    screen.draft.department = '21';
    screen.draft.title = '   ';
    screen.apply(new Event('submit'));
    http.expectOne(r=>r.params.get('page')==='1' && r.params.get('roleId')==='21' && !r.params.has('title')).flush({items:[],total:0,needsReviewCount:7});
    expect(screen.page()).toBe(1);
    expect(screen.needsReviewCount()).toBe(7);
    screen.showAll();
    http.expectOne(r=>r.params.get('page')==='1' && !r.params.has('title') && !r.params.has('roleId') && !r.params.has('status')).flush({items:[],total:0,needsReviewCount:7});
    expect(screen.draft.title).toBe('');
    fixture.detectChanges();
    const inputs = fixture.nativeElement.querySelectorAll('input.header-search') as NodeListOf<HTMLInputElement>;
    expect(inputs.length).toBe(8);
    const keys = ['id','recipient','subject','mobile','name','company','status','updated'];
    expect(screen.visibleColumns().map(col => col.label)).toEqual([
      'شناسه','دریافت‌کننده','عنوان‌تیکت','موبایل‌ارسال‌کننده','نام‌ارسال‌کننده',
      'شرکت‌ارسال‌کننده','وضعیت','بروز‌رسانی'
    ]);
    const headingCells = fixture.nativeElement.querySelectorAll('thead tr:first-child th');
    expect(headingCells.length).toBe(9);
    expect(headingCells[8].textContent.trim()).toBe('عملیات');
    let pending: import('@angular/common/http/testing').TestRequest | undefined;
    inputs.forEach((input,index)=>{
      input.value = ' sample ' + index;
      input.dispatchEvent(new Event('input'));
      if (pending) expect(pending.cancelled).toBeTrue();
      pending = http.expectOne(r=>r.params.get('header_'+keys[index])==='sample '+index && r.params.get('page')==='1');
    });
    expect(keys.every((key,index)=>pending!.request.params.get('header_'+key)==='sample '+index)).toBeTrue();
    pending!.flush({items:[{id:1,updatedAt:'2024-03-20T00:01:00',updatedAtDisplay:'1403/01/01 00:01'}],total:1,needsReviewCount:7});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('1403/01/01 00:01');
    expect(screen.needsReviewCount()).toBe(7);
    const checkbox = document.createElement('input');
    checkbox.type='checkbox';
    const event = new Event('change');
    Object.defineProperty(event,'target',{value:checkbox});
    screen.toggle('updated',event);
    http.expectOne(r=>!r.params.has('header_updated') && r.params.has('header_id')).flush({items:[],total:0,needsReviewCount:7});
    expect(screen.headerSearch['updated']).toBe(' sample 7');
    checkbox.checked=true;
    screen.toggle('updated',event);
    http.expectOne(r=>r.params.get('header_updated')==='sample 7').flush({items:[],total:0,needsReviewCount:7});
    fixture.detectChanges();
    const sortButton = fixture.nativeElement.querySelector('thead tr:first-child button') as HTMLButtonElement;
    sortButton.click();
    const asc = http.expectOne(r=>r.params.get('sort')==='id' && r.params.get('direction')==='asc' && r.params.get('page')==='1' && r.params.has('header_updated'));
    sortButton.click();
    expect(asc.cancelled).toBeTrue();
    http.expectOne(r=>r.params.get('direction')==='desc').flush({items:[],total:1,needsReviewCount:7});
    sortButton.click();
    http.expectOne(r=>!r.params.has('sort') && !r.params.has('direction')).flush({items:[],total:1,needsReviewCount:7});
    sortButton.click();
    http.expectOne(r=>r.params.get('direction')==='asc').flush({items:[],total:1,needsReviewCount:7});
    expect((fixture.nativeElement.querySelectorAll('thead tr:first-child button')[1] as HTMLButtonElement).disabled).toBeFalse();
    screen.cycleSort('unsupported');
    http.expectNone(r=>r.url==='/api/internal/tickets');
    const headers = fixture.nativeElement.querySelectorAll('thead tr:first-child button') as NodeListOf<HTMLButtonElement>;
    expect(Array.from(headers,button=>button.disabled)).toEqual([false,false,false,false,false,false,false,false]);
    for (const [index,key] of [[1,'recipient'],[2,'subject'],[3,'mobile'],[4,'name'],[5,'company'],[6,'status'],[7,'updated']] as const) {
      screen.load(2);
      http.expectOne(r=>r.params.get('page')==='2').flush({items:[],total:201,needsReviewCount:7});
      for (const direction of ['asc','desc',null]) {
        headers[index].click();
        const request = http.expectOne(r=>r.url==='/api/internal/tickets' && r.params.get('page')==='1' &&
          r.params.get('sort')===(direction ? key : null) && r.params.get('direction')===direction && r.params.get('header_updated')==='sample 7');
        request.flush({items:[{id:2,updatedAtDisplay:'1404/01/01 00:00'},{id:1,updatedAtDisplay:'1403/12/30 23:59'}],total:2,needsReviewCount:7});
        expect(screen.pageRows().map(r=>r.id)).toEqual([2,1]);
        expect(screen.needsReviewCount()).toBe(7);
      }
    }
    headers[7].click();
    http.expectOne(r=>r.params.get('sort')==='updated' && r.params.get('direction')==='asc').flush({items:[],total:1,needsReviewCount:7});
    checkbox.checked=false;
    screen.toggle('updated',event);
    http.expectOne(r=>!r.params.has('sort') && !r.params.has('header_updated')).flush({items:[],total:1,needsReviewCount:7});
    checkbox.checked=true;
    screen.toggle('updated',event);
    http.expectOne(r=>r.params.get('sort')==='updated' && r.params.get('direction')==='asc').flush({items:[],total:1,needsReviewCount:7});
    for (const [code,status] of [['SORT_MATCH_LIMIT',422],['SORT_SCAN_LIMIT',422],['SORT_TIMEOUT',503],['SORT_UNAVAILABLE',503]] as const) {
      screen.load(1);
      http.expectOne(r=>r.params.get('sort')==='updated').flush({error:{code}},{status,statusText:'Failure'});
      expect(screen.error()).toContain(code==='SORT_UNAVAILABLE'?'دسترس':'محدودتر');
      expect(screen.pageRows()).toEqual([]);
      expect(screen.exportReady()).toBeFalse();
    }
    screen.cycleSort('subject');
    http.expectOne(r=>r.params.get('sort')==='subject' && r.params.get('direction')==='asc').flush({items:[],total:1,needsReviewCount:7});
    screen.exportRows();
    http.expectNone('/api/internal/tickets/export');
    allowed.set(true);
    const click = spyOn(HTMLAnchorElement.prototype,'click');
    const createUrl = spyOn(URL,'createObjectURL').and.returnValue('blob:synthetic');
    spyOn(URL,'revokeObjectURL');
    screen.exportRows();
    screen.exportRows();
    const exportRequest = http.expectOne(r=>r.url==='/api/internal/tickets/export');
    expect(exportRequest.request.params.get('columns')).toBe(keys.join(','));
    expect(exportRequest.request.params.get('header_updated')).toBe('sample 7');
    expect(exportRequest.request.params.has('page')).toBeFalse();
    expect(exportRequest.request.params.get('direction')).toBe('asc');
    expect(exportRequest.request.params.get('sort')).toBe('subject');
    expect(exportRequest.request.responseType).toBe('blob');
    exportRequest.flush(new Blob(['synthetic']));
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    tick(1000);
    expect(screen.exporting()).toBeFalse();
    spyOn(Blob.prototype,'text').and.callFake(()=>Promise.resolve(JSON.stringify({error:{code:'EXPORT_LIMIT'}})));
    screen.exportRows();
    http.expectOne(r=>r.url==='/api/internal/tickets/export').flush(new Blob(['limit']),{status:422,statusText:'Invalid'});
    flushMicrotasks();
    expect(screen.exportError()).toContain('۵۰۰۰');
    screen.showAll();
    http.expectOne(r=>keys.every(key=>!r.params.has('header_'+key))).flush({items:[],total:0,needsReviewCount:7});
    http.verify();
  }));
});
