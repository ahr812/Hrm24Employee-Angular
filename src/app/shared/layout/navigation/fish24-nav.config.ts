import { Fish24NavItem } from './nav-item.model';
import { Fish24RoleId } from '../../../core/fish24/models/fish24-role.model';

/**
 * Fish24 Administration Navigation Configuration
 * 
 * This configuration is primarily for Admin/Sales/Support roles.
 * Each nav item specifies a permission requirement that will be validated
 * against the current preview role's capabilities.
 * 
 * Permission-aware visibility: items are shown only if the current role
 * has the required permission.
 * 
 * For future implementation: replace role preview with authenticated role/context.
 */
export const FISH24_ADMIN_NAV_CONFIG: readonly Fish24NavItem[] = [
  {
    id: 'fish24-admin-dashboard',
    label: 'داشبورد',
    icon: 'dashboard',
    permission: 'dashboard',
    route: '/dashboard'
  },
  {
    id: 'fish24-admin-reports',
    label: 'گزارشات',
    icon: 'bar-chart-2',
    permission: 'general-reports',
    children: [
      {
        id: 'fish24-admin-reports-general',
        label: 'گزارشات عمومی',
        icon: 'file-text',
        permission: 'general-reports',
        permissionCode: 1004,
        route: '/fish24/internal/reports/general'
      },
      {
        id: 'fish24-admin-reports-users',
        label: 'گزارشات کاربران',
        icon: 'users',
        permission: 'user-reports',
        permissionCode: 1002,
        route: '/fish24/internal/reports/users'
      },
      {
        id: 'fish24-admin-reports-tickets',
        label: 'گزارشات تیکت‌ها',
        icon: 'ticket',
        permission: 'ticket-reports',
        permissionCode: 1003,
        route: '/fish24/internal/reports/tickets'
      },
      {
        id: 'fish24-admin-reports-financial',
        label: 'گزارشات مالی',
        icon: 'trending-up',
        permission: 'financial-reports',
        permissionCode: 1001,
        route: '/fish24/internal/reports/financial'
      }
    ]
  },
  {
    id: 'fish24-admin-user-system',
    label: 'مدیریت کاربران',
    icon: 'users',
    permission: 'user-management',
    children: [
      {
        id: 'fish24-admin-business-users',
        label: 'فهرست کاربران',
        permission: 'user-management',
        permissionCode: 1009,
        route: '/fish24/internal/users'
      },
      {
        id: 'fish24-admin-internal-users',
        label: 'فهرست کاربران داخلی',
        permission: 'internal-user-management',
        permissionCode: 1009,
        route: '/fish24/internal/staff'
      },
      {
        id: 'fish24-admin-roles',
        label: 'مدیریت نقش‌ها',
        permission: 'internal-user-management',
        permissionCode: 1010,
        route: '/fish24/internal/roles'
      }
    ]
  },
  {
    id: 'fish24-admin-financial',
    label: 'مدیریت مالی',
    icon: 'banknote',
    permission: 'financial-management',
    children: [
      {
        id: 'fish24-admin-financial-shipments',
        label: 'لیست ارسالها',
        permission: 'financial-management',
        permissionCode: 1006,
        route: '/fish24/internal/sends'
      },
      {
        id: 'fish24-admin-financial-transactions',
        label: 'لیست تراکنش',
        permission: 'financial-management',
        permissionCode: 1025,
        route: '/fish24/internal/transactions'
      },
      {
        id: 'fish24-admin-financial-invoices',
        label: 'لیست فاکتورها',
        permission: 'financial-management',
        permissionCode: 1029,
        route: '/fish24/internal/invoices'
      },
      {
        id: 'fish24-admin-financial-vat',
        label: 'تنظیمات ارزش افزوده',
        permission: 'financial-management',
        permissionCode: 1005,
        route: '/fish24/internal/vat-settings'
      }
    ]
  },
  {
    id: 'fish24-admin-tickets',
    label: 'تیکت و پیام',
    icon: 'message-circle',
    permission: 'tickets-messages',
    children: [
      {
        id: 'fish24-admin-ticket-list',
        label: 'لیست تیکت‌ها',
        permission: 'tickets-messages',
        permissionCode: 1008,
        route: '/fish24/internal/tickets'
      },
      {
        id: 'fish24-admin-contact-messages',
        label: 'پیام‌های تماس',
        permission: 'tickets-messages',
        permissionCode: 1022,
        route: '/fish24/internal/messages'
      },
      {
        id: 'fish24-admin-sms-history',
        label: 'لیست پیامک‌ها',
        permission: 'tickets-messages',
        permissionCode: 1007,
        route: '/fish24/internal/sms-history'
      }
    ]
  },
  {
    id: 'fish24-admin-discounts',
    label: 'مدیریت تخفیفات',
    icon: 'percent',
    permission: 'discount-management',
    children: [
      {
        id: 'fish24-admin-discounts-quantity',
        label: 'مدیریت تخفیف تعدادی',
        permission: 'discount-management',
        permissionCode: 1012,
        route: '/fish24/internal/discounts/quantity'
      },
      {
        id: 'fish24-admin-discounts-coupon',
        label: 'مدیریت کوپن تخفیف',
        permission: 'discount-management',
        permissionCode: 1013,
        route: '/fish24/internal/discounts/coupon'
      },
      {
        id: 'fish24-admin-discounts-time-based',
        label: 'مدیریت تخفیف زمانی',
        permission: 'discount-management',
        permissionCode: 1011,
        route: '/fish24/internal/discounts/time-based'
      }
    ]
  },
  {
    id: 'fish24-admin-pricing',
    label: 'قیمت گذاری',
    icon: 'tag',
    route: '/fish24/internal/pricing',
    permission: 'pricing-management',
    permissionCode: 1014
  },
  {
    id: 'fish24-admin-news',
    label: 'مدیریت اخبار',
    icon: 'newspaper',
    permission: 'news-management',
    children: [
      { id: 'fish24-admin-news-list', label: 'مدیریت اخبار', permission: 'news-management', permissionCode: 1015, route: '/fish24/internal/news' },
      { id: 'fish24-admin-news-categories', label: 'دسته‌بندی اخبار', permission: 'news-management', permissionCode: 1016, route: '/fish24/internal/news/categories' },
      { id: 'fish24-admin-news-comments', label: 'مدیریت دیدگاه‌ها', permission: 'news-management', permissionCode: 1017, route: '/fish24/internal/news/comments' }
    ]
  },
  {
    id: 'fish24-admin-subscribers',
    label: 'مشترکین',
    icon: 'mail',
    permission: 'subscriber-management',
    permissionCode: 1024,
    route: '/fish24/internal/subscribers'
  },
  {
    id: 'fish24-admin-settings',
    label: 'تنظیمات سایت',
    icon: 'settings',
    permission: 'faq-management',
    children: [
      {
        id: 'fish24-admin-settings-faqs',
        label: 'سؤالات متداول',
        permission: 'faq-management',
        permissionCode: 1023,
        route: '/fish24/internal/faqs'
      }
    ]
  },
  {
    id: 'fish24-admin-geographic',
    label: 'مناطق جغرافیایی',
    icon: 'map',
    permission: 'geographic-management',
    children: [
      {
        id: 'fish24-admin-geographic-provinces',
        label: 'استان‌ها',
        permission: 'geographic-management',
        permissionCode: 1019,
        route: '/fish24/internal/geography/provinces'
      },
      {
        id: 'fish24-admin-geographic-counties',
        label: 'شهرستان‌ها',
        permission: 'geographic-management',
        permissionCode: 1020,
        route: '/fish24/internal/geography/counties'
      },
      {
        id: 'fish24-admin-geographic-cities',
        label: 'شهرها',
        permission: 'geographic-management',
        permissionCode: 1021,
        route: '/fish24/internal/geography/cities'
      }
    ]
  }
];

