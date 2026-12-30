import type { HalfDayConfigGetter } from "../../domain/analytics";
import type { DayInfo, OperationMode, Role, ServiceType } from "../../types";

interface HeadcountMatrixSectionProps {
  operationMode: OperationMode;
  days: DayInfo[];
  roles: Role[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  updateHeadcount: (
    dayOfWeek: number,
    service: ServiceType,
    roleId: string,
    value: string,
  ) => void;
}

export function HeadcountMatrixSection({
  operationMode,
  days,
  roles,
  activeServices,
  getHalfDayConfig,
  updateHeadcount,
}: HeadcountMatrixSectionProps) {
  return (
    <div className="rp-card p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-fg">
          Effectifs cibles minimums par service et par poste
        </h3>
        <p className="text-[11px] text-fg-muted">
          Sert de référence pour les alertes de sous-effectif et le bouton «
          Combler les manques avec les Extras ».
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-border text-fg-muted">
              <th className="py-2 pr-3 min-w-[140px]">Poste</th>
              {days.map((d) =>
                activeServices.map((srv) => (
                  <th
                    key={`${d.index}_${srv}`}
                    className="px-1 py-2 text-center text-[10px] min-w-[54px]"
                  >
                    <div>{d.short}</div>
                    <div className="text-slate-500 font-normal">
                      {srv === "MIDI"
                        ? operationMode === "CONTINU"
                          ? "C"
                          : "M"
                        : "S"}
                    </div>
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {roles.map((role) => (
              <tr key={role.id} className="border-b border-border/60">
                <td className="py-2 pr-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: role.color }}
                    />
                    <span className="font-medium text-fg">{role.name}</span>
                    <span className="text-[9px] text-slate-500">
                      {role.department === "SALLE" ? "S" : "C"}
                    </span>
                  </div>
                </td>
                {days.map((d) =>
                  activeServices.map((srv) => {
                    const cfg = getHalfDayConfig(d.index, srv);
                    const val = cfg.requiredHeadcount[role.id] ?? 0;
                    return (
                      <td
                        key={`${d.index}_${srv}`}
                        className="px-1 py-1.5 text-center"
                      >
                        <input
                          type="number"
                          min="0"
                          max="20"
                          disabled={!cfg.isOpen}
                          value={cfg.isOpen ? val : 0}
                          onChange={(e) =>
                            updateHeadcount(
                              d.index,
                              srv,
                              role.id,
                              e.target.value,
                            )
                          }
                          aria-label={`Effectif ${role.name} ${d.short} ${srv}`}
                          className={`w-11 text-center py-1 rounded-lg border text-xs ${
                            cfg.isOpen
                              ? "bg-subtle border-border text-fg focus:border-indigo-500 focus:outline-none"
                              : "bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-900 text-slate-400 dark:text-slate-700 cursor-not-allowed"
                          }`}
                        />
                      </td>
                    );
                  }),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
