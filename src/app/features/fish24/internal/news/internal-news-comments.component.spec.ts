import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Fish24PermissionService } from '../../../../core/fish24/permissions/fish24-permission.service';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { InternalNewsCommentsComponent } from './internal-news-comments.component';

describe('connected news comments', () => {
  const api = '/api/internal/news/comments';
  function setup(allowed = true) {
    TestBed.configureTestingModule({providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      {provide: Fish24PermissionService, useValue: {canExport: () => allowed, hasCode: () => allowed}},
      {provide: InternalListPreferencesService, useValue: {
        load: (_: string, ids: string[]) => ids,
        save: (_: string, ids: string[]) => ids,
        loadFilters: () => ({name: '', mobile: ''}),
        saveFilters: () => {},
      }},
    ]});
    const fixture = TestBed.createComponent(InternalNewsCommentsComponent);
    fixture.detectChanges();
    tick(200);
    return {fixture, c: fixture.componentInstance, http: TestBed.inject(HttpTestingController)};
  }

  it('uses 200 rows per page and the displayed calendar date for sorting', fakeAsync(() => {
    const {fixture, c, http} = setup();
    const items = Array.from({length: 288}, (_, i) => ({
      id: i+1, newsId: 1, newsTitle: 'خبر', createdAt: '2025-03-21T00:00:00',
      createdAtDisplay: '1404/01/01 00:00', status: 'تأییدشده', state: 1,
      approved: true, authorName: 'نمونه', authorMobile: '09000000001', message: 'نمونه', response: null,
    }));
    http.expectOne(api).flush({items});
    fixture.detectChanges();
    expect(c.pageRows().length).toBe(200);
    expect(c.totalPages()).toBe(2);
    expect(c.columns[1].value(items[0])).toBe('1404/01/01 00:00');
    c.page.set(2);
    expect(c.pageRows().length).toBe(88);
    fixture.detectChanges();
    const table = fixture.nativeElement.querySelector('table') as HTMLTableElement;
    expect(table.tHead!.rows[0].cells.length).toBe(9);
    expect(table.tBodies[0].rows.length).toBe(88);
    fixture.destroy();
    http.verify();
  }));

  it('contains every column search inside its cell before and after a keyboard resize', fakeAsync(() => {
    const {fixture, http} = setup();
    http.expectOne(api).flush({items: []});
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.style.display = 'block';
    const headers = Array.from(root.querySelectorAll<HTMLTableCellElement>('th[data-grid-column]'));
    expect(headers.length).toBe(9);
    const verify = () => {
      for (const cell of headers.slice(0, -1)) {
        const outer = cell.getBoundingClientRect();
        const input = cell.querySelector('input')!.getBoundingClientRect();
        expect(input.width).toBeGreaterThan(0);
        expect(input.left).toBeGreaterThanOrEqual(outer.left);
        expect(input.right).toBeLessThanOrEqual(outer.right);
      }
    };
    for (const width of [390, 768, 1440]) {
      root.style.width = width + 'px';
      verify();
      expect(root.scrollWidth).toBeLessThanOrEqual(width + 1);
    }
    const handle = headers[0].querySelector('[role=separator]')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', shiftKey: true}));
    expect(headers[0].offsetWidth).toBe(64);
    for (const width of [390, 768, 1440]) {
      root.style.width = width + 'px';
      verify();
    }
    fixture.destroy();
    http.verify();
  }));

  it('exports exactly the settled main and visible header filters', fakeAsync(() => {
    const {fixture, c, http} = setup();
    const initial = http.expectOne(api);
    c.draftFilters = {name: 'نمونه', mobile: '0912'};
    c.applyFilters(new Event('submit'));
    c.searchColumn('createdAt', '۱۴۰۴');
    c.searchColumn('status', 'تأییدشده');
    c.exportRows();
    http.expectNone(r => r.url.endsWith('/export'));
    fixture.detectChanges();
    expect(initial.cancelled).toBeTrue();
    tick(200);
    const list = http.expectOne(r => r.url === api);
    expect(list.request.params.keys()).toEqual(['name', 'mobile', 'search_createdAt', 'search_status']);
    expect(list.request.params.get('search_createdAt')).toBe('۱۴۰۴');
    list.flush({items: []});
    c.exportRows();
    const exported = http.expectOne(r => r.url === api + '/export');
    expect(exported.request.responseType).toBe('blob');
    expect(exported.request.params.delete('columns').toString()).toBe(list.request.params.toString());
    c.toggleColumn('status', {target: {checked: false}} as unknown as Event);
    const download = spyOn(URL, 'createObjectURL');
    exported.flush(new Blob());
    expect(download).not.toHaveBeenCalled();
    fixture.detectChanges();
    tick(200);
    const updated = http.expectOne(r => r.url === api);
    expect(updated.request.params.has('search_status')).toBeFalse();
    updated.flush({}, {status: 422, statusText: 'Invalid'});
    c.exportRows();
    http.expectNone(r => r.url.endsWith('/export'));
    fixture.destroy();
    http.verify();
  }));

  it('renders authoritative date and unknown state while hiding denied export and disabling writes', fakeAsync(() => {
    const {fixture, c, http} = setup(false);
    http.expectOne(api).flush({items: [{
      id: 1, newsId: null, newsTitle: null, createdAt: '2026-01-01T00:00:00',
      createdAtDisplay: '1404/10/11 00:00', status: 'نامشخص', state: null,
      approved: false, authorName: null, authorMobile: '09120000000', message: 'نمونه', response: null,
    }]});
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('1404/10/11 00:00');
    expect(element.textContent).toContain('نامشخص');
    expect(element.textContent).toContain('09120000000');
    expect(element.textContent).toContain('—');
    expect(element.textContent).not.toContain('Excel');
    expect(element.querySelector<HTMLButtonElement>('tbody button')?.disabled).toBeTrue();
    c.exportRows();
    http.expectNone(() => true);
    fixture.destroy();
    http.verify();
  }));
  it('rejects explicitly and refreshes the current approved filter without changing other rows', fakeAsync(() => {
    const {fixture, c, http} = setup();
    http.expectOne(api).flush({items: []});
    c.searchColumn('status', 'تأییدشده');
    fixture.detectChanges();
    tick(200);
    const first = {id: 4, approved: true, state: 1, response: 'پاسخ محفوظ'};
    const second = {...first, id: 5};
    http.expectOne(r => r.url === api).flush({items: [first, second]});
    c.setApproval(c.filteredRows()[0], false);
    const write = http.expectOne(api + '/4/status');
    expect(write.request.method).toBe('PATCH');
    expect(write.request.body).toEqual({approved: false});
    expect(write.request.headers.has('X-CSRF-Token')).toBeTrue();
    expect(c.exportReady()).toBeFalse();
    c.setApproval(c.filteredRows()[0], false);
    http.expectNone(api + '/4/status');
    expect(c.filteredRows()[0].response).toBe(first.response);
    write.flush({id: 4, state: 2, approved: false});
    c.setApproval(c.filteredRows()[0] ?? first as never, false);
    http.expectNone(api + '/4/status');
    fixture.detectChanges();
    tick(200);
    const refreshed = http.expectOne(r => r.url === api);
    expect(refreshed.request.params.get('search_status')).toBe('تأییدشده');
    refreshed.flush({items: [second]});
    expect(c.filteredRows()).toEqual([second as never]);
    expect(c.exportReady()).toBeTrue();
    fixture.destroy();
    http.verify();
  }));

  for (const badResult of [{id: 9, state: 1, approved: true}, {id: 4, state: 2, approved: true}, null]) {
    it('retains the row and filter when approval is not confirmed', fakeAsync(() => {
      const {fixture, c, http} = setup();
      http.expectOne(api).flush({items: []});
      c.searchColumn('status', 'تأییدنشده');
      fixture.detectChanges();
      tick(200);
      http.expectOne(r => r.url === api).flush({items: [{id: 4, state: 2, approved: false, response: 'پاسخ محفوظ'}]});
      const row = c.filteredRows()[0];
      c.setApproval(row, true);
      const request = http.expectOne(api + '/4/status');
      expect(request.request.body).toEqual({approved: true});
      if (badResult) request.flush(badResult);
      else request.flush({}, {status: 503, statusText: 'Unavailable'});
      expect(c.filteredRows()[0]).toBe(row);
      expect(c.columnSearches()['status']).toBe('تأییدنشده');
      expect(c.actionError()).toBeTruthy();
      expect(c.exportReady()).toBeFalse();
      c.setApproval(row, true);
      http.expectNone(() => true);
      fixture.destroy();
      http.verify();
    }));
  }
  for (const previous of [null, 'قبلی']) {
    it('saves one plain-text reply and reloads the active response filter', fakeAsync(() => {
      const {fixture, c, http} = setup();
      const initial = http.expectOne(api);
      if (previous) {
        initial.flush({items: []});
        c.searchColumn('response', previous);
        fixture.detectChanges();
        tick(200);
      }
      const row = {id: 4, approved: true, state: 1, message: 'متن اصلی', response: previous};
      (previous ? http.expectOne(r => r.url === api) : initial).flush({items: [row]});
      fixture.detectChanges();
      fixture.nativeElement.querySelector('tbody button.action').click();
      expect(c.replyDraft).toBe(previous ?? '');
      for (const invalid of ['   ', '😀'.repeat(1001)]) {
        c.replyDraft = invalid;
        c.saveReply();
        http.expectNone(api + '/4/reply');
      }
      c.replyDraft = ' <b>پاسخ جدید</b> ';
      c.saveReply();
      const request = http.expectOne(api + '/4/reply');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({response: c.replyDraft});
      c.saveReply();
      c.setApproval(c.filteredRows()[0], false);
      http.expectNone(r => r.method === 'PATCH');
      expect(c.filteredRows()[0].response).toBe(previous);
      expect(c.exportReady()).toBeFalse();
      request.flush({id: 4, response: c.replyDraft});
      fixture.detectChanges();
      tick(200);
      const refresh = http.expectOne(r => r.url === api);
      expect(refresh.request.params.get('search_response')).toBe(previous);
      refresh.flush({items: previous ? [] : [{...row, response: c.replyDraft}]});
      fixture.detectChanges();
      if (!previous) {
        expect(c.filteredRows()[0].message).toBe(row.message);
        expect(c.filteredRows()[0].state).toBe(1);
        expect(fixture.nativeElement.querySelector('tbody b')).toBeNull();
      }
      expect(c.replyTarget()).toBeNull();
      fixture.destroy();
      http.verify();
    }));
  }

  for (const failure of [409, 503, 200]) {
    it('retains the draft and previous reply when a save is rejected or unconfirmed', fakeAsync(() => {
      const {fixture, c, http} = setup();
      http.expectOne(api).flush({items: [{id: 4, approved: true, state: 1, response: 'قبلی'}]});
      const row = c.filteredRows()[0];
      c.openReply(row);
      c.replyDraft = 'پیش‌نویس';
      c.saveReply();
      const request = http.expectOne(api + '/4/reply');
      if (failure === 200) request.flush({id: 9, response: c.replyDraft});
      else request.flush({}, {status: failure, statusText: 'Failure'});
      expect(c.replyDraft).toBe('پیش‌نویس');
      expect(c.replyTarget()).toBe(row);
      expect(c.filteredRows()[0].response).toBe('قبلی');
      expect(c.replyError()).toBeTruthy();
      expect(c.exportReady()).toBeFalse();
      c.saveReply();
      http.expectNone(api + '/4/reply');
      fixture.destroy();
      http.verify();
    }));
  }
});
