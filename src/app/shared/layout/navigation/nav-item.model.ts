import { Fish24PermissionCode } from '../../../core/fish24/models/fish24-role.model';

export interface Fish24NavItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly route?: string;
  readonly permission?: string;
  readonly permissionCode?: Fish24PermissionCode;
  readonly children?: readonly Fish24NavItem[];
}
