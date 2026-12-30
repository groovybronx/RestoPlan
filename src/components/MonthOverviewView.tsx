import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  CalendarWeek,
  Database,
  ServiceType,
  WeekTemplate,
} from "../types";
import { DAYS, formatDateISO } from "../utils/time";

interface MonthOverviewViewProps {
  monthWeeks: CalendarWeek[];
  db: Database;
  activeServices: ServiceType[];
  getHalfDayConfigForWeek: (weekKey: string) => HalfDayConfigGetter;
  getTemplateForWeek: (weekKey: string) => WeekTemplate;
  onSelectDate: (date: Date) => void;
}

interface ServiceStatus {
  closed: boolean;
  missing: number;
}

export function MonthOverviewView({
  monthWeeks,
  db,
  activeServices,
  getHalfDayConfigForWeek,
  getTemplateForWeek,
  onSelectDate,
}: MonthOverviewViewProps) {
  const todayIso = formatDateISO(new Date());

  const getServiceStatus = (
    weekKey: string,
    dateIso: string,
    dayOfWeek: number,
    srv: ServiceType,
  ): ServiceStatus => {
    const cfg = getHalfDayConfigForWeek(weekKey)(dayOfWeek, srv);
    if (!cfg.isOpen) return { closed: true, missing: 0 };

    let needed = 0;
    let assigned = 0;
    for (const role of db.roles) {
      const n = cfg.requiredHeadcount[role.id] ?? 0;
      needed += n;
      const a = db.shifts.filter(
        (s) =>
          s.date === dateIso &&
          s.service === srv &&
          s.roleId === role.id &&
          s.status === "WORKED",
      ).length;
      assigned += Math.min(a, n);
    }

    return { closed: false, missing: Math.max(0, needed - assigned) };
  };

  return (
    <div className="rp-card overflow-hidden shadow-xl">
      <div className="grid grid-cols-7 bg-subtle border-b border-border">
        {DAYS.map((d) => (
          <div
            key={d.index}
            className="px-2 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-fg-muted border-r border-border last:border-r-0"
          >
            {d.short}
          </div>
        ))}
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {monthWeeks.map((week) => {
          const weekTemplate = getTemplateForWeek(week.mondayIso);
          return (
            <div key={week.mondayIso}>
              <div className="px-3 py-1 bg-subtle/60 border-b border-border/60 flex items-center gap-2 text-[10px] text-fg-muted">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: weekTemplate.color }}
                />
                <span className="font-semibold text-fg-secondary">
                  {weekTemplate.name}
                </span>
              </div>
              <div className="grid grid-cols-7 divide-x divide-slate-200 dark:divide-slate-800">
                {week.days.map((dObj) => (
                  <button
                    key={dObj.iso}
                    onClick={() => onSelectDate(dObj.date)}
                    className={`text-left p-2 min-h-[104px] flex flex-col justify-between transition-colors hover:bg-indigo-50/70 dark:hover:bg-indigo-950/25 ${
                      dObj.inCurrentMonth
                        ? "bg-surface"
                        : "bg-subtle/60 opacity-45"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold ${
                          dObj.iso === todayIso
                            ? "px-1.5 py-0.5 rounded bg-indigo-600 text-white"
                            : "text-fg-secondary"
                        }`}
                      >
                        {dObj.dayNum}
                      </span>
                      <span className="text-[9px] text-slate-500">Sem. →</span>
                    </div>

                    <div className="space-y-1 mt-2">
                      {activeServices.map((srv) => {
                        const st = getServiceStatus(
                          week.mondayIso,
                          dObj.iso,
                          dObj.dayOfWeek,
                          srv,
                        );
                        const lbl =
                          srv === "MIDI"
                            ? db.settings.operationMode === "CONTINU"
                              ? "C"
                              : "M"
                            : "S";
                        if (st.closed) {
                          return (
                            <div
                              key={srv}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-fg-muted border border-border/80"
                            >
                              {lbl} : Fermé
                            </div>
                          );
                        }
                        const ok = st.missing === 0;
                        return (
                          <div
                            key={srv}
                            className={`text-[10px] px-1.5 py-0.5 rounded border flex items-center justify-between font-medium ${
                              ok
                                ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30"
                            }`}
                          >
                            <span>{lbl}</span>
                            <span>{ok ? "Complet" : `-${st.missing}`}</span>
                          </div>
                        );
                      })}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
