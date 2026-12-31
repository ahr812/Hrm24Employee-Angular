import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { InternalTransactionsComponent } from './internal-transactions.component';

describe('Internal transactions API', () => {
  let http: HttpTestingController;
  let exportAllowed: boolean;
  let route: { snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> }; queryParamMap: unknown };
  const navigate = jasmine.createSpy('navigate');
  const toast = jasmine.createSpy('show');

  beforeEach(() => {
    exportAllowed = true;
    const params = convertToParamMap({});
    route = { snapshot: { queryParamMap: params }, queryParamMap: of(params) };
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: route },
      { provide: Router, useValue: { navigate } },
      { provide: ToastService, useValue: { show: toast } },
      { provide: Fish24PermissionService, useValue: {
        canExport: (preview: unknown, codes: number[]) => preview === null && codes[0] === 1025 && exportAllowed
      }},
      { provide: InternalListPreferencesService, useValue: {
        load: (_: string, ids: string[]) => ids,
        loadFilters: (_: string, defaults: unknown) => defaults,
        save: (_: string, ids: string[]) => ids,
        saveFilters: jasmine.createSpy('saveFilters'), resetFilters: jasmine.createSpy('resetFilters')
      }}
    ] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function load() {
    const fixture = TestBed.createComponent(InternalTransactionsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody app-content-skeleton[aria-busy="true"]')).not.toBeNull();
    http.expectOne(api + '/employers').flush(options);
    http.expectOne(api + '?page=1&pageSize=200').flush(result);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-content-skeleton')).toBeNull();
    return fixture;
  }

  it('contains the pending wide RTL table and its accessible label at each viewport width', async () => {
    const fixture = TestBed.createComponent(InternalTransactionsComponent);
    fixture.detectChanges();
    http.expectOne(api + '/employers').flush(options);
    fixture.detectChanges();
    const pending = http.expectOne(api + '?page=1&pageSize=200');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'height:850px;position:fixed;inset:0;visibility:hidden;border:0';
    document.body.append(frame);
    try {
      const doc = frame.contentDocument!;
      doc.documentElement.dir = 'rtl';
      doc.body.style.margin = '0';
      for (const sheet of Array.from(document.styleSheets)) {
        const style = doc.createElement('style');
        style.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('\n');
        doc.head.append(style);
      }
      doc.body.append(fixture.nativeElement);
      const grid = doc.querySelector<HTMLElement>('[appGridScroll]')!;
      const top = doc.querySelector<HTMLElement>('.grid-scroll-top')!;
      const label = grid.querySelector<HTMLElement>('app-content-skeleton .sr-only')!;
      const table = grid.querySelector('table')!;
      table.style.minWidth = '2521px';
      for (const width of [390, 768, 1440]) {
        frame.style.width = width + 'px';
        for (const dark of [true, false]) {
          doc.documentElement.classList.toggle('dark', dark);
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          expect(doc.documentElement.scrollWidth).withContext(String(width)).toBeLessThanOrEqual(width);
          expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
          expect(top.hidden).toBeFalse();
          expect(top.scrollWidth).toBe(grid.scrollWidth);
          expect(label.offsetParent).toBe(grid.querySelector('app-content-skeleton'));
          expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(1);
          expect(grid.querySelector('app-content-skeleton i')!.getBoundingClientRect().width).toBeGreaterThan(0);
          top.scrollLeft = -100;
          top.dispatchEvent(new Event('scroll'));
          expect(grid.scrollLeft).toBe(-100);
          grid.scrollLeft = 0;
          grid.dispatchEvent(new Event('scroll'));
          expect(top.scrollLeft).toBe(0);
        }
      }
    } finally {
      pending.flush(result);
      frame.remove();
    }
  });

  it('shows legacy column headings without stretching long descriptions', async () => {
    const fixture = load();
    const grid = fixture.nativeElement.querySelector('[appGridScroll]') as HTMLElement;
    grid.style.width = '1070px';
    const table = grid.querySelector('table')!;
    const description = table.rows[2].cells[6];
    description.textContent = 'نمونه'.repeat(150);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    expect(fixture.componentInstance.visibleColumns().map(col => col.label)).toEqual([
      'شناسه','ملخی','موبایل','نام','نام شرکت','تاریخ‌و‌ساعت','شرح تراکنش','نام‌کارگاه',
      'کدپیگیری','نوع','وضعیت','مبلغ/بدهکار','مبلغ/بستانکار'
    ]);
    expect(table.getBoundingClientRect().width).toBeCloseTo(2145, 0);
    expect(description.getBoundingClientRect().width).toBeCloseTo(254, 0);
    expect(description.scrollWidth).toBeLessThanOrEqual(description.clientWidth);
    expect(table.rows[2].cells[11].getBoundingClientRect().width).toBeCloseTo(216, 0);
    expect(getComputedStyle(table.rows[2].cells[5]).whiteSpace).toBe('nowrap');
    expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
    fixture.destroy();
  });

  it('displays stored values without allowing consequential actions', () => {
    const fixture = load();
    const cells = fixture.nativeElement.querySelectorAll('tbody td');
    expect(cells[11].textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳');
    expect(fixture.nativeElement.textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۲');
    expect(fixture.componentInstance.summary()?.balance).toBe('-9007199254740992');
    expect(cells[10].textContent).toContain('ناموفق');
    expect(fixture.nativeElement.querySelectorAll('tbody button:disabled').length).toBe(3);
    expect(fixture.componentInstance.employers().length).toBe(2);
    expect(fixture.componentInstance.pageCount()).toBe(2);
  });

  it('uses the same main filters for the full workbook and cancels stale column queries', fakeAsync(() => {
    const page = load().componentInstance;
    page.draft = { ...page.draft, employerId: '51', mobile: '۰۹', direction: 'debit',
      exactDebit: '۹۰۰۷۱۹۹۲۵۴۷۴۰۹۹۳', fromTimestamp: '۱۴۰۳/۱۲/۳۰', toTimestamp: '1404/01/01' };
    page.applyFilters(new Event('submit'));
    const main = 'employerId=51&mobile=09&fromTimestamp=1403/12/30%2000:00&toTimestamp=1404/01/01%2023:59&direction=debit&exactDebit=9007199254740993';
    const first = http.expectOne(api + '?' + main + '&page=1&pageSize=200');
    page.searchColumn('name', 'كيان');
    expect(first.cancelled).toBeTrue();
    page.exportRows();
    tick(250);
    const search = http.expectOne(req => req.params.get('header_name') === 'كيان');
    page.sort('debit');
    expect(search.cancelled).toBeTrue();
    const sorted = http.expectOne(req => req.params.get('sort') === 'debit' && req.params.get('sortDirection') === 'asc');
    sorted.flush(result);
    page.goTo(2);
    http.expectOne(req => req.params.get('page') === '2' && req.params.get('header_name') === 'كيان')
      .flush({ ...result, page: 2 });
    page.exportRows();
    page.exportRows();
    const workbook = http.expectOne(api + '/export?' + main + '&columns=' + page.defaultColumns.join(','));
    expect(workbook.request.responseType).toBe('blob');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    workbook.flush(new Blob(['fixture'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    expect(click).toHaveBeenCalledTimes(1);
    tick(1000);
    page.toggleColumn('name', { target: { checked: false } } as unknown as Event);
    const hidden = http.expectOne(req => req.params.get('page') === '1' && !req.params.has('header_name'));
    expect(hidden.request.params.get('sort')).toBe('debit');
    hidden.flush(result);
    expect(page.columnSearches()['name']).toBe('');
    expect(page.summary()).toEqual(result.summary);
    page.sort('debit');
    http.expectOne(req => req.params.get('sortDirection') === 'desc').flush(result);
    page.sort('debit');
    http.expectOne(req => !req.params.has('sort') && req.params.get('direction') === 'debit').flush(result);
  }));

  it('counts a single header match outside the first page and hides the count during reload', fakeAsync(() => {
    const fixture = load();
    const screen = fixture.componentInstance;
    const count = () => {
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('#transaction-list-title app-list-total').textContent;
    };
    screen.searchColumn('description', 'پایان');
    tick(250);
    expect(count()).toContain('—');
    http.expectOne(req => req.params.get('header_description') === 'پایان')
      .flush({...result, total:1, items:[{...row, id:'1'}]});
    expect(count()).toContain('۱');
    screen.searchColumn('description', 'نبود');
    tick(250);
    http.expectOne(req => req.params.get('header_description') === 'نبود')
      .flush({...result, total:0, items:[]});
    expect(count()).toContain('۰');
  }));

  it('keeps a displayed credit filter when paging with the actual Next and Previous buttons', fakeAsync(() => {
    const fixture = load();
    const ui = fixture.nativeElement as HTMLElement;
    const search = ui.querySelector('input[aria-label="جستجو در ستون مبلغ/بستانکار"]') as HTMLInputElement;
    const button = (label: string) => Array.from(ui.querySelectorAll('button'))
      .find(node => node.textContent?.trim() === label)!;
    const items = Array.from({length: 401}, (_, index) => ({...row, id: String(401-index), credit: '100'}))
      .filter(item => !['215','214','213','212','210'].includes(item.id));
    const reply = (page: number) => {
      const request = http.expectOne(req => req.params.get('page') === String(page)
        && req.params.get('pageSize') === '200' && req.params.get('header_credit') === '۱۰۰ ریال');
      request.flush({...result, page, total: 396, items: items.slice((page-1)*200, page*200)});
      fixture.detectChanges();
      expect(ui.querySelector('#transaction-list-title app-list-total')?.textContent).toContain('۳۹۶');
    };
    search.value = '۱۰۰ ریال';
    search.dispatchEvent(new Event('input'));
    tick(250);
    reply(1);
    expect(ui.querySelectorAll('tbody tr').length).toBe(200);
    expect(button('بعدی').disabled).toBeFalse();
    button('بعدی').click();
    fixture.detectChanges();
    reply(2);
    expect(fixture.componentInstance.page()).toBe(2);
    expect(ui.querySelectorAll('tbody tr').length).toBe(196);
    expect(fixture.componentInstance.pageRows()[0].id).toBe('196');
    expect(fixture.componentInstance.pageRows()[195].id).toBe('1');
    expect(button('بعدی').disabled).toBeTrue();
    button('قبلی').click();
    reply(1);
    expect(fixture.componentInstance.page()).toBe(1);
    expect(search.value).toBe('۱۰۰ ریال');
  }));

  it('retries the same column search after a temporary failure without stale rows or totals', fakeAsync(() => {
    const fixture = load();
    const page = fixture.componentInstance;
    page.searchColumn('description', 'كیان');
    tick(250);
    const query = (req: { params: {get: (key:string) => string | null} }) =>
      req.params.get('header_description') === 'كیان' && req.params.get('pageSize') === '200';
    http.expectOne(query).flush({error: {code: 'SORT_UNAVAILABLE'}}, {status: 503, statusText: 'Unavailable'});
    expect(page.pageRows()).toEqual([]);
    expect(page.summary()).toBeNull();
    fixture.detectChanges();
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('تلاش دوباره'))!;
    retry.click();
    http.expectOne(query).flush(result);
    expect(page.error()).toBe('');
    expect(page.pageRows().map(item => item.id)).toEqual([row.id]);
    expect(page.summary()).toEqual(result.summary);
  }));

const api = '/api/internal/transactions';
const row = {
  id: '18', employerId: '51', createdAt: '1403/12/30 23:59',
  mobile: '09120000000', company: null, name: 'نمونه', status: 'failed',
  description: 'نمونه', workplace: null, tracking: '00017', invoice: '41',
  userType: null, origin: null, debit: '9007199254740993', credit: null, direction: 'debit',
  invoiceAmbiguous: false
};
const result = { items: [row], total: 201, page: 1, pageSize: 200,
  summary: { debit: '9007199254740993', credit: '1', balance: '-9007199254740992' } };
const options = { items: [{ id: '51', name: 'نمونه' }, { id: '59', name: null }] };

  it('does not request Excel for a role without export access or on an error', () => {
    exportAllowed = false;
    const fixture = load();
    expect(fixture.nativeElement.querySelector('button.toolbar.text-success')).toBeNull();
    fixture.componentInstance.exportRows();
    fixture.componentInstance.sort('description');
    http.expectOne(req => req.params.get('sort') === 'description')
      .flush({ error: { code: 'TABLE_LIMIT' } }, { status: 422, statusText: 'Limit' });
    expect(fixture.componentInstance.error()).toContain('محدودتر');
    expect(fixture.componentInstance.pageRows()).toEqual([]);
    expect(fixture.componentInstance.summary()).toBeNull();
    fixture.componentInstance.exportRows();
  });

  it('keeps the previous filter on invalid input and never broadens an unknown employer deep link', () => {
    const params = convertToParamMap({ source: 'user-management', employerId: '99' });
    route.snapshot.queryParamMap = params;
    route.queryParamMap = of(params);
    const page = TestBed.createComponent(InternalTransactionsComponent).componentInstance;
    http.expectOne(api + '/employers').flush(options);
    expect(page.error()).toContain('کارفرما');
    page.exportRows();
    page.draft = { ...page.draft, fromTimestamp: '1404/12/30' };
    page.applyFilters(new Event('submit'));
    expect(page.filterError()).toBeTruthy();
    expect(page.pageRows()).toEqual([]);
  });

  it('loads the selected employer after options without falling back to all', () => {
    const params = convertToParamMap({ source: 'user-management', employerId: '51' });
    route.snapshot.queryParamMap = params;
    route.queryParamMap = of(params);
    const page = TestBed.createComponent(InternalTransactionsComponent).componentInstance;
    http.expectOne(api + '/employers').flush(options);
    http.expectOne(api + '?employerId=51&page=1&pageSize=200').flush(result);
    expect(page.applied().employerId).toBe('51');
    page.draft = { ...page.draft, amount: '9223372036854775808' };
    page.applyFilters(new Event('submit'));
    expect(page.filterError()).toBeTruthy();
    expect(page.applied().amount).toBe('');
  });

  it('does not load the list when the employer picker fails and retries safely', () => {
    const fixture = TestBed.createComponent(InternalTransactionsComponent);
    http.expectOne(api + '/employers').flush({}, { status: 503, statusText: 'Offline' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    fixture.componentInstance.retry();
    http.expectOne(api + '/employers').flush(options);
    http.expectOne(api + '?page=1&pageSize=200').flush({ ...result, items: [], total: 0 });
    expect(fixture.componentInstance.total()).toBe(0);
  });
});
