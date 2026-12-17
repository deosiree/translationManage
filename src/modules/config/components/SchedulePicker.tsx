import { CalendarClock, Globe2 } from "lucide-react";
import type { Cadence } from "@/shared/contracts/configCenter";
import {
  CADENCE_OPTIONS,
  describeSchedule,
  TIMEZONE_OPTIONS,
  timezoneLabel,
  WEEKDAY_OPTIONS,
} from "../domain/configLogic";
import { inputClass } from "./ConfigUi";
import { SelectMenu } from "./SelectMenu";

export interface ScheduleValue {
  cadence: Cadence;
  weekday?: number;
  monthDay?: number;
  customSchedule?: string;
  time: string;
  timezone: string;
}

function buildTimeOptions(current: string): { value: string; label: string }[] {
  const values = new Set<string>();
  for (let hour = 0; hour < 24; hour += 1) {
    for (const minute of [0, 30]) {
      values.add(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
    }
  }
  values.add(current);
  return Array.from(values)
    .sort()
    .map((value) => ({ value, label: value }));
}

export function SchedulePicker({
  value,
  onChange,
  disabled,
}: {
  value: ScheduleValue;
  onChange: (patch: Partial<ScheduleValue>) => void;
  disabled?: boolean;
}) {
  const timeOptions = buildTimeOptions(value.time);
  const timezoneOptions = TIMEZONE_OPTIONS.map((option) => ({
    value: option.value,
    label: `${option.label} (${option.offset})`,
  }));
  const weekdayOptions = WEEKDAY_OPTIONS.map((option) => ({
    value: String(option.value),
    label: option.label,
  }));
  const monthDayOptions = Array.from({ length: 31 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1} 日`,
  }));
  const cadenceOptions = CADENCE_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
    description: option.hint,
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-600">重复</div>
          <SelectMenu
            ariaLabel="重复"
            value={value.cadence}
            options={cadenceOptions}
            onChange={(next) => onChange({ cadence: next as Cadence })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-600">时间</div>
          <SelectMenu
            ariaLabel="执行时间"
            value={value.time}
            options={timeOptions}
            onChange={(next) => onChange({ time: next })}
            disabled={disabled}
          />
        </div>
      </div>

      {value.cadence === "weekly" && (
        <div className="config-popover-enter space-y-1.5">
          <div className="text-[11px] font-medium text-slate-600">每周执行日</div>
          <SelectMenu
            ariaLabel="每周执行日"
            value={String(value.weekday ?? 1)}
            options={weekdayOptions}
            onChange={(next) => onChange({ weekday: Number(next) })}
            disabled={disabled}
          />
        </div>
      )}

      {value.cadence === "monthly" && (
        <div className="config-popover-enter space-y-1.5">
          <div className="text-[11px] font-medium text-slate-600">每月执行日</div>
          <SelectMenu
            ariaLabel="每月执行日"
            value={String(value.monthDay ?? 1)}
            options={monthDayOptions}
            onChange={(next) => onChange({ monthDay: Number(next) })}
            disabled={disabled}
          />
        </div>
      )}

      {value.cadence === "custom" && (
        <div className="config-popover-enter space-y-1.5">
          <div className="text-[11px] font-medium text-slate-600">自定义重复规则</div>
          <input
            aria-label="自定义重复规则"
            disabled={disabled}
            value={value.customSchedule ?? ""}
            onChange={(event) => onChange({ customSchedule: event.target.value })}
            placeholder="例如：每 2 小时 / 每周一、周四"
            className={inputClass}
          />
          <div className="text-[10px] leading-relaxed text-slate-400">
            用一个短句描述执行频率，Mock 中仅保存该规则，不触发真实调度。
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
          <Globe2 className="h-3.5 w-3.5 text-slate-400" />
          时区
        </div>
        <SelectMenu
          ariaLabel="时区"
          value={value.timezone}
          options={timezoneOptions}
          onChange={(next) => onChange({ timezone: next })}
          disabled={disabled}
        />
        <div className="text-[10px] leading-relaxed text-slate-400">
          按 {timezoneLabel(value.timezone)} 本地时间执行。
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-slate-200/70 bg-slate-50/70 px-2.5 py-2 text-[11px] text-slate-600">
        <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <div className="min-w-0">
          <div className="font-medium text-slate-700">计划摘要</div>
          <div className="mt-0.5 truncate text-slate-500">
            {describeSchedule({
              cadence: value.cadence,
              weekday: value.weekday,
              monthDay: value.monthDay,
              customSchedule: value.customSchedule ?? "",
              time: value.time,
              timezone: value.timezone,
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
