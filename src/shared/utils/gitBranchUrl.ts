export interface ParsedGitBranchUrl {
  valid: boolean;
  branchUrl: string;
  repoUrl: string;
  branch: string;
  error: string | null;
}

function normalizeRepoUrl(origin: string, repoPath: string): string {
  const cleanPath = repoPath.replace(/\/+$/, "");
  if (!cleanPath) {
    return "";
  }
  return cleanPath.endsWith(".git") ? `${origin}${cleanPath}` : `${origin}${cleanPath}.git`;
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * 解析分支绝对路径（支持 GitLab / GitHub / Gitee / Bitbucket 及 ref 查询参数），
 * 自动拆解为标准化「仓库地址（.git）」与「远端分支」。
 */
export function parseGitBranchUrl(raw: string): ParsedGitBranchUrl {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      branchUrl: "",
      repoUrl: "",
      branch: "",
      error: "请填写分支绝对路径",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      branchUrl: trimmed,
      repoUrl: "",
      branch: "",
      error: "分支绝对路径格式无效，需为完整 HTTP(S) URL",
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      valid: false,
      branchUrl: trimmed,
      repoUrl: "",
      branch: "",
      error: "分支绝对路径必须使用 http 或 https 协议",
    };
  }

  if (!parsed.hostname) {
    return {
      valid: false,
      branchUrl: trimmed,
      repoUrl: "",
      branch: "",
      error: "分支绝对路径必须包含主机名",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      branchUrl: trimmed,
      repoUrl: "",
      branch: "",
      error: "分支绝对路径禁止包含账号或密码凭据",
    };
  }

  const pathname = parsed.pathname.replace(/\/+$/, "");

  const patterns: readonly RegExp[] = [
    // GitLab: /group/repo/-/tree/<branch> (或 blob / commits)
    /^(.*?)\/-\/(?:tree|blob|commits)\/(.+)$/,
    // GitHub / Gitee / Gitea: /org/repo/tree/<branch>
    /^(.*?)\/(?:tree|blob|commits)\/(.+)$/,
    // Bitbucket: /org/repo/src/<branch> 或 /branch/<branch>
    /^(.*?)\/(?:src|branch)\/(.+)$/,
  ];

  for (const pattern of patterns) {
    const match = pathname.match(pattern);
    if (match?.[1] && match[2]) {
      const repoUrl = normalizeRepoUrl(parsed.origin, match[1]);
      const branch = safeDecode(match[2].replace(/\/+$/, ""));
      if (repoUrl && branch) {
        return {
          valid: true,
          branchUrl: trimmed,
          repoUrl,
          branch,
          error: null,
        };
      }
    }
  }

  // 通用形式：/org/repo(.git)?ref=<branch> 或 #branch
  const refParam =
    parsed.searchParams.get("ref") ??
    parsed.searchParams.get("branch") ??
    parsed.searchParams.get("h") ??
    parsed.hash.replace(/^#/, "");

  if (pathname && pathname !== "/" && refParam.trim()) {
    const repoUrl = normalizeRepoUrl(parsed.origin, pathname);
    const branch = safeDecode(refParam.trim());
    if (repoUrl && branch) {
      return {
        valid: true,
        branchUrl: trimmed,
        repoUrl,
        branch,
        error: null,
      };
    }
  }

  return {
    valid: false,
    branchUrl: trimmed,
    repoUrl: "",
    branch: "",
    error: "无法拆解仓库地址与远端分支，示例：https://gitlab.example.com/group/repo/-/tree/develop",
  };
}

/**
 * 为默认已绑定 Git 的产品生成标准示例分支绝对路径，用于表单回显。
 */
export function buildDefaultGitBranchUrl(productId: string, branch = "main"): string {
  const safeId = productId.replace(/^prod-/, "") || productId;
  return `https://gitlab.corp.local/i18n/${safeId}/-/tree/${branch}`;
}
