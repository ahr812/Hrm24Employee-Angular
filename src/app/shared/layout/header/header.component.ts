import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../ui/icon/icon.component';
import { LayoutService } from '../layout.service';
import { ProfileMenuComponent } from './profile-menu/profile-menu.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [IconComponent, ProfileMenuComponent, RouterLink],
  template: `
    <header class="flex items-center justify-between h-16 px-4 md:px-6 bg-surface dark:bg-slate-800">
      <div class="flex items-center gap-3">
        <button type="button" (click)="layoutService.toggleSidebar()"
          class="p-2 rounded-lg hover:bg-primary/10 transition-colors dark:hover:bg-slate-700" aria-label="منو">
          <ui-icon name="menu" [size]="24"></ui-icon>
        </button>
        <a routerLink="/dashboard" aria-label="فیش ۲۴، داشبورد"
          class="inline-flex items-center gap-2 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <img src="assets/fish24/brand/Fish24SimpleLogo.svg" width="36" height="36" alt="" class="shrink-0" />
          <img src="assets/fish24/brand/Fish24FarsiLogo-light.svg" alt="" class="wordmark dark:hidden" />
          <img src="assets/fish24/brand/Fish24FarsiLogo.svg" alt="" class="wordmark hidden dark:block" />
        </a>
      </div>
      <app-profile-menu />
    </header>
  `,
  styles: [`
    .wordmark { width: clamp(146px, 48vw, 211px); height: auto; }
    @media (max-width: 339px) { .wordmark { display: none; } }
  `]
})
export class HeaderComponent {
  protected layoutService = inject(LayoutService);
}
