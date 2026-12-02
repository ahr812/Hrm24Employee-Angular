import { TestBed } from '@angular/core/testing';
import { Fish24RolePreviewService } from '../dev/fish24-role-preview.service';
import { Fish24FaqPreviewService } from '../faqs/fish24-faq-preview.service';
import { FISH24_PERMISSION_CATALOG } from '../permissions/fish24-permission-catalog';
import { Fish24TicketPreviewService } from '../tickets/fish24-ticket-preview.service';
import { Fish24RoleStore } from './fish24-role.store';

describe('Fish24 Phase 2 FIX 1 authorization contract', () => {
  let store: Fish24RoleStore;

  beforeEach(() => {
    TestBed.resetTestingModule();
    store = TestBed.inject(Fish24RoleStore);
  });

  it('1. keeps the authoritative catalog at 29 unique codes', () => {
    expect(FISH24_PERMISSION_CATALOG.length).toBe(29);
    expect(new Set(FISH24_PERMISSION_CATALOG.map(item => item.code)).size).toBe(29);
  });

  it('2. does not grant role management to Sales merely by name', () => {
    expect(store.hasCode('sales-expert', 1010)).toBeFalse();
  });

  it('3. blocks Support from assigning its own account to an administrator role', () => {
    expect(store.assignStaffRole('support-expert', 2003, 'super-admin').error).toBe('forbidden');
  });

  it('4. blocks Support from changing another account role', () => {
    expect(store.assignStaffRole('support-expert', 2004, 'super-admin').error).toBe('forbidden');
  });

  it('5. requires both staff and role management codes inside the command service', () => {
    const actor = store.create('super-admin', 'dual command actor', [1009, 1010]).roleId!;
    expect(store.assignStaffRole(actor, 2004, 'support-expert').ok).toBeTrue();
  });

  it('6. allows authorized edits to predefined internal roles', () => {
    expect(store.update('super-admin', 'sales-expert', 'Sales reviewed', [1008]).ok).toBeTrue();
  });

  it('7. keeps Employer and Employee ownership roles protected', () => {
    expect(store.update('super-admin', 'employer', 'Employer edited', [1008]).error).toBe('system-role');
    expect(store.remove('super-admin', 'employee').error).toBe('system-role');
  });

  it('8. soft-removes and restores the same role identity', () => {
    const id = store.create('super-admin', 'reversible role', [1004]).roleId!;
    expect(store.remove('super-admin', id).ok).toBeTrue();
    expect(store.role(id)?.isRemoved).toBeTrue();
    expect(store.setActive('super-admin', id, true).ok).toBeTrue();
    expect(store.role(id)?.id).toBe(id);
  });

  it('9. allows deactivation even when a role has dependencies', () => {
    expect(store.dependencies('custom-auditor').accountCount).toBeGreaterThan(0);
    expect(store.setActive('super-admin', 'custom-auditor', false).ok).toBeTrue();
  });

  it('10. rejects inactive preview accounts', () => {
    expect(TestBed.inject(Fish24RolePreviewService).signInAccount(2002)).toBeFalse();
  });

  it('11. signs in an active account with its one assigned role', () => {
    const preview = TestBed.inject(Fish24RolePreviewService);
    expect(preview.signInAccount(2003)).toBeTrue();
    expect(preview.getPreviewRoles()).toEqual(['support-expert']);
  });

  it('12. rechecks role activity during preview sign-in', () => {
    store.setActive('super-admin', 'custom-auditor', false);
    expect(TestBed.inject(Fish24RolePreviewService).signInAccount(2004)).toBeFalse();
  });

  it('13. permits ticket replies with 1008 and without 1022', () => {
    const role = store.create('super-admin', 'ticket-only role', [1008]).roleId!;
    const tickets = TestBed.inject(Fish24TicketPreviewService);
    expect(tickets.internalReply(3001, role, 'tester', 'reply', [], 'ticket-only-reply').ok).toBeTrue();
  });

  it('14. denies ticket replies with 1022 but without 1008', () => {
    const role = store.create('super-admin', 'message-only role', [1022]).roleId!;
    const tickets = TestBed.inject(Fish24TicketPreviewService);
    expect(tickets.internalReply(3001, role, 'tester', 'reply', [], 'message-only-reply').error).toBe('forbidden');
  });

  it('15. makes a new role referral an immediate removal dependency', () => {
    const role = store.create('super-admin', 'referral role', [1008]).roleId!;
    const tickets = TestBed.inject(Fish24TicketPreviewService);
    expect(tickets.referToRole(3001, 'super-admin', role, 'admin').ok).toBeTrue();
    expect(store.dependencies(role).ticketCount).toBe(1);
    expect(store.remove('super-admin', role).error).toBe('has-dependencies');
  });

  it('16. lets a custom numeric role execute FAQ commands and denies a role without the code', () => {
    const allowed = store.create('super-admin', 'faq operator', [1023]).roleId!;
    const denied = store.create('super-admin', 'faq observer', [1004]).roleId!;
    const faqs = TestBed.inject(Fish24FaqPreviewService);
    const draft = { question: 'Question', answer: 'Answer', displayOrder: 9 };
    expect(faqs.create(allowed, draft).ok).toBeTrue();
    expect(faqs.create(denied, draft).ok).toBeFalse();
  });
});
