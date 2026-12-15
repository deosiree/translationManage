import type { SessionUser } from "@/modules/auth/domain/types";
import type { SyncBindingItem, SyncEffectivePermissions } from "./types";

function extractDepartmentFromPath(productPath: string): string {
  const parts = productPath
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts[1];
  }
  return parts[0] ?? "公共词条库";
}

export function evaluateSyncPermissions(
  user: SessionUser | null,
  binding?: Pick<SyncBindingItem, "departmentName" | "productPath" | "createdBy"> | null
): SyncEffectivePermissions {
  if (!user) {
    return {
      canRead: false,
      canCreate: false,
      canSync: false,
      canConflict: false,
      canTerminate: false,
      reasons: {
        read: "未登录，无法查看绑定详情",
        create: "未登录，无法新建绑定",
        sync: "未登录，无法发起同步",
        conflict: "未登录，无法处理冲突",
        terminate: "未登录，无法终止流水线",
      },
      roleSummary: "未登录",
      departmentScope: "无",
    };
  }

  if (user.isAdmin) {
    return {
      canRead: true,
      canCreate: true,
      canSync: true,
      canConflict: true,
      canTerminate: true,
      reasons: {},
      roleSummary: user.roleNames.join(" / ") || "系统管理员",
      departmentScope: "全局所有部门与绑定",
    };
  }

  const perms = new Set(user.permissions);
  const targetDept = binding
    ? binding.departmentName || extractDepartmentFromPath(binding.productPath)
    : user.department;
  const isCreator = Boolean(binding?.createdBy && binding.createdBy === user.username);
  const sameDepartment = !binding || targetDept === user.department || targetDept === "公共词条库";

  const hasConflictPerm = isCreator || perms.has("sync:conflict");
  const hasSyncPerm = isCreator || (perms.has("sync:execute") && sameDepartment);
  const hasTerminatePerm = isCreator || perms.has("sync:terminate");
  const hasReadPerm = isCreator || perms.has("sync:read") || hasSyncPerm || hasConflictPerm;
  const hasCreatePerm = perms.has("sync:execute");

  return {
    canRead: hasReadPerm,
    canCreate: hasCreatePerm,
    canSync: hasSyncPerm,
    canConflict: hasConflictPerm,
    canTerminate: hasTerminatePerm,
    reasons: {
      read: hasReadPerm ? undefined : "当前账号无绑定读取权限，请在配置管理中申请",
      create: hasCreatePerm ? undefined : "当前账号无同步执行权限，不能新建绑定",
      sync: hasSyncPerm
        ? undefined
        : sameDepartment
          ? "当前账号缺少 sync:execute 权限，请联系管理员在配置管理赋权"
          : `仅限所属部门（${user.department}）执行同步，当前绑定归属 ${targetDept}`,
      conflict: hasConflictPerm ? undefined : "当前账号缺少 sync:conflict 权限，无法解决冲突",
      terminate: hasTerminatePerm ? undefined : "终止流水线需要独立的 sync:terminate 权限",
    },
    roleSummary: user.roleNames.join(" / ") || "普通成员",
    departmentScope: sameDepartment
      ? `${user.department}（匹配当前绑定）`
      : `${user.department}（跨部门仅只读）`,
  };
}
