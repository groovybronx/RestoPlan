import type { HalfDayConfigGetter } from "../domain/analytics";
import type { CalendarWeek, Database, ServiceType } from "../types";
import { DAYS, formatDateISO } from "../utils/time";

interface MonthOverviewViewProps {
  monthWeeks: CalendarWeek[];
  db: Database;
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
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
  getHalfDayConfig,
  onSelectDate,
}: MonthOverviewViewProps) {
  const todayIso = formatDateISO(new Date());

  const getServiceStatus = (
    dateIso: string,
    dayOfWeek: number,
    srv: ServiceType,
  ): ServiceStatus => {
    const cfg = getHalfDayConfig(dayOfWeek, srv);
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
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div className="grid grid-cols-7 bg-slate-50 dark:bg-[#0B0F19] border-b border-slate-200 dark:border-slate-800">
        {DAYS.map((d) => (
          <div
            key={d.index}
            className="px-2 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800 last:border-r-0"
          >
            {d.short}
          </div>
        ))}
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {monthWeeks.map((week) => (
          <div
            key={week.mondayIso}
            className="grid grid-cols-7 divide-x divide-slate-200 dark:divide-slate-800"
          >
            {week.days.map((dObj) => (
              <button
                key={dObj.iso}
                onClick={() => onSelectDate(dObj.date)}
                className={`text-left p-2 min-h-[104px] flex flex-col justify-between transition-colors hover:bg-indigo-50/70 dark:hover:bg-indigo-950/25 ${
                  dObj.inCurrentMonth
                    ? "bg-white dark:bg-[#111827]"
                    : "bg-slate-50 dark:bg-[#0B0F19]/60 opacity-45"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold ${
                      dObj.iso === todayIso
                        ? "px-1.5 py-0.5 rounded bg-indigo-600 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {dObj.dayNum}
                  </span>
                  <span className="text-[9px] text-slate-500">Sem. →</span>
                </div>

                <div className="space-y-1 mt-2">
                  {activeServices.map((srv) => {
                    const st = getServiceStatus(dObj.iso, dObj.dayOfWeek, srv);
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
                          className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800/80"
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
        ))}
      </div>
    </div>
  );
}
