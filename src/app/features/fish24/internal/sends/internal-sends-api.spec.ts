import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { InternalSendsComponent } from './internal-sends.component';

const api = '/api/internal/sends';
const row = {
  id: '18', employerId: '51', createdAt: '1403/12/30', expiresAt: '1404/01/30',
  title: 'نمونه', mobile: '09120000000', company: null, name: 'نمونه', paid: false,
  smsRequested: false, amount: 125.125, withCredit: true, pages: 2, months: 1,
  type: null, removed: false, mainDeleted: false
};
const result = { items: [row], total: 201, page: 1, pageSize: 200 };
const options = { items: [{ id: '51', name: 'نمونه' }, { id: '59', name: null }] };

describe('Internal sends API', () => {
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
        canExport: (preview: unknown, codes: number[]) => preview === null && codes[0] === 1006 && exportAllowed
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
    const fixture = TestBed.createComponent(InternalSendsComponent);
    http.expectOne(api + '/employers').flush(options);
    http.expectOne(api + '?page=1&pageSize=200').flush(result);
    fixture.detectChanges();
    return fixture;
  }

  it('fits compact columns without wrapping dates or overflowing the page', async () => {
    const f = load();
    const grid = f.nativeElement.querySelector('[appGridScroll]') as HTMLElement;
    grid.style.width = '1070px';
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const table = grid.querySelector('table')!;
    const header = (id: string) => grid.querySelector<HTMLElement>('[data-grid-column="' + id + '"]')!;
    expect(table.getBoundingClientRect().width).toBeCloseTo(1840, 0);
    expect(header('months').getBoundingClientRect().width).toBeCloseTo(78, 0);
    expect(header('title').getBoundingClientRect().width).toBeCloseTo(224, 0);
    expect(header('createdAt').getBoundingClientRect().width).toBeCloseTo(120, 0);
    expect(getComputedStyle(table.rows[2].cells[0]).whiteSpace).toBe('nowrap');
    expect(table.rows[2].cells[5].getBoundingClientRect().width).toBeCloseTo(224, 0);
    expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
    expect(grid.querySelector('input')!.getBoundingClientRect().width).toBeLessThan(120);
    f.destroy();
  });

  it('uses the Legacy header order and does not label unknown data as zero or no', () => {
    const f = load();
    const c = f.componentInstance;
    expect(c.visibleColumns().map(col => col.label)).toEqual([
      'تاریخ','شماره','موبایل','نام','شرکت','عنوان','مبلغ','پرداخت','انقضاء','ماه','نوع','اعتباری','صفحات','پیامک'
    ]);
    c.tableRows.set([{...row, amount:null, paid:null, withCredit:null, smsRequested:null, pages:null, removed:true}]);
    f.detectChanges();
    const cells = f.nativeElement.querySelectorAll('tbody tr td');
    for (const i of [6,7,11,12,13]) expect(cells[i].textContent.trim()).toBe('—');
    expect(cells[5].textContent).toContain('غیرفعال');
    f.destroy();
  });

  it('displays stored values without allowing consequential actions', () => {
    const fixture = load();
    const cells = fixture.nativeElement.querySelectorAll('tbody td');
    expect(cells[6].textContent).toContain('۱۲۵٫۱۲۵');
    expect(cells[13].textContent).toContain('خیر');
    expect(fixture.nativeElement.querySelectorAll('tbody button:disabled').length).toBe(4);
    expect(fixture.componentInstance.employers().length).toBe(2);
    expect(fixture.componentInstance.pageCount()).toBe(2);
  });

  it('uses the same main filters for the full workbook and cancels stale column queries', fakeAsync(() => {
    const page = load().componentInstance;
    page.draft = { employerId: '51', mobile: '۰۹', sendId: '١', fromDate: '۱۴۰۳/۱۲/۳۰', toDate: '1404/01/01' };
    page.applyFilters(new Event('submit'));
    const main = 'employerId=51&mobile=09&sendId=1&fromDate=1403/12/30&toDate=1404/01/01';
    const first = http.expectOne(api + '?' + main + '&page=1&pageSize=200');
    page.searchColumn('name', 'كيان');
    expect(first.cancelled).toBeTrue();
    page.exportRows();
    tick(250);
    const search = http.expectOne(req => req.params.get('header_name') === 'كيان');
    page.sort('amount');
    expect(search.cancelled).toBeTrue();
    const sorted = http.expectOne(req => req.params.get('sort') === 'amount' && req.params.get('direction') === 'asc');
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
    expect(hidden.request.params.get('sort')).toBe('amount');
    hidden.flush(result);
    expect(page.columnSearches()['name']).toBe('');
  }));

  it('does not request Excel for a role without export access or on an error', () => {
    exportAllowed = false;
    const fixture = load();
    expect(fixture.nativeElement.textContent).not.toContain('Excel');
    fixture.componentInstance.exportRows();
    fixture.componentInstance.sort('title');
    http.expectOne(req => req.params.get('sort') === 'title')
      .flush({ error: { code: 'TABLE_LIMIT' } }, { status: 422, statusText: 'Limit' });
    expect(fixture.componentInstance.error()).toContain('محدودتر');
    expect(fixture.componentInstance.tableRows()).toEqual([]);
    fixture.componentInstance.exportRows();
  });

  it('keeps the previous filter on invalid input and never broadens an unknown employer deep link', () => {
    const params = convertToParamMap({ source: 'user-management', employerId: '99' });
    route.snapshot.queryParamMap = params;
    route.queryParamMap = of(params);
    const page = TestBed.createComponent(InternalSendsComponent).componentInstance;
    http.expectOne(api + '/employers').flush(options);
    expect(page.error()).toContain('کارفرما');
    page.exportRows();
    page.draft = { ...page.draft, fromDate: '1404/12/30' };
    page.applyFilters(new Event('submit'));
    expect(page.filterError()).toBeTruthy();
    expect(page.tableRows()).toEqual([]);
  });

  it('does not load the list when the employer picker fails and retries safely', () => {
    const fixture = TestBed.createComponent(InternalSendsComponent);
    http.expectOne(api + '/employers').flush({}, { status: 503, statusText: 'Offline' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    fixture.componentInstance.retry();
    http.expectOne(api + '/employers').flush(options);
    http.expectOne(api + '?page=1&pageSize=200').flush({ ...result, items: [], total: 0 });
    expect(fixture.componentInstance.total()).toBe(0);
  });
});
