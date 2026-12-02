import { Fish24RoleId } from './fish24-role.model';

export type { Fish24RoleId } from './fish24-role.model';

export interface Fish24User {
  readonly mobile: string;
  readonly roles: readonly Fish24RoleId[];
  readonly displayName?: string;
}
