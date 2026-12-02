import { signal } from '@angular/core';
import { Fish24RoleId } from '../models/fish24-role.model';

export type Fish24LegacyTicketDepartment = 'management' | 'sales' | 'support';

export interface Fish24TicketRoleReference {
  readonly ticketId: number;
  readonly roleId: Fish24RoleId;
  readonly roleLabelSnapshot: string;
  readonly referredBy: string;
  readonly referredAt: string;
  readonly isCurrent: boolean;
}

const DEPARTMENT_ROLE: Readonly<Record<Fish24LegacyTicketDepartment, Fish24RoleId>> = {
  management: 'super-admin',
  sales: 'sales-expert',
  support: 'support-expert'
};

/** Shared role-reference projection; it does not duplicate ticket entities. */
export class Fish24TicketRoleReferenceStore {
  private readonly state = signal<readonly Fish24TicketRoleReference[]>([]);
  readonly references = this.state.asReadonly();

  roleForDepartment(department: Fish24LegacyTicketDepartment): Fish24RoleId {
    return DEPARTMENT_ROLE[department];
  }

  seedCurrentDepartment(ticketId: number, department: Fish24LegacyTicketDepartment, roleLabelSnapshot: string): void {
    if (this.state().some(item => item.ticketId === ticketId && item.isCurrent)) return;
    this.replaceCurrent(ticketId, this.roleForDepartment(department), roleLabelSnapshot, 'legacy-department', 'legacy-snapshot');
  }

  seedHistorical(reference: Omit<Fish24TicketRoleReference, 'isCurrent'>): void {
    if (this.state().some(item => item.ticketId === reference.ticketId && item.roleId === reference.roleId && !item.isCurrent)) return;
    this.state.update(items => [...items, { ...reference, isCurrent: false }]);
  }

  replaceCurrent(ticketId: number, roleId: Fish24RoleId, roleLabelSnapshot: string, referredBy: string, referredAt: string): void {
    this.state.update(items => [
      ...items.map(item => item.ticketId === ticketId && item.isCurrent ? { ...item, isCurrent: false } : item),
      { ticketId, roleId, roleLabelSnapshot, referredBy, referredAt, isCurrent: true }
    ]);
  }

  current(ticketId: number): Fish24TicketRoleReference | undefined {
    return this.state().find(item => item.ticketId === ticketId && item.isCurrent);
  }

  dependencyCount(roleId: Fish24RoleId): number {
    return new Set(this.state().filter(item => item.roleId === roleId).map(item => item.ticketId)).size;
  }
}

export const fish24TicketRoleReferences = new Fish24TicketRoleReferenceStore();
