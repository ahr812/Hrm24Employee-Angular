import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideHighcharts } from 'highcharts-angular';
import { InternalListPreferencesService } from '../../../../shared/ui/data-list/internal-list-preferences.service';
import { InternalGeneralReportsComponent, GENERAL_DEFAULTS, validateGeneralPreferences } from './internal-general-reports.component';

describe('general report preferences', () => {
  it('validates independent periods', () => {
    expect(validateGeneralPreferences({...GENERAL_DEFAULTS, views:'year', likes:'day'}))
      .toEqual({...GENERAL_DEFAULTS, views:'year', likes:'day'});
  });
  it('rejects malformed preferences', () => {
    expect(validateGeneralPreferences(null)).toBeNull();
    expect(validateGeneralPreferences({...GENERAL_DEFAULTS, views:'quarter'})).toBeNull();
  });
});

describe('general report API', () => {
  const url = '/api/internal/reports/general';
  const comparison = {
    current: 3, previous: 2, omittedRecordCount: 0,
    bounds: { current: { start:'1404/01/01', end:'1404/01/01' }, previous: { start:'1403/12/01', end:'1403/12/30' } }
  };
  const report = {
    today:'1404/01/01', activeNews:comparison, likes:comparison, views:comparison,
    manualSms:{...comparison, current:null, previous:null, omittedRecordCount:null},
    comments:{approved:5, unapproved:2, unknown:0, total:7}
  };
  let http: HttpTestingController;
  const save = jasmine.createSpy('saveFilters');

  beforeEach(() => {
    TestBed.configureTestingModule({providers:[
      provideHttpClient(), provideHttpClientTesting(),
      provideHighcharts({instance: () => import('highcharts/esm/highcharts').then(module => module.default)}),
      {provide:InternalListPreferencesService, useValue:{
        loadFilters: (_:string, defaults:unknown) => defaults, saveFilters: save
      }}
    ]});
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function start() {
    const fixture = TestBed.createComponent(InternalGeneralReportsComponent);
    fixture.detectChanges();
    const request = http.expectOne(url + '?activeNews=month&views=month&likes=month&manualSms=month');
    return {fixture, request};
  }

  it('renders only the three dated series and current comment distribution', () => {
    const {fixture, request} = start();
    request.flush(report);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[highchartsChart]').length).toBe(4);
    expect(fixture.nativeElement.textContent).toContain('آمار پیامک دستی ناموجود است');
    expect(fixture.nativeElement.textContent).toContain('۱۴۰۴/۰۱/۰۱');
    expect(fixture.nativeElement.querySelectorAll('.snapshot').length).toBe(2);
  });

  it('cancels stale views and preserves all other periods while controls remain available', () => {
    const {fixture, request} = start();
    request.flush(report);
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.period')[1].querySelectorAll('button');
    buttons[0].click();
    fixture.detectChanges();
    const old = http.expectOne(url + '?activeNews=month&views=day&likes=month&manualSms=month');
    expect(fixture.nativeElement.querySelectorAll('.period button').length).toBe(20);
    expect(fixture.nativeElement.querySelectorAll('[aria-busy=true]').length).toBe(1);
    expect(fixture.nativeElement.querySelector('.metric')).toBeTruthy();
    buttons[1].click();
    expect(old.cancelled).toBeTrue();
    http.expectOne(url + '?activeNews=month&views=week&likes=month&manualSms=month')
      .flush({...report, views:{...comparison,current:9}});
    fixture.detectChanges();
    expect(fixture.componentInstance.views()?.current).toBe(9);
    expect(save).toHaveBeenCalledWith('internal-general-reports-periods', {...GENERAL_DEFAULTS, views:'week'});
  });

  it('retries the same choice after an error and withholds an incomplete donut', () => {
    const {fixture, request} = start();
    request.flush({}, {status:503, statusText:'Unavailable'});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.chart')).toBeNull();
    fixture.nativeElement.querySelector('.period .active').click();
    http.expectOne(url + '?activeNews=month&views=month&likes=month&manualSms=month')
      .flush({...report, comments:{...report.comments,unknown:1,total:8}});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('نامشخص');
    expect(fixture.nativeElement.querySelectorAll('[highchartsChart]').length).toBe(3);
  });
});
