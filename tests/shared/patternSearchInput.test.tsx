import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { PatternSearchInput } from "@/shared/ui/PatternSearchInput";
import { parseGitBranchUrl } from "@/shared/utils/gitBranchUrl";
import {
  matchTextPattern,
  type TextSearchOptions,
  validateRegexPattern,
} from "@/shared/utils/textPatternMatch";

function ControlledPatternInput({ initialValue = "" }: { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  const [options, setOptions] = useState<TextSearchOptions>({});
  return (
    <PatternSearchInput
      ariaLabel="词条检索"
      value={value}
      options={options}
      onChange={setValue}
      onOptionsChange={setOptions}
      placeholder="输入关键字"
    />
  );
}

describe("textPatternMatch", () => {
  it("supports case sensitivity toggle cleanly", () => {
    expect(matchTextPattern("AlarmPanel", "alarm")).toBe(true);
    expect(matchTextPattern("AlarmPanel", "alarm", { caseSensitive: true })).toBe(false);
    expect(matchTextPattern("AlarmPanel", "Alarm", { caseSensitive: true })).toBe(true);
  });

  it("supports unicode whole-word boundaries across English, dot keys and spaced Chinese", () => {
    expect(matchTextPattern("alarm status", "ala", { wholeWord: true })).toBe(false);
    expect(matchTextPattern("alarm status", "alarm", { wholeWord: true })).toBe(true);
    expect(matchTextPattern("alarm.device.offline.0001", "alarm", { wholeWord: true })).toBe(true);
    expect(matchTextPattern("alarm.device.offline.0001", "dev", { wholeWord: true })).toBe(false);
    expect(matchTextPattern("网关 状态 异常", "状态", { wholeWord: true })).toBe(true);
    expect(matchTextPattern("网关状态异常", "状态", { wholeWord: true })).toBe(false);
  });

  it("supports regex matching, whole-word + regex composition, invalid regex safety and legacy exactMatch", () => {
    expect(
      matchTextPattern("alarm.device.offline.0001", "^alarm\\.device\\.[a-z]+\\.0001$", {
        useRegex: true,
      })
    ).toBe(true);
    expect(
      matchTextPattern("alarm.device.offline.0002", "^alarm\\.device\\.[a-z]+\\.0001$", {
        useRegex: true,
      })
    ).toBe(false);

    expect(matchTextPattern("sensor.ok", "alarm|sensor", { useRegex: true, wholeWord: true })).toBe(
      true
    );
    expect(matchTextPattern("sensors", "alarm|sensor", { useRegex: true, wholeWord: true })).toBe(
      false
    );

    expect(matchTextPattern("alarm", "[unclosed", { useRegex: true })).toBe(false);
    const invalid = validateRegexPattern("[unclosed", true);
    expect(invalid.valid).toBe(false);
    expect(invalid.error).toBeTruthy();

    expect(matchTextPattern("Save", "Save", { exactMatch: true })).toBe(true);
    expect(matchTextPattern("Save", "save", { exactMatch: true })).toBe(false);
  });
});

describe("PatternSearchInput", () => {
  it("toggles options via click & Alt+C/W/R shortcuts, validates regex, and clears input", () => {
    render(<ControlledPatternInput />);
    const input = screen.getByLabelText("词条检索") as HTMLInputElement;
    const caseBtn = screen.getByRole("button", { name: "词条检索 区分大小写" });
    const wholeBtn = screen.getByRole("button", { name: "词条检索 全字匹配" });
    const regexBtn = screen.getByRole("button", { name: "词条检索 使用正则表达式" });

    expect(caseBtn).toHaveAttribute("aria-pressed", "false");
    expect(wholeBtn).toHaveAttribute("aria-pressed", "false");
    expect(regexBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(caseBtn);
    expect(caseBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(input, { key: "w", altKey: true });
    expect(wholeBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(input, { key: "r", altKey: true });
    expect(regexBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(input, { target: { value: "[unclosed" } });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/正则表达式无效/);

    fireEvent.click(screen.getByRole("button", { name: "清空词条检索" }));
    expect(input.value).toBe("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("parseGitBranchUrl", () => {
  it("extracts repoUrl and nested branch names for GitLab, GitHub and Bitbucket", () => {
    expect(
      parseGitBranchUrl("https://gitlab.example.com/group/sub/repo/-/tree/release/3.1")
    ).toEqual({
      valid: true,
      branchUrl: "https://gitlab.example.com/group/sub/repo/-/tree/release/3.1",
      repoUrl: "https://gitlab.example.com/group/sub/repo.git",
      branch: "release/3.1",
      error: null,
    });

    expect(parseGitBranchUrl("https://github.com/org/repo/tree/main")).toEqual({
      valid: true,
      branchUrl: "https://github.com/org/repo/tree/main",
      repoUrl: "https://github.com/org/repo.git",
      branch: "main",
      error: null,
    });

    expect(parseGitBranchUrl("https://bitbucket.org/org/repo/src/develop")).toEqual({
      valid: true,
      branchUrl: "https://bitbucket.org/org/repo/src/develop",
      repoUrl: "https://bitbucket.org/org/repo.git",
      branch: "develop",
      error: null,
    });
  });

  it("rejects malformed URLs, embedded credentials, and URLs without branch info", () => {
    expect(parseGitBranchUrl("not-a-url").valid).toBe(false);
    expect(parseGitBranchUrl("https://user:pass@gitlab.example.com/g/r/-/tree/main").valid).toBe(
      false
    );
    expect(parseGitBranchUrl("https://gitlab.example.com/g/r").valid).toBe(false);
  });
});
