import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Paintbrush,
  Star,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  type AnnualWeekForecast,
  computeAnnualForecast,
} from "../../domain/weekTemplates";
import { getRoleCardTintStyle } from "../../styles/palette";
import type { Database, RolesMap, ServiceType } from "../../types";
import { formatHours, parseISODate } from "../../utils/time";

interface AnnualSeasonsCalendarProps {
  db: Database;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  onAssignWeeks: (weekKeys: string[], templateId: string | null) => void;
  onJumpToWeek: (date: Date) => void;
}

export function AnnualSeasonsCalendar({
  db,
  activeServices,
  rolesMap,
  onAssignWeeks,
  onJumpToWeek,
}: AnnualSeasonsCalendarProps) {
  const [year, setYear] = useState<number>(() => new Date().getFullYear());
  const templates = useMemo(() => db.weekTemplates ?? [], [db.weekTemplates]);
  const [brushTemplateId, setBrushTemplateId] = useState<string>(
    templates[0]?.id ?? "",
  );
  const [rangeStartKey, setRangeStartKey] = useState<string | null>(null);
  const [inspectedWeekKey, setInspectedWeekKey] = useState<string | null>(null);

  const forecast = useMemo(
    () => computeAnnualForecast(db, year, activeServices),
    [db, year, activeServices],
  );

  const effectiveBrushId = templates.some((t) => t.id === brushTemplateId)
    ? brushTemplateId
    : (templates[0]?.id ?? "");

  const inspectedWeek = useMemo<AnnualWeekForecast | null>(
    () => forecast.weeks.find((w) => w.weekKey === inspectedWeekKey) ?? null,
    [forecast.weeks, inspectedWeekKey],
  );

  const handleWeekClick = (
    week: AnnualWeekForecast,
    shiftKey: boolean,
  ): void => {
    setInspectedWeekKey(week.weekKey);
    if (week.isPublished || !effectiveBrushId) return;

    if (shiftKey && rangeStartKey) {
      const startIdx = forecast.weeks.findIndex(
        (w) => w.weekKey === rangeStartKey,
      );
      const endIdx = forecast.weeks.findIndex(
        (w) => w.weekKey === week.weekKey,
      );
      if (startIdx >= 0 && endIdx >= 0) {
        const [from, to] =
          startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        const keys = forecast.weeks.slice(from, to + 1).map((w) => w.weekKey);
        onAssignWeeks(keys, effectiveBrushId);
        setRangeStartKey(null);
        return;
      }
    }

    setRangeStartKey(week.weekKey);
    onAssignWeeks([week.weekKey], effectiveBrushId);
  };

  const handleAssignMonth = (monthWeeks: AnnualWeekForecast[]): void => {
    if (!effectiveBrushId) return;
    onAssignWeeks(
      monthWeeks.map((w) => w.weekKey),
      effectiveBrushId,
    );
  };

  return (
    <div className="space-y-4">
      {/* Top toolbar: year switcher + template brush */}
      <div className="rp-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Année précédente"
            className="w-8 h-8 rounded-lg border border-border flex items-center justify-center text-fg-secondary hover:bg-hover"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-base font-bold text-fg px-2 tabular-nums">
            Année {year}
          </span>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Année suivante"
            className="w-8 h-8 rounded-lg border border-border flex items-center justify-center text-fg-secondary hover:bg-hover"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-fg-muted flex items-center gap-1.5 mr-1">
            <Paintbrush className="w-3.5 h-3.5" />
            Modèle à attribuer :
          </span>
          {templates.map((tpl) => {
            const active = effectiveBrushId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setBrushTemplateId(tpl.id)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  active
                    ? "border-accent bg-accent/15 text-fg ring-2 ring-accent/30"
                    : "border-border bg-surface text-fg-secondary hover:bg-hover"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: tpl.color }}
                />
                <span>{tpl.name}</span>
                {tpl.isDefault && (
                  <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Annual summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rp-card p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-fg-muted">
              Besoins cumulés ({year})
            </div>
            <div className="text-base font-bold text-fg tabular-nums">
              {formatHours(forecast.totalNeededHours)}
            </div>
          </div>
        </div>
        <div className="rp-card p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-fg-muted">
              Capacité contrats annuelle
            </div>
            <div className="text-base font-bold text-fg tabular-nums">
              {formatHours(forecast.totalContractCapacityHours)}{" "}
              <span className="text-xs font-normal text-fg-muted">
                ({formatHours(forecast.contractCapacityPerWeek)}/sem.)
              </span>
            </div>
          </div>
        </div>
        <div
          className={`rp-card p-3.5 flex items-center gap-3 ${
            forecast.totalExtraHoursNeeded > 0
              ? "border-amber-500/40 bg-amber-500/10"
              : "border-emerald-500/30 bg-emerald-500/5"
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              forecast.totalExtraHoursNeeded > 0
                ? "bg-amber-500/20 text-amber-600 dark:text-amber-300"
                : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-fg-muted">
              Extras / saisonniers à anticiper
            </div>
            <div
              className={`text-base font-bold tabular-nums ${
                forecast.totalExtraHoursNeeded > 0
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-emerald-700 dark:text-emerald-300"
              }`}
            >
              +{formatHours(forecast.totalExtraHoursNeeded)}
            </div>
          </div>
        </div>
      </div>

      <p className="text-xs text-fg-muted">
        Cliquez sur une semaine pour lui attribuer le modèle sélectionné,
        maintenez{" "}
        <kbd className="px-1.5 py-0.5 rounded border border-border bg-surface text-[10px]">
          Maj
        </kbd>{" "}
        + clic pour attribuer une plage complète (ex. S27 → S35), ou appliquez
        sur tout un mois.
      </p>

      {/* 12-month grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {forecast.months.map((month) => {
          const needsExtras = month.totalDeltaHours > 0;
          return (
            <div key={month.monthIndex} className="rp-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-fg">{month.label}</h3>
                  <div className="text-[11px] text-fg-muted tabular-nums">
                    {formatHours(month.totalNeededHours)} requis
                    {" · "}
                    <span
                      className={
                        needsExtras
                          ? "text-amber-600 dark:text-amber-400 font-semibold"
                          : "text-emerald-600 dark:text-emerald-400 font-medium"
                      }
                    >
                      {needsExtras
                        ? `+${formatHours(month.totalDeltaHours)} extras`
                        : "Couvert par contrats"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAssignMonth(month.weeks)}
                  className="text-[10px] font-semibold px-2 py-1 rounded-md border border-border text-fg-secondary hover:bg-hover transition-colors"
                >
                  Tout le mois
                </button>
              </div>

              <div className="space-y-1.5">
                {month.weeks.map((week) => {
                  const isInspected = inspectedWeekKey === week.weekKey;
                  const isRangeAnchor = rangeStartKey === week.weekKey;
                  return (
                    <button
                      key={week.weekKey}
                      type="button"
                      onClick={(e) => handleWeekClick(week, e.shiftKey)}
                      style={
                        isInspected
                          ? {
                              boxShadow: `inset 3.5px 0 0 ${week.template.color}`,
                            }
                          : getRoleCardTintStyle(week.template.color, {
                              bgAlpha: "18",
                              borderAlpha: isRangeAnchor ? "99" : "44",
                            })
                      }
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-all flex items-center justify-between gap-2 ${
                        isInspected
                          ? "border-accent bg-accent/10"
                          : "hover:brightness-97 dark:hover:brightness-110"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-fg tabular-nums">
                            S{String(week.weekNumber).padStart(2, "0")}
                          </span>
                          <span className="text-[11px] font-medium text-fg-secondary truncate">
                            {week.template.name}
                          </span>
                          {week.isPublished && (
                            <Lock
                              className="w-3 h-3 text-emerald-500 shrink-0"
                              aria-label="Semaine publiée et figée"
                            />
                          )}
                        </div>
                        <div className="text-[10px] text-fg-muted tabular-nums">
                          {week.mondayIso.slice(5)} → {week.sundayIso.slice(5)}
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-semibold text-fg">
                          {formatHours(week.neededHours)}
                        </div>
                        {week.deltaHours > 0 ? (
                          <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            +{formatHours(week.deltaHours)}
                          </div>
                        ) : (
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                            OK
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Inspected week role breakdown */}
      {inspectedWeek && (
        <div className="rp-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: inspectedWeek.template.color }}
              />
              <h4 className="text-sm font-bold text-fg">
                Semaine S{String(inspectedWeek.weekNumber).padStart(2, "0")} (
                {inspectedWeek.mondayIso} → {inspectedWeek.sundayIso}) —{" "}
                {inspectedWeek.template.name}
              </h4>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {Object.entries(inspectedWeek.hoursByRole).map(
                ([roleId, hours]) => {
                  const role = rolesMap[roleId];
                  return (
                    <span
                      key={roleId}
                      className="px-2 py-0.5 rounded-md border border-border bg-subtle text-[11px] text-fg"
                    >
                      <strong>{role?.name ?? roleId}</strong> :{" "}
                      {formatHours(hours)}
                    </span>
                  );
                },
              )}
              {Object.keys(inspectedWeek.hoursByRole).length === 0 && (
                <span className="text-xs text-fg-muted">
                  Aucun besoin défini dans ce modèle.
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToWeek(parseISODate(inspectedWeek.mondayIso))}
            className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" />
            Ouvrir dans le Planning
          </button>
        </div>
      )}
    </div>
  );
}
