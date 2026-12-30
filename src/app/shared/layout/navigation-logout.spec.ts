import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { EmployeeDataService } from '../../core/data/employee-data.service';
import { ChatService } from '../../core/chat/chat.service';
import { TicketReviewCountService } from '../../core/fish24/tickets/ticket-review-count.service';
import { SidebarComponent } from './sidebar/sidebar.component';
import { HeaderComponent } from './header/header.component';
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
      {provide: ChatService, useValue: {totalUnread: signal(0)}}
    ]});
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthService);
    const ready = auth.refresh();
    http.expectOne('/api/auth/session').flush({account_id: 1, role_id: 1, permissions});
    await ready;
  }

  afterEach(() => http.verify());

  it('keeps the brand, navigation, account and theme controls without search or settings', async () => {
    await start();
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const header = fixture.nativeElement as HTMLElement;
    expect(header.querySelector('a')?.getAttribute('href')).toBe('/dashboard');
    expect(header.querySelector('img')?.getAttribute('src')).toContain('Fish24SimpleLogo.svg');
    expect(header.querySelector('[aria-label="منو"]')).toBeTruthy();
    expect(header.querySelector('[aria-label="جستجو"], kbd, app-notification-modal')).toBeNull();
    header.querySelector<HTMLElement>('[aria-label="منوی کاربر"]')!.click();
    fixture.detectChanges();
    expect(header.textContent).toContain('پروفایل کاربری');
    expect(header.querySelector('[role="switch"]')).toBeTruthy();
    for (const option of ['تنظیمات اعلان‌ها', 'تنظیمات سامانه', 'رنگ سازمانی']) {
      expect(header.textContent).not.toContain(option);
    }
    fixture.destroy();
  });

  it('shows only the authorized review count and clears it on failure or session changes', async () => {
    await start([1008]);
    const fixture = TestBed.createComponent(SidebarComponent);
    const badge = TestBed.inject(TicketReviewCountService);
    const url = '/api/internal/tickets/review-count';
    const value = () => fixture.componentInstance.ticketBadgeForNav('fish24-admin-ticket-list');
    fixture.detectChanges();
    TestBed.flushEffects();
    http.expectOne(url).flush({needsReviewCount: 2});
    fixture.detectChanges();
    expect(value()).toBe(2);
    expect(fixture.componentInstance.ticketBadgeForNav('fish24-admin-tickets')).toBe(2);
    expect(fixture.componentInstance.ticketBadgeForNav('fish24-employer-tickets')).toBe(0);
    await router.navigateByUrl(news);
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(badge.count()).toBeNull();
    http.expectOne(url).flush({}, {status: 503, statusText: 'Unavailable'});
    expect(badge.count()).toBeNull();
    badge.refresh();
    http.expectOne(url).flush({needsReviewCount: 0});
    expect(badge.count()).toBe(0);
    badge.refresh();
    const previous = http.expectOne(url);
    const refresh = auth.refresh();
    http.expectOne('/api/auth/session').flush({account_id: 2, role_id: 5, permissions: [1008]});
    await refresh;
    fixture.detectChanges();
    TestBed.flushEffects();
    expect(previous.cancelled).toBeTrue();
    expect(badge.count()).toBeNull();
    http.expectOne(url).flush({needsReviewCount: 2});
    expect(value()).toBe(2);
    badge.refresh();
    http.expectOne(url).flush({}, {status: 403, statusText: 'Forbidden'});
    expect(badge.count()).toBeNull();
    const denied = auth.refresh();
    http.expectOne('/api/auth/session').flush({account_id: 3, role_id: 5, permissions: [1022]});
    await denied;
    fixture.detectChanges();
    TestBed.flushEffects();
    http.expectNone(url);
    expect(value()).toBe(0);
  });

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
