import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { InternalDiscountsComponent } from './internal-discounts.component';

describe('discount lists',()=>{
  for (const [kind,count] of [['time-based',10],['quantity',8],['coupon',13]] as const) {
    it('reads the correct scope for '+kind,()=>{
      TestBed.configureTestingModule({providers:[provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        {provide:ActivatedRoute,useValue:{snapshot:{data:{kind}}}}]});
      const fixture=TestBed.createComponent(InternalDiscountsComponent);
      const http=TestBed.inject(HttpTestingController);
      const screen=fixture.componentInstance;
      fixture.detectChanges();
      const endpoint='/api/internal/discounts/'+kind;
      http.expectOne(r=>r.url===endpoint && r.params.get('inactiveOnly')==='false').flush({items:[]});
      screen.inactiveOnly=true;
      screen.load();
      const items=Array.from({length:201},(_,id)=>({id,createdAt:'1404/01/01',startDate:null,endDate:null,
        name:null,mobile:null,grades:'',title:'نمونه',amount:'0',percentage:null,used:0,allowed:1,removed:true}));
      http.expectOne(r=>r.url===endpoint && r.params.get('inactiveOnly')==='true').flush({items});
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('th').length).toBe(count);
      expect(screen.pagination.items().length).toBe(200);
      screen.pagination.page.set(2);
      expect(screen.pagination.items().length).toBe(1);
      expect(screen.columns.find(c=>c.id==='status')?.value(items[0])).toBe('غیرفعال');
      if(kind!=='quantity') {
        expect(screen.columns.find(c=>c.id==='amount')?.value(items[0])).toBe('0');
        expect(screen.columns.find(c=>c.id==='percentage')?.value(items[0])).toBeNull();
      }
      if(kind!=='coupon') expect(screen.columns.find(c=>c.id==='grades')?.value(items[0])).toBe('همه‌کاربران');
      http.verify();
    });
  }
});
