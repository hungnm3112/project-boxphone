/**
 * Standardized `<resource>.<action>` RBAC permissions matching md/analysis/4-fdd-and-rbac.md.
 * Note: `execution_logs` strictly grants ONLY `read` to preserve audit log immutability (SoD).
 */
export const PERMISSIONS = {
  SETTINGS_READ: 'settings.read',
  SETTINGS_WRITE: 'settings.write',

  DEVICES_READ: 'devices.read',
  DEVICES_WRITE: 'devices.write',
  DEVICES_DELETE: 'devices.delete',

  DEVICE_GROUPS_READ: 'device_groups.read',
  DEVICE_GROUPS_WRITE: 'device_groups.write',
  DEVICE_GROUPS_DELETE: 'device_groups.delete',

  STREAMS_READ: 'streams.read',
  STREAMS_WRITE: 'streams.write',

  APK_PACKAGES_READ: 'apk_packages.read',
  APK_PACKAGES_WRITE: 'apk_packages.write',
  APK_PACKAGES_DELETE: 'apk_packages.delete',

  SCRIPTS_READ: 'scripts.read',
  SCRIPTS_WRITE: 'scripts.write',
  SCRIPTS_DELETE: 'scripts.delete',

  EXECUTION_JOBS_READ: 'execution_jobs.read',
  EXECUTION_JOBS_WRITE: 'execution_jobs.write',

  EXECUTION_LOGS_READ: 'execution_logs.read',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_ADMIN_PERMISSIONS: PermissionCode[] =
  Object.values(PERMISSIONS);