/**
 * Fish24 Employer navigation.
 *
 * These entries intentionally have no routes until their Fish24 pages are
 * migrated. Item visibility is still evaluated by Fish24PermissionService.
 */
export const FISH24_EMPLOYER_NAV_CONFIG: readonly Fish24NavItem[] = [
  {
    id: 'fish24-employer-dashboard',
    label: 'داشبورد',
    icon: 'dashboard',
    permission: 'dashboard',
    route: '/fish24/employer/dashboard'
  },
  {
    id: 'fish24-employer-profile',
    label: 'پروفایل',
    icon: 'user',
    permission: 'profile',
    route: '/fish24/employer/profile'
  },
  {
    id: 'fish24-employer-change-password',
    label: 'تغییر رمز ثابت',
    icon: 'key',
    permission: 'profile',
    route: '/fish24/employer/change-password'
  },
  {
    id: 'fish24-employer-wallet',
    label: 'کیف پول',
    icon: 'wallet',
    permission: 'employer-wallet',
    route: '/fish24/employer/wallet'
  },
  {
    id: 'fish24-employer-companies-workshops',
    label: 'شرکت‌ها و کارگاه‌ها',
    icon: 'briefcase',
    permission: 'employer-companies-workshops',
    route: '/fish24/employer/companies'
  },
  {
    id: 'fish24-employer-outgoing-documents',
    label: 'فیش‌ها و اسناد ارسالی',
    icon: 'file-text',
    permission: 'employer-outgoing-documents',
    route: '/fish24/employer/documents'
  },
  {
    id: 'fish24-employer-invoices',
    label: 'لیست فاکتورها',
    icon: 'file-text',
    permission: 'employer-invoices',
    route: '/fish24/employer/invoices'
  },
  {
    id: 'fish24-employer-employees',
    label: 'کارکنان تحت پوشش',
    icon: 'users',
    permission: 'employer-employees',
    route: '/fish24/employer/employees'
  },
  {
    id: 'fish24-employer-tickets',
    label: 'فهرست تیکت‌ها',
    icon: 'ticket',
    permission: 'employer-tickets',
    route: '/fish24/employer/tickets'
  },
  {
    id: 'fish24-employer-employee-notifications',
    label: 'اطلاع‌رسانی کارکنان',
    icon: 'bell',
    permission: 'employer-employee-notifications',
    route: '/fish24/employer/employee-notifications'
  },
  {
    id: 'fish24-employer-employee-workspace',
    label: 'فضای کارمندی من',
    icon: 'save',
    children: [
      {
        id: 'fish24-my-documents',
        label: 'اسناد من',
        icon: 'save',
        permission: 'personal-documents',
        route: '/fish24/my/documents'
      },
      {
        id: 'fish24-my-notifications',
        label: 'اطلاع‌رسانی‌های من',
        icon: 'bell',
        permission: 'employee-notifications',
        route: '/fish24/my/notifications'
      }
    ]
  },
  {
    id: 'fish24-employer-system-training',
    label: 'آموزش سامانه',
    icon: 'graduation-cap',
    permission: 'system-training',
    route: '/fish24/employer/training'
  }
];

