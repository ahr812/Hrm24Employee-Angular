import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { authGuard } from '../../../../core/auth/auth.guard';
import { officialInvoicesGuard } from '../../../../core/fish24/permissions/permission-code.guard';
import { InternalInvoicePrintComponent } from './internal-invoice-print.component';
import { EmployerInvoicePrintComponent } from '../../employer/invoices/employer-invoice-print.component';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { InternalInvoicesComponent } from './internal-invoices.component';

const api = '/api/internal/invoices';
const row = {
  sourceIdentity: 'issued-12', number: '31', date: '1403/12/30', mobile: '09120000000',
  name: 'نمونه', company: null, type: 'حقوقی', title: 'نمونه', amount: '9007199254740993',
  numberAmbiguous: false
};
const result = { items: [row], total: 201, page: 1, pageSize: 200,
  summary: { amount: '9007199254740993.125' } };

describe('Internal invoices API', () => {
  let http: HttpTestingController;
  let exportAllowed: boolean;
  const toast = jasmine.createSpy('show');

  beforeEach(() => {
    exportAllowed = true;
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: ToastService, useValue: { show: toast } },
      { provide: Fish24PermissionService, useValue: {
        canExport: (preview: unknown, codes: number[]) => preview === null && codes[0] === 1029 && exportAllowed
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
    const fixture = TestBed.createComponent(InternalInvoicesComponent);
    http.expectOne(api + '?page=1&pageSize=200').flush(result);
    fixture.detectChanges();
    return fixture;
  }

  it('formats both date fields, preserves the caret and applies the same date range to Excel', () => {
    const fixture = load();
    const from = fixture.nativeElement.querySelector('#invoice-fromDate') as HTMLInputElement;
    const to = fixture.nativeElement.querySelector('#invoice-toDate') as HTMLInputElement;
    const enter = (input: HTMLInputElement, value: string, type = 'insertText', at = value.length) => {
      input.value = value;
      input.setSelectionRange(at, at);
      input.dispatchEvent(new InputEvent('input', { inputType: type }));
      fixture.detectChanges();
    };
    enter(from, '۱۴۰۳');
    expect(from.value).toBe('1403/');
    expect(from.selectionStart).toBe(5);
    enter(from, '1403/١٢');
    expect(from.value).toBe('1403/12/');
    enter(from, '1403/12', 'deleteContentBackward');
    expect(from.value).toBe('1403/12');
    enter(from, '1403/12/3', 'insertText', 6);
    expect(from.selectionStart).toBe(6);
    enter(from, '1403/1/3', 'deleteContentForward', 6);
    expect(from.selectionStart).toBe(6);
    enter(from, '۱۴۰۳۱۲۲۹۹', 'insertFromPaste');
    enter(to, '١٤٠٣١٢٣٠', 'insertFromPaste');
    expect(from.value).toBe('1403/12/29');
    expect(to.value).toBe('1403/12/30');
    const form = fixture.nativeElement.querySelector('form');
    form.requestSubmit();
    const dates = 'fromDate=1403/12/29&toDate=1403/12/30';
    http.expectOne(api + '?' + dates + '&page=1&pageSize=200').flush(result);
    fixture.componentInstance.exportRows();
    http.expectOne(api + '/export?' + dates + '&columns=' + fixture.componentInstance.defaultColumns.join(','))
      .flush(new Blob(), {status: 503, statusText: 'Unavailable'});
    for (const invalid of ['14041230', '14031228']) {
      enter(to, invalid);
      form.requestSubmit();
      expect(fixture.componentInstance.filterError()).toBeTruthy();
    }
    http.expectNone(() => true);
    fixture.componentInstance.showAll();
    http.expectOne(api + '?page=1&pageSize=200').flush(result);
    fixture.detectChanges();
    expect([from.value, to.value]).toEqual(['', '']);
  });

  it('uses the verified invoice columns and limits long titles to the table', async () => {
    const fixture = load();
    const grid = fixture.nativeElement.querySelector('[appGridScroll]') as HTMLElement;
    const table = grid.querySelector('table')!;
    grid.style.width = '1070px';
    const title = table.rows[2].cells[6];
    title.textContent = 'سند'.repeat(180);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    expect(fixture.componentInstance.visibleColumns().map(col => col.label))
      .toEqual(['ملخی','تاریخ','موبایل','نام','نام شرکت','نوع','عنوان','مبلغ']);
    expect(table.rows[0].cells[8].textContent?.trim()).toBe('عملیات');
    expect(table.getBoundingClientRect().width).toBeCloseTo(1352, 0);
    expect(title.getBoundingClientRect().width).toBeCloseTo(224, 0);
    expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
    expect(table.rows[2].cells[7].getBoundingClientRect().width).toBeCloseTo(230, 0);
    expect(getComputedStyle(table.rows[2].cells[1]).whiteSpace).toBe('nowrap');
    expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
    fixture.destroy();
  });

  it('displays stored values without allowing consequential actions', () => {
    const fixture = load();
    const cells = fixture.nativeElement.querySelectorAll('tbody td');
    expect(cells[7].textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳');
    expect(fixture.nativeElement.textContent).toContain('۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳٫۱۲۵');
    expect(fixture.nativeElement.querySelectorAll('tbody button:disabled').length).toBe(1);
    const open = spyOn(window, 'open');
    fixture.nativeElement.querySelector('tbody button:not(:disabled)').click();
    expect(open).toHaveBeenCalledOnceWith('/fish24/internal/invoices/issued-12/print', '_blank', 'noopener,noreferrer');
    expect(fixture.nativeElement.querySelectorAll('[aria-label="خروجی‌های تخصصی فاکتورها"] button:disabled').length).toBe(0);
    expect(fixture.componentInstance.pageCount()).toBe(2);
  });

  it('uses the same main filters for the full workbook and cancels stale column queries', fakeAsync(() => {
    const page = load().componentInstance;
    page.draft = { mobile: '۰۹', fromDate: '۱۴۰۳/۱۲/۳۰', toDate: '1404/01/01',
      fromNumber: '۰۰۲۹', toNumber: '٣١', userType: 'حقوقی' };
    page.applyFilters(new Event('submit'));
    const main = 'mobile=09&fromDate=1403/12/30&toDate=1404/01/01&fromNumber=0029&toNumber=31&userType=' + encodeURIComponent('حقوقی');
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
    expect(page.summary()).toEqual(result.summary);
    page.sort('amount');
    http.expectOne(req => req.params.get('direction') === 'desc').flush(result);
    page.sort('amount');
    http.expectOne(req => !req.params.has('sort') && !req.params.has('direction')).flush(result);
  }));

  it('uses the customer button with main filters only and prevents duplicate downloads', fakeAsync(() => {
    const fixture = load();
    const page = fixture.componentInstance;
    page.draft = { ...page.draft, fromNumber: '۲۹' };
    page.applyFilters(new Event('submit'));
    http.expectOne(api + '?fromNumber=29&page=1&pageSize=200').flush(result);
    page.searchColumn('name', 'نمونه');
    tick(250);
    http.expectOne(req => req.params.get('header_name') === 'نمونه').flush(result);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[aria-label="خروجی‌های تخصصی فاکتورها"] button:last-child');
    expect(button.textContent).toContain('خروجی تفصیلی مشتریان');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    button.click();
    button.click();
    const url = api + '/export/customers?fromNumber=29';
    const request = http.expectOne(url);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob([], { type: 'application/json' }), { status: 422, statusText: 'Invalid profile' });
    expect(click).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(jasmine.stringMatching('مشخصات مشتری'), 'error');
    button.click();
    http.expectOne(url).flush(new Blob(['fixture'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    expect(click).toHaveBeenCalledTimes(1);
    tick(1000);
  }));

  it('uses the two accounting buttons and blocks the whole file for a missing issue date', async () => {
    const fixture = load();
    const buttons = fixture.nativeElement.querySelectorAll('[aria-label="خروجی‌های تخصصی فاکتورها"] button');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    buttons[0].click();
    buttons[1].click();
    const error = new Blob([JSON.stringify({ error: { code: 'ISSUE_DATE_REQUIRED' } })],
      { type: 'application/json' });
    http.expectOne(api + '/export/invoices').flush(error, { status: 422, statusText: 'Missing date' });
    await error.text();
    await fixture.whenStable();
    expect(click).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(jasmine.stringMatching('کل فایل متوقف شد'), 'error');
    buttons[1].click();
    http.expectOne(api + '/export/vouchers').flush(new Blob(['fixture'],
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('does not request Excel for a role without export access or on an error', () => {
    exportAllowed = false;
    const fixture = load();
    expect(fixture.nativeElement.querySelector('button.toolbar.text-success')).toBeNull();
    fixture.componentInstance.exportRows();
    fixture.componentInstance.exportCustomers();
    fixture.componentInstance.downloadWorkbook('invoices');
    fixture.componentInstance.downloadWorkbook('vouchers');
    fixture.componentInstance.sort('title');
    http.expectOne(req => req.params.get('sort') === 'title')
      .flush({ error: { code: 'INVOICE_LIMIT' } }, { status: 422, statusText: 'Limit' });
    expect(fixture.componentInstance.error()).toContain('محدودتر');
    expect(fixture.componentInstance.pageRows()).toEqual([]);
    expect(fixture.componentInstance.summary()).toBeNull();
    fixture.componentInstance.exportRows();
  });

  it('keeps the previous filters on invalid ranges and dates', () => {
    const page = load().componentInstance;
    page.draft = { ...page.draft, fromNumber: '031', toNumber: '30' };
    page.applyFilters(new Event('submit'));
    expect(page.filterError()).toBeTruthy();
    expect(page.applied().fromNumber).toBe('');
    page.draft = { ...page.draft, fromNumber: '', toNumber: '', fromDate: '1404/12/30' };
    page.applyFilters(new Event('submit'));
    expect(page.filterError()).toBeTruthy();
    expect(page.applied().fromDate).toBe('');
  });

  it('keeps undated and fractional invoices distinct from missing amounts', () => {
    const fixture = TestBed.createComponent(InternalInvoicesComponent);
    http.expectOne(api + '?page=1&pageSize=200').flush({
      ...result, items: [{ ...row, sourceIdentity: 'receipt-12', date: null, amount: '100.125' }]
    });
    fixture.detectChanges();
    const cells = fixture.nativeElement.querySelectorAll('tbody td');
    expect(cells[1].textContent).toContain('ناموجود');
    expect(cells[7].textContent).toContain('۱۰۰٫۱۲۵');
    expect(fixture.nativeElement.querySelectorAll('tbody button:disabled').length).toBe(2);
    fixture.componentInstance.showAll();
    http.expectOne(api + '?page=1&pageSize=200').flush({ ...result, items: [], total: 0 });
    expect(fixture.componentInstance.total()).toBe(0);
  });
});

describe('Invoice print routes', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const path = '/fish24/internal/invoices/';
  const printData = {
    sourceIdentity: 'issued-12', invoiceNumber: '30', issuedAt: '1403/12/30', mobile: '09120000000',
    buyer: { name: 'خریدار', nationalId: '0001' }, seller: { name: 'فروشنده', phone: '009' },
    line: { code: null, quantity: null, unit: null, unitAmountRial: null, description: '<b>شرح</b>',
      totalAmountRial: '9007199254740988', discountAmountRial: '7', afterDiscountAmountRial: '9007199254740981',
      taxAmountRial: '12', finalAmountRial: '9007199254740993' }
  };
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideRouter([
        { path: 'fish24/internal/invoices/:sourceIdentity/print', component: InternalInvoicePrintComponent,
          canActivate: [authGuard, officialInvoicesGuard] },
        { path: 'fish24/employer/invoices/:id/print', component: EmployerInvoicePrintComponent, canActivate: [authGuard] },
        { path: 'dashboard', children: [] }
      ])
    ] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => http.verify());

  async function visit(url: string, role = 5, permissions = [1029]) {
    const done = harness.navigateByUrl(url);
    for (let i = 0; i < 2; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
      const session = http.match('/api/auth/session');
      if (session.length) session[0].flush({ account_id: 2, role_id: role, permissions });
    }
    await done;
    harness.detectChanges();
  }

  it('uses the guarded print route, literal text and exact integer amounts without fabricated cells', async () => {
    await visit(path + 'issued-12/print');
    expect(harness.routeDebugElement?.componentInstance instanceof InternalInvoicePrintComponent).toBeTrue();
    http.expectOne(api + '/issued-12/print').flush(printData);
    harness.detectChanges();
    const doc = harness.routeNativeElement!;
    const cells = Array.from(doc.querySelectorAll('tbody tr:first-child td'), cell => cell.textContent?.trim());
    expect(cells).toEqual(['1', '', '<b>شرح</b>', '', '', '', '9,007,199,254,740,988', '7',
      '9,007,199,254,740,981', '12', '9,007,199,254,740,993']);
    expect(doc.querySelector('b, .signature-row img')).toBeNull();
    expect(doc.textContent).toContain('09120000000');
    expect(doc.textContent).toContain('0001');
    await visit(path + 'issued-13/print');
    expect(doc.querySelector('article')).toBeNull();
    http.expectOne(api + '/issued-13/print').flush({ ...printData, invoiceNumber: '29', sourceIdentity: 'issued-13' });
    harness.detectChanges();
    expect(doc.querySelector('.box3')?.textContent).toContain('29');
  });

  it('does not open a document for a missing ID, receipt or denied user', async () => {
    await visit(path + 'issued-999/print');
    http.expectOne(api + '/issued-999/print').flush({}, { status: 404, statusText: 'Not found' });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('article')).toBeNull();
    await visit(path + 'receipt-12/print');
    expect(harness.routeNativeElement?.querySelector('article')).toBeNull();
    http.expectNone(api + '/receipt-12/print');
    await visit(path + 'issued-12/print', 5, [1025]);
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    http.expectNone(api + '/issued-12/print');
  });

  it('uses only the employer endpoint and rejects the old preview ID', async () => {
    const employer = '/fish24/employer/invoices/';
    await visit(employer + '1/print', 2);
    expect(harness.routeNativeElement?.querySelector('article')).toBeNull();
    http.expectNone('/api/employer/invoices/1/print');
    await visit(employer + 'issued-12/print', 2);
    expect(harness.routeDebugElement?.componentInstance instanceof EmployerInvoicePrintComponent).toBeTrue();
    http.expectNone(api + '/issued-12/print');
    http.expectOne('/api/employer/invoices/issued-12/print').flush(printData);
    harness.detectChanges();
    const doc = harness.routeNativeElement!;
    expect(doc.querySelector('.box3')?.textContent).toContain(printData.invoiceNumber);
    expect(doc.querySelector('.box3')?.textContent).toContain(printData.issuedAt);
    expect(doc.querySelector('.signature-row img')).toBeNull();
    expect(doc.textContent).toContain(printData.mobile);
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('/fish24/employer/invoices');
  });
});
