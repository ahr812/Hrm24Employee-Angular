import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { InternalPricingComponent } from './internal-pricing.component';

const api = '/api/internal/pricing';
const row = {
  id: 8, startDate: '1403/12/30', endDate: '1404/01/01', page1: null,
  page3: 0, page6: 100, page12: 200, sms: 0, postal: 800, isActive: false, isUsed: true
};
const version = 'a'.repeat(64);
const headers = { ETag: '"' + version + '"' };
const detail = {
  id: 8, startDate: row.startDate, endDate: row.endDate, isActive: false, version,
  smsUnitPriceRial: 0, postalUnitPriceRial: 100, page1Rial: null, page3Rial: 0,
  page6Rial: 100, page12Rial: 200, file1Rial: null, file3Rial: 0,
  file6Rial: 1, file12Rial: 2, personnel1Rial: 3, personnel3Rial: 4,
  personnel6Rial: 5, personnel12Rial: 6
};

describe('Internal pricing list', () => {
  let http: HttpTestingController;
  let allowed: boolean;
  let columns: string[];
  const toast = jasmine.createSpy('show');

  beforeEach(() => {
    allowed = true;
    columns = ['sms', 'page1', 'id', 'page3'];
    toast.calls.reset();
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: ToastService, useValue: { show: toast } },
      { provide: Fish24PermissionService, useValue: {
        hasCode: (_: unknown, code: number) => code === 1014,
        canExport: (preview: unknown, codes: number[]) =>
          preview === null && codes.length === 1 && codes[0] === 1014 && allowed
      }},
      { provide: InternalListPreferencesService, useValue: {
        load: () => columns, save: (_: string, ids: string[]) => columns = ids
      }}
    ] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('keeps the legacy header order and sizes the grid from visible columns', () => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    http.expectOne(api).flush({ items: [row] });
    const screen = fixture.componentInstance;
    screen.selectedColumnIds.set(screen.defaultColumnIds);
    fixture.detectChanges();
    const headers = Array.from(fixture.nativeElement.querySelectorAll('thead tr:first-child th') as NodeListOf<HTMLElement>);
    expect(headers.map(header => (header.querySelector('button span') ?? header).textContent!.trim())).toEqual(["شناسه", "تاریخ شروع", "تاریخ پایان", "صفحه ۱ماهه", "صفحه ۳ماهه", "صفحه ۶ماهه", "صفحه ۱ساله", "هزینه پیامک", "هزینه پست", "وضعیت", "عملیات"]);
    expect(screen.gridWidth()).toBe(1364);
    screen.selectedColumnIds.set(['id']);
    fixture.detectChanges();
    expect(screen.gridWidth()).toBe(222);
  });

  it('displays stored zero separately from missing prices and prevents mutations', () => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeTruthy();
    http.expectOne(api).flush({ items: [row] });
    fixture.detectChanges();
    const cells = fixture.nativeElement.querySelectorAll('tbody td');
    expect(cells[1].textContent.trim()).toBe('—');
    expect(cells[2].textContent.trim()).toBe('۰ ریال');
    expect(fixture.nativeElement.querySelectorAll('tbody button:disabled').length).toBe(2);
    expect(fixture.nativeElement.querySelector('button[disabled]').textContent).toContain('جدید');
    fixture.nativeElement.querySelector('tbody button').click();
    http.expectOne(api + '/8').flush(detail, { headers });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#pricing-file1Rial').value).toBe('');
    expect(fixture.nativeElement.querySelector('#pricing-file3Rial').value).toBe('0');
    expect(fixture.nativeElement.querySelector('#pricing-file1Rial').matches(':disabled')).toBeTrue();
    fixture.componentInstance.save(new Event('submit'));
    fixture.componentInstance.requestToggle(row);
    expect(fixture.componentInstance.toggleTarget()).toBeNull();
  });

  it('exports selected display order independently of searches and sorting', fakeAsync(() => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    const page = fixture.componentInstance;
    http.expectOne(api).flush({ items: [row, { ...row, id: 4 }] });
    page.setColumnSearch('id', '۴');
    page.cycleSort('page3');
    expect(page.tableRows().map(r => r.id)).toEqual([4]);
    fixture.detectChanges();
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(el => el.textContent?.includes('Excel'))!;
    button.click();
    page.exportRows();
    const request = http.expectOne(api + '/export?columns=id,page1,page3,sms');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['fixture'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    expect(click).toHaveBeenCalledTimes(1);
    tick(1000);
  }));

  it('keeps preferences available when export is denied', () => {
    allowed = false;
    const fixture = TestBed.createComponent(InternalPricingComponent);
    http.expectOne(api).flush({ items: [row] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Excel');
    expect(fixture.nativeElement.textContent).toContain('انتخاب ستون');
    fixture.componentInstance.exportRows();
    http.expectNone(api + '/export');
  });

  it('cancels a stale list, blocks export on failure, and retries with no preview rows', () => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    const page = fixture.componentInstance;
    const stale = http.expectOne(api);
    page.load();
    expect(stale.cancelled).toBeTrue();
    http.expectOne(api).flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    expect(page.allRows()).toEqual([]);
    page.exportRows();
    fixture.nativeElement.querySelector('tbody button').click();
    http.expectOne(api).flush({ items: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('تعرفه‌ای ثبت نشده است');
  });

  it('never exposes editable controls during hydration or for an unused read-only tariff', () => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    const page = fixture.componentInstance;
    const unused = { ...row, isUsed: false };
    http.expectOne(api).flush({ items: [unused], commandsEnabled: false });
    fixture.detectChanges();
    fixture.nativeElement.querySelector('tbody button').click();
    const pending = http.expectOne(api + '/8');
    fixture.detectChanges();
    expect(page.detailLoading()).toBeTrue();
    expect(page.editable()).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role=dialog]')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[type=submit]')).toBeNull();
    page.openCreate();
    page.requestToggle(unused);
    page.save(new Event('submit'));
    page.confirmToggle();
    http.expectNone(request => request.method !== 'GET');
    pending.flush(detail, { headers });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#pricing-form-title').textContent).toContain('مشاهده');
    const fields = fixture.nativeElement.querySelectorAll('form input') as NodeListOf<HTMLInputElement>;
    expect(fields.length).toBe(17);
    expect(Array.from(fields).every(field => field.matches(':disabled'))).toBeTrue();
    const submit = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(submit.disabled && submit.hidden).toBeTrue();
    page.save(new Event('submit'));
    http.expectNone(request => request.method !== 'GET');
  });

  it('creates only a complete tariff, blocks duplicate sends and keeps the overlap draft', () => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    const page = fixture.componentInstance;
    http.expectOne(api).flush({ items: [], commandsEnabled: true });
    page.openCreate();
    page.save(new Event('submit'));
    expect(Object.keys(page.fieldErrors()).length).toBe(16);
    const values = { ...page.draft(), startDate: row.startDate, endDate: row.endDate };
    for (const { key } of page.inputGroups.flatMap(group => group.inputs)) values[key] = '۰';
    page.draft.set(values);
    page.save(new Event('submit'));
    page.save(new Event('submit'));
    const post = http.expectOne(api);
    expect(post.request.method).toBe('POST');
    expect(Object.keys(post.request.body).length).toBe(17);
    expect(post.request.body.file1Rial).toBe(0);
    post.flush({ error: { code: 'ACTIVE_OVERLAP' } }, { status: 409, statusText: 'Conflict' });
    expect(page.mutationError()).toContain('هم‌پوشانی');
    expect(page.draft()).toEqual(values);
    page.draft.update(d => ({ ...d, isActive: false }));
    page.save(new Event('submit'));
    http.expectOne(api).flush({ id: 8, isActive: false, version }, { status: 201, statusText: 'Created', headers });
    http.expectOne(api).flush({ items: [row], commandsEnabled: true });
    expect(page.formOpen()).toBeFalse();
  });

  for (const [status, code] of [[412, 'PRICING_STALE'], [409, 'PRICING_USED'], [503, 'PRICING_COORDINATION_REQUIRED']] as const) {
    it('sends sparse If-Match and retains draft on ' + code, () => {
      const fixture = TestBed.createComponent(InternalPricingComponent);
      const page = fixture.componentInstance;
      const editable = { ...row, isUsed: false };
      http.expectOne(api).flush({ items: [editable], commandsEnabled: true });
      page.openEdit(editable);
      http.expectOne(api + '/8').flush(detail, { headers });
      page.draft.update(d => ({ ...d, file3Rial: '۷' }));
      page.save(new Event('submit'));
      const patch = http.expectOne(api + '/8');
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.headers.get('If-Match')).toBe(headers.ETag);
      expect(patch.request.body).toEqual({ file3Rial: 7 });
      patch.flush({ error: { code } }, { status, statusText: 'Failed' });
      expect(page.draft().file3Rial).toBe('۷');
      expect(page.blocked()).toBeTrue();
      expect(page.mutationError()).toBeTruthy();
      page.save(new Event('submit'));
      if (status === 503) expect(page.commandsEnabled()).toBeFalse();
    });
  }

  it('prevents editing used rates but allows a coordinated status-only command', () => {
    const fixture = TestBed.createComponent(InternalPricingComponent);
    const page = fixture.componentInstance;
    http.expectOne(api).flush({ items: [row], commandsEnabled: true });
    page.openEdit(row);
    http.expectOne(api + '/8').flush(detail, { headers });
    expect(page.editable()).toBeFalse();
    page.closeForm();
    page.requestToggle(row);
    http.expectOne(api + '/8').flush(detail, { headers });
    page.confirmToggle();
    const status = http.expectOne(api + '/8/status');
    expect(status.request.body).toEqual({ isActive: true });
    expect(status.request.headers.get('If-Match')).toBe(headers.ETag);
    status.flush({ id: 8, isActive: true, version }, { headers });
    http.expectOne(api).flush({ items: [{ ...row, isActive: true }], commandsEnabled: true });
    expect(page.allRows()[0].isActive).toBeTrue();
  });
});