/**
 * Fish24 Employee navigation.
 *
 * Employee pages have not been migrated yet, so every item intentionally
 * remains non-routed and is filtered through Fish24PermissionService.
 */
export const FISH24_EMPLOYEE_NAV_CONFIG: readonly Fish24NavItem[] = [
  {
    id: 'fish24-my-documents',
    label: 'اسناد من',
    icon: 'save',
    permission: 'personal-documents',
    route: '/fish24/my/documents'
  },
  {
    id: 'fish24-employee-profile',
    label: 'پروفایل',
    icon: 'user',
    permission: 'profile',
    route: '/fish24/my/profile'
  },
  {
    id: 'fish24-my-notifications',
    label: 'اطلاع‌رسانی‌های من',
    icon: 'bell',
    permission: 'employee-notifications',
    route: '/fish24/my/notifications'
  }
];

/**
 * Select navigation areas for all active roles.
 *
 * Keeping this selection centralized preserves multi-role union compatibility;
 * permission filtering for every selected item remains in the sidebar's
 * Fish24PermissionService integration.
 */
export function getFish24NavigationConfig(roles: readonly Fish24RoleId[]): readonly Fish24NavItem[] {
  const items: Fish24NavItem[] = [];

  if (roles.some(role => role !== 'employer' && role !== 'employee')) {
    items.push(...FISH24_ADMIN_NAV_CONFIG);
  }

  if (roles.includes('employer')) {
    items.push(...FISH24_EMPLOYER_NAV_CONFIG);
  }

  if (roles.includes('employee')) {
    const employeeItems = roles.includes('employer')
      ? []
      : FISH24_EMPLOYEE_NAV_CONFIG;
    items.push(...employeeItems);
  }

  return items;
}
