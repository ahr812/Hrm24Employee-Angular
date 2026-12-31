import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { InternalContactMessagesComponent } from './internal-contact-messages.component';

describe('contact messages', () => {
  it('filters before pagination and reads only the selected message as plain text', () => {
    TestBed.configureTestingModule({providers: [provideRouter([]),provideHttpClient(),provideHttpClientTesting()]});
    const fixture = TestBed.createComponent(InternalContactMessagesComponent);
    const http = TestBed.inject(HttpTestingController);
    const screen = fixture.componentInstance;
    fixture.detectChanges();
    const items = Array.from({length: 269}, (_, i) => ({id:i+1,name:'نمونه',family:'کاربر',
      email:null,mobile:'09000000001',createdAt:'1404/01/01',checked:i!==268}));
    http.expectOne('/api/internal/messages').flush({items});
    fixture.detectChanges();
    expect(screen.pagination.items().length).toBe(200);
    screen.pagination.page.set(2);
    expect(screen.pagination.items().length).toBe(69);
    screen.searchColumn('status','فعال');
    expect(screen.pagination.items().length).toBe(1);
    expect(screen.pagination.page()).toBe(1);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('tbody button').click();
    http.expectOne('/api/internal/messages/269').flush({message:'<b>متن پیام</b>'});
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.textContent).toContain('<b>متن پیام</b>');
    expect(dialog.querySelector('b')).toBeNull();
    dialog.close();
    fixture.destroy();
    http.verify();
  });
});
