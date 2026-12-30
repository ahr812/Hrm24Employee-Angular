import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { ServerAccountsComponent } from './server-accounts.component';

describe('Users list', () => {
  const base = '/api/internal/accounts';
  const employer = {id:'9007199254740993', mobile:'09120000000', full_name:'نمونه', company_name:'شرکت نمونه',
    email:null, role_name:'کارفرما', role_id:2, is_active:true, role_is_removed:false};
  let http: HttpTestingController;
  let staff: boolean;
  beforeEach(() => {
    staff = false;
    TestBed.configureTestingModule({providers:[provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      {provide:ActivatedRoute, useFactory:()=>({snapshot:{data:staff ? {scope:'staff'} : {}}})}]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(()=>http.verify());
  const request = (url=base) => http.expectOne(r=>r.url===url);
  async function setup(role=1) {
    const ready = TestBed.inject(AuthService).refresh();
    request('/api/auth/session').flush({account_id:71, role_id:role, permissions:[1009]});
    await ready;
    const fixture = TestBed.createComponent(ServerAccountsComponent);
    fixture.detectChanges();
    const r = request();
    expect(r.request.params.get('scope')).toBe(staff?'staff':'business');
    expect(r.request.params.get('page_size')).toBe('200');
    expect(r.request.params.get('direction')).toBe(staff?'asc':'desc');
    r.flush({items:[employer], page:1, total:1, has_more:false});
    fixture.detectChanges();
    return fixture;
  }
  for(const role of [1,4,5]) {
    it('shows employer actions according to role '+role, async()=>{
      const f=await setup(role);
      f.nativeElement.querySelector('tbody button').click();
      f.detectChanges();
      const dialog=f.nativeElement.querySelector('[role=dialog]');
      expect(dialog.classList.contains('max-w-lg')).toBeTrue();
      expect(dialog.querySelector('ui-icon')).toBeTruthy();
      for(const label of ['لیست ارسال‌ها','لیست تراکنش‌ها','تخصیص کوپن','لیست کوپن‌ها'])
        expect(dialog.textContent.includes(label)).toBe(role!==5);
      for(const label of ['ارسال پیامک','ویرایش','مشاهده','تأیید کارفرما','ثبت نظر کارفرما'])
        expect(dialog.textContent).toContain(label);
      expect(f.componentInstance.canExport()).toBe(role!==5);
      if(role===5) f.componentInstance.exportExcel();
    });
  }
  it('renders the filtered total, never the page size or a stale result', async () => {
    const f = await setup();
    const c = f.componentInstance;
    const count = () => {
      f.detectChanges();
      return f.nativeElement.querySelector('#account-list-title app-list-total').textContent.trim();
    };
    for (const page of [1, 2, 3]) {
      c.load(page);
      expect(count()).toContain('—');
      request().flush({items:[employer], page, total:401, has_more:page < 3});
      expect(count()).toContain('۴۰۱');
    }
    c.load(1);
    const stale = request();
    c.headers['id'] = '12';
    c.load(1);
    expect(stale.cancelled).toBeTrue();
    request().flush({items:[], page:1, total:0, has_more:false});
    expect(count()).toContain('۰');
    c.load(1);
    request().flush({}, {status:503, statusText:'Unavailable'});
    expect(count()).toContain('—');
  });

  it('reserves readable column widths and confines overflow to the grid', async () => {
    const f = await setup();
    const root = f.nativeElement as HTMLElement;
    const grid = root.querySelector<HTMLElement>('.business-grid')!;
    grid.style.width = '1070px';
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const table = grid.querySelector('table')!;
    const cell = (id: string) => grid.querySelector<HTMLElement>('[data-grid-column="' + id + '"]')!;
    expect(table.getBoundingClientRect().width).toBeGreaterThan(1070);
    expect(cell('name').getBoundingClientRect().width).toBeGreaterThanOrEqual(168);
    expect(cell('mobile').getBoundingClientRect().width).toBeGreaterThanOrEqual(122);
    expect(cell('joined').getBoundingClientRect().width).toBeGreaterThanOrEqual(116);
    expect(cell('status').getBoundingClientRect().width).toBeGreaterThanOrEqual(90);
    expect(table.rows[2].cells[1].getBoundingClientRect().width).toBeCloseTo(cell('joined').getBoundingClientRect().width, 0);
    expect(getComputedStyle(table.rows[2].cells[1].querySelector('.cell-text')!).whiteSpace).toBe('nowrap');
    expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
    f.destroy();
  });

  it('shows the business columns in Legacy order and keeps unknown delivery data unavailable', async () => {
    const f = await setup();
    const c = f.componentInstance;
    expect(c.visible().map(col => col.label)).toEqual(['شناسه','عضویت','نقش','نام و نام خانوادگی','نام شرکت','موبایل','نوع','اعتباری','رتبه','وضعیت','انقضاء','آخرینOTP','تعدادOTP']);
    expect(c.value({...employer,credit:false},'credit')).toBe('خیر');
    expect(c.value({...employer,credit:null},'credit')).toBe('—');
    expect(c.value({...employer,rank:3},'rank')).toBe('3');
    expect(c.value(employer,'otpCount')).toBe('—');
    expect(f.nativeElement.querySelector('[data-grid-column="otpCount"] button')).toBeNull();
    f.destroy();
  });

  it('marks only pending employers, independently of activation and visible columns', async () => {
    const f = await setup();
    const c = f.componentInstance;
    const items = [
      {...employer, id:'1', confirm_state:0},
      {...employer, id:'2', confirm_state:0, is_active:false},
      {...employer, id:'3', confirm_state:1, is_active:false},
      {...employer, id:'4', confirm_state:2},
      {...employer, id:'5', confirm_state:null},
      {...employer, id:'6', role_id:3, confirm_state:0},
      {...employer, id:'7', confirm_state:77},
      {...employer, id:'8'}
    ];
    c.load(1);
    request().flush({items, page:1, total:8, has_more:false});
    f.detectChanges();
    const ui: HTMLElement = f.nativeElement;
    const check = () => {
      const rows = Array.from(ui.querySelectorAll('tbody tr'));
      expect(rows.map(row => row.querySelector('.pending-approval')?.textContent?.trim() ?? ''))
        .toEqual(['در انتظار بررسی', 'در انتظار بررسی', '', '', '', '', '', '']);
      expect(rows[1].querySelector('.status-badge.danger')).not.toBeNull();
      expect(rows[2].querySelector('.status-badge.danger')).not.toBeNull();
    };
    check();
    c.selected.set(c.selected().filter(id => id !== 'name'));
    f.detectChanges();
    check();
    expect(c.columns.some(col => col.id === 'confirm_state')).toBeFalse();
  });

  it('never shows the pending badge in staff scope', async () => {
    staff = true;
    const f = await setup();
    f.componentInstance.load(1);
    request().flush({items:[{...employer, confirm_state:0}], page:1, has_more:false});
    f.detectChanges();
    expect(f.nativeElement.querySelector('.pending-approval')).toBeNull();
  });

  it('applies eight separate business filters to the list and export and restores the default order', async()=>{
    const f = await setup();
    const c = f.componentInstance;
    const form = f.nativeElement.querySelector('form') as HTMLFormElement;
    const values = {role_id:'2', grade:'1', name:'علي', mobile:'۰۹۱', company:'نمونه',
      approval:'approved', active:'true', document_activity:'sent'};
    expect(form.querySelectorAll('input,select').length).toBe(8);
    for (const [field, value] of Object.entries(values)) {
      const control = form.querySelector('[name="'+field+'"]') as HTMLInputElement;
      control.value = value;
      control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
    }
    form.requestSubmit();
    const first = request();
    for (const [key,value] of Object.entries(values)) expect(first.request.params.get(key)).toBe(value);
    first.flush({items:[employer],page:1,total:401,has_more:true});
    c.load(2);
    const second = request();
    expect(second.request.params.get('page')).toBe('2');
    second.flush({items:[employer],page:2,total:401,has_more:true});
    c.headers['id']='12';
    c.sortBy('id');
    const asc = request();
    expect(asc.request.params.get('direction')).toBe('asc');
    asc.flush({items:[], page:1, total:0, has_more:false});
    spyOn(HTMLAnchorElement.prototype,'click');
    c.exportExcel();
    const out = request(base+'/export');
    for (const [key,value] of Object.entries(values)) expect(out.request.params.get(key)).toBe(value);
    for (const key of ['page','page_size','sort','direction','id_search']) expect(out.request.params.has(key)).toBeFalse();
    out.flush(new Blob(['test']));
    c.clear();
    const reset = request();
    expect(reset.request.params.get('sort')).toBe('id');
    expect(reset.request.params.get('direction')).toBe('desc');
    for (const key of Object.keys(values)) expect(reset.request.params.has(key)).toBeFalse();
    reset.flush({items:[], page:1, total:0, has_more:false});
  });
  it('uses company filters, visible columns and main-only export', async()=>{
    const f=await setup(4);
    const c=f.componentInstance;
    expect(f.nativeElement.querySelector('tbody').textContent).toContain(employer.company_name);
    c.draft={search:'نمونه',active:'true',company:'شرکت'};
    c.apply();
    request().flush({items:[employer],page:1,total:1,has_more:false});
    c.headers['company']='نمونه';
    c.sortBy('company');
    const r=request();
    expect(r.request.params.get('company_search')).toBe('نمونه');
    expect(r.request.params.get('sort')).toBe('company');
    r.flush({items:[employer],page:1,total:1,has_more:false});
    c.selected.set(['mobile','company']);
    spyOn(HTMLAnchorElement.prototype,'click');
    c.exportExcel();
    const out=request(base+'/export');
    expect(out.request.params.get('columns')).toBe('company,mobile');
    expect(out.request.params.get('company')).toBe('شرکت');
    expect(out.request.params.get('search')).toBe('نمونه');
    for(const key of ['page','sort','company_search'])expect(out.request.params.has(key)).toBeFalse();
    out.flush(new Blob(['test']));
    c.toggle('company');
    const hidden=request();
    expect(hidden.request.params.has('company_search')).toBeFalse();
    hidden.flush({items:[],page:1,total:0,has_more:false});
    c.resetColumns();
    request().flush({items:[employer],page:1,total:1,has_more:false});
    c.clear();
    request().flush({items:[],page:1,total:0,has_more:false});
  });
  it('preserves explicit company visibility on reload', async()=>{
    const f=await setup();
    f.componentInstance.toggle('company');
    f.destroy();
    const again=TestBed.createComponent(ServerAccountsComponent);
    again.detectChanges();
    request().flush({items:[], page:1, total:0, has_more:false});
    expect(again.componentInstance.selected()).not.toContain('company');
    again.componentInstance.resetColumns();
  });
  it('sends the editor version for state and approval from the dialog', async()=>{
    const f=await setup();
    const c=f.componentInstance;
    spyOn(window,'confirm').and.returnValue(true);
    for(const action of ['state','approval'] as const){
      c.openActions(employer);
      f.detectChanges();
      const label=action==='state'?'غیرفعال کردن':'تأیید کارفرما';
      const button=Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
        .find(b=>b.textContent?.trim()===label)!;
      button.click();
      request(base+'/'+employer.id+'/editor').flush({version:'v1'});
      const patch=request(base+'/'+employer.id+'/'+action);
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.headers.get('If-Match')).toBe('v1');
      expect(patch.request.body).toEqual(action==='state'?{active:false}:{confirmed:true});
      patch.flush({});
      request().flush({items:[employer],page:1,total:1,has_more:false});
    }
  });
  it('keeps staff scope and columns', async()=>{
    staff=true;
    const f=await setup();
    expect(f.nativeElement.querySelector('#account-company')).toBeNull();
    expect(f.componentInstance.columns.some(c=>c.id==='company')).toBeFalse();
  });
  it('retains selected IDs, handles empty and failed searches, and only previews', fakeAsync(()=>{
    let f!: Awaited<ReturnType<typeof setup>>;
    setup().then(v=>f=v);
    tick();
    const c=f.componentInstance;
    c.openSms();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('در حال دریافت گیرندگان');
    const url=base+'/recipients';
    request(url).flush({items:[employer],page:1,has_more:true});
    f.detectChanges();
    f.nativeElement.querySelector('[role=dialog] input[type=checkbox]').click();
    c.loadRecipients(2);
    const next=request(url);
    expect(next.request.params.get('page')).toBe('2');
    const other={...employer,id:'9007199254740994',full_name:'دوم'};
    next.flush({items:[other],page:2,has_more:false});
    c.toggleRecipient(other);
    for(const search of ['0912','نمونه','شرکت']){
      c.searchRecipients(search);
      tick(300);
      const q=request(url);
      expect(q.request.params.get('search')).toBe(search);
      q.flush({items:[],page:1,has_more:false});
    }
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('گیرنده‌ای یافت نشد');
    c.loadRecipients(1);
    request(url).flush({}, {status:503,statusText:'Unavailable'});
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role=dialog] [role=alert]')).toBeTruthy();
    expect([...c.chosen().keys()]).toEqual([employer.id,other.id]);
    c.smsText='متن';
    for(const mode of ['selected','results','all'] as const){
      c.audience.set(mode);
      c.submitSms();
      expect(c.notice()).toContain('هنوز متصل نیست');
    }
    c.closeSms();
    expect(c.chosen().size).toBe(0);
    f.destroy();
  }));
});
