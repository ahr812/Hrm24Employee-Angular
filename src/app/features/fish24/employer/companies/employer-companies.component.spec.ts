import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { EmployerCompaniesComponent } from './employer-companies.component';

describe('Employer companies', () => {
  const url = '/api/employer/companies';
  const path = 'fish24/employer/companies';
  const first = {id:2, name:'کارگاه اول', createdAt:'1404/01/01', isActive:true, version:'a'.repeat(64)};
  const second = {id:1, name:'کارگاه دوم', createdAt:null, isActive:false, version:'b'.repeat(64)};
  let http: HttpTestingController;
  const toast = jasmine.createSpy('show');

  beforeEach(() => {
    TestBed.configureTestingModule({providers:[
      provideHttpClient(), provideHttpClientTesting(), {provide:ToastService, useValue:{show:toast}},
      provideRouter(routes.filter(route => route.path === path))
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open(items = [first,second]) {
    const fixture = TestBed.createComponent(EmployerCompaniesComponent);
    fixture.detectChanges();
    http.expectOne(url).flush({items});
    fixture.detectChanges();
    return fixture;
  }

  it('opens the actual lazy route through the employer session guard and renders the list', async () => {
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl('/' + path, EmployerCompaniesComponent);
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne('/api/auth/session').flush({account_id:10, role_id:2, permissions:[]});
    await navigation;
    http.expectOne(url).flush({items:[first, second]});
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelectorAll('tbody tr').length).toBe(2);
    expect(harness.routeNativeElement?.textContent).toContain(first.name);
  });

  it('uses the original client filters, preserves ID order and displays only a supplied date', () => {
    const fixture = open();
    const page = fixture.nativeElement;
    const c = fixture.componentInstance;
    expect(page.textContent).toContain('۱۴۰۴/۰۱/۰۱');
    expect(c.displayDate(null)).toBe('');
    c.filterForm = {name:' اول ', status:'inactive'};
    expect(c.filteredRecords().length).toBe(2);
    c.applyFilters();
    expect(c.filteredRecords().length).toBe(0);
    c.filterForm.status = 'active';
    c.applyFilters();
    expect(c.filteredRecords()).toEqual([first]);
    c.showAllRecords();
    expect(c.filteredRecords()).toEqual([first,second]);
    http.expectNone(url);
  });

  it('renders actual empty and failed lists without example records and retries', () => {
    const fixture = TestBed.createComponent(EmployerCompaniesComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=status]')).toBeTruthy();
    http.expectOne(url).flush({}, {status:503, statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    expect(fixture.componentInstance.records()).toEqual([]);
    fixture.componentInstance.load();
    http.expectOne(url).flush({items:[]});
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('هنوز شرکت یا کارگاهی');
  });

  it('validates names and uses the returned ID and date on a single create', () => {
    const fixture = open();
    const c = fixture.componentInstance;
    c.openCreateModal();
    for (const name of ['  ', 'a'.repeat(501)]) {
      c.companyForm.name = name;
      c.saveCompanyRecord();
      expect(c.showCompanyNameError()).toBeTrue();
      http.expectNone(url);
    }
    c.companyForm.name = ' تازه ';
    c.saveCompanyRecord();
    c.saveCompanyRecord();
    c.closeFormModal();
    expect(c.formModalMode()).toBe('create');
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({name:'تازه'});
    expect(req.request.headers.has('X-CSRF-Token')).toBeTrue();
    const created = {...first,id:4,name:'تازه'};
    req.flush(created, {status:201, statusText:'Created'});
    expect(c.records()).toEqual([created,first,second]);
    expect(c.formModalMode()).toBeNull();
    expect(open([created,first,second]).componentInstance.records()[0]).toEqual(created);
  });

  it('sends a versioned rename and retains changes and filter scope', () => {
    const c = open().componentInstance;
    c.filterForm = {name:'اول', status:'active'};
    c.applyFilters();
    c.openEditModal(first);
    c.companyForm.name = 'کارگاه تازه';
    c.saveCompanyRecord();
    const req = http.expectOne(url+'/2');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.get('If-Match')).toBe('"'+first.version+'"');
    req.flush({...first,name:'کارگاه تازه', version:'c'.repeat(64)});
    expect(c.filteredRecords()).toEqual([]);
    expect(c.records()[0].name).toBe('کارگاه تازه');
    expect(c.records()[1]).toEqual(second);
  });

  it('requires confirmation and sends explicit active intent, not deletion', () => {
    const c = open().componentInstance;
    c.requestStatusChange(second);
    c.closeStatusConfirmation();
    c.confirmStatusChange();
    http.expectNone(url+'/1/status');
    c.requestStatusChange(second);
    c.confirmStatusChange();
    const req = http.expectOne(url+'/1/status');
    expect(req.request.body).toEqual({active:true});
    expect(req.request.headers.get('If-Match')).toBe('"'+second.version+'"');
    req.flush({...second,isActive:true});
    expect(c.records()[1].isActive).toBeTrue();
    expect(c.pendingStatusRecord()).toBeNull();
  });

  it('keeps the confirmation open after a linked workshop is refused', () => {
    const fixture = open();
    const c = fixture.componentInstance;
    c.requestStatusChange(first);
    c.confirmStatusChange();
    http.expectOne(url+'/2/status').flush({error:{code:'COMPANY_IN_USE'}},{status:409,statusText:'Conflict'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('سابقه');
    expect(c.records()[0]).toEqual(first);
  });

  for (const status of [409,412,503]) {
    it('preserves the form on '+status+' and blocks unsafe repeats', () => {
      const fixture = open();
      const c = fixture.componentInstance;
      c.openEditModal(first);
      c.companyForm.name = 'نام تازه';
      c.saveCompanyRecord();
      http.expectOne(url+'/2').flush({error:{code:status===409?'DUPLICATE_NAME':'OTHER'}},
        {status,statusText:'Error'});
      fixture.detectChanges();
      expect(c.companyForm.name).toBe('نام تازه');
      expect(c.records()[0]).toEqual(first);
      expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
      expect(c.blocked()).toBe(status!==409);
      if (c.blocked()) {
        c.saveCompanyRecord();
        http.expectNone(url+'/2');
      }
    });
  }
});
