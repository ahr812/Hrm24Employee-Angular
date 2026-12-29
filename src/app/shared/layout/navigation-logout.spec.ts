import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { EmployeeDataService } from '../../core/data/employee-data.service';
import { ChatService } from '../../core/chat/chat.service';
import { Fish24TicketPreviewService } from '../../core/fish24/tickets/fish24-ticket-preview.service';
import { SidebarComponent } from './sidebar/sidebar.component';
import { ProfileMenuComponent } from './header/profile-menu/profile-menu.component';

@Component({template: ''})
class Page {}

describe('Fish24 navigation and logout', () => {
  const news = '/fish24/internal/news';
  let http: HttpTestingController;
  let router: Router;
  let auth: AuthService;

  async function start(permissions = [1015, 1016, 1017, 1029]) {
    TestBed.configureTestingModule({providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideRouter(['login', 'fish24/internal/news', 'fish24/internal/news/new',
        'fish24/internal/news/categories', 'fish24/internal/news/comments',
        'fish24/internal/news/:id/edit', 'fish24/internal/news/:id', 'fish24/internal/invoices']
        .map(path => ({path, component: Page}))),
      {provide: EmployeeDataService, useValue: {unreadCount: signal(0)}},
      {provide: ChatService, useValue: {totalUnread: signal(0)}},
      {provide: Fish24TicketPreviewService, useValue: {needsReviewCount: () => 0}}
    ]});
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
    const ready = auth.refresh();
    http.expectOne('/api/auth/session').flush({account_id: 1, role_id: 1, permissions});
    await ready;
  }

  afterEach(() => http.verify());

  it('expands the news group and highlights only its active child in both menus', async () => {
    await start();
    await router.navigateByUrl(news + '/categories?mode=edit');
    const fixture = TestBed.createComponent(SidebarComponent);
    for (const [path, active] of [
      ['/categories?mode=edit', '/categories'], ['/comments#top', '/comments'],
      ['/new', ''], ['/27/edit', ''], ['/27', ''], ['', '']
    ]) {
      await router.navigateByUrl(news + path);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.componentInstance.isGroupExpanded('fish24-admin-news')).toBeTrue();
      const anchors = Array.from(fixture.nativeElement.querySelectorAll('a[aria-current="page"]')) as HTMLAnchorElement[];
      expect(anchors.map(a => a.pathname)).toEqual([news + active, news + active]);
      expect(anchors[0].classList.contains('text-primary')).toBeTrue();
      expect(anchors[1].classList.contains('mobile-nav-active')).toBeTrue();
    }
  });

  it('retains the permission filter when opening a single allowed news section', async () => {
    await start([1016]);
    await router.navigateByUrl(news + '/categories');
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const anchors = fixture.nativeElement.querySelectorAll('a[href^="' + news + '"]');
    expect(anchors.length).toBe(2);
    expect(anchors[0].pathname).toBe(news + '/categories');
  });

  for (const entry of ['desktop', 'mobile', 'profile']) {
    it('requires confirmation through ' + entry + ' and blocks duplicate requests', async () => {
      await start();
      const fixture = entry === 'profile' ? TestBed.createComponent(ProfileMenuComponent) : TestBed.createComponent(SidebarComponent);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      if (entry === 'profile') {
        root.querySelector('button')!.click();
        fixture.detectChanges();
      }
      const trigger = Array.from(root.querySelectorAll('button')).filter(b => b.textContent!.includes('خروج'))[entry === 'mobile' ? 1 : 0];
      const dialog = root.querySelector('dialog')!;
      const [cancel, confirm] = Array.from(dialog.querySelectorAll('button'));
      trigger.click();
      fixture.detectChanges();
      expect(dialog.open).toBeTrue();
      cancel.click();
      expect(dialog.open).toBeFalse();
      http.expectNone('/api/auth/logout');
      trigger.click();
      confirm.click();
      confirm.click();
      fixture.detectChanges();
      expect(confirm.disabled).toBeTrue();
      const logout = http.expectOne('/api/auth/logout');
      expect(logout.request.method).toBe('POST');
      logout.flush(null, {status: 204, statusText: 'No Content'});
      await fixture.whenStable();
      expect(auth.isAuthenticated()).toBeFalse();
      expect(router.url).toBe('/login');
      expect(dialog.open).toBeFalse();
    });
  }

  it('shows a failed logout in the dialog and keeps the session available for retry', async () => {
    await start();
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    Array.from(root.querySelectorAll('button')).find(b => b.textContent!.includes('خروج'))!.click();
    const dialog = root.querySelector('dialog')!;
    dialog.querySelectorAll('button')[1].click();
    http.expectOne('/api/auth/logout').flush({}, {status: 503, statusText: 'Unavailable'});
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.open).toBeTrue();
    expect(dialog.querySelector('[role=alert]')!.textContent).toContain('خروج تأیید نشد');
    expect(auth.isAuthenticated()).toBeTrue();
    dialog.close();
  });
});
