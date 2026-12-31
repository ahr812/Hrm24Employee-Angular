import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { InternalVatSettingsComponent } from './internal-vat-settings.component';

const api = '/api/internal/vat-settings';
const row = {
  id: 8, title: 'نمونه ۱۴۰۴', createdAt: '1403/01/01', startDate: '1404/01/01',
  endDate: '1404/12/29', taxPercent: 0.1, dutyPercent: 0.2, totalPercent: 0.3,
  description: null, isActive: false, version: 'a'.repeat(64)
};

describe('VAT settings API', () => {
  const allowed = signal(false);
  const canManage = signal(true);
  let http: HttpTestingController;
  let columns: string[];
  let filters: { title: string; inactiveOnly: boolean };
  const toast = jasmine.createSpy('show');

  beforeEach(() => {
    allowed.set(false);
    canManage.set(true);
    toast.calls.reset();
    columns = ['id', 'title', 'totalPercent'];
    filters = { title: '', inactiveOnly: false };
    TestBed.configureTestingModule({providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: ToastService, useValue: { show: toast } },
      { provide: Fish24PermissionService, useValue: {
        hasCode: (_: unknown, code: number) => code === 1005 && canManage(),
        canExport: (_: unknown, codes: number[]) => codes.length === 1 && codes[0] === 1005 && allowed()
      }},
      { provide: InternalListPreferencesService, useValue: {
        load: () => columns, loadFilters: () => filters,
        save: (_: string, ids: string[]) => columns = ids,
        saveFilters: (_: string, value: typeof filters) => filters = value,
        resetFilters: () => filters = { title: '', inactiveOnly: false }
      }}
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('keeps the legacy header order and sizes the grid from visible columns', () => {
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    http.expectOne(api).flush({ items: [row] });
    const screen = fixture.componentInstance;
    screen.selectedColumnIds.set(screen.defaultColumnIds);
    fixture.detectChanges();
    const headers = Array.from(fixture.nativeElement.querySelectorAll('thead tr:first-child th') as NodeListOf<HTMLElement>);
    expect(headers.map(header => (header.querySelector('button span') ?? header).textContent!.trim())).toEqual(["شناسه", "تاریخ ایجاد", "عنوان", "تاریخ شروع", "تاریخ پایان", "درصد مالیات", "درصد عوارض", "جمع ارزش افزوده", "وضعیت", "عملیات"]);
    expect(screen.gridWidth()).toBe(1284);
    screen.selectedColumnIds.set(['id']);
    fixture.detectChanges();
    expect(screen.gridWidth()).toBe(222);
  });

  it('cancels stale loads, never substitutes mock rows and retains the independent chooser', () => {
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    const screen = fixture.componentInstance;
    const initial = http.expectOne(api);
    fixture.detectChanges();
    expect(screen.loading()).toBeTrue();
    screen.titleDraft.set('  ۱۴۰۴  ');
    screen.inactiveDraft.set(true);
    screen.applyFilters(new Event('submit'));
    expect(initial.cancelled).toBeTrue();
    http.expectOne(r => r.url === api && r.params.get('title') === '۱۴۰۴' &&
      r.params.get('inactiveOnly') === 'true').flush({ items: [row] });
    fixture.detectChanges();
    expect(screen.filteredRows()[0].totalPercent).toBe(0.3);
    expect(fixture.nativeElement.querySelectorAll('button[disabled][title]').length).toBe(2);
    expect(fixture.nativeElement.textContent).not.toContain('Excel');
    screen.exportRows();
    http.expectNone(r => r.url.endsWith('/export'));
    screen.toggleColumn('title', { target: { checked: false } } as unknown as Event);
    expect(columns).toEqual(['id', 'totalPercent']);
    screen.showAll();
    http.expectOne(api).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(screen.error()).toBeTruthy();
    expect(screen.filteredRows()).toEqual([]);
    screen.load();
    http.expectOne(api).flush({ items: [] });
    expect(screen.error()).toBe('');
    expect(screen.filteredRows()).toEqual([]);
  });

  it('creates only an inactive setting with exact input, CSRF and a single submission', () => {
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    const screen = fixture.componentInstance;
    http.expectOne(api).flush({ items: [] });
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(b => b.textContent?.trim() === 'جدید')!;
    button.click();
    fixture.detectChanges();
    const input = (id: string, value: string) => {
      const el = fixture.nativeElement.querySelector('#vat-' + id) as HTMLInputElement;
      el.value = value;
      el.dispatchEvent(new Event('input'));
    };
    input('title', 'بازه آزمایشی');
    input('start', '۱۴۰۳/۱۲/۳۰');
    input('end', '1404/01/01');
    input('tax', '۶٫۱۲۵۱');
    input('duty', '۳٫۸۷۴۹');
    input('description', 'شرح');
    document.cookie = '__Host-fish24_csrf_v1=csrf-fixture; path=/; Secure';
    try {
      const submit = fixture.nativeElement.querySelector('[role=dialog] form') as HTMLFormElement;
      submit.dispatchEvent(new Event('submit', { cancelable: true }));
      submit.dispatchEvent(new Event('submit', { cancelable: true }));
      const request = http.expectOne({ method: 'POST', url: api });
      expect(request.request.headers.get('X-CSRF-Token')).toBe('csrf-fixture');
      expect(request.request.headers.has('If-Match')).toBeFalse();
      expect(request.request.body).toEqual({ title: 'بازه آزمایشی', startDate: '1403/12/30',
        endDate: '1404/01/01', taxPercent: '6.1251', dutyPercent: '3.8749', description: 'شرح', isActive: false });
      screen.closeForm();
      expect(screen.formOpen()).toBeTrue();
      request.flush({ id: 7, isActive: false, version: row.version }, { status: 201, statusText: 'Created' });
      expect(screen.formOpen()).toBeFalse();
      http.expectOne(api).flush({ items: [row] });
    } finally {
      document.cookie = '__Host-fish24_csrf_v1=; path=/; Secure; max-age=0';
    }
  });

  it('preserves the draft on denied edits and stale responses without resubmitting', () => {
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    const screen = fixture.componentInstance;
    http.expectOne(api).flush({ items: [row] });
    for (const [status, code] of [[409, 'VAT_ISSUE_DATE_UNKNOWN'], [412, 'VAT_STALE']] as const) {
      screen.openEdit(screen.filteredRows()[0]);
      screen.updateDraft('title', 'ویرایش محلی');
      screen.save(new Event('submit'));
      const request = http.expectOne({ method: 'PUT', url: api + '/8' });
      expect(request.request.headers.get('If-Match')).toBe('"' + row.version + '"');
      request.flush({ error: { code } }, { status, statusText: 'Rejected' });
      fixture.detectChanges();
      expect(screen.draft().title).toBe('ویرایش محلی');
      expect(screen.formOpen()).toBeTrue();
      expect(screen.conflictError()).toContain(status === 409 ? 'تاریخ صدور' : 'نسخه');
      screen.save(new Event('submit'));
      http.expectNone(r => r.method !== 'GET');
      if (status === 412) {
        screen.load();
        http.expectOne(api).flush({ items: [{ ...row, version: 'b'.repeat(64) }] });
        expect(screen.draft().title).toBe('ویرایش محلی');
      }
      screen.closeForm();
    }
    expect(toast).not.toHaveBeenCalled();
  });

  it('only deactivates an active record with the confirmed version and permission', () => {
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    const screen = fixture.componentInstance;
    http.expectOne(api).flush({ items: [{ ...row, isActive: true }, { ...row, id: 9 }] });
    fixture.detectChanges();
    const [active, inactive] = screen.filteredRows();
    screen.openEdit(active);
    screen.requestToggle(inactive);
    expect(screen.formOpen()).toBeFalse();
    expect(screen.toggleTarget()).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('tbody button[disabled]').length).toBe(4);
    canManage.set(false);
    screen.requestToggle(active);
    screen.openCreate();
    expect(screen.formOpen()).toBeFalse();
    expect(screen.toggleTarget()).toBeNull();
    canManage.set(true);
    screen.requestToggle(active);
    screen.confirmToggle();
    const request = http.expectOne({ method: 'PATCH', url: api + '/8/status' });
    expect(request.request.headers.get('If-Match')).toBe('"' + row.version + '"');
    expect(request.request.body).toEqual({ isActive: false });
    request.flush({ id: 8, version: 'b'.repeat(64), isActive: false });
    http.expectOne(api).flush({ items: [row] });
    expect(screen.toggleTarget()).toBeNull();
  });

  it('rejects invalid leap days, excessive precision and unconfirmed results', () => {
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    const screen = fixture.componentInstance;
    http.expectOne(api).flush({ items: [] });
    screen.openCreate();
    screen.draft.set({ title: 'نمونه', startDate: '1404/12/30', endDate: '1405/01/01',
      taxPercent: '1.00001', dutyPercent: '2', description: '', isActive: false });
    screen.save(new Event('submit'));
    expect(screen.fieldError('startDate')).toBeTruthy();
    expect(screen.fieldError('taxPercent')).toBeTruthy();
    http.expectNone(api);
    screen.updateDraft('startDate', '1404/12/29');
    screen.updateDraft('taxPercent', '1');
    screen.save(new Event('submit'));
    http.expectOne({ method: 'POST', url: api }).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(screen.formOpen()).toBeTrue();
    expect(screen.blocked()).toBeTrue();
    expect(screen.draft().title).toBe('نمونه');
    expect(toast).not.toHaveBeenCalled();
  });

  it('exports selected columns in display order using only applied main filters', fakeAsync(() => {
    allowed.set(true);
    columns = ['totalPercent', 'title', 'id'];
    filters = { title: 'نمونه', inactiveOnly: true };
    const fixture = TestBed.createComponent(InternalVatSettingsComponent);
    const screen = fixture.componentInstance;
    const matches = (r: { params: { get: (name: string) => string | null } }) =>
      r.params.get('title') === 'نمونه' && r.params.get('inactiveOnly') === 'true';
    http.expectOne(r => r.url === api && matches(r)).flush({ items: [row, {...row, id: 7}] });
    screen.setColumnSearch('id', '۷');
    screen.cycleSort('id');
    expect(screen.tableRows().length).toBe(1);
    screen.titleDraft.set('اعمال نشده');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    screen.exportRows();
    screen.exportRows();
    http.expectOne(r => r.url === api + '/export' && matches(r) &&
      r.params.keys().length === 3 && r.params.get('columns') === 'id,title,totalPercent')
      .flush(new Blob(['fixture'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    expect(click).toHaveBeenCalledTimes(1);
    tick(1000);
    screen.exportRows();
    const exporting = http.expectOne(r => r.url === api + '/export');
    screen.showAll();
    expect(exporting.cancelled).toBeTrue();
    screen.exportRows();
    http.expectOne(api).flush({ items: [row] });
    screen.exportRows();
    http.expectOne(r => r.url === api + '/export').flush(new Blob(), { status: 403, statusText: 'Forbidden' });
    expect(toast).toHaveBeenCalledWith('مجوز خروجی Excel را ندارید.', 'error');
    expect(click).toHaveBeenCalledTimes(1);
  }));
});
