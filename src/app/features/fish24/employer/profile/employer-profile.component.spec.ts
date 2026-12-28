import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EmployerProfileComponent } from './employer-profile.component';

describe('Employer profile self service', () => {
  const url = '/api/employer/profile';
  const data = {
    fields: {
      mobile:'09000000001', full_name:'نام آزمون', national_code:'0012345678', email:null,
      province_id:1, county_id:2, city_id:3, user_type:0, sex:1, registration_number:'00012'
    },
    approval:0, editable:true, financeAvailable:true, version:'a'.repeat(64),
    geography: {
      provinces:[{id:1,name:'اول',removed:false}, {id:4,name:'دوم',removed:false}],
      counties:[{id:2,parent_id:1,name:'شهرستان',removed:false}, {id:5,parent_id:4,name:'شهرستان',removed:false}],
      cities:[{id:3,parent_id:2,name:'شهر',removed:false}, {id:6,parent_id:5,name:'شهر',removed:false}]
    }
  };
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers:[provideHttpClient(), provideHttpClientTesting()]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open(profile = data) {
    const fixture = TestBed.createComponent(EmployerProfileComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    http.expectOne(url).flush(profile);
    fixture.detectChanges();
    return fixture;
  }

  it('projects literal identifiers, null fields and native selection including code zero', () => {
    const page = open().nativeElement;
    expect(page.querySelector('#national-code').value).toBe('0012345678');
    expect(page.querySelector('#registration-number').value).toBe('00012');
    expect(page.querySelector('#employer-field-04').value).toBe('');
    expect(page.querySelector('#employer-field-01').readOnly).toBeTrue();
    expect(page.querySelector('#user-type').selectedOptions[0].textContent).toBe('حقیقی');
    expect(page.querySelector('#gender').value).toBe('1');
    expect(page.querySelector('#city').value).toBe('3');
  });

  for (const approval of [1, 9]) {
    it('locks profile and prevents direct save for approval '+approval, () => {
      const fixture = open({...data, approval, editable:false});
      const page = fixture.nativeElement;
      expect(page.querySelector('#full-name').readOnly).toBeTrue();
      expect(page.querySelector('#gender').disabled).toBeTrue();
      expect(page.querySelector('button[type=submit]')).toBeNull();
      page.querySelector('form').dispatchEvent(new Event('submit'));
      http.expectNone(url);
    });
  }

  it('resets descendants, uses stable IDs and saves a sparse patch once', () => {
    const fixture = open();
    const page = fixture.nativeElement;
    function select(id:string, value:string) {
      const element = page.querySelector('#'+id);
      element.value = value;
      element.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }
    select('province','4');
    expect(page.querySelector('#county').value).toBe('');
    expect(page.querySelector('#city').value).toBe('');
    page.querySelector('button[type=submit]').click();
    http.expectNone(url);
    select('county','5');
    select('city','6');
    select('user-type','1');
    const form = page.querySelector('form');
    form.dispatchEvent(new Event('submit'));
    form.dispatchEvent(new Event('submit'));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.has('X-CSRF-Token')).toBeTrue();
    expect(req.request.headers.get('If-Match')).toBe('"'+data.version+'"');
    const fields = {province_id:4, county_id:5, city_id:6, user_type:1};
    expect(req.request.body).toEqual({fields});
    const saved = {...data, fields:{...data.fields,...fields}, version:'b'.repeat(64)};
    req.flush(saved);
    fixture.detectChanges();
    expect(page.textContent).toContain('اطلاعات ذخیره شد');
    expect(open(saved).nativeElement.querySelector('#city').value).toBe('6');
  });

  for (const status of [422, 412, 503]) {
    it('preserves the draft with an explicit error on '+status, () => {
      const fixture = open({...data, approval:2});
      const page = fixture.nativeElement;
      const name = page.querySelector('#full-name');
      name.value = 'نام جدید';
      name.dispatchEvent(new Event('input'));
      page.querySelector('form').dispatchEvent(new Event('submit'));
      http.expectOne(url).flush({}, {status, statusText:'Error'});
      fixture.detectChanges();
      expect(name.value).toBe('نام جدید');
      expect(page.querySelector('[role=alert]')).toBeTruthy();
      expect(page.querySelector('button[type=submit]').disabled).toBe(status !== 422);
    });
  }

  it('does not replace a failed profile with example data', () => {
    const fixture = TestBed.createComponent(EmployerProfileComponent);
    http.expectOne(url).flush({}, {status:403,statusText:'Forbidden'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
  });

  it('keeps absent finance and historical locations visibly unavailable for selection', () => {
    const fixture = open({...data, financeAvailable:false,
      geography:{...data.geography, provinces:[{id:1, name:'قدیمی', removed:true}]}});
    const page = fixture.nativeElement;
    expect(page.querySelector('#refund-iban').readOnly).toBeTrue();
    expect(page.querySelector('#province').selectedOptions[0].disabled).toBeTrue();
    expect(page.querySelector('#province').selectedOptions[0].textContent).toContain('قدیمی');
  });
});
