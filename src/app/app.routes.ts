import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { internalUserManagementGuard } from './core/fish24/permissions/internal-user-management.guard';
import { financialManagementGuard } from './core/fish24/permissions/financial-management.guard';
import { pricingManagementGuard } from './core/fish24/permissions/pricing-management.guard';
import { ticketsMessagesGuard } from './core/fish24/permissions/tickets-messages.guard';
import { newsManagementGuard } from './core/fish24/permissions/news-management.guard';
import { faqManagementGuard } from './core/fish24/permissions/faq-management.guard';
import { subscriberManagementGuard } from './core/fish24/permissions/subscriber-management.guard';
import { geographicManagementGuard } from './core/fish24/permissions/geographic-management.guard';
import { userReportsGuard } from './core/fish24/permissions/user-reports.guard';
import { financialReportsGuard } from './core/fish24/permissions/financial-reports.guard';
import { ticketReportsGuard } from './core/fish24/permissions/ticket-reports.guard';
import { generalReportsGuard } from './core/fish24/permissions/general-reports.guard';
import { cityGuard, discountCodeGuard, contactMessagesGuard, countyGuard, feedAccessGuard, faqCodeGuard, financialReportsCodeGuard, generalReportsCodeGuard, newsCategoriesGuard, newsCommentsGuard, newsListGuard, officialInvoicesGuard, pricingCodeGuard, provinceGuard, roleManagementGuard, sendsGuard, smsHistoryGuard, staffManagementGuard, internalStaffGuard, subscriberCodeGuard, ticketListGuard, ticketReportsCodeGuard, transactionsGuard, userReportsCodeGuard, vatSettingsGuard } from './core/fish24/permissions/permission-code.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent), canActivate: [guestGuard] },
  { path: 'register', loadComponent: () => import('./features/auth/register/register.component').then(m => m.RegisterComponent), canActivate: [guestGuard] },
  { path: 'forgot-password', loadComponent: () => import('./features/auth/forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent), canActivate: [guestGuard] },

  { path: '', redirectTo: '/dashboard', pathMatch: 'full' },

  { path: 'account', loadComponent: () => import('./core/auth/account.component').then(m => m.CurrentAccountComponent), canActivate: [authGuard] },
  { path: 'dashboard', loadComponent: () => import('./features/fish24/internal/dashboard/internal-dashboard.component').then(m => m.InternalDashboardComponent), canActivate: [authGuard] },
  { path: 'fish24/internal/users', loadComponent: () => import('./features/fish24/internal/accounts/server-accounts.component').then(m => m.ServerAccountsComponent), canActivate: [authGuard, staffManagementGuard] },
  { path: 'fish24/internal/users/new', loadComponent: () => import('./features/fish24/internal/accounts/server-account-editor.component').then(m => m.ServerAccountEditorComponent), canActivate: [authGuard, staffManagementGuard] },
  { path: 'fish24/internal/users/:id/edit', loadComponent: () => import('./features/fish24/internal/accounts/server-account-editor.component').then(m => m.ServerAccountEditorComponent), canActivate: [authGuard, staffManagementGuard] },
  { path: 'fish24/internal/users/:id', loadComponent: () => import('./features/fish24/internal/accounts/server-account-detail.component').then(m => m.ServerAccountDetailComponent), canActivate: [authGuard, staffManagementGuard] },
  { path: 'fish24/internal/staff', loadComponent: () => import('./features/fish24/internal/accounts/server-accounts.component').then(m => m.ServerAccountsComponent), data: {scope:'staff'}, canActivate: [authGuard, internalStaffGuard] },
  { path: 'fish24/internal/roles', loadComponent: () => import('./features/fish24/internal/roles/internal-role-list.component').then(m => m.InternalRoleListComponent), canActivate: [authGuard, roleManagementGuard] },
  { path: 'fish24/internal/vat-settings', loadComponent: () => import('./features/fish24/internal/vat-settings/internal-vat-settings.component').then(m => m.InternalVatSettingsComponent), canActivate: [authGuard, vatSettingsGuard] },
  { path: 'fish24/internal/pricing', loadComponent: () => import('./features/fish24/internal/pricing/internal-pricing.component').then(m => m.InternalPricingComponent), canActivate: [authGuard, pricingCodeGuard] },
  { path: 'fish24/internal/sends', loadComponent: () => import('./features/fish24/internal/sends/internal-sends.component').then(m => m.InternalSendsComponent), canActivate: [authGuard, sendsGuard] },
  { path: 'fish24/internal/transactions', loadComponent: () => import('./features/fish24/internal/transactions/internal-transactions.component').then(m => m.InternalTransactionsComponent), canActivate: [authGuard, transactionsGuard] },
  { path: 'fish24/internal/invoices', loadComponent: () => import('./features/fish24/internal/invoices/internal-invoices.component').then(m => m.InternalInvoicesComponent), canActivate: [authGuard, officialInvoicesGuard] },
  { path: 'fish24/internal/invoices/:sourceIdentity/print', loadComponent: () => import('./features/fish24/internal/invoices/internal-invoice-print.component').then(m => m.InternalInvoicePrintComponent), canActivate: [authGuard, officialInvoicesGuard] },
  { path: 'fish24/internal/sms-history', loadComponent: () => import('./features/fish24/internal/sms/internal-sms-history.component').then(m => m.InternalSmsHistoryComponent), canActivate: [authGuard, smsHistoryGuard] },
  { path: 'fish24/internal/messages', loadComponent: () => import('./features/fish24/internal/messages/internal-contact-messages.component').then(m => m.InternalContactMessagesComponent), canActivate: [authGuard, contactMessagesGuard] },
  { path: 'fish24/internal/discounts/time-based', data: { kind: 'time-based', code: 1011 }, loadComponent: () => import('./features/fish24/internal/discounts/internal-discounts.component').then(m => m.InternalDiscountsComponent), canActivate: [authGuard, discountCodeGuard] },
  { path: 'fish24/internal/discounts/quantity', data: { kind: 'quantity', code: 1012 }, loadComponent: () => import('./features/fish24/internal/discounts/internal-discounts.component').then(m => m.InternalDiscountsComponent), canActivate: [authGuard, discountCodeGuard] },
  { path: 'fish24/internal/discounts/coupon', data: { kind: 'coupon', code: 1013 }, loadComponent: () => import('./features/fish24/internal/discounts/internal-discounts.component').then(m => m.InternalDiscountsComponent), canActivate: [authGuard, discountCodeGuard] },
  { path: 'fish24/internal/tickets/:id', loadComponent: () => import('./features/fish24/internal/tickets/internal-ticket-view.component').then(m => m.InternalTicketViewComponent), canActivate: [authGuard, ticketListGuard] },
  { path: 'fish24/internal/tickets', loadComponent: () => import('./features/fish24/internal/tickets/internal-tickets.component').then(m => m.InternalTicketsComponent), canActivate: [authGuard, ticketListGuard] },
  { path: 'fish24/internal/news/new', loadComponent: () => import('./features/fish24/internal/news/internal-news-create.component').then(m => m.InternalNewsCreateComponent), canActivate: [authGuard, newsListGuard] },
  { path: 'fish24/internal/news/comments', loadComponent: () => import('./features/fish24/internal/news/internal-news-comments.component').then(m => m.InternalNewsCommentsComponent), canActivate: [authGuard, newsCommentsGuard] },
  { path: 'fish24/internal/news/categories', loadComponent: () => import('./features/fish24/internal/news/internal-news-categories.component').then(m => m.InternalNewsCategoriesComponent), canActivate: [authGuard, newsCategoriesGuard] },
  { path: 'fish24/internal/news/:id/edit', loadComponent: () => import('./features/fish24/internal/news/internal-news-metadata-edit.component').then(m => m.InternalNewsMetadataEditComponent), canActivate: [authGuard, newsListGuard] },
  { path: 'fish24/internal/news/:id', loadComponent: () => import('./features/fish24/internal/news/internal-news-preview.component').then(m => m.InternalNewsPreviewComponent), canActivate: [authGuard, newsListGuard] },
  { path: 'fish24/internal/news', loadComponent: () => import('./features/fish24/internal/news/internal-news-list.component').then(m => m.InternalNewsListComponent), canActivate: [authGuard, newsListGuard] },
  { path: 'fish24/internal/faqs', loadComponent: () => import('./features/fish24/internal/reference/server-reference.component').then(m => m.ServerReferenceComponent), data:{dataset:'faqs'}, canActivate: [authGuard, faqCodeGuard] },
  { path: 'fish24/internal/subscribers', loadComponent: () => import('./features/fish24/internal/subscribers/internal-subscribers.component').then(m => m.InternalSubscribersComponent), canActivate: [authGuard, subscriberCodeGuard] },
  { path: 'fish24/internal/subscribers/feeds', data: { feeds: true }, loadComponent: () => import('./features/fish24/internal/subscribers/internal-subscribers.component').then(m => m.InternalSubscribersComponent), canActivate: [authGuard, feedAccessGuard] },
  { path: 'fish24/internal/geography/provinces', data:{dataset:'provinces'}, loadComponent: () => import('./features/fish24/internal/reference/server-reference.component').then(m => m.ServerReferenceComponent), canActivate: [authGuard, provinceGuard] },
  { path: 'fish24/internal/geography/counties', data:{dataset:'counties'}, loadComponent: () => import('./features/fish24/internal/reference/server-reference.component').then(m => m.ServerReferenceComponent), canActivate: [authGuard, countyGuard] },
  { path: 'fish24/internal/geography/cities', data:{dataset:'cities'}, loadComponent: () => import('./features/fish24/internal/reference/server-reference.component').then(m => m.ServerReferenceComponent), canActivate: [authGuard, cityGuard] },
  { path: 'fish24/internal/reports/users', loadComponent: () => import('./features/fish24/internal/reports/internal-user-reports.component').then(m => m.InternalUserReportsComponent), canActivate: [authGuard, userReportsCodeGuard] },
  { path: 'fish24/internal/reports/financial', loadComponent: () => import('./features/fish24/internal/reports/internal-financial-reports.component').then(m => m.InternalFinancialReportsComponent), canActivate: [authGuard, financialReportsCodeGuard] },
  { path: 'fish24/internal/reports/tickets', loadComponent: () => import('./features/fish24/internal/reports/internal-ticket-reports.component').then(m => m.InternalTicketReportsComponent), canActivate: [authGuard, ticketReportsCodeGuard] },
  { path: 'fish24/internal/reports/general', loadComponent: () => import('./features/fish24/internal/reports/internal-general-reports.component').then(m => m.InternalGeneralReportsComponent), canActivate: [authGuard, generalReportsCodeGuard] },
  { path: 'fish24/employer/dashboard', loadComponent: () => import('./features/fish24/employer/dashboard/employer-dashboard.component').then(m => m.EmployerDashboardComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/profile', loadComponent: () => import('./features/fish24/employer/profile/employer-profile.component').then(m => m.EmployerProfileComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/change-password', loadComponent: () => import('./features/fish24/employer/change-password/employer-change-password.component').then(m => m.EmployerChangePasswordComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/wallet', loadComponent: () => import('./features/fish24/employer/wallet/employer-wallet.component').then(m => m.EmployerWalletComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/companies', loadComponent: () => import('./features/fish24/employer/companies/employer-companies.component').then(m => m.EmployerCompaniesComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/documents/new', loadComponent: () => import('./features/fish24/employer/documents/employer-document-create.component').then(m => m.EmployerDocumentCreateComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/documents/review', loadComponent: () => import('./features/fish24/employer/documents/employer-document-review.component').then(m => m.EmployerDocumentReviewComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/documents/:id/ticket', loadComponent: () => import('./features/fish24/employer/tickets/employer-ticket-create.component').then(m => m.EmployerTicketCreateComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/documents', loadComponent: () => import('./features/fish24/employer/documents/employer-documents.component').then(m => m.EmployerDocumentsComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/invoices/:id/print', loadComponent: () => import('./features/fish24/employer/invoices/employer-invoice-print.component').then(m => m.EmployerInvoicePrintComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/invoices', loadComponent: () => import('./features/fish24/employer/invoices/employer-invoices.component').then(m => m.EmployerInvoicesComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/employees', loadComponent: () => import('./features/fish24/employer/employees/employer-employees.component').then(m => m.EmployerEmployeesComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/employee-notifications', loadComponent: () => import('./features/fish24/employer/employee-notifications/employer-employee-notifications.component').then(m => m.EmployerEmployeeNotificationsComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/training', loadComponent: () => import('./features/fish24/employer/training/employer-training.component').then(m => m.EmployerTrainingComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/tickets/:id', loadComponent: () => import('./features/fish24/employer/tickets/employer-ticket-view.component').then(m => m.EmployerTicketViewComponent), canActivate: [authGuard] },
  { path: 'fish24/employer/tickets', loadComponent: () => import('./features/fish24/employer/tickets/employer-tickets.component').then(m => m.EmployerTicketsComponent), canActivate: [authGuard] },
  { path: 'fish24/my/documents', loadComponent: () => import('./features/fish24/my/documents/my-documents.component').then(m => m.MyDocumentsComponent), canActivate: [authGuard] },
  { path: 'fish24/my/profile', loadComponent: () => import('./features/fish24/my/profile/my-profile.component').then(m => m.MyProfileComponent), canActivate: [authGuard] },
  { path: 'fish24/my/notifications', loadComponent: () => import('./features/fish24/my/notifications/my-notifications.component').then(m => m.MyNotificationsComponent), canActivate: [authGuard] },

  { path: 'tasks', loadComponent: () => import('./features/tasks/tasks.component').then(m => m.TasksComponent), canActivate: [authGuard] },
  { path: 'missions', loadComponent: () => import('./features/missions/missions.component').then(m => m.MissionsComponent), canActivate: [authGuard] },
  { path: 'documents', loadComponent: () => import('./features/documents/documents.component').then(m => m.DocumentsComponent), canActivate: [authGuard] },

  { path: 'evaluation', loadComponent: () => import('./features/evaluation/evaluation.component').then(m => m.EvaluationComponent), canActivate: [authGuard] },
  { path: 'evaluation/form/:type/:id', loadComponent: () => import('./features/evaluation/evaluation-form.component').then(m => m.EvaluationFormComponent), canActivate: [authGuard] },
  { path: 'evaluation/analytics', loadComponent: () => import('./features/evaluation/evaluation-analytics.component').then(m => m.EvaluationAnalyticsComponent), canActivate: [authGuard] },
  { path: 'training', loadComponent: () => import('./features/training/training.component').then(m => m.TrainingComponent), canActivate: [authGuard] },
  { path: 'attendance', loadComponent: () => import('./features/attendance/attendance.component').then(m => m.AttendanceComponent), canActivate: [authGuard] },
  { path: 'leave', loadComponent: () => import('./features/leave/leave.component').then(m => m.LeaveComponent), canActivate: [authGuard] },

  { path: 'payslip', loadComponent: () => import('./features/payslip/payslip.component').then(m => m.PayslipComponent), canActivate: [authGuard] },
  { path: 'payslip/:id', loadComponent: () => import('./features/payslip/payslip-detail/payslip-detail.component').then(m => m.PayslipDetailComponent), canActivate: [authGuard] },

  { path: 'loan', loadComponent: () => import('./features/loan/loan.component').then(m => m.LoanComponent), canActivate: [authGuard] },
  { path: 'advance', loadComponent: () => import('./features/advance/advance.component').then(m => m.AdvanceComponent), canActivate: [authGuard] },
  { path: 'savings', loadComponent: () => import('./features/savings/savings.component').then(m => m.SavingsComponent), canActivate: [authGuard] },

  { path: 'chat', loadComponent: () => import('./features/chat/chat.component').then(m => m.ChatComponent), canActivate: [authGuard] },
  { path: 'reminders', loadComponent: () => import('./features/reminders/reminders.component').then(m => m.RemindersComponent), canActivate: [authGuard] },
  { path: 'surveys', loadComponent: () => import('./features/surveys/surveys.component').then(m => m.SurveysComponent), canActivate: [authGuard] },
  { path: 'notifications', loadComponent: () => import('./features/notifications/notifications.component').then(m => m.NotificationsComponent), canActivate: [authGuard] },

  { path: 'knowledge', loadComponent: () => import('./features/knowledge/knowledge.component').then(m => m.KnowledgeComponent), canActivate: [authGuard] },

  { path: 'comparison', loadComponent: () => import('./features/comparison/comparison.component').then(m => m.ComparisonComponent), canActivate: [authGuard] },
  { path: 'calendar', loadComponent: () => import('./features/calendar/calendar.component').then(m => m.CalendarComponent), canActivate: [authGuard] },
  { path: 'tickets', loadComponent: () => import('./features/tickets/tickets.component').then(m => m.TicketsComponent), canActivate: [authGuard] },
  { path: 'tickets/:id', loadComponent: () => import('./features/tickets/ticket-detail.component').then(m => m.TicketDetailComponent), canActivate: [authGuard] },

  { path: 'profile', loadComponent: () => import('./features/profile/profile.component').then(m => m.ProfileComponent), canActivate: [authGuard] },
  { path: 'help', loadComponent: () => import('./features/help/help.component').then(m => m.HelpComponent), canActivate: [authGuard] },

  { path: 'icons', loadComponent: () => import('./features/icon-gallery/icon-gallery.component').then(m => m.IconGalleryComponent) },

  { path: 'error', loadComponent: () => import('./features/server-error/server-error.component').then(m => m.ServerErrorComponent) },
  { path: '**', loadComponent: () => import('./features/not-found/not-found.component').then(m => m.NotFoundComponent) }

];
