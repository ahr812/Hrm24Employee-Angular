export type Fish24SystemRoleId =
  | 'super-admin'
  | 'sales-expert'
  | 'support-expert'
  | 'employer'
  | 'employee';

/**
 * Stable frontend role key. Custom keys are opaque and must be resolved from
 * Fish24RoleStore; their names never imply permissions.
 */
export type Fish24RoleId = Fish24SystemRoleId | (string & {});

export type Fish24PermissionCode =
  | 1001 | 1002 | 1003 | 1004 | 1005 | 1006 | 1007 | 1008 | 1009
  | 1010 | 1011 | 1012 | 1013 | 1014 | 1015 | 1016 | 1017 | 1018
  | 1019 | 1020 | 1021 | 1022 | 1023 | 1024 | 1025 | 1026 | 1027
  | 1028 | 1029;

export interface Fish24RoleDefinition {
  readonly id: Fish24RoleId;
  readonly legacyRoleId: number | null;
  readonly label: string;
  readonly meaning: string;
  readonly kind: 'internal' | 'employer' | 'employee';
  readonly isSystem: boolean;
  readonly isActive: boolean;
  readonly isRemoved: boolean;
  readonly permissionCodes: readonly Fish24PermissionCode[];
}
