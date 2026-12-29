import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EmployerEmployeesComponent } from './employer-employees.component';

describe('Employer coverage list', () => {
  const url = '/api/employer/employees';
  const base = {
    id:'9007199254740993', mobile:'09000000002', name:'نام آزمایش',
    companyWorkshopName:'اول', companyWorkshopId:1, isBlocked:false,
    hasTicketAccess:true, currentDocument:true, identityConfirmed:true, ambiguous:false
  };
  const second = {...base, id:'100', companyWorkshopName:'دوم', companyWorkshopId:2, currentDocument:false};
  const unknown = {...base, id:'101', mobile:'09000000003', name:null, isBlocked:null,
    hasTicketAccess:null, identityConfirmed:false, ambiguous:true};
  const denied = {...base, id:'102', mobile:'09000000004', name:null, isBlocked:true, hasTicketAccess:false};
  const data = {version:'a'.repeat(64), items:[base,denied,unknown,second], workshops:[{id:1,name:'اول'},{id:2,name:'دوم'}]};
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideHttpClient(), provideHttpClientTesting()]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open() {
    const fixture = TestBed.createComponent(EmployerEmployeesComponent);
    fixture.detectChanges();
    http.expectOne(url).flush(data);
    fixture.detectChanges();
    return fixture;
  }

  it('selects only visible rows on a 200-row page while preserving choices on other pages', () => {
    const fixture = TestBed.createComponent(EmployerEmployeesComponent);
    fixture.detectChanges();
    http.expectOne(url).flush({...data, items: Array.from({length: 201}, (_, index) => ({
      ...base, id: String(index + 1)
    }))});
    fixture.detectChanges();
    const c = fixture.componentInstance;
    c.toggleSelectAll(true);
    expect(c.selectedCount()).toBe(200);
    expect(c.selectedIds().has('201')).toBeFalse();
    c.pagination.page.set(2);
    c.toggleSelectAll(true);
    expect(c.selectedCount()).toBe(201);
    c.toggleSelectAll(false);
    expect(c.selectedCount()).toBe(200);
    expect(c.selectedIds().has('201')).toBeFalse();
    c.onCompanyFilterChange('2');
    expect(c.pagination.page()).toBe(1);
    expect(c.selectedCount()).toBe(0);
  });

  it('renders separate workshops, exact row IDs, unknown identity and historic labels', () => {
    const page = open().nativeElement;
    expect(page.querySelectorAll('tbody tr').length).toBe(4);
    expect(page.textContent).toContain('9007199254740993');
    expect(page.textContent).toContain('هویت نامشخص');
    expect(page.textContent).toContain('بدون سند معتبر فعلی');
    expect(page.textContent).toContain('کارمند پروفایلش را تکمیل نکرده');
    expect(page.querySelectorAll('#covered-company-filter option').length).toBe(3);
  });

  it('combines all criteria, excludes unknown flags and resets the selection on filter changes', () => {
    const c = open().componentInstance;
    c.toggleSelectAll(true);
    expect(c.selectedCount()).toBe(2);
    c.onCompanyFilterChange('1');
    expect(c.selectedCount()).toBe(0);
    c.onBlockedFilterChange('active');
    c.onTicketFilterChange('allowed');
    c.onSearchChange('09000000002');
    expect(c.filteredRecords()).toEqual([base]);
    c.showAllRecords();
    c.onTicketFilterChange('denied');
    expect(c.filteredRecords()).toEqual([denied]);
    c.showAllRecords();
    expect(c.filteredRecords()).toEqual(data.items);
  });

  it('preserves independent row selection even when recipients have the same number', () => {
    const c = open().componentInstance;
    c.records.set([base,{...second,currentDocument:true}]);
    c.onSearchChange(base.mobile);
    c.toggleRecordSelection(base.id,true);
    expect(c.someVisibleSelected()).toBeTrue();
    expect(c.isSelected(second.id)).toBeFalse();
    c.toggleSelectAll(true);
    expect(c.allVisibleSelected()).toBeTrue();
    expect(c.selectedCount()).toBe(2);
    c.onSearchChange('دوم');
    expect(c.selectedCount()).toBe(0);
    expect(c.filteredRecords()).toEqual([{...second,currentDocument:true}]);
  });

  it('disables ambiguous and expired actions, hides incomplete profile notifications and never sends', () => {
    const fixture = open();
    const page = fixture.nativeElement;
    const c = fixture.componentInstance;
    c.toggleSelectAll(true);
    fixture.detectChanges();
    expect(c.selectedIds()).toEqual(new Set([base.id,denied.id]));
    expect(page.querySelectorAll('tbody tr')[1].querySelectorAll('button').length).toBe(2);
    expect(page.querySelectorAll('tbody tr')[2].querySelector('button').disabled).toBeTrue();
    expect(page.querySelectorAll('tbody tr')[3].querySelector('button').disabled).toBeTrue();
    expect(page.querySelectorAll('tbody tr')[0].querySelectorAll('button')[2].disabled).toBeTrue();
    c.requestBlockedChange(second);
    expect(c.pendingAction()).toBeNull();
    http.expectNone(() => true);
  });

  it('cancels without saving, then applies the visible selection once and updates every workshop', () => {
    const fixture = open();
    const c = fixture.componentInstance;
    c.onCompanyFilterChange('1');
    c.onSearchChange(base.mobile);
    c.toggleSelectAll(true);
    c.selectedGroupAction.set('block');
    c.requestGroupAction();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alertdialog]').textContent).toContain('همهٔ کارگاه‌های همین کارفرما');
    c.closeStateConfirmation();
    http.expectNone(() => true);
    c.requestGroupAction();
    c.confirmStateAction();
    c.confirmStateAction();
    const req = http.expectOne(url+'/access');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.has('X-CSRF-Token')).toBeTrue();
    expect(req.request.headers.get('If-Match')).toBe('"'+data.version+'"');
    expect(req.request.body).toEqual({recordIds:[base.id],field:'isBlocked',value:true});
    expect(c.records()[0].isBlocked).toBeFalse();
    req.flush({...data,version:'b'.repeat(64),items:[{...base,isBlocked:true},denied,unknown,{...second,isBlocked:true}]});
    expect(c.records()[3].isBlocked).toBeTrue();
    expect(c.records()[3].hasTicketAccess).toBeTrue();
    expect(c.selectedCount()).toBe(0);
    expect(c.companyFilter()).toBe('1');
    expect(c.pendingAction()).toBeNull();
  });

  it('sends one group command for two rows and preserves the other flag', () => {
    const c = open().componentInstance;
    c.records.set([base,{...second,currentDocument:true}]);
    c.toggleSelectAll(true);
    c.selectedGroupAction.set('ticket-deny');
    c.requestGroupAction();
    c.confirmStateAction();
    const req = http.expectOne(url+'/access');
    expect(req.request.body).toEqual({recordIds:[base.id,second.id],field:'hasTicketAccess',value:false});
    req.flush({...data,items:[{...base,hasTicketAccess:false},{...second,hasTicketAccess:false}]});
    expect(c.records()[0].isBlocked).toBeFalse();
    expect(c.records()[1].hasTicketAccess).toBeFalse();
  });

  for (const status of [412,503]) {
    it('prevents a second command and reloads on close after '+status, () => {
      const fixture = open();
      const c = fixture.componentInstance;
      c.requestTicketChange(base);
      c.confirmStateAction();
      http.expectOne(url+'/access').flush({}, {status,statusText:'Error'});
      fixture.detectChanges();
      expect(c.blocked()).toBeTrue();
      expect(c.records()[0].hasTicketAccess).toBeTrue();
      expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
      c.confirmStateAction();
      http.expectNone(url+'/access');
      c.closeStateConfirmation();
      http.expectOne(url).flush(data);
      expect(c.blocked()).toBeFalse();
    });
  }

  for (const status of [403,413,503]) {
    it('does not show mock rows after a failed request '+status, () => {
      const fixture = TestBed.createComponent(EmployerEmployeesComponent);
      fixture.detectChanges();
      http.expectOne(url).flush({}, {status,statusText:'Error'});
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('tbody')).toBeNull();
      fixture.componentInstance.load();
      http.expectOne(url).flush({items:[],workshops:[]});
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('کارمندی مطابق فیلترهای');
    });
  }
});
